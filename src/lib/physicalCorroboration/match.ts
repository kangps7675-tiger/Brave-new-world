/**
 * 사건 좌표·시각과 물리 센서 기록을 맞춰 보는 순수 함수.
 *
 * 반경과 시간 창은 센서마다 다르다. 창 밖은 세지 않는다.
 * 시각이 없는 기록은 시간 창을 잡을 수 없으므로 세지 않는다. 대신 그 사실을 범위 문구에 적는다.
 * 거리·시각은 응답 값으로만 계산하고, 없으면 null이다.
 */

import type { AirspaceAlert } from "@/lib/notam";
import type { DisguisedVessel } from "@/data/disguisedVessels";
import type { FirmsFire, MilitaryAircraft } from "@/data/geoTypes";
import type { UsgsQuakeRow } from "@/lib/dossierCrossVerify";
import { haversineKm } from "@/lib/vesselIncidentMatch";
import type { LocalizedText, PhysicalSensorId, PhysicalSignal } from "./types";

const HOUR_MS = 3_600_000;
const NM_TO_KM = 1.852;

/** 센서별 반경(km). 사건 하나를 중심으로 잡는 거리. */
export const PHYSICAL_RADIUS_KM: Record<PhysicalSensorId, number> = {
  firms: 120,
  notam: 150,
  "adsb-mil": 150,
  "adsb-emergency": 150,
  "ais-disguised": 150,
  usgs: 100,
};

/**
 * 센서별 시간 창(시간). 사건 시각 앞뒤로 이만큼까지 본다.
 * 공역 통제는 ±창이 아니라 "사건 시각에 발효 중이었는가"로 본다(0).
 */
export const PHYSICAL_WINDOW_HOURS: Record<PhysicalSensorId, number> = {
  firms: 36,
  notam: 0,
  "adsb-mil": 2,
  "adsb-emergency": 3,
  "ais-disguised": 48,
  usgs: 24,
};

/** 지금 위치만 받는 센서. 지난 사건은 대조할 수 없다. */
export const SNAPSHOT_SENSORS: ReadonlySet<PhysicalSensorId> = new Set<PhysicalSensorId>([
  "adsb-mil",
  "adsb-emergency",
]);

/** USGS에서 지진으로 세는 하한. 이보다 작은 흔들림은 폭발이어도 잘 안 잡힌다. */
export const QUAKE_MIN_MAG = 2.0;

function finite(...values: Array<number | null | undefined>): boolean {
  return values.every((value) => typeof value === "number" && Number.isFinite(value));
}

function minutesBetween(eventAt: number, observedAt: number | null): number | null {
  if (!Number.isFinite(eventAt) || observedAt == null || !Number.isFinite(observedAt)) return null;
  return Math.round((observedAt - eventAt) / 60_000);
}

function withinWindow(eventAt: number, observedAt: number | null, hours: number): boolean {
  if (observedAt == null || !Number.isFinite(observedAt)) return false;
  return Math.abs(observedAt - eventAt) <= hours * HOUR_MS;
}

/** FIRMS `acq_date` + `acq_time`(HHMM, UTC) → epoch ms. 시각이 없으면 그날 00:00Z. */
export function firmsObservedAt(fire: Pick<FirmsFire, "acqDate" | "acqTime">): number | null {
  if (!fire.acqDate) return null;
  const dayMs = Date.parse(`${fire.acqDate}T00:00:00Z`);
  if (!Number.isFinite(dayMs)) return null;
  const digits = (fire.acqTime ?? "").replace(/\D/g, "");
  if (digits.length < 3) return dayMs;
  const hhmm = digits.padStart(4, "0");
  const fullMs = Date.parse(`${fire.acqDate}T${hhmm.slice(0, 2)}:${hhmm.slice(2, 4)}:00Z`);
  return Number.isFinite(fullMs) ? fullMs : dayMs;
}

/** 위성 열점 — 반경 120km, 사건 시각 ±36시간. */
export function matchFires(
  fires: readonly FirmsFire[] | null | undefined,
  lat: number,
  lng: number,
  at: number,
): PhysicalSignal[] {
  if (!fires || fires.length === 0) return [];
  const out: PhysicalSignal[] = [];
  for (const fire of fires) {
    if (!finite(fire.lat, fire.lng)) continue;
    const distanceKm = haversineKm(lat, lng, fire.lat, fire.lng);
    if (distanceKm > PHYSICAL_RADIUS_KM.firms) continue;
    const observedAt = firmsObservedAt(fire);
    if (!withinWindow(at, observedAt, PHYSICAL_WINDOW_HOURS.firms)) continue;
    const intensity =
      fire.frp != null
        ? { ko: `열점 · 복사열 ${Math.round(fire.frp)}MW`, en: `Heat · FRP ${Math.round(fire.frp)} MW` }
        : fire.brightness != null
          ? { ko: `열점 · 밝기 ${Math.round(fire.brightness)}K`, en: `Heat · brightness ${Math.round(fire.brightness)} K` }
          : { ko: "열점", en: "Heat detection" };
    const detailParts = [fire.satellite, fire.confidence ? `신뢰도 ${fire.confidence}` : null, fire.daynight].filter(
      Boolean,
    ) as string[];
    out.push({
      sensor: "firms",
      id: fire.id,
      lat: fire.lat,
      lng: fire.lng,
      observedAt,
      distanceKm,
      minutesFromEvent: minutesBetween(at, observedAt),
      title: intensity,
      detail: detailParts.length ? { ko: detailParts.join(" · "), en: detailParts.join(" · ") } : null,
      source: fire.satellite ?? "NASA FIRMS",
      href: null,
      raw: [
        fire.acqDate ? `${fire.acqDate} ${fire.acqTime ?? ""}`.trim() : null,
        `${fire.lat.toFixed(3)}, ${fire.lng.toFixed(3)}`,
        fire.frp != null ? `FRP ${fire.frp}` : null,
        fire.brightness != null ? `brightness ${fire.brightness}` : null,
        fire.confidence ? `confidence ${fire.confidence}` : null,
      ]
        .filter(Boolean)
        .join(" · "),
    });
  }
  return sortSignals(out);
}

/**
 * 공역 통제 — 반경 150km, 사건 시각에 발효 중이던 경보만.
 * 만료가 지났거나 아직 시작 전인 경보는 세지 않는다.
 */
export function matchAirspace(
  alerts: readonly AirspaceAlert[] | null | undefined,
  lat: number,
  lng: number,
  at: number,
): PhysicalSignal[] {
  if (!alerts || alerts.length === 0) return [];
  const out: PhysicalSignal[] = [];
  for (const alert of alerts) {
    if (alert.status === "expired") continue;
    if (!finite(alert.area.lat, alert.area.lng)) continue;
    const centerKm = haversineKm(lat, lng, alert.area.lat as number, alert.area.lng as number);
    const radiusKm = alert.area.radiusNm != null ? alert.area.radiusNm * NM_TO_KM : 0;
    const distanceKm = Math.max(0, centerKm - radiusKm);
    if (distanceKm > PHYSICAL_RADIUS_KM.notam) continue;
    const effectiveMs = alert.effectiveAt ? Date.parse(alert.effectiveAt) : NaN;
    const expiresMs = alert.expiresAt ? Date.parse(alert.expiresAt) : NaN;
    if (Number.isFinite(effectiveMs) && effectiveMs > at) continue;
    if (Number.isFinite(expiresMs) && expiresMs < at) continue;
    const kindLabel = alert.kind === "tfr" ? "TFR" : "공항 상태";
    const title: LocalizedText = {
      ko: `${alert.categoryLabel || alert.category} · ${alert.area.name ?? alert.area.center ?? "미국 공역"}`,
      en: `${alert.category || kindLabel} · ${alert.area.name ?? alert.area.center ?? "US airspace"}`,
    };
    const windowText = [
      alert.effectiveAt ? `발효 ${alert.effectiveAt}` : null,
      alert.expiresAt ? `만료 ${alert.expiresAt}` : null,
      alert.timePrecision === "unknown" ? "시각 원문 확인 안 됨" : null,
    ]
      .filter(Boolean)
      .join(" · ");
    out.push({
      sensor: "notam",
      id: alert.id,
      lat: alert.area.lat,
      lng: alert.area.lng,
      observedAt: Number.isFinite(effectiveMs) ? effectiveMs : null,
      distanceKm,
      minutesFromEvent: minutesBetween(at, Number.isFinite(effectiveMs) ? effectiveMs : null),
      title,
      detail: windowText ? { ko: windowText, en: windowText } : null,
      source: alert.kind === "tfr" ? `FAA TFR${alert.notamId ? ` ${alert.notamId}` : ""}` : "FAA NAS Status",
      href: alert.sourceUrl || null,
      raw: [alert.title, alert.facility, alert.notamId].filter(Boolean).join(" · "),
    });
  }
  return sortSignals(out);
}

function aircraftObservedAt(aircraft: MilitaryAircraft, fallback: number | null): number | null {
  if (aircraft.timestamp) {
    const ms = Date.parse(aircraft.timestamp);
    if (Number.isFinite(ms)) return ms;
  }
  return fallback;
}

/** 군용기 — 반경 150km, 사건 시각 ±2시간. 스냅샷 시각을 함께 넘긴다. */
export function matchMilitary(
  aircraft: readonly MilitaryAircraft[] | null | undefined,
  lat: number,
  lng: number,
  at: number,
  snapshotAt: number | null,
): PhysicalSignal[] {
  if (!aircraft || aircraft.length === 0) return [];
  const out: PhysicalSignal[] = [];
  for (const plane of aircraft) {
    if (!finite(plane.lat, plane.lng)) continue;
    const distanceKm = haversineKm(lat, lng, plane.lat, plane.lng);
    if (distanceKm > PHYSICAL_RADIUS_KM["adsb-mil"]) continue;
    const observedAt = aircraftObservedAt(plane, snapshotAt);
    if (!withinWindow(at, observedAt, PHYSICAL_WINDOW_HOURS["adsb-mil"])) continue;
    const name = plane.callsign?.trim() || plane.hex;
    const detailParts = [
      plane.altitude != null ? `${Math.round(plane.altitude).toLocaleString("en-US")}ft` : null,
      plane.groundSpeed != null ? `${Math.round(plane.groundSpeed)}kn` : null,
      plane.type ?? null,
      plane.role ?? null,
    ].filter(Boolean) as string[];
    out.push({
      sensor: "adsb-mil",
      id: plane.id || plane.hex,
      lat: plane.lat,
      lng: plane.lng,
      observedAt,
      distanceKm,
      minutesFromEvent: minutesBetween(at, observedAt),
      title: { ko: name, en: name },
      detail: detailParts.length ? { ko: detailParts.join(" · "), en: detailParts.join(" · ") } : null,
      source: "ADS-B",
      href: null,
      raw: [plane.hex, plane.registration, plane.type, plane.squawk ? `squawk ${plane.squawk}` : null]
        .filter(Boolean)
        .join(" · "),
    });
  }
  return sortSignals(out);
}

const SQUAWK_LABEL: Record<string, LocalizedText> = {
  "7500": { ko: "7500 납치 신호", en: "7500 hijack" },
  "7600": { ko: "7600 통신 두절", en: "7600 radio failure" },
  "7700": { ko: "7700 일반 비상", en: "7700 general emergency" },
};

/** 긴급 스쿼크 — 반경 150km, 사건 시각 ±3시간. */
export function matchEmergency(
  aircraft: readonly MilitaryAircraft[] | null | undefined,
  lat: number,
  lng: number,
  at: number,
  snapshotAt: number | null,
): PhysicalSignal[] {
  if (!aircraft || aircraft.length === 0) return [];
  const out: PhysicalSignal[] = [];
  for (const plane of aircraft) {
    if (!finite(plane.lat, plane.lng)) continue;
    const distanceKm = haversineKm(lat, lng, plane.lat, plane.lng);
    if (distanceKm > PHYSICAL_RADIUS_KM["adsb-emergency"]) continue;
    const observedAt = aircraftObservedAt(plane, snapshotAt);
    if (!withinWindow(at, observedAt, PHYSICAL_WINDOW_HOURS["adsb-emergency"])) continue;
    const squawk = plane.squawk?.trim() ?? "";
    const label = SQUAWK_LABEL[squawk] ?? { ko: `${squawk || "비상"} 신호`, en: `${squawk || "emergency"} signal` };
    out.push({
      sensor: "adsb-emergency",
      id: plane.id || plane.hex,
      lat: plane.lat,
      lng: plane.lng,
      observedAt,
      distanceKm,
      minutesFromEvent: minutesBetween(at, observedAt),
      title: label,
      detail: plane.callsign ? { ko: plane.callsign, en: plane.callsign } : null,
      source: "ADS-B",
      href: null,
      raw: [plane.hex, plane.callsign, plane.emergency, squawk ? `squawk ${squawk}` : null].filter(Boolean).join(" · "),
    });
  }
  return sortSignals(out);
}

const DISGUISED_KIND: Record<DisguisedVessel["kind"], LocalizedText> = {
  "arsenal-ship": { ko: "무기고 개조선", en: "Arsenal ship" },
  "dark-fleet": { ko: "다크플리트", en: "Dark fleet" },
};

/**
 * 위장 선박 — 반경 150km. 시드 좌표라 시각이 없다.
 * 시각 없이 시간 창을 지어내지 않고, 관측 시각은 null로 둔다.
 */
export function matchDisguisedVessels(
  vessels: readonly DisguisedVessel[] | null | undefined,
  lat: number,
  lng: number,
): PhysicalSignal[] {
  if (!vessels || vessels.length === 0) return [];
  const out: PhysicalSignal[] = [];
  for (const vessel of vessels) {
    if (!finite(vessel.lat, vessel.lng)) continue;
    const distanceKm = haversineKm(lat, lng, vessel.lat, vessel.lng);
    if (distanceKm > PHYSICAL_RADIUS_KM["ais-disguised"]) continue;
    const kind = DISGUISED_KIND[vessel.kind];
    out.push({
      sensor: "ais-disguised",
      id: vessel.id,
      lat: vessel.lat,
      lng: vessel.lng,
      observedAt: null,
      distanceKm,
      minutesFromEvent: null,
      title: { ko: `${vessel.shipName} · ${kind.ko}`, en: `${vessel.shipName} · ${kind.en}` },
      detail: {
        ko: [vessel.classification, vessel.threatLevel ? `위협 ${vessel.threatLevel}` : null].filter(Boolean).join(" · "),
        en: [vessel.classification, vessel.threatLevel ? `threat ${vessel.threatLevel}` : null].filter(Boolean).join(" · "),
      },
      source: "AIS_Tracker",
      href: vessel.source || null,
      raw: [vessel.mmsi ? `MMSI ${vessel.mmsi}` : null, vessel.imo ? `IMO ${vessel.imo}` : null, vessel.flagState]
        .filter(Boolean)
        .join(" · "),
    });
  }
  return sortSignals(out);
}

/** 지진 — 반경 100km, 사건 시각 ±24시간, 규모 2.0 이상. */
export function matchQuakes(
  quakes: readonly UsgsQuakeRow[] | null | undefined,
  lat: number,
  lng: number,
  at: number,
): PhysicalSignal[] {
  if (!quakes || quakes.length === 0) return [];
  const out: PhysicalSignal[] = [];
  for (const quake of quakes) {
    if (!finite(quake.lat, quake.lng)) continue;
    if (quake.mag == null || quake.mag < QUAKE_MIN_MAG) continue;
    const distanceKm = haversineKm(lat, lng, quake.lat, quake.lng);
    if (distanceKm > PHYSICAL_RADIUS_KM.usgs) continue;
    if (!withinWindow(at, quake.at, PHYSICAL_WINDOW_HOURS.usgs)) continue;
    const magText = quake.mag.toFixed(1);
    const depthText = quake.depthKm != null ? `${quake.depthKm.toFixed(1)}km` : null;
    out.push({
      sensor: "usgs",
      id: quake.id,
      lat: quake.lat,
      lng: quake.lng,
      observedAt: quake.at,
      distanceKm,
      minutesFromEvent: minutesBetween(at, quake.at),
      title: {
        ko: `규모 ${magText}${depthText ? ` · 깊이 ${depthText}` : ""}`,
        en: `M ${magText}${depthText ? ` · depth ${depthText}` : ""}`,
      },
      detail: quake.place ? { ko: quake.place, en: quake.place } : null,
      source: "USGS",
      href: quake.url,
      raw: [quake.title ?? quake.id, quake.type, `${quake.lat.toFixed(3)}, ${quake.lng.toFixed(3)}`]
        .filter(Boolean)
        .join(" · "),
    });
  }
  return sortSignals(out);
}

/** 가까운 것 먼저, 거리가 같으면 사건 시각에 가까운 것 먼저. */
export function sortSignals(signals: PhysicalSignal[]): PhysicalSignal[] {
  return [...signals].sort((a, b) => {
    const da = a.distanceKm ?? Number.POSITIVE_INFINITY;
    const db = b.distanceKm ?? Number.POSITIVE_INFINITY;
    if (da !== db) return da - db;
    const ma = Math.abs(a.minutesFromEvent ?? Number.POSITIVE_INFINITY);
    const mb = Math.abs(b.minutesFromEvent ?? Number.POSITIVE_INFINITY);
    return ma - mb;
  });
}
