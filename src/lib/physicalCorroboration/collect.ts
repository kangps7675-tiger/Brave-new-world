/**
 * 물리 센서 수집 — 서버 전용.
 *
 * 사건 하나를 열 때 여섯 센서를 한 번씩 읽는다. 모두 실제 응답에서만 만든다.
 *  - NASA FIRMS 열점: D1 크론 스냅샷 → 인제스트 워커 → (키가 있으면) NASA 직접 조회
 *  - 미국 FAA 공역 통제: TFR 목록 + NAS 상태. 미국 범위 밖이면 부르지 않는다
 *  - 군용기 ADS-B: D1 스냅샷 → 라이브(adsbx/adsb.lol)
 *  - 긴급 스쿼크: adsb.lol 7500·7600·7700
 *  - 위장 선박: 공개 OSINT 시드(AIS_Tracker) — 시각 없는 좌표
 *  - USGS 지진: FDSN 반경 조회
 *
 * 하나가 죽어도 나머지는 살린다. 실패는 `unavailable`로 남기고 빈 배열로 성공을 꾸미지 않는다.
 */

import { DISGUISED_VESSELS, type DisguisedVessel } from "@/data/disguisedVessels";
import type { FirmsFire } from "@/data/geoTypes";
import {
  extractAircraftList,
  normalizeAdsbAircraft,
  readAdsbJsonBody,
  type AdsbRawAircraft,
} from "@/lib/adsbClient";
import { fetchAdsbMilitary } from "@/lib/adsbWarmFetch";
import { readAdsbFromD1 } from "@/lib/d1MaritimeAir";
import { d1HasFirmsRows, readFirmsFromD1, readFirmsFromIngestWorker } from "@/lib/d1LiveSnapshots";
import { inFaaScope, type UsgsQuakeRow } from "@/lib/dossierCrossVerify";
import { buildFirmsAreaUrl, getFirmsMapKey, isFirmsLiveEnabled, parseFirmsCsv } from "@/lib/firmsParse";
import type { MilitaryAircraft } from "@/data/geoTypes";
import {
  FAA_NAS_STATUS_URL,
  FAA_TFR_LIST_URL,
  FAA_TFR_WFS_URL,
  dropExpiredAlerts,
  indexTfrGeometry,
  normalizeTfrAlerts,
  parseNasStatusXml,
  type AirspaceAlert,
  type TfrGeometryEntry,
} from "@/lib/notam";
import { bboxAround } from "@/lib/satelliteSnapshot";
import { normalizeQuakes } from "@/lib/usgsQuakes";
import { PHYSICAL_RADIUS_KM, PHYSICAL_WINDOW_HOURS } from "./match";
import type { LocalizedText, PhysicalFeeds, SensorFeed } from "./types";

const FETCH_TIMEOUT_MS = 8_000;
const USER_AGENT = "StraitDesk/1.0 (+https://conflict-view.vercel.app; physical corroboration)";
const HOUR_MS = 3_600_000;

function unavailable<T>(note: LocalizedText): SensorFeed<T> {
  return { status: "unavailable", items: [], fetchedAt: null, note };
}

function ok<T>(items: T[], fetchedAt: string | null = new Date().toISOString()): SensorFeed<T> {
  return { status: "ok", items, fetchedAt };
}

async function fetchJson(url: string, accept = "application/json"): Promise<unknown> {
  const res = await fetch(url, {
    headers: { Accept: accept, "User-Agent": USER_AGENT },
    cache: "no-store",
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function fetchText(url: string, accept: string): Promise<string> {
  const res = await fetch(url, {
    headers: { Accept: accept, "User-Agent": USER_AGENT },
    cache: "no-store",
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

/* ── FIRMS ─────────────────────────────────────────────────── */

async function collectFirms(lat: number, lng: number): Promise<SensorFeed<FirmsFire>> {
  const [west, south, east, north] = bboxAround(lat, lng, PHYSICAL_RADIUS_KM.firms);
  const box = { west, south, east, north, max: 400 };
  const fetchedAt = new Date().toISOString();
  try {
    const fromD1 = await readFirmsFromD1(box);
    if (fromD1 && fromD1.count > 0) return ok(fromD1.fires, fetchedAt);
    const fromWorker = await readFirmsFromIngestWorker(box);
    if (fromWorker && fromWorker.count > 0) return ok(fromWorker.fires, fetchedAt);

    if (isFirmsLiveEnabled()) {
      const mapKey = getFirmsMapKey();
      if (mapKey) {
        const days = Math.max(
          1,
          Math.ceil((PHYSICAL_WINDOW_HOURS.firms * 2) / 24),
        );
        const csv = await fetchText(buildFirmsAreaUrl({ mapKey, ...box, dayRange: days }), "text/csv");
        const head = csv.trim().slice(0, 120).toLowerCase();
        if (!head.includes("latitude") || head.includes("error") || head.includes("invalid")) {
          throw new Error("FIRMS unexpected response");
        }
        return ok(parseFirmsCsv(csv, 400), fetchedAt);
      }
    }

    // D1에 표가 있는데 이 구역에만 없으면 "안 봤다"가 아니라 "이 근처엔 없다"다.
    if (await d1HasFirmsRows()) return ok([], fetchedAt);

    return unavailable({
      ko: "FIRMS 열점 스냅샷을 받지 못했습니다. 크론 수집이 아직 채우지 않았거나 NASA 조회 키가 없습니다.",
      en: "No FIRMS heat snapshot was available. The cron store is empty or no NASA key is configured.",
    });
  } catch {
    return unavailable({
      ko: "FIRMS 열점 응답을 받지 못했습니다.",
      en: "The FIRMS heat feed did not respond.",
    });
  }
}

/* ── FAA 공역 통제 ─────────────────────────────────────────── */

const TFR_TTL_MS = 2 * 60_000;
const GEOMETRY_TTL_MS = 30 * 60_000;
let tfrCache: { at: number; alerts: AirspaceAlert[] } | null = null;
let nasCache: { at: number; alerts: AirspaceAlert[] } | null = null;
let geometryCache: { at: number; index: Map<string, TfrGeometryEntry> } | null = null;

async function loadTfrAlerts(now: number): Promise<AirspaceAlert[]> {
  if (tfrCache && now - tfrCache.at < TFR_TTL_MS) return tfrCache.alerts;
  const listJson = await fetchJson(FAA_TFR_LIST_URL);
  let geometry = geometryCache && now - geometryCache.at < GEOMETRY_TTL_MS ? geometryCache.index : null;
  if (!geometry) {
    try {
      geometry = indexTfrGeometry(await fetchJson(FAA_TFR_WFS_URL));
      geometryCache = { at: now, index: geometry };
    } catch {
      geometry = new Map();
    }
  }
  const alerts = normalizeTfrAlerts(listJson, geometry, now);
  tfrCache = { at: now, alerts };
  return alerts;
}

async function loadNasAlerts(now: number): Promise<AirspaceAlert[]> {
  if (nasCache && now - nasCache.at < TFR_TTL_MS) return nasCache.alerts;
  const xml = await fetchText(FAA_NAS_STATUS_URL, "application/xml");
  const alerts = parseNasStatusXml(xml, now);
  nasCache = { at: now, alerts };
  return alerts;
}

async function collectAirspace(lat: number, lng: number): Promise<SensorFeed<AirspaceAlert>> {
  if (!inFaaScope(lat, lng)) {
    return unavailable({
      ko: "미국 FAA 범위 밖 사건입니다. 이 피드는 미국 공역만 보므로 대조하지 않았습니다.",
      en: "This point sits outside US FAA coverage. The feed covers US airspace only, so nothing was checked.",
    });
  }
  const now = Date.now();
  const [tfr, nas] = await Promise.allSettled([loadTfrAlerts(now), loadNasAlerts(now)]);
  const alerts: AirspaceAlert[] = [];
  let loaded = 0;
  for (const result of [tfr, nas]) {
    if (result.status === "fulfilled") {
      loaded += 1;
      alerts.push(...result.value);
    }
  }
  if (loaded === 0) {
    return unavailable({
      ko: "미국 FAA 공역 경보를 받지 못했습니다.",
      en: "The FAA airspace feed did not respond.",
    });
  }
  return ok(dropExpiredAlerts(alerts).alerts, new Date(now).toISOString());
}

/* ── ADS-B 군용기 ──────────────────────────────────────────── */

async function collectMilitary(lat: number, lng: number): Promise<SensorFeed<MilitaryAircraft>> {
  const [west, south, east, north] = bboxAround(lat, lng, PHYSICAL_RADIUS_KM["adsb-mil"]);
  const fetchedAt = new Date().toISOString();
  try {
    const fromD1 = await readAdsbFromD1({ mode: "mil", max: 300, west, south, east, north });
    if (fromD1 && fromD1.count > 0) return ok(fromD1.aircraft, fetchedAt);
    const live = await fetchAdsbMilitary(300);
    if (live.aircraft.length > 0) return ok(live.aircraft, fetchedAt);
    if (live.error) {
      return unavailable({
        ko: "군용기 ADS-B 응답을 받지 못했습니다.",
        en: "The military ADS-B feed did not respond.",
      });
    }
    return ok([], fetchedAt);
  } catch {
    return unavailable({
      ko: "군용기 ADS-B 응답을 받지 못했습니다.",
      en: "The military ADS-B feed did not respond.",
    });
  }
}

/* ── 긴급 스쿼크 ───────────────────────────────────────────── */

const EMERGENCY_SQUAWKS = ["7500", "7600", "7700"] as const;

async function fetchSquawk(squawk: string): Promise<MilitaryAircraft[] | null> {
  try {
    const res = await fetch(`https://api.adsb.lol/v2/sqk/${squawk}`, {
      headers: { Accept: "application/json", "User-Agent": USER_AGENT },
      cache: "no-store",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const json = await readAdsbJsonBody(res);
    if (!json || typeof json !== "object") return [];
    const list = extractAircraftList(json as { ac?: AdsbRawAircraft[]; aircraft?: AdsbRawAircraft[] });
    const out: MilitaryAircraft[] = [];
    for (const raw of list) {
      const aircraft = normalizeAdsbAircraft(raw);
      if (!aircraft) continue;
      aircraft.squawk = squawk;
      if (!aircraft.emergency || aircraft.emergency === "none") {
        aircraft.emergency = squawk === "7500" ? "hijack" : squawk === "7600" ? "radio" : "general";
      }
      out.push(aircraft);
    }
    return out;
  } catch {
    return null;
  }
}

async function collectEmergency(): Promise<SensorFeed<MilitaryAircraft>> {
  const results = await Promise.all(EMERGENCY_SQUAWKS.map((squawk) => fetchSquawk(squawk)));
  const answered = results.filter((list): list is MilitaryAircraft[] => list != null);
  if (answered.length === 0) {
    return unavailable({
      ko: "항공기 비상 신호를 받지 못했습니다.",
      en: "The aircraft emergency signal feed did not respond.",
    });
  }
  return ok(answered.flat(), new Date().toISOString());
}

/* ── 위장 선박 시드 ────────────────────────────────────────── */

function collectDisguisedVessels(): SensorFeed<DisguisedVessel> {
  return ok([...DISGUISED_VESSELS], null);
}

/* ── USGS 지진 ─────────────────────────────────────────────── */

async function collectQuakes(lat: number, lng: number, at: number): Promise<SensorFeed<UsgsQuakeRow>> {
  const atMs = Number.isFinite(at) && at > 0 ? at : Date.now();
  const query = new URL("https://earthquake.usgs.gov/fdsnws/event/1/query");
  query.searchParams.set("format", "geojson");
  query.searchParams.set("latitude", String(lat));
  query.searchParams.set("longitude", String(lng));
  query.searchParams.set("maxradiuskm", String(PHYSICAL_RADIUS_KM.usgs));
  query.searchParams.set("starttime", new Date(atMs - PHYSICAL_WINDOW_HOURS.usgs * HOUR_MS).toISOString());
  query.searchParams.set("endtime", new Date(atMs + PHYSICAL_WINDOW_HOURS.usgs * HOUR_MS).toISOString());
  query.searchParams.set("minmagnitude", "2.0");
  query.searchParams.set("limit", "30");
  query.searchParams.set("orderby", "time");
  try {
    const raw = await fetchJson(query.toString(), "application/geo+json, application/json");
    return ok(normalizeQuakes(raw), new Date().toISOString());
  } catch {
    return unavailable({
      ko: "USGS 지진 응답을 받지 못했습니다.",
      en: "The USGS earthquake feed did not respond.",
    });
  }
}

/* ── 묶음 ──────────────────────────────────────────────────── */

type CacheEntry = { at: number; feeds: PhysicalFeeds };
const cache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 2 * 60_000;

function cacheKey(lat: number, lng: number, at: number): string {
  return [lat.toFixed(2), lng.toFixed(2), Math.round(at / HOUR_MS)].join(":");
}

/** 사건 하나의 여섯 센서를 병렬로 읽는다. 같은 좌표·시간대는 2분 기억한다. */
export async function collectPhysicalFeeds(input: {
  lat: number;
  lng: number;
  at: number;
}): Promise<PhysicalFeeds> {
  const { lat, lng, at } = input;
  const key = cacheKey(lat, lng, at);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.feeds;

  const [fires, airspace, military, emergency, quakes] = await Promise.all([
    collectFirms(lat, lng),
    collectAirspace(lat, lng),
    collectMilitary(lat, lng),
    collectEmergency(),
    collectQuakes(lat, lng, at),
  ]);

  const feeds: PhysicalFeeds = {
    fires,
    airspace,
    military,
    emergency,
    disguisedVessels: collectDisguisedVessels(),
    quakes,
  };
  cache.set(key, { at: Date.now(), feeds });
  return feeds;
}

/** 테스트·점검용 — 기억을 비운다. */
export function clearPhysicalFeedCache(): void {
  cache.clear();
}
