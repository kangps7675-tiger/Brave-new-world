/**
 * 대러시아 특화 교차감시 — 거점·그림자 유조선단·발트 사보타주·GPS 스푸핑·천층 진동·
 * 위성 열점·나토 정찰기·사이버(GRU/SVR)·아프리카 군단/시리아·전시 경제·북극 NSR·ASAT.
 *
 * 지키는 것
 *  - 센서가 말하는 것은 "같은 자리·같은 때에 그런 관측이 있었다"까지다. 원인·배후·귀속을 단정하지 않는다.
 *  - 자료를 받지 못한 축은 0이 아니라 `unknown`(미확인)으로 남긴다. 값을 지어내지 않는다.
 *  - 수치(금리·할인폭·가동중단율)는 이 파일에서 만들지 않는다. 기사·1차 출처 원문으로만 확인한다.
 *  - 러시아 하이브리드 사보타주 맥락은 항상 "직접 배후는 미확인 · 추가 검증 필요" 어조로 쓴다.
 *
 * 이 파일은 순수 함수만 둔다(React·네트워크 없음).
 */

import { cellToLatLng } from "h3-js";
import type { AisVessel, FirmsFire, MilitaryAircraft } from "@/data/geoTypes";
import type { GpsJamCell } from "@/lib/gpsJam";
import type { UsgsQuakeRow } from "@/lib/dossierCrossVerify";
import type { HeatSignal } from "@/lib/dossierSignals";
import { militaryOpRole } from "@/lib/milAircraftRole";
import {
  RUSSIA_OSINT_CONTEXT,
  RUSSIA_OSINT_PLACES,
  nearestRussiaOsintPlace,
  resolveRussiaOsintPlaces,
  russiaOsintHaversineKm,
  type RussiaOsintPlace,
} from "@/data/russiaOsintPlaces";
import {
  RUSSIA_CYBER_ACTORS,
  RUSSIA_CYBER_TARGET_LABEL,
  type RussiaCyberActorId,
  type RussiaCyberTarget,
} from "@/data/russiaOsintSources";

export type RussiaLang = "ko" | "en";

/** 모든 러시아 특화 블록에 붙는 한계 문구 */
export const RUSSIA_OSINT_DISCLAIMER: Record<RussiaLang, string> = {
  ko: "같은 자리·같은 때의 공개 관측을 나란히 놓은 것이며, 직접 배후·귀속은 미확인 · 추가 검증 필요.",
  en: "Public observations placed side by side for the same place and time; direct involvement or attribution is unconfirmed and needs further verification.",
};

/* ── 공통 도우미 ─────────────────────────────────────────────── */

type Bbox = readonly [minLng: number, minLat: number, maxLng: number, maxLat: number];

function inBox(lat: number, lng: number, box: Bbox): boolean {
  return lat >= box[1] && lat <= box[3] && lng >= box[0] && lng <= box[2];
}

function angularDiff(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function hasWord(text: string, word: string): boolean {
  if (!word) return false;
  if (/^[\x20-\x7E]+$/.test(word)) {
    return new RegExp(`\\b${escapeRegExp(word)}\\b`, "i").test(text);
  }
  return text.toLowerCase().includes(word.toLowerCase());
}

/* ── 거점 매칭 ───────────────────────────────────────────────── */

/** 러시아 본토·발트·북극·시리아·아프리카 권역 — 하이브리드 사보타주 맥락을 붙일 범위 */
export const RUSSIA_HYBRID_CONTEXT_BOXES: ReadonlyArray<{ id: string; box: Bbox }> = [
  { id: "baltic", box: [15, 53, 31, 61] },
  { id: "black-sea", box: [26, 41, 43, 47.5] },
  { id: "barents-kola", box: [15, 65, 60, 82] },
  { id: "levant", box: [33, 30, 43, 38] },
  { id: "caspian", box: [45, 36, 55, 48] },
];

const RUSSIA_TEXT_RE =
  /\b(russia|russian|kremlin|moscow|putin|kola|severnaya zemlya|novaya zemlya|kaliningrad|mur?mansk|severomorsk|vladivostok|arctic|northern sea route|baltic fleet|black sea fleet|baltic sea|gulf of finland|shadow fleet|estlink|balticconnector|nord stream|c-lion|undersea cable|subsea cable|wagner|africa corps|cbr|nwfp?)\b|러시아|크렘린|모스크바|푸틴|칼리닌그라드|무르만스크|북방함대|발트함대|흑해함대|노바야|북극항로|아프리카 군단|바그너|국부펀드|그림자\s*유조선|해저\s*케이블/i;

/** 이 사건에 러시아 특화 블록을 열어야 하는가 */
export function needsRussiaContext(args: {
  text: string;
  lat: number | null;
  lng: number | null;
}): boolean {
  const text = args.text ?? "";
  if (resolveRussiaOsintPlaces(text, 1).length > 0) return true;
  if (
    args.lat != null &&
    args.lng != null &&
    Number.isFinite(args.lat) &&
    Number.isFinite(args.lng)
  ) {
    if (nearestRussiaOsintPlace(args.lat, args.lng, 200)) return true;
    if (detectHybridSabotage(text).matched) {
      for (const row of RUSSIA_HYBRID_CONTEXT_BOXES) {
        if (inBox(args.lat, args.lng, row.box)) return true;
      }
    }
  }
  return RUSSIA_TEXT_RE.test(text);
}

/* ── GPS 스푸핑 발원 권역 ────────────────────────────────────── */

export type RussiaGpsSpoofZone = {
  id: string;
  labelKo: string;
  labelEn: string;
  /** [서, 남, 동, 북] */
  bbox: Bbox;
  originKo: string;
  originEn: string;
};

/**
 * 나토 해운센터(2026-03-17)가 GNSS 교란 다발 지역으로 적은 곳과, 리투아니아 정보기관 등이
 * 발원지로 지목한 칼리닌그라드·상트페테르부르크 권역을 상자로 옮긴 근사 범위다.
 * 정밀 전파원 위치가 아니라 "이 권역의 이상 보고를 함께 본다"는 감시 상자다.
 */
export const RUSSIA_GPS_SPOOF_ZONES: readonly RussiaGpsSpoofZone[] = [
  {
    id: "kaliningrad",
    labelKo: "칼리닌그라드·발트 남동",
    labelEn: "Kaliningrad / SE Baltic",
    bbox: [18.5, 53.5, 22.5, 55.8],
    originKo: "칼리닌그라드 전자전 장비",
    originEn: "Kaliningrad electronic-warfare sites",
  },
  {
    id: "spb-finland-gulf",
    labelKo: "상트페테르부르크·핀란드만",
    labelEn: "St Petersburg / Gulf of Finland",
    bbox: [26.0, 59.0, 31.5, 60.9],
    originKo: "레닌그라드주·상트페테르부르크 권역",
    originEn: "Leningrad Oblast / St Petersburg area",
  },
  {
    id: "black-sea-nw",
    labelKo: "흑해 북서부",
    labelEn: "NW Black Sea",
    bbox: [29.0, 43.2, 38.5, 46.6],
    originKo: "흑해 함대·크림반도 권역",
    originEn: "Black Sea Fleet / Crimea area",
  },
  {
    id: "kola-barents",
    labelKo: "콜라반도·바렌츠해",
    labelEn: "Kola Peninsula / Barents Sea",
    bbox: [28.0, 67.5, 40.0, 71.0],
    originKo: "북방함대·콜라반도 권역",
    originEn: "Northern Fleet / Kola area",
  },
];

export const GPS_SPOOF_MIN_RATIO = 0.02;

export type GpsSpoofZoneHit = {
  zone: RussiaGpsSpoofZone;
  cells: GpsJamCell[];
  count: number;
  worstRatio: number;
};

function cellCenter(hex: string): { lat: number; lng: number } | null {
  try {
    const [lat, lng] = cellToLatLng(hex);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    return { lat, lng };
  } catch {
    return null;
  }
}

/** GPSJam 격자 중 러시아 발원 권역 안에서 이상 비율이 문턱을 넘은 셀을 센다 */
export function gpsSpoofingZoneHits(
  cells: readonly GpsJamCell[] | null | undefined,
  minRatio = GPS_SPOOF_MIN_RATIO,
): GpsSpoofZoneHit[] {
  if (!cells || cells.length === 0) return [];
  const out: GpsSpoofZoneHit[] = [];
  for (const zone of RUSSIA_GPS_SPOOF_ZONES) {
    const hits: GpsJamCell[] = [];
    let worst = 0;
    for (const cell of cells) {
      if (!(cell.ratio >= minRatio)) continue;
      const c = cellCenter(cell.hex);
      if (!c) continue;
      if (!inBox(c.lat, c.lng, zone.bbox)) continue;
      hits.push(cell);
      if (cell.ratio > worst) worst = cell.ratio;
    }
    if (hits.length > 0) out.push({ zone, cells: hits, count: hits.length, worstRatio: worst });
  }
  return out;
}

export function gpsZoneAt(lat: number, lng: number): RussiaGpsSpoofZone | null {
  for (const zone of RUSSIA_GPS_SPOOF_ZONES) {
    if (inBox(lat, lng, zone.bbox)) return zone;
  }
  return null;
}

/* ── 발트해 해저 인프라·그림자 유조선단 ─────────────────────── */

export type BalticInfraKind = "cable" | "pipeline" | "power";

export type BalticInfraSegment = {
  id: string;
  nameKo: string;
  nameEn: string;
  kind: BalticInfraKind;
  /** 손상 확인 지점(공개 보도·연구 기준) */
  lat: number;
  lng: number;
  incidentDate: string;
  sourceUrl: string;
  noteKo: string;
  noteEn: string;
};

/**
 * 발트해 해저 케이블·가스관 손상 지점 6곳. 좌표는 공개 연구·당국 발표·보도에서 옮겼다.
 * 노선 전체가 아니라 손상 지점(또는 사고 해역) 한 곳씩만 둔다. 배후 귀속은 사건마다 다르다.
 */
export const BALTIC_INFRA_SEGMENTS: readonly BalticInfraSegment[] = [
  {
    id: "nord-stream-1",
    nameKo: "노드스트림 1",
    nameEn: "Nord Stream 1",
    kind: "pipeline",
    lat: 55.5551,
    lng: 15.7968,
    incidentDate: "2022-09-26",
    sourceUrl: "https://www.brockmann-consult.de/allgemein/incident-at-the-nord-stream-gas-pipeline/",
    noteKo: "보른홀름 북동쪽 가스관 폭발 지점. 스웨덴·덴마크 수사는 2024년 종결됐다.",
    noteEn: "Gas pipeline explosion site north-east of Bornholm; Swedish and Danish probes closed in 2024.",
  },
  {
    id: "nord-stream-2",
    nameKo: "노드스트림 2",
    nameEn: "Nord Stream 2",
    kind: "pipeline",
    lat: 54.877,
    lng: 15.4089,
    incidentDate: "2022-09-26",
    sourceUrl: "https://www.brockmann-consult.de/allgemein/incident-at-the-nord-stream-gas-pipeline/",
    noteKo: "보른홀름 남동쪽 가스관 폭발 지점. 독일 수사가 남아 있다.",
    noteEn: "Gas pipeline explosion site south-east of Bornholm; the German investigation remains open.",
  },
  {
    id: "balticconnector",
    nameKo: "발틱커넥터 가스관",
    nameEn: "Balticconnector gas pipeline",
    kind: "pipeline",
    lat: 59.83,
    lng: 24.2,
    incidentDate: "2023-10-08",
    sourceUrl: "https://energywar.net/incident/balticconnector-anchor-damage-2023-10-08",
    noteKo: "핀란드만 가스관 손상 지점. 앵커 끌림이 원인으로 확인됐고 고의성은 미확인이다.",
    noteEn: "Gulf of Finland pipeline damage site; anchor drag established, intent unproven.",
  },
  {
    id: "bcs-east-west",
    nameKo: "BCS 이스트웨스트 케이블",
    nameEn: "BCS East-West Interlink cable",
    kind: "cable",
    lat: 56.744,
    lng: 19.913,
    incidentDate: "2024-11-17",
    sourceUrl: "https://sabotagewatch.com/incidents/bcs-east-west-interlink-cable-break-nov-2024",
    noteKo: "스웨덴 고틀란드~리투아니아 통신케이블 절단 지점.",
    noteEn: "Sweden (Gotland) to Lithuania telecom cable cut site.",
  },
  {
    id: "c-lion1",
    nameKo: "C-Lion1 케이블",
    nameEn: "C-Lion1 cable",
    kind: "cable",
    lat: 56.47,
    lng: 19.125,
    incidentDate: "2024-11-18",
    sourceUrl: "https://sabotagewatch.com/incidents/c-lion1-cable-break-nov-2024",
    noteKo: "핀란드~독일 통신케이블 절단 지점(외른섬 동쪽).",
    noteEn: "Finland to Germany telecom cable cut site, east of Öland.",
  },
  {
    id: "estlink-2",
    nameKo: "에스트링크 2 전력케이블",
    nameEn: "Estlink 2 power cable",
    kind: "power",
    lat: 59.6205,
    lng: 25.05,
    incidentDate: "2024-12-25",
    sourceUrl: "https://energywar.net/incident/estlink-2-eagle-s-cable-damage-2024-12-25",
    noteKo: "핀란드~에스토니아 전력케이블 손상 지점. 앵커 끌림 조사, 고의성은 미확인이다.",
    noteEn: "Finland to Estonia power cable damage site; anchor drag investigated, intent unproven.",
  },
];

const INFRA_DEFAULT_KM = 25;

export type BalticInfraHit = { segment: BalticInfraSegment; km: number };

export function nearestBalticInfra(
  lat: number,
  lng: number,
  radiusKm = INFRA_DEFAULT_KM,
): BalticInfraHit | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  let best: BalticInfraHit | null = null;
  for (const segment of BALTIC_INFRA_SEGMENTS) {
    const km = russiaOsintHaversineKm(lat, lng, segment.lat, segment.lng);
    if (km > radiusKm) continue;
    if (!best || km < best.km) best = { segment, km };
  }
  return best;
}

export type ShadowFleetAnomalyKind = "sanctioned" | "dark" | "low-speed" | "heading-mismatch" | "turn";

export const SHADOW_FLEET_ANOMALY_LABEL: Record<ShadowFleetAnomalyKind, { ko: string; en: string }> = {
  sanctioned: { ko: "제재·위장 선박 표식", en: "Sanctioned / disguised vessel flag" },
  dark: { ko: "다크플리트 표식", en: "Dark-fleet marker" },
  "low-speed": { ko: "케이블·가스관 인근 저속", en: "Low speed near cable / pipeline" },
  "heading-mismatch": { ko: "침로·선수 방향 불일치", en: "Course / heading mismatch" },
  turn: { ko: "직전 항적 대비 급선회", en: "Sharp course change from previous fix" },
};

export type ShadowFleetAnomaly = {
  vesselId: string;
  shipName: string;
  mmsi: string;
  lat: number;
  lng: number;
  kind: ShadowFleetAnomalyKind;
  kmToInfra: number | null;
  infraId: string | null;
  speedOverGround: number | null;
  detailKo: string;
  detailEn: string;
};

export const SHADOW_FLEET_SLOW_MAX_KN = 4;
export const SHADOW_FLEET_MISMATCH_DEG = 30;
export const SHADOW_FLEET_TURN_DEG = 45;

function isTankerOrShadow(vessel: Pick<AisVessel, "shipType" | "shipTypeLabel" | "disguised" | "category">): boolean {
  if (vessel.disguised) return true;
  if (vessel.category === "military") return false;
  const type = vessel.shipType;
  if (type != null && type >= 80 && type <= 89) return true;
  return /tanker|product carrier|crude/i.test(vessel.shipTypeLabel ?? "");
}

export type ShadowFleetPrevFix = { lat: number; lng: number; courseOverGround: number | null };

/**
 * AIS 스냅샷에서 그림자 유조선단 이상 징후를 고른다.
 *  - 저속/정지: 해저 인프라 25km 안에서 0.3~4kn
 *  - 침로·선수 불일치: 인프라 인근에서 COG와 heading이 30° 이상 어긋남(횡류·앵커 끌림 지표)
 *  - 급선회: 직전 항적이 있으면 COG가 45° 이상 바뀜
 *  - 제재·다크플리트 표식: AIS_Tracker·OFAC 대조 결과가 붙은 배
 * 인과·배후는 말하지 않는다. "징후"일 뿐이다.
 */
export function detectShadowFleetAnomalies(
  vessels: readonly AisVessel[] | null | undefined,
  opts: { infra?: readonly BalticInfraSegment[]; radiusKm?: number; previous?: Readonly<Record<string, ShadowFleetPrevFix>> } = {},
): ShadowFleetAnomaly[] {
  if (!vessels || vessels.length === 0) return [];
  const infra = opts.infra ?? BALTIC_INFRA_SEGMENTS;
  const radiusKm = opts.radiusKm ?? INFRA_DEFAULT_KM;
  const out: ShadowFleetAnomaly[] = [];
  for (const vessel of vessels) {
    if (!isTankerOrShadow(vessel)) continue;
    let nearest: BalticInfraHit | null = null;
    for (const segment of infra) {
      const km = russiaOsintHaversineKm(vessel.lat, vessel.lng, segment.lat, segment.lng);
      if (km > radiusKm) continue;
      if (!nearest || km < nearest.km) nearest = { segment, km };
    }
    const infraId = nearest?.segment.id ?? null;
    const kmToInfra = nearest ? Math.round(nearest.km * 10) / 10 : null;
    const label = vessel.shipName?.trim() || vessel.mmsi || vessel.id;
    const base = {
      vesselId: vessel.id,
      shipName: vessel.shipName ?? "",
      mmsi: vessel.mmsi,
      lat: vessel.lat,
      lng: vessel.lng,
      kmToInfra,
      infraId,
      speedOverGround: vessel.speedOverGround,
    };
    if (vessel.disguised || vessel.sanctionsMatch) {
      const why = vessel.sanctionsMatch
        ? `제재 명단 대조(${vessel.sanctionsMatch.list})`
        : vessel.disguisedKind === "dark-fleet"
          ? "AIS_Tracker 다크플리트 목록"
          : "AIS_Tracker 위장선박 목록";
      out.push({
        ...base,
        kind: vessel.sanctionsMatch ? "sanctioned" : vessel.disguisedKind === "dark-fleet" ? "dark" : "sanctioned",
        detailKo: `${label} · ${why}.`,
        detailEn: `${label} · ${vessel.sanctionsMatch ? `matched sanctions list (${vessel.sanctionsMatch.list})` : "AIS_Tracker dark-fleet / disguised list"}.`,
      });
    }
    if (nearest) {
      const sog = vessel.speedOverGround;
      if (sog != null && sog >= 0.3 && sog <= SHADOW_FLEET_SLOW_MAX_KN) {
        out.push({
          ...base,
          kind: "low-speed",
          detailKo: `${label} · ${nearest.segment.nameKo} ${kmToInfra}km 안, 속력 ${sog.toFixed(1)}kn. 앵커 끌림 등 저속 통항 징후.`,
          detailEn: `${label} · ${kmToInfra} km from ${nearest.segment.nameEn}, speed ${sog.toFixed(1)} kn. Low-speed transit signal (e.g. anchor drag).`,
        });
      }
      const cog = vessel.courseOverGround;
      const hdg = vessel.trueHeading;
      if (
        sog != null &&
        sog <= 6 &&
        cog != null &&
        hdg != null &&
        angularDiff(cog, hdg) >= SHADOW_FLEET_MISMATCH_DEG
      ) {
        const diff = Math.round(angularDiff(cog, hdg));
        out.push({
          ...base,
          kind: "heading-mismatch",
          detailKo: `${label} · ${nearest.segment.nameKo} ${kmToInfra}km 안, 침로와 선수 방향이 ${diff}° 어긋남.`,
          detailEn: `${label} · ${kmToInfra} km from ${nearest.segment.nameEn}, course and heading differ by ${diff}°.`,
        });
      }
    }
    const prev = opts.previous?.[vessel.mmsi] ?? opts.previous?.[vessel.id];
    if (
      prev &&
      prev.courseOverGround != null &&
      vessel.courseOverGround != null &&
      angularDiff(prev.courseOverGround, vessel.courseOverGround) >= SHADOW_FLEET_TURN_DEG
    ) {
      const turn = Math.round(angularDiff(prev.courseOverGround, vessel.courseOverGround));
      out.push({
        ...base,
        kind: "turn",
        detailKo: `${label} · 직전 항적 대비 침로 ${turn}° 변경${kmToInfra != null ? ` (${infraId} ${kmToInfra}km)` : ""}.`,
        detailEn: `${label} · course changed ${turn}° from the previous fix${kmToInfra != null ? ` (${infraId}, ${kmToInfra} km)` : ""}.`,
      });
    }
  }
  return out;
}

/* ── 노바야젬랴 천층 지진 ───────────────────────────────────── */

/** 노바야젬랴 열도 주변 상자 — 남섬 시험장(미추시하만) 포함 */
export const NOVAYA_ZEMLYA_BBOX: Bbox = [50, 70.5, 62, 77];
/** 천층으로 보는 깊이 상한(km). 브리프 기준 0~5km */
export const NOVAYA_ZEMLYA_SHALLOW_MAX_KM = 5;

export function isNovayaZemlyaShallowQuake(
  quake: Pick<UsgsQuakeRow, "lat" | "lng" | "depthKm">,
): boolean {
  if (!Number.isFinite(quake.lat) || !Number.isFinite(quake.lng)) return false;
  if (quake.depthKm == null || !Number.isFinite(quake.depthKm)) return false;
  if (quake.depthKm < 0 || quake.depthKm > NOVAYA_ZEMLYA_SHALLOW_MAX_KM) return false;
  return inBox(quake.lat, quake.lng, NOVAYA_ZEMLYA_BBOX);
}

export function novayaZemlyaShallowQuakes(
  quakes: readonly UsgsQuakeRow[] | null | undefined,
): UsgsQuakeRow[] {
  if (!quakes) return [];
  return quakes.filter((q) => isNovayaZemlyaShallowQuake(q));
}

/* ── 러시아 정유·군수 시설 위성 열점(FIRMS) ─────────────────── */

export const RUSSIA_THERMAL_RADIUS_KM = 30;
export const RUSSIA_THERMAL_MIN_FRP = 30;

export type RussiaThermalHit = {
  place: RussiaOsintPlace;
  fire: FirmsFire;
  km: number;
};

/**
 * FIRMS 열점이 러시아 정유·군수·전략 거점 반경 안에 들면 붙인다.
 * 정유소 플레어 같은 상시 열원이 있으므로 FRP 문턱(30MW)을 넘는 것만 본다.
 */
export function detectRussiaThermalHotspots(
  fires: readonly FirmsFire[] | null | undefined,
  places: readonly RussiaOsintPlace[] = RUSSIA_OSINT_PLACES,
): RussiaThermalHit[] {
  if (!fires || fires.length === 0) return [];
  const targets = places.filter(
    (p) => p.group === "defense-industry" || p.group === "nuclear-strategic" || p.group === "energy-trade",
  );
  const out: RussiaThermalHit[] = [];
  for (const fire of fires) {
    if (fire.frp != null && fire.frp < RUSSIA_THERMAL_MIN_FRP) continue;
    let best: RussiaThermalHit | null = null;
    for (const place of targets) {
      const km = russiaOsintHaversineKm(fire.lat, fire.lng, place.lat, place.lng);
      if (km > RUSSIA_THERMAL_RADIUS_KM) continue;
      if (!best || km < best.km) best = { place, fire, km };
    }
    if (best) out.push(best);
  }
  return out.sort((a, b) => (b.fire.frp ?? 0) - (a.fire.frp ?? 0));
}

/* ── 나토 동부·북극 정찰기 집결 ─────────────────────────────── */

export type ReconBox = { id: string; labelKo: string; labelEn: string; bbox: Bbox };

export const RUSSIA_RECON_BOXES: readonly ReconBox[] = [
  { id: "baltic", labelKo: "발트해", labelEn: "Baltic Sea", bbox: [15, 54, 31, 60.5] },
  { id: "high-north", labelKo: "노르웨이해·바렌츠", labelEn: "Norwegian / Barents Sea", bbox: [5, 66, 45, 78] },
  { id: "black-sea", labelKo: "흑해", labelEn: "Black Sea", bbox: [27, 41, 42, 47] },
];

export type ReconSnapshot = {
  box: ReconBox;
  count: number;
  labels: string[];
};

/** 지금 스냅샷의 정찰기 수 — 사건 시각이 아니라 현재 화면의 위치다 */
export function reconAircraftSnapshot(
  aircraft: readonly MilitaryAircraft[] | null | undefined,
  boxes: readonly ReconBox[] = RUSSIA_RECON_BOXES,
): ReconSnapshot[] {
  if (!aircraft || aircraft.length === 0) return [];
  const out: ReconSnapshot[] = [];
  for (const box of boxes) {
    const hits = aircraft.filter((a) => {
      if (!Number.isFinite(a.lat) || !Number.isFinite(a.lng)) return false;
      if (!inBox(a.lat, a.lng, box.bbox)) return false;
      if (a.onGround) return false;
      const role = a.role ?? militaryOpRole(a);
      return role === "recon";
    });
    if (hits.length > 0) {
      out.push({
        box,
        count: hits.length,
        labels: hits
          .map((a) => a.callsign?.trim() || a.type?.trim() || a.hex)
          .filter(Boolean)
          .slice(0, 5),
      });
    }
  }
  return out;
}

export const RUSSIA_RECON_CONCENTRATION = 3;

/* ── 하이브리드 사보타주 맥락 ───────────────────────────────── */

export type HybridSabotageCategory =
  | "undersea-cable"
  | "pipeline"
  | "rail-logistics"
  | "defense-industry"
  | "gps-ew"
  | "power-grid"
  | "airspace-drone"
  | "sabotage-general";

export const HYBRID_SABOTAGE_LABEL: Record<HybridSabotageCategory, { ko: string; en: string }> = {
  "undersea-cable": { ko: "해저 케이블", en: "Undersea cable" },
  pipeline: { ko: "가스·송유관", en: "Pipeline" },
  "rail-logistics": { ko: "철도·물류", en: "Rail / logistics" },
  "defense-industry": { ko: "방산 공장", en: "Defense plant" },
  "gps-ew": { ko: "GPS·전자전", en: "GPS / EW" },
  "power-grid": { ko: "전력망", en: "Power grid" },
  "airspace-drone": { ko: "영공·드론", en: "Airspace / drone" },
  "sabotage-general": { ko: "사보타주·하이브리드", en: "Sabotage / hybrid" },
};

const HYBRID_PATTERNS: Array<[HybridSabotageCategory, RegExp]> = [
  [
    "undersea-cable",
    /\b(undersea|subsea|submarine|fiber[- ]optic|fibre[- ]optic|telecom(?:munications)?)\s+cable\b|해저\s*케이블|해저케이블|케이블\s*(파손|절단|단절|손상)/i,
  ],
  [
    "pipeline",
    /\b(nord stream|balticconnector|gas pipeline|oil pipeline|subsea pipeline)\b|가스관|송유관|파이프라인/i,
  ],
  [
    "rail-logistics",
    /\b(railway|rail|freight train|train|logistics hub|depot)\b[^.!?]{0,40}\b(sabotage|arson|fire|derail|attack|explos|damage)\b|철도[^.!?]{0,20}(방화|사보타주|탈선|공격)|열차[^.!?]{0,20}(방화|사보타주)/i,
  ],
  [
    "defense-industry",
    /\b(defen[cs]e (?:plant|factory|industry|firm|manufacturer)|arms factory|drone (?:factory|plant|maker|manufacturer)|munitions (?:plant|factory)|aviation plant)\b[^.!?]{0,40}\b(fire|arson|sabotage|attack|explos|damage)\b|\b(arson|fire|sabotage|attack|explos\w*|damage)\b[^.!?]{0,40}\b(defen[cs]e (?:plant|factory|industry|firm|manufacturer)|arms factory|drone (?:factory|plant|maker|manufacturer)|munitions (?:plant|factory)|aviation plant)\b|방산[^.!?]{0,20}(공장|업체|방화)|군수공장[^.!?]{0,20}(방화|타격|공격)/i,
  ],
  [
    "gps-ew",
    /\b(gps|gnss)\s*(jamming|spoofing|interference|spoof|counterfeit)|gps\s*(재밍|교란|스푸핑)|전자전\s*(공격|교란)/i,
  ],
  [
    "power-grid",
    /\b(power grid|grid|substation|electricity|transmission)\b[^.!?]{0,40}\b(sabotage|attack|outage|fire|damage|blackout)\b|전력망[^.!?]{0,20}(공격|사보타주|정전)|변전소/i,
  ],
  [
    "airspace-drone",
    /\b(drone|uav|aircraft|airspace)\b[^.!?]{0,40}\b(incursion|violation|intrusion|entered|shot down|intercepted)\b|영공[^.!?]{0,20}침범|드론[^.!?]{0,20}(침입|침범|추락)/i,
  ],
  [
    "sabotage-general",
    /\bsabotage\b|\bhybrid (?:war|warfare|threat|attack|operation|activity)\b|\bgrey[- ]zone\b|\bgray[- ]zone\b|사보타주|하이브리드\s*(전쟁|위협|공격)/i,
  ],
];

export type HybridSabotageSignal = {
  matched: boolean;
  categories: HybridSabotageCategory[];
};

export function detectHybridSabotage(text: string): HybridSabotageSignal {
  const src = text ?? "";
  const categories: HybridSabotageCategory[] = [];
  for (const [cat, re] of HYBRID_PATTERNS) {
    if (re.test(src)) categories.push(cat);
  }
  return { matched: categories.length > 0, categories };
}

/* ── 사이버전(GRU·SVR) ──────────────────────────────────────── */

const CYBER_TERM_RE =
  /\b(cyber|malware|ransomware|wiper|botnet|zero[- ]day|exploit|hack|hacked|hacking|intrusion|vulnerability|CVE-\d{4}-\d{3,5}|exploit chain|credential|APT\d{1,2}|advisory|backdoor|espionage)\b|사이버|악성코드|랜섬웨어|해킹|취약점/i;

const CYBER_TARGET_PATTERNS: Array<[RussiaCyberTarget, RegExp]> = [
  ["energy", /\b(power grid|electricity|energy|scada|ics|grid|substation|utility)\b|전력|에너지/i],
  ["telecom", /\b(telecom|telecommunications|router|network edge|isp|mobile network)\b|통신/i],
  ["government", /\b(government|ministry|public sector|municipal|state agency)\b|정부|공공기관/i],
  ["defense", /\b(defen[cs]e|military|arms|weapons|defense industrial base|drone production)\b|국방|방산|군수/i],
  ["water", /\b(water|wastewater|water utility)\b|상수도|하수도/i],
  ["transport", /\b(transport|railway|rail|airport|port|maritime)\b|수송|철도|공항|항만/i],
];

export type RussiaCyberClassification = {
  actors: RussiaCyberActorId[];
  targets: RussiaCyberTarget[];
  cyberTerm: boolean;
  matched: boolean;
};

/** 텍스트에서 GRU·SVR 관련 행위자 별칭과 표적 분류를 읽는다. 귀속을 새로 하지는 않는다 */
export function classifyRussiaCyber(text: string): RussiaCyberClassification {
  const src = text ?? "";
  const cyberTerm = CYBER_TERM_RE.test(src);
  const actors: RussiaCyberActorId[] = [];
  for (const actor of RUSSIA_CYBER_ACTORS) {
    if (actor.aliases.some((alias) => hasWord(src, alias))) actors.push(actor.id);
  }
  const targets: RussiaCyberTarget[] = [];
  for (const [target, re] of CYBER_TARGET_PATTERNS) {
    if (re.test(src)) targets.push(target);
  }
  const named = actors.filter((id) => id !== "other-gru-svr");
  const matched =
    named.length > 0 ||
    (actors.includes("other-gru-svr") && cyberTerm && targets.length > 0) ||
    (cyberTerm && targets.length > 0 && /\b(russia|russian|kremlin|moscow)\b|러시아|크렘린/i.test(src));
  return { actors, targets, cyberTerm, matched };
}

export function cyberTargetLabel(target: RussiaCyberTarget, lang: RussiaLang): string {
  return RUSSIA_CYBER_TARGET_LABEL[target][lang];
}

/* ── 아프리카 군단·시리아 병참선 ───────────────────────────── */

const AFRICA_SYRIA_COUNTRY_RE =
  /\b(mali|niger|burkina faso|central african republic|c\.?a\.?r\.?|libya|syria|tartus|khmeimim|hmeimim|latakia|mediterranean)\b|말리|니제르|부르키나파소|중앙아프리카|리비아|시리아|타르투스|흐메이밈|라타키아/i;

export type AfricaCorpsSignal = {
  matched: boolean;
  places: RussiaOsintPlace[];
  transport: boolean;
  resources: boolean;
  mercenary: boolean;
};

export function detectAfricaCorps(text: string): AfricaCorpsSignal {
  const src = text ?? "";
  const places = resolveRussiaOsintPlaces(src, 3).filter((p) => p.group === "africa-syria");
  const transport = /\b(il-76|il-78|il-62|an-124|transport (?:aircraft|plane|flight)|airlift|flight corridor|military transport)\b|수송기|일류신|c-17/i.test(src);
  const resources = /\b(gold|gold mine|mining|uranium|lithium|diamond|concession|mineral|resource|oil block)\b|금광|광산|우라늄|리튬|다이아몬드|자원\s*이권/i.test(src);
  const mercenary = /\b(africa corps|wagner|wagner group|mercenar(?:y|ies)|pmc|bear brigade|tuk)\b|아프리카 군단|바그너|용병/i.test(src);
  const country = AFRICA_SYRIA_COUNTRY_RE.test(src);
  const matched = places.length > 0 || (country && (transport || resources || mercenary));
  return { matched, places, transport, resources, mercenary };
}

/* ── 전시 경제 균열·우회 결제망 ─────────────────────────────── */

export type WartimeEconomySignal =
  | "cbr-rate"
  | "nwf"
  | "refinery-outage"
  | "circumvention-payments"
  | "shadow-insurance"
  | "price-cap";

export const WARTIME_ECONOMY_LABEL: Record<WartimeEconomySignal, { ko: string; en: string }> = {
  "cbr-rate": { ko: "중앙은행 기준금리", en: "CBR key rate" },
  nwf: { ko: "국부펀드(NWF)", en: "National Wealth Fund" },
  "refinery-outage": { ko: "정유소 타격·가동중단", en: "Refinery strike / outage" },
  "circumvention-payments": { ko: "우회 결제(인도·UAE·튀르키예)", en: "Circumvention payments (India/UAE/Türkiye)" },
  "shadow-insurance": { ko: "그림자 보험", en: "Shadow insurance" },
  "price-cap": { ko: "가격상한", en: "Price cap" },
};

const ECONOMY_PATTERNS: Array<[WartimeEconomySignal, RegExp]> = [
  ["cbr-rate", /\b(key rate|central bank rate|cbr rate|bank of russia)\b[^.!?]{0,40}\b(rate|raise|cut|hold|hike)\b|\bcbr\b|기준금리|러시아 중앙은행/i],
  ["nwf", /\b(national wealth fund|nwf|фонд национального благосостояния|фнб)\b|국부펀드|국민복지기금/i],
  [
    "refinery-outage",
    /\b(refinery|refining capacity|refineries)\b[^.!?]{0,40}\b(outage|offline|shut|shutdown|halt|damaged|strike|attack|idle)\b|정유소[^.!?]{0,20}(가동\s*중단|타격|중단|셧다운)|정유\s*가동/i,
  ],
  [
    "circumvention-payments",
    /\b(vostro|rupee[- ]rouble|rupee[- ]ruble|dirham|lira|re-?export|third[- ]country|circumvent\w*|payment channel|workaround)\b[^.!?]{0,60}\b(russia|russian|india|uae|emirates|turkey|t[üu]rkiye)\b|우회\s*결제|제3국\s*결제|루피|디르함/i,
  ],
  ["shadow-insurance", /\b(shadow insurance|opaque insurance|insurance certificate|ingosstrakh|sovcomflot|shadow fleet insurance)\b|그림자\s*보험|보험\s*증명서/i],
  ["price-cap", /\b(price cap|price ceiling|oil price cap)\b|가격\s*상한|유가\s*상한/i],
];

export function detectWartimeEconomySignals(text: string): WartimeEconomySignal[] {
  const src = text ?? "";
  const out: WartimeEconomySignal[] = [];
  for (const [signal, re] of ECONOMY_PATTERNS) {
    if (re.test(src)) out.push(signal);
  }
  return out;
}

/* ── 북극 군사화·원자력 쇄빙선(NSR) ─────────────────────────── */

export type NuclearIcebreaker = { nameKo: string; nameEn: string; project: string };

/** 공개 보도로 확인되는 러시아 원자력 쇄빙선 이름(건조·취항 목록 전체가 아님) */
export const RUSSIA_NUCLEAR_ICEBREAKERS: readonly NuclearIcebreaker[] = [
  { nameKo: "아르크티카", nameEn: "Arktika", project: "22220" },
  { nameKo: "시비르", nameEn: "Sibir", project: "22220" },
  { nameKo: "우랄", nameEn: "Ural", project: "22220" },
  { nameKo: "야쿠티야", nameEn: "Yakutiya", project: "22220" },
  { nameKo: "추코트카", nameEn: "Chukotka", project: "22220" },
  { nameKo: "로시야", nameEn: "Rossiya", project: "10510" },
];

export const NSR_WATCH_REGIONS: ReadonlyArray<{ id: string; labelKo: string; labelEn: string }> = [
  { id: "kara", labelKo: "카라해", labelEn: "Kara Sea" },
  { id: "laptev", labelKo: "랍테프해", labelEn: "Laptev Sea" },
  { id: "east-siberian", labelKo: "동시베리아해", labelEn: "East Siberian Sea" },
  { id: "chukchi", labelKo: "추코트카해", labelEn: "Chukchi Sea" },
  { id: "bering", labelKo: "베링해협", labelEn: "Bering Strait" },
];

export type ArcticSignal = {
  icebreaker: boolean;
  nsr: boolean;
  base: boolean;
  ships: NuclearIcebreaker[];
  places: RussiaOsintPlace[];
};

export function detectArcticSignals(text: string): ArcticSignal {
  const src = text ?? "";
  const ships = RUSSIA_NUCLEAR_ICEBREAKERS.filter((ship) => hasWord(src, ship.nameEn));
  const icebreaker =
    ships.length > 0 || /\b(icebreaker|icebreakers|rosatomflot|atomflot|project 22220|project 10510|лидер|leader-class)\b|쇄빙선|원자력\s*쇄빙/i.test(src);
  const nsr =
    /\b(northern sea route|northeast passage|nsr|северный морской путь)\b|북극항로|북방항로/i.test(src);
  const places = resolveRussiaOsintPlaces(src, 3).filter((p) => p.group === "arctic-nsr");
  const base = places.length > 0 || /\b(nagurskoye|alexandra land|kotelny|temp air base|tiksi|arctic trident|нагурское|котельный|тикси)\b|나구르스코예|알렉산드라랜드|코텔니|틱시/i.test(src);
  return { icebreaker, nsr, base, ships, places };
}

/* ── 우주 ASAT·코스모스 위성 ───────────────────────────────── */

export type KosmosSatellite = { number: number; label: string };

const KOSMOS_RE = /\b(?:kosmos|cosmos)[- ]?(\d{3,4})\b/gi;

export function parseKosmosName(name: string | null | undefined): KosmosSatellite | null {
  if (!name) return null;
  KOSMOS_RE.lastIndex = 0;
  const m = KOSMOS_RE.exec(name);
  if (!m) return null;
  const number = Number(m[1]);
  if (!Number.isFinite(number)) return null;
  return { number, label: `Kosmos-${number}` };
}

export function extractKosmosSatellites(text: string): KosmosSatellite[] {
  const src = text ?? "";
  KOSMOS_RE.lastIndex = 0;
  const out: KosmosSatellite[] = [];
  const seen = new Set<number>();
  let m: RegExpExecArray | null;
  while ((m = KOSMOS_RE.exec(src)) !== null) {
    const number = Number(m[1]);
    if (!Number.isFinite(number) || seen.has(number)) continue;
    seen.add(number);
    out.push({ number, label: `Kosmos-${number}` });
  }
  return out;
}

const ASAT_RE =
  /\bASAT\b|anti[- ]satellite|anti[- ]sat\b|direct[- ]ascent|co[- ]?orbital|inspection satellite|rendezvous|close[- ]approach|conjunction|debris cloud|debris field|kinetic (?:kill|intercept)|satellite interceptor\b|요격\s*위성|위성\s*(파괴|요격)|근접\s*(운용|조작|접근)/i;

export type AsatSignal = {
  asat: boolean;
  kosmos: boolean;
  satellites: KosmosSatellite[];
  phrases: string[];
};

export function detectAsatSignals(text: string): AsatSignal {
  const src = text ?? "";
  const satellites = extractKosmosSatellites(src);
  const asat = ASAT_RE.test(src);
  const satelliteContext = /\b(satellite|orbit|orbital|spacecraft|위성|궤도)\b/i.test(src);
  const kosmos = satellites.length > 0 && (asat || satelliteContext);
  const phrases: string[] = [];
  if (asat) phrases.push("ASAT / close approach");
  for (const s of satellites) phrases.push(s.label);
  return { asat, kosmos, satellites, phrases };
}

/* ── 블록 조립 ──────────────────────────────────────────────── */

export type RussiaOsintAxisId =
  | "site"
  | "hybrid"
  | "shadow"
  | "gps"
  | "quake"
  | "firms"
  | "recon"
  | "cyber"
  | "africa"
  | "economy"
  | "arctic"
  | "asat";

export const RUSSIA_OSINT_AXIS_LABEL: Record<RussiaOsintAxisId, { ko: string; en: string }> = {
  site: { ko: "전략 거점", en: "Strategic site" },
  hybrid: { ko: "하이브리드 사보타주", en: "Hybrid sabotage" },
  shadow: { ko: "그림자 유조선단 AIS", en: "Shadow-fleet AIS" },
  gps: { ko: "GPS 스푸핑 권역", en: "GPS spoofing zone" },
  quake: { ko: "노바야젬랴 천층 진동", en: "Novaya Zemlya shallow quake" },
  firms: { ko: "위성 열점", en: "Satellite heat" },
  recon: { ko: "나토 정찰기(현재)", en: "NATO recon aircraft (now)" },
  cyber: { ko: "사이버(GRU·SVR)", en: "Cyber (GRU / SVR)" },
  africa: { ko: "아프리카 군단·시리아", en: "Africa Corps / Syria" },
  economy: { ko: "전시 경제·우회 결제", en: "War economy / circumvention" },
  arctic: { ko: "북극·NSR 쇄빙", en: "Arctic / NSR icebreakers" },
  asat: { ko: "코스모스·ASAT", en: "Kosmos / ASAT" },
};

export type RussiaOsintAxisState = "hit" | "clear" | "unknown";

export type RussiaOsintAxis = {
  id: RussiaOsintAxisId;
  state: RussiaOsintAxisState;
  label: { ko: string; en: string };
  detail: { ko: string; en: string };
  raw: string | null;
  href: string | null;
};

export type RussiaOsintBlock = {
  id: "russia";
  label: { ko: string; en: string };
  headline: { ko: string; en: string };
  detail: { ko: string; en: string };
  tone: "alert" | "steady" | "muted";
  axes: RussiaOsintAxis[];
  places: RussiaOsintPlace[];
  confirmed: number;
};

function mkAxis(
  id: RussiaOsintAxisId,
  state: RussiaOsintAxisState,
  detail: { ko: string; en: string },
  extra: { raw?: string | null; href?: string | null } = {},
): RussiaOsintAxis {
  return { id, state, label: RUSSIA_OSINT_AXIS_LABEL[id], detail, raw: extra.raw ?? null, href: extra.href ?? null };
}

function kmText(km: number, lang: RussiaLang): string {
  const rounded = km < 10 ? Math.round(km * 10) / 10 : Math.round(km);
  return lang === "en" ? `${rounded} km` : `${rounded}km`;
}

function utcShort(at: number | null | undefined): string {
  if (at == null || !Number.isFinite(at)) return "";
  return `${new Date(at).toISOString().slice(5, 16).replace("T", " ")} UTC`;
}

export type RussiaOsintBlockArgs = {
  text: string;
  lat: number | null;
  lng: number | null;
  lang: RussiaLang;
  /** 사건 반경 FIRMS 열점 묶음 (buildDossierSignals 결과) */
  heat?: HeatSignal | null;
  /** FIRMS 자료를 받았는지 — 0건과 미확인을 가른다 */
  firesLoaded?: boolean;
  gpsJam?: { date: string | null; cells: readonly GpsJamCell[] } | null;
  aircraft?: readonly MilitaryAircraft[] | null;
  quakes?: readonly UsgsQuakeRow[] | null;
  ais?: readonly AisVessel[] | null;
};

/**
 * 러시아 특화 교차감시 블록 하나. 러시아 권역·주제가 아니면 null.
 * 확인된 축이 없어도 거점만 걸리면 블록을 만들고 "확인된 신호 없음"으로 적는다.
 */
export function buildRussiaOsintBlock(args: RussiaOsintBlockArgs): RussiaOsintBlock | null {
  const text = args.text ?? "";
  const lang = args.lang;
  const { lat, lng } = args;

  if (!needsRussiaContext({ text, lat, lng })) return null;

  const places: RussiaOsintPlace[] = [];
  for (const p of resolveRussiaOsintPlaces(text, 3)) places.push(p);
  if (lat != null && lng != null && Number.isFinite(lat) && Number.isFinite(lng)) {
    const near = nearestRussiaOsintPlace(lat, lng, 200);
    if (near && !places.some((p) => p.id === near.place.id) && places.length < 3) places.push(near.place);
  }

  const axes: RussiaOsintAxis[] = [];

  /* 1) 전략 거점 */
  if (places.length > 0) {
    const primary = places[0];
    const namesKo = places.map((p) => `${p.nameKo}(${p.kindKo})`).join(" · ");
    const namesEn = places.map((p) => `${p.nameEn} (${p.kindEn})`).join(" · ");
    const groupCtx = RUSSIA_OSINT_CONTEXT[primary.group];
    axes.push(
      mkAxis(
        "site",
        "hit",
        {
          ko: `${namesKo}. ${groupCtx.ko} — 직접 인과는 미확인입니다.`,
          en: `${namesEn}. ${groupCtx.en} — a direct link is unconfirmed.`,
        },
        {
          raw: places.map((p) => `${p.id} ${p.lat.toFixed(3)}, ${p.lng.toFixed(3)} ±${p.precisionKm}km`).join(" · "),
          href: primary.sourceUrl,
        },
      ),
    );
  }

  /* 2) 하이브리드 사보타주 맥락 */
  const hybrid = detectHybridSabotage(text);
  if (hybrid.matched) {
    const cats = hybrid.categories.map((c) => HYBRID_SABOTAGE_LABEL[c][lang]).join(" · ");
    axes.push(
      mkAxis(
        "hybrid",
        "hit",
        {
          ko: `하이브리드 사보타주 맥락(${cats})이 잡힙니다. 러시아 배후 의심 사안으로 거론될 수 있으나 직접 배후는 미확인 · 추가 검증 필요.`,
          en: `Hybrid sabotage context detected (${cats}). Russian involvement may be suspected, but direct involvement is unconfirmed and needs further verification.`,
        },
        { raw: hybrid.categories.join(", "), href: BALTIC_INFRA_SEGMENTS[0]?.sourceUrl ?? null },
      ),
    );
  }

  /* 3) 그림자 유조선단 AIS */
  const isMarineJanus =
    places.some((p) => p.group === "energy-trade" || p.id === "ru-kaliningrad") ||
    (lat != null && lng != null && RUSSIA_HYBRID_CONTEXT_BOXES.some((row) => inBox(lat, lng, row.box)));
  const shadowRelevant =
    /\b(shadow fleet|tanker|ais|dark fleet|vessel|ship|anchor)\b|그림자|유조선|선박|다크플리트|앵커/i.test(text) ||
    isMarineJanus;
  if (args.ais !== undefined) {
    if (args.ais === null) {
      if (shadowRelevant) {
        axes.push(
          mkAxis("shadow", "unknown", {
            ko: "AIS 선박 자료를 받지 못했습니다.",
            en: "AIS vessel data did not load.",
          }),
        );
      }
    } else {
      const anomalies = detectShadowFleetAnomalies(args.ais).filter((a) => {
        if (lat == null || lng == null) return true;
        return russiaOsintHaversineKm(lat, lng, a.lat, a.lng) <= 400;
      });
      if (anomalies.length > 0) {
        const first = anomalies[0];
        const kinds = Array.from(new Set(anomalies.map((a) => SHADOW_FLEET_ANOMALY_LABEL[a.kind][lang]))).join(" · ");
        axes.push(
          mkAxis(
            "shadow",
            "hit",
            {
              ko: `그림자 유조선단 AIS 이상 ${anomalies.length}건(${kinds}). ${first.detailKo}`,
              en: `${anomalies.length} shadow-fleet AIS anomal${anomalies.length === 1 ? "y" : "ies"} (${kinds}). ${first.detailEn}`,
            },
            {
              raw: anomalies
                .slice(0, 4)
                .map((a) => `${a.shipName || a.mmsi || a.vesselId} ${a.kind}${a.infraId ? ` @${a.infraId} ${a.kmToInfra}km` : ""}`)
                .join(" · "),
              href: BALTIC_INFRA_SEGMENTS.find((s) => s.id === first.infraId)?.sourceUrl ?? null,
            },
          ),
        );
      } else if (shadowRelevant) {
        axes.push(
          mkAxis("shadow", "clear", {
            ko: `반경 안 AIS 선박 ${args.ais.length}척에서 저속·침로 불일치·다크 표식이 잡히지 않았습니다.`,
            en: `No low-speed, heading-mismatch or dark marker among ${args.ais.length} AIS vessels in range.`,
          }),
        );
      }
    }
  }

  /* 4) GPS 스푸핑 권역 */
  const zoneAtEvent =
    lat != null && lng != null && Number.isFinite(lat) && Number.isFinite(lng) ? gpsZoneAt(lat, lng) : null;
  const gpsRelevant =
    zoneAtEvent != null || /\b(gps|gnss|jamming|spoofing|electronic warfare|ew)\b|교란|스푸핑|전자전/i.test(text);
  if (gpsRelevant) {
    if (args.gpsJam) {
      const hits = gpsSpoofingZoneHits(args.gpsJam.cells);
      if (hits.length > 0) {
        const h = hits[0];
        const pct = Math.round(h.worstRatio * 100);
        axes.push(
          mkAxis(
            "gps",
            "hit",
            {
              ko: `${h.zone.labelKo} 권역 GPS 이상 셀 ${h.count}개(최대 ${pct}%, ${args.gpsJam.date ?? "날짜 미상"} 자료). 발원은 ${h.zone.originKo}로 지목되지만 직접 인과는 미확인입니다.`,
              en: `${h.count} GPS anomaly cell${h.count === 1 ? "" : "s"} in the ${h.zone.labelEn} zone (worst ${pct}%, ${args.gpsJam.date ?? "date unknown"} data). ${h.zone.originEn} is cited as an origin, but a direct link is unconfirmed.`,
            },
            {
              raw: hits.map((x) => `${x.zone.id}:${x.count}/${Math.round(x.worstRatio * 100)}%`).join(" · "),
              href: "https://gpsjam.org/",
            },
          ),
        );
      } else {
        axes.push(
          mkAxis("gps", "clear", {
            ko: "GPSJam 격자에서 러시아 발원 권역(칼리닌그라드·핀란드만·흑해 북서·콜라) 이상 셀이 없습니다.",
            en: "No anomalous GPSJam cell in the Russian-origin zones (Kaliningrad, Gulf of Finland, NW Black Sea, Kola).",
          }),
        );
      }
    } else {
      axes.push(
        mkAxis("gps", "unknown", {
          ko: "GPS 교란 자료를 받지 못했습니다.",
          en: "GPS interference data did not load.",
        }),
      );
    }
  }

  /* 5) 노바야젬랴 천층 진동 */
  const quakeRelevant =
    /\b(earthquake|quake|seismic|novaya zemlya|nuclear test)\b|지진|노바야|핵실험/i.test(text) ||
    places.some((p) => p.id === "ru-novaya-zemlya");
  if (quakeRelevant) {
    if (args.quakes) {
      const shallow = novayaZemlyaShallowQuakes(args.quakes);
      if (shallow.length > 0) {
        const q = shallow[0];
        axes.push(
          mkAxis(
            "quake",
            "hit",
            {
              ko: `노바야젬랴 권역 천층 지진 ${shallow.length}건(최근: M${q.mag ?? "?"}, 깊이 ${q.depthKm}km, ${q.place || "위치 미상"}). 자연 지진인지 다른 원인인지는 미확인입니다.`,
              en: `${shallow.length} shallow quake${shallow.length === 1 ? "" : "s"} near Novaya Zemlya (latest: M${q.mag ?? "?"}, depth ${q.depthKm} km, ${q.place || "location unknown"}). Whether natural or otherwise is unconfirmed.`,
            },
            { raw: `${q.id} · ${utcShort(q.at)}`, href: q.url },
          ),
        );
      } else {
        axes.push(
          mkAxis("quake", "clear", {
            ko: "USGS 최근 지진에서 노바야젬랴 권역 깊이 0~5km 천층 지진이 없습니다.",
            en: "No 0–5 km shallow quake near Novaya Zemlya in the recent USGS list.",
          }),
        );
      }
    } else {
      axes.push(
        mkAxis("quake", "unknown", {
          ko: "USGS 지진 자료를 받지 못했습니다.",
          en: "USGS quake data did not load.",
        }),
      );
    }
  }

  /* 6) 위성 열점(FIRMS) */
  const heatRelevant =
    args.firesLoaded ||
    args.heat != null ||
    /\b(fire|blast|explosion|strike|drone|refinery|depot|explosion)\b|화재|폭발|타격|정유|드론/i.test(text) ||
    places.some((p) => p.group === "defense-industry" || p.group === "energy-trade");
  if (heatRelevant) {
    if (args.heat) {
      const bitsKo = [`열점 ${args.heat.count}건`, `가장 가까운 ${kmText(args.heat.nearestKm, "ko")}`];
      const bitsEn = [`${args.heat.count} heat detection${args.heat.count === 1 ? "" : "s"}`, `nearest ${kmText(args.heat.nearestKm, "en")}`];
      if (args.heat.maxFrp != null) {
        bitsKo.push(`최대 FRP ${Math.round(args.heat.maxFrp)}MW`);
        bitsEn.push(`max FRP ${Math.round(args.heat.maxFrp)} MW`);
      }
      axes.push(
        mkAxis(
          "firms",
          "hit",
          {
            ko: `${bitsKo.join(" · ")}. 러시아 정유·군수 시설 타격 가능성은 있으나 직접 인과는 미확인입니다.`,
            en: `${bitsEn.join(" · ")}. A strike on a Russian refinery or defense site is possible, but a direct link is unconfirmed.`,
          },
          {
            raw: args.heat.nearestAt != null ? `nearest ${utcShort(args.heat.nearestAt)}` : null,
            href: "https://firms.modaps.eosdis.nasa.gov/",
          },
        ),
      );
    } else if (args.firesLoaded) {
      axes.push(
        mkAxis("firms", "clear", {
          ko: "사건 반경·시각 창 안에 위성 열점이 없습니다.",
          en: "No satellite heat detection in the event radius and time window.",
        }),
      );
    } else {
      axes.push(
        mkAxis("firms", "unknown", {
          ko: "위성 열점 자료를 받지 못했습니다.",
          en: "Satellite heat data did not load.",
        }),
      );
    }
  }

  /* 7) 나토 동부·북극 정찰기 집결(현재 스냅샷) */
  const reconRelevant =
    (lat != null && lng != null && RUSSIA_RECON_BOXES.some((b) => inBox(lat, lng, b.bbox))) ||
    /\b(nato|recon|isr|rc-135|rq-4|u-2|p-8|awacs|sentinel|global hawk)\b|정찰|나토/i.test(text) ||
    places.some((p) => p.group === "nuclear-strategic" || p.group === "pacific-far-east");
  if (reconRelevant) {
    if (args.aircraft) {
      const snaps = reconAircraftSnapshot(args.aircraft);
      if (snaps.length > 0) {
        const top = snaps.sort((a, b) => b.count - a.count)[0];
        const labels = top.labels.join(" · ");
        axes.push(
          mkAxis(
            "recon",
            top.count >= RUSSIA_RECON_CONCENTRATION ? "hit" : "clear",
            {
              ko: `${top.box.labelKo}에서 정찰기 ${top.count}대가 지금 잡혀 있습니다(${labels}). 사건 시각이 아니라 현재 화면의 위치 스냅샷입니다.`,
              en: `${top.count} recon aircraft tracked over the ${top.box.labelEn} now (${labels}). This is the current snapshot, not the event time.`,
            },
            { raw: `${top.box.id}: ${top.count}`, href: null },
          ),
        );
      } else {
        axes.push(
          mkAxis("recon", "clear", {
            ko: "지금 화면에서 나토 동부·북극 권역에 정찰기가 잡히지 않았습니다.",
            en: "No recon aircraft tracked over the NATO eastern flank or Arctic boxes in the current snapshot.",
          }),
        );
      }
    } else {
      axes.push(
        mkAxis("recon", "unknown", {
          ko: "항공기 위치 자료를 받지 못했습니다.",
          en: "Aircraft position data did not load.",
        }),
      );
    }
  }

  /* 8) 사이버전(GRU·SVR) */
  const cyber = classifyRussiaCyber(text);
  if (cyber.matched || (cyber.cyberTerm && cyber.targets.length > 0)) {
    const actorNames = cyber.actors
      .map((id) => RUSSIA_CYBER_ACTORS.find((a) => a.id === id))
      .filter(Boolean)
      .map((a) => (lang === "en" ? a!.nameEn : a!.nameKo));
    const targetNames = cyber.targets.map((t) => cyberTargetLabel(t, lang));
    axes.push(
      mkAxis(
        "cyber",
        "hit",
        {
          ko: `${actorNames.length ? actorNames.join(" · ") : "러시아 정보기관 연계 의심"}${targetNames.length ? ` / 표적: ${targetNames.join(" · ")}` : ""}. 공개 권고·보도에 적힌 귀속이며 직접 인과는 원문 확인이 필요합니다.`,
          en: `${actorNames.length ? actorNames.join(" · ") : "Suspected Russian intelligence link"}${targetNames.length ? ` / targets: ${targetNames.join(" · ")}` : ""}. Attribution as stated in public advisories or reporting; confirm the primary source.`,
        },
        {
          raw: [...cyber.actors, ...cyber.targets].join(", ") || null,
          href: "https://www.cisa.gov/cybersecurity-advisories/all.xml",
        },
      ),
    );
  }

  /* 9) 아프리카 군단·시리아 병참선 */
  const africa = detectAfricaCorps(text);
  if (africa.matched) {
    const bits: string[] = [];
    if (africa.places.length) bits.push(africa.places.map((p) => (lang === "en" ? p.nameEn : p.nameKo)).join(" · "));
    if (africa.mercenary) bits.push(lang === "en" ? "Africa Corps / Wagner" : "아프리카 군단·바그너");
    if (africa.transport) bits.push(lang === "en" ? "transport aircraft (Il-76 etc.)" : "수송기(Il-76 등)");
    if (africa.resources) bits.push(lang === "en" ? "resource concessions" : "자원 이권");
    if (bits.length === 0) bits.push(lang === "en" ? "Mali/Niger/Burkina Faso/CAR/Libya/Syria" : "말리·니제르·부르키나파소·중앙아공·리비아·시리아");
    axes.push(
      mkAxis(
        "africa",
        "hit",
        {
          ko: `${bits.join(" · ")}. 아프리카 군단(구 바그너)·시리아 병참선 맥락이며, 개별 수송·이권의 직접 인과는 미확인입니다.`,
          en: `${bits.join(" · ")}. Africa Corps (ex-Wagner) / Syria logistics context; the specific link to any flight or concession is unconfirmed.`,
        },
        {
          raw: africa.places.map((p) => p.id).join(", ") || null,
          href: africa.places[0]?.sourceUrl ?? null,
        },
      ),
    );
  }

  /* 10) 전시 경제·우회 결제 */
  const econ = detectWartimeEconomySignals(text);
  if (econ.length > 0) {
    const labels = econ.map((e) => WARTIME_ECONOMY_LABEL[e][lang]).join(" · ");
    axes.push(
      mkAxis(
        "economy",
        "hit",
        {
          ko: `전시 경제·우회 결제 신호(${labels}). 금리·국부펀드·가동중단율·결제 수치는 CBR·OFAC·EU·기사 원문으로만 확인하며 여기서 수치를 만들지 않습니다.`,
          en: `War-economy / circumvention signal (${labels}). Rates, NWF figures, outage rates and payment volumes are confirmed only from CBR, OFAC, EU or article sources and are not generated here.`,
        },
        {
          raw: econ.join(", "),
          href: "https://www.cbr.ru/eng/hd_base/KeyRate/",
        },
      ),
    );
  }

  /* 11) 북극·NSR 원자력 쇄빙선 */
  const arctic = detectArcticSignals(text);
  if (arctic.icebreaker || arctic.nsr || arctic.base) {
    const bits: string[] = [];
    if (arctic.nsr) bits.push(lang === "en" ? "Northern Sea Route" : "북극항로(NSR)");
    if (arctic.icebreaker) bits.push(lang === "en" ? "nuclear icebreakers" : "원자력 쇄빙선");
    if (arctic.base) bits.push(lang === "en" ? "Arctic forward bases" : "북극 전진기지");
    if (arctic.ships.length) bits.push(arctic.ships.map((s) => (lang === "en" ? s.nameEn : s.nameKo)).join(" · "));
    if (arctic.places.length) bits.push(arctic.places.map((p) => (lang === "en" ? p.nameEn : p.nameKo)).join(" · "));
    axes.push(
      mkAxis(
        "arctic",
        "hit",
        {
          ko: `${bits.join(" · ")}. 북극 군사화·북극항로 전개 맥락이며, 특정 선박·기지의 직접 관련은 미확인입니다.`,
          en: `${bits.join(" · ")}. Arctic militarisation / Northern Sea Route deployment context; any specific vessel or base link is unconfirmed.`,
        },
        {
          raw: arctic.places.map((p) => `${p.id} ${p.lat.toFixed(2)}, ${p.lng.toFixed(2)}`).join(" · ") || null,
          href: arctic.places[0]?.sourceUrl ?? "https://www.rosatom.ru/en/",
        },
      ),
    );
  }

  /* 12) 코스모스 위성·ASAT */
  const asat = detectAsatSignals(text);
  if (asat.asat || asat.kosmos) {
    const bits: string[] = [];
    if (asat.satellites.length) bits.push(asat.satellites.map((s) => s.label).join(" · "));
    if (asat.asat) bits.push(lang === "en" ? "ASAT / close-approach keyword" : "ASAT·근접 접근 키워드");
    axes.push(
      mkAxis(
        "asat",
        "hit",
        {
          ko: `${bits.join(" · ")}. 코스모스 위성 근접·검사·ASAT 보도 맥락이며, 요격·폭발 주장은 원문 확인 전까지 미확인입니다.`,
          en: `${bits.join(" · ")}. Kosmos satellite close-approach, inspection or ASAT reporting context; intercept or explosion claims stay unconfirmed until sourced.`,
        },
        {
          raw: asat.phrases.join(" · ") || null,
          href: "https://celestrak.org/",
        },
      ),
    );
  }

  const confirmed = axes.filter((a) => a.state === "hit").length;
  if (confirmed === 0 && places.length === 0 && axes.length === 0) return null;

  const siteText =
    places.length > 0
      ? places
          .slice(0, 2)
          .map((p) => (lang === "en" ? p.nameEn : p.nameKo))
          .join(" · ")
      : "";
  const headline =
    confirmed > 0
      ? {
          ko: `러시아 특화 신호 ${confirmed}축 확인${siteText ? ` · ${siteText}` : ""}`,
          en: `Russia signals: ${confirmed} axe${confirmed === 1 ? "" : "s"} seen${siteText ? ` · ${siteText}` : ""}`,
        }
      : {
          ko: `러시아 권역: 확인된 신호 없음${siteText ? ` · ${siteText}` : ""}`,
          en: `Russia area: no signal seen${siteText ? ` · ${siteText}` : ""}`,
        };

  const tone: RussiaOsintBlock["tone"] = confirmed >= 2 ? "alert" : confirmed === 1 ? "steady" : "muted";

  return {
    id: "russia",
    label: { ko: "러시아\n심층 OSINT", en: "Russia\ndeep OSINT" },
    headline,
    detail: RUSSIA_OSINT_DISCLAIMER,
    tone,
    axes,
    places,
    confirmed,
  };
}
