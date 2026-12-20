/**
 * GPS 재밍 실시간 표본 — ADS-B 항공기가 스스로 보고하는 NIC·NACp 저하를 H3 셀로 묶고
 * 어제 GPSJam 기준선과 비교해 급증(+Δ%p) 권역을 고른다.
 *
 * 원천
 *  - 기준선: GPSJam.org(John Wiseman)의 어제자 H3 res-4 CSV. 하루 24시간 동안 그 육각형을
 *    지나간 항공기의 이상 보고 비율이다.
 *  - 실시간 표본: adsb.lol(ODbL). 2026-12-18 응답 확인 — `/v2/mil` 과
 *    `/v2/point/{lat}/{lng}/{dist}` 의 항공기 객체에 `nic`, `nac_p` 가 들어 있다.
 *    기체가 직접 보낸 ADS-B 위치 품질값만 쓴다(`adsb_*`·`adsr_*`). `mlat`·`tisb_*`·`mode_s` 는
 *    위치를 수신기가 계산하거나 트랜스폰더가 아니라 품질값이 0으로 채워지는 일이 많아 뺀다
 *    (2026-12-18 발트해 표본: mlat 11대 모두 nic 0, adsb_icao 는 50대 중 2대).
 *
 * 계산
 *  - 저하 판정: NIC <= 4 또는 NACp <= 5 (이 파일의 시작값). 둘 중 하나만 와도 그 값으로 본다.
 *  - 실시간 집계 해상도는 H3 res 2. 250NM 원 하나에서 res 4 는 항공기가 몇 대 안 돼
 *    최소 표본(5대)을 거의 못 넘는다(2026-12-18 6거점 표본: res 4 에서 5대 이상 셀 5%).
 *    기준선 CSV 는 res 4 행을 H3 부모로 합쳐 같은 res 2 권역 비율을 만든다.
 *  - 비율은 GPSJam 공개 공식처럼 이상 1대를 빼고 센다: max(0, bad - 1) / total.
 *    한 대만 이상을 보인 셀을 0으로 눌러 노이즈를 줄이려는 것이다.
 *  - 급증: 실시간 비율 - 어제 비율 >= 20%p. 어제 기준선이 없는 권역은 델타를 만들지 않는다.
 *  - 붙어 있는 급증 셀은 한 권역으로 묶는다(H3 gridDisk 1칸 이웃).
 *
 * 한계
 *  - adsb.lol 무료 한도는 IP당 하루 500회, 짧게 몰아 부르면 429다. 그래서 실시간 표본은
 *    어제 핫스팟 상위 몇 곳의 250NM 원(adsb.lol 상한)과 전 세계 군용 `/v2/mil` 한 번으로 좁혔다.
 *    전 세계 모든 곳의 실시간 비율이 아니다. 표본이 없는 곳은 "없음"으로 둔다.
 *  - 기준선은 24시간 합산, 실시간은 순간 표본이라 시간 폭이 다르다. 급증은 순간적으로 재밍이
 *    세진 자리를 가리키는 신호로만 읽는다. 원인(재밍원·장비)은 말하지 않는다.
 *  - 항공기가 위치를 아예 잃으면 ADS-B 위치 메시지가 비어 이 표본에 안 잡힌다.
 */

import { cellToLatLng, cellToParent, gridDisk, latLngToCell } from "h3-js";
import type { GpsJamCell, GpsJamCsvRow, GpsJamLevel } from "@/lib/gpsJam";
import { gpsJamLevel } from "@/lib/gpsJam";
import { adsbLolPointUrl } from "@/lib/adsbWorld";
import {
  computeSignalBaseline,
  normalizeSignalBaseline,
  type SignalBaseline,
} from "@/lib/signalBaseline";

/** 이 값 이하면 항공기 위치 품질이 저하된 것으로 본다(시작값, 브리프 지정) */
export const NIC_DEGRADED_MAX = 4;
export const NACP_DEGRADED_MAX = 5;
/** 실시간 셀 최소 표본 — 이보다 적으면 비율을 만들지 않는다 */
export const MIN_REALTIME_AIRCRAFT = 5;
/** 실시간 집계 H3 해상도 — 250NM 원 표본에서 표본 5대를 채우려면 res 2 */
export const REALTIME_H3_RES = 2;
/** 어제 기준선보다 이만큼(%p) 오르면 급증으로 본다 */
export const SURGE_DELTA_PP = 20;
export const SURGE_MAX_ZONES = 5;
/** 평시 대비 배수 기준선에 쓰는 GPSJam 일별 CSV 일수 — 어제까지 거슬러 올라간다 */
export const GPS_BASELINE_DAYS = 7;
/** 배수를 만들 최소 일별 표본 수 — 이보다 적으면 「기준선 수집 중」 */
export const GPS_BASELINE_MIN_SAMPLES = 5;
/** 실시간 원 조회를 돌릴 어제 핫스팟 권역 수(그 밖에 전 세계 /v2/mil 한 번) */
export const REALTIME_WATCH_ZONES = 4;
/** 감시 권역끼리 이 간격(km)보다 가까우면 같은 권역으로 보고 하나만 찍는다 */
export const WATCH_ZONE_MIN_SPACING_KM = 450;
/** 위치 응답이 이보다 오래된 기체는 뺀다(초) */
export const REALTIME_MAX_SEEN_POS_S = 180;
/** 이 고도(ft) 아래이거나 고도가 없는 기체(지상 차량·활주로)는 뺀다 */
export const REALTIME_MIN_ALT_FT = 500;
/** adsb.lol 원 조회 반경 상한(NM) */
export const ADSB_LOL_POINT_RADIUS_NM = 250;
/** adsb.lol 요청 사이 간격(ms) — 1초 간격은 10번째 무렵 429, 1.5초 간격에서 10번은 통과했다 */
export const ADSB_LOL_REALTIME_SPACING_MS = 1500;
/** 실시간 스냅숏 메모리 캐시 수명 — 30분마다 새로 표본을 뜬다 */
export const REALTIME_SNAPSHOT_TTL_MS = 30 * 60 * 1000;
export const ADSB_LOL_MIL_URL = "https://api.adsb.lol/v2/mil";
export const ADSB_LOL_REALTIME_UA =
  "StraitDesk/1.0 (+https://straitdesk.app; contact: kangps7675@gmail.com; GPS jam realtime NIC/NACp sample; adsb.lol ODbL)";

export type GpsJamMode = "realtime+csv" | "csv-only";

export type GpsJamRealtimeInfo = {
  status: "ok" | "unavailable";
  observedAt: string | null;
  /** 품질값이 있는 표본 항공기 수 */
  aircraft: number;
  /** 그중 NIC·NACp 저하 항공기 수 */
  lowAircraft: number;
  /** 최소 표본을 넘고 비율이 낮지 않은 실시간 셀 수 */
  cellCount: number;
  watchZoneCount: number;
  rateLimited: boolean;
  failedRequests: number;
  cached: boolean;
  error?: string;
};

export type RealtimeAircraft = {
  hex: string;
  lat: number;
  lng: number;
  nic: number | null;
  nacp: number | null;
  type: string;
  seenPos: number | null;
  altFt: number;
};

export type BaselineZone = {
  hex: string;
  good: number;
  bad: number;
  total: number;
  /** GPSJam 공식처럼 max(0, bad - 1) / total */
  ratio: number;
};

export type RealtimeCell = {
  hex: string;
  /** max(0, bad - 1) / total */
  ratio: number;
  level: GpsJamLevel;
  /** 품질값이 있는 표본 항공기 수 */
  total: number;
  bad: number;
  /** 표본 항공기 좌표 평균 */
  lat: number;
  lng: number;
  /** 같은 권역의 어제 기준선 비율. 기준선이 없으면 null */
  baselineRatio: number | null;
  /** (실시간 비율 - 어제 비율) * 100, %p. 기준선이 없으면 null */
  deltaPp: number | null;
};

export type SurgeZone = {
  id: string;
  hex: string;
  name: string | null;
  nameEn: string | null;
  lat: number;
  lng: number;
  deltaPp: number;
  ratio: number;
  baselineRatio: number;
  total: number;
  bad: number;
  /** 묶인 급증 셀 수 */
  cells: number;
  /**
   * 평시 대비 배수 — 같은 권역의 최근 7일 GPSJam 일별 비율 표본과 지금 실시간 비율을 비교한다.
   * 표본이 5일 미만이면 status:"collecting"(기준선 수집 중). 이력이 없으면 null.
   */
  baseline?: SignalBaseline | null;
};

export type WatchZone = {
  hex: string;
  lat: number;
  lng: number;
};

export type RealtimeFetchResult = {
  aircraft: RealtimeAircraft[];
  requested: number;
  failed: number;
  rateLimited: boolean;
};

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

function finiteNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/** 기체가 직접 보낸 ADS-B/ADS-R 위치 보고인가 (수신기 계산·TIS-B·모드S 제외) */
export function isOnboardAdsbType(type: unknown): boolean {
  if (typeof type !== "string") return false;
  return type.startsWith("adsb") || type.startsWith("adsr");
}

/** 항공기 응답의 NIC·NACp가 저하 기준 이하인가 */
export function isLowNavAccuracy(a: { nic: number | null; nacp: number | null }): boolean {
  if (a.nic != null && a.nic <= NIC_DEGRADED_MAX) return true;
  if (a.nacp != null && a.nacp <= NACP_DEGRADED_MAX) return true;
  return false;
}

function toRealtimeAircraft(raw: unknown): RealtimeAircraft | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const hex = typeof r.hex === "string" ? r.hex.trim().toLowerCase() : "";
  if (!hex) return null;
  if (!isOnboardAdsbType(r.type)) return null;
  const lat = finiteNumber(r.lat);
  const lng = finiteNumber(r.lon ?? r.lng);
  if (lat == null || lng == null || lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  const nic = finiteNumber(r.nic);
  const nacp = finiteNumber(r.nac_p ?? r.nacp);
  // 품질값이 하나도 없으면 저하인지 정상인지 판단할 수 없다 — 표본에서 뺀다
  if (nic == null && nacp == null) return null;
  const seenPos = finiteNumber(r.seen_pos);
  if (seenPos != null && seenPos > REALTIME_MAX_SEEN_POS_S) return null;
  let altFt: number | null = null;
  if (typeof r.alt_baro === "number" && Number.isFinite(r.alt_baro)) altFt = r.alt_baro;
  else if (typeof r.alt_baro === "string" && r.alt_baro.trim().toLowerCase() === "ground") altFt = 0;
  else altFt = finiteNumber(r.alt_geom);
  // 고도가 없거나 지상(500ft 미만)인 기체는 뺀다 — 지상 차량·활주로 기체가 섞여 저하로 잡힌다
  if (altFt == null || altFt < REALTIME_MIN_ALT_FT) return null;
  return { hex, lat, lng, nic, nacp, type: String(r.type), seenPos, altFt };
}

/** adsb.lol 응답(ac 배열) → 쓸 수 있는 항공기만 */
export function parseAdsbLolAircraft(payload: unknown): RealtimeAircraft[] {
  if (!payload || typeof payload !== "object") return [];
  const p = payload as { ac?: unknown; aircraft?: unknown };
  const list = Array.isArray(p.ac) ? p.ac : Array.isArray(p.aircraft) ? p.aircraft : [];
  const out: RealtimeAircraft[] = [];
  for (const raw of list) {
    const a = toRealtimeAircraft(raw);
    if (a) out.push(a);
  }
  return out;
}

/** 이상 1대를 빼고 센 비율 — 한 대만 튀는 셀을 0으로 누른다 */
export function realtimeShare(bad: number, total: number): number {
  if (total <= 0) return 0;
  return Math.max(0, bad - 1) / total;
}

/** res-4 hex → res-2 부모 캐시 — 날마다 같은 육각형이 반복돼 h3 호출을 줄인다 */
const PARENT_CACHE_LIMIT = 250_000;
const parentCache = new Map<string, string>();

function parentOf(hex: string, res: number): string {
  const key = `${res}:${hex}`;
  const hit = parentCache.get(key);
  if (hit != null) return hit;
  let parent = "";
  try {
    parent = cellToParent(hex, res);
  } catch {
    parent = "";
  }
  if (parentCache.size >= PARENT_CACHE_LIMIT) parentCache.clear();
  parentCache.set(key, parent);
  return parent;
}

/** 어제 GPSJam res-4 행들을 H3 상위(res 2) 권역 기준선으로 합친다 */
export function buildBaselineZones(
  rows: readonly GpsJamCsvRow[],
  opts?: { res?: number },
): Map<string, BaselineZone> {
  const res = opts?.res ?? REALTIME_H3_RES;
  const sum = new Map<string, { good: number; bad: number }>();
  for (const row of rows) {
    const parent = parentOf(row.hex, res);
    if (!parent) continue;
    const cur = sum.get(parent) ?? { good: 0, bad: 0 };
    cur.good += row.good;
    cur.bad += row.bad;
    sum.set(parent, cur);
  }
  const out = new Map<string, BaselineZone>();
  for (const [hex, s] of sum) {
    const total = s.good + s.bad;
    if (total <= 0) continue;
    out.set(hex, { hex, good: s.good, bad: s.bad, total, ratio: round4(realtimeShare(s.bad, total)) });
  }
  return out;
}

/** 실시간 항공기 표본 → H3 res-2 셀별 비율. 최소 표본·저비율 셀은 뺀다 */
export function aggregateRealtimeCells(
  aircraft: readonly RealtimeAircraft[],
  baseline?: ReadonlyMap<string, BaselineZone> | null,
  opts?: { res?: number; minAircraft?: number },
): RealtimeCell[] {
  const res = opts?.res ?? REALTIME_H3_RES;
  const minAircraft = opts?.minAircraft ?? MIN_REALTIME_AIRCRAFT;
  const groups = new Map<string, { n: number; bad: number; sumLat: number; sumLng: number }>();
  for (const a of aircraft) {
    if (!Number.isFinite(a.lat) || !Number.isFinite(a.lng)) continue;
    let hex = "";
    try {
      hex = latLngToCell(a.lat, a.lng, res);
    } catch {
      continue;
    }
    const g = groups.get(hex) ?? { n: 0, bad: 0, sumLat: 0, sumLng: 0 };
    g.n += 1;
    if (isLowNavAccuracy(a)) g.bad += 1;
    g.sumLat += a.lat;
    g.sumLng += a.lng;
    groups.set(hex, g);
  }
  const out: RealtimeCell[] = [];
  for (const [hex, g] of groups) {
    if (g.n < minAircraft) continue; // 표본 부족 → 노이즈 제외
    const ratio = realtimeShare(g.bad, g.n);
    const level = gpsJamLevel(ratio);
    if (level === "low") continue; // 거의 정상인 셀은 페이로드에서 뺀다
    const base = baseline?.get(hex) ?? null;
    out.push({
      hex,
      ratio: round4(ratio),
      level,
      total: g.n,
      bad: g.bad,
      lat: round4(g.sumLat / g.n),
      lng: round4(g.sumLng / g.n),
      baselineRatio: base ? base.ratio : null,
      deltaPp: base ? round1((ratio - base.ratio) * 100) : null,
    });
  }
  out.sort((a, b) => b.ratio - a.ratio || b.total - a.total);
  return out;
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLng = (lng2 - lng1) * rad;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(s)));
}

/**
 * 어제 핫스팟에서 실시간 원 조회를 돌릴 권역을 고른다.
 * 점수 = 어제 비율 × 표본(이상 항공기 수에 비례). 450km 안에 이미 고른 권역이 있으면 건너뛴다.
 */
export function selectWatchZones(
  cells: readonly GpsJamCell[],
  max: number = REALTIME_WATCH_ZONES,
): WatchZone[] {
  const scored = cells
    .filter((c) => Number.isFinite(c.ratio) && Number.isFinite(c.total) && c.total > 0)
    .map((c) => ({ cell: c, score: c.ratio * c.total }))
    .sort((a, b) => b.score - a.score);
  const picked: WatchZone[] = [];
  for (const { cell } of scored) {
    if (picked.length >= max) break;
    let lat = NaN;
    let lng = NaN;
    try {
      [lat, lng] = cellToLatLng(cell.hex);
    } catch {
      continue;
    }
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    if (
      picked.some(
        (p) => haversineKm(lat, lng, p.lat, p.lng) < WATCH_ZONE_MIN_SPACING_KM,
      )
    ) {
      continue;
    }
    picked.push({ hex: cell.hex, lat: round4(lat), lng: round4(lng) });
  }
  return picked;
}

/**
 * 실시간 셀 가운데 어제 대비 +20%p 이상 오른 셀을 모으고, 이웃한 셀을 한 권역으로 묶는다.
 * 어제 기준선이 없는 셀은 델타를 만들 수 없으므로 급증에 넣지 않는다.
 */
export type SurgeZoneOptions = {
  thresholdPp?: number;
  maxZones?: number;
  /**
   * 평시 대비 배수용 일별 권역 지도 목록 — 하루에 한 맵(어제·그제…).
   * 같은 권역의 날별 비율을 모아 현재 실시간 비율과 비교한다. 없으면 배수를 만들지 않는다.
   */
  historyDays?: readonly ReadonlyMap<string, BaselineZone>[];
  /** 기준선 창(일). 기본 GPS_BASELINE_DAYS */
  baselineWindowDays?: number;
  /** 최소 일별 표본 수. 기본 GPS_BASELINE_MIN_SAMPLES */
  baselineMinSamples?: number;
};

export function collectSurgeZones(
  cells: readonly RealtimeCell[],
  baseline: ReadonlyMap<string, BaselineZone>,
  opts?: SurgeZoneOptions,
): SurgeZone[] {
  const thresholdPp = opts?.thresholdPp ?? SURGE_DELTA_PP;
  const maxZones = opts?.maxZones ?? SURGE_MAX_ZONES;
  const historyDays = opts?.historyDays ?? [];
  const baselineWindowDays = opts?.baselineWindowDays ?? GPS_BASELINE_DAYS;
  const baselineMinSamples = opts?.baselineMinSamples ?? GPS_BASELINE_MIN_SAMPLES;
  const surge = new Map<string, RealtimeCell>();
  for (const c of cells) {
    if (c.deltaPp == null) continue;
    if (c.deltaPp >= thresholdPp) surge.set(c.hex, c);
  }
  const seen = new Set<string>();
  const clusters: RealtimeCell[][] = [];
  for (const start of surge.keys()) {
    if (seen.has(start)) continue;
    seen.add(start);
    const stack = [start];
    const cluster: RealtimeCell[] = [];
    while (stack.length > 0) {
      const cur = stack.pop()!;
      const cell = surge.get(cur);
      if (cell) cluster.push(cell);
      let neighbors: string[] = [];
      try {
        neighbors = gridDisk(cur, 1);
      } catch {
        neighbors = [];
      }
      for (const nb of neighbors) {
        if (surge.has(nb) && !seen.has(nb)) {
          seen.add(nb);
          stack.push(nb);
        }
      }
    }
    clusters.push(cluster);
  }
  const zones: SurgeZone[] = [];
  for (const cluster of clusters) {
    let total = 0;
    let bad = 0;
    let baseGood = 0;
    let baseBad = 0;
    let sumLat = 0;
    let sumLng = 0;
    let hasBaseline = true;
    for (const c of cluster) {
      total += c.total;
      bad += c.bad;
      sumLat += c.lat * c.total;
      sumLng += c.lng * c.total;
      const b = baseline.get(c.hex);
      if (b) {
        baseGood += b.good;
        baseBad += b.bad;
      } else {
        hasBaseline = false;
      }
    }
    if (!hasBaseline || total <= 0 || baseGood + baseBad <= 0) continue;
    const ratio = realtimeShare(bad, total);
    const baseRatio = realtimeShare(baseBad, baseGood + baseBad);
    const deltaPp = round1((ratio - baseRatio) * 100);
    if (deltaPp < thresholdPp) continue;
    const anchor = [...cluster].sort((a, b) => b.total - a.total || b.ratio - a.ratio)[0]!;
    // 평시 대비 배수 — 같은 권역(cluster 셀 합)의 날별 비율 표본과 지금 실시간 비율을 비교
    const daySamples: number[] = [];
    for (const day of historyDays) {
      let dGood = 0;
      let dBad = 0;
      for (const c of cluster) {
        const b = day.get(c.hex);
        if (!b) continue;
        dGood += b.good;
        dBad += b.bad;
      }
      if (dGood + dBad <= 0) continue;
      daySamples.push(realtimeShare(dBad, dGood + dBad));
    }
    const signalBaseline = computeSignalBaseline({
      current: ratio,
      samples: daySamples,
      windowDays: baselineWindowDays,
      minSamples: baselineMinSamples,
    });
    zones.push({
      id: `gps-surge-${anchor.hex}`,
      hex: anchor.hex,
      name: null,
      nameEn: null,
      lat: round4(sumLat / total),
      lng: round4(sumLng / total),
      deltaPp,
      ratio: round4(ratio),
      baselineRatio: round4(baseRatio),
      total,
      bad,
      cells: cluster.length,
      baseline: signalBaseline,
    });
  }
  zones.sort((a, b) => b.deltaPp - a.deltaPp || b.total - a.total);
  return zones.slice(0, maxZones);
}

/** 권역 이름을 못 붙였을 때 쓰는 좌표 표기 */
/** 밖에서 온 JSON 권역의 baseline을 안전하게 읽는다 */
export function surgeZoneBaseline(zone: Pick<SurgeZone, "baseline"> | null | undefined): SignalBaseline | null {
  return normalizeSignalBaseline(zone?.baseline);
}

export function zoneCoordLabel(lat: number, lng: number): string {
  const latLabel = `${Math.abs(lat).toFixed(1)}°${lat >= 0 ? "N" : "S"}`;
  const lngLabel = `${Math.abs(lng).toFixed(1)}°${lng >= 0 ? "E" : "W"}`;
  return `${latLabel} · ${lngLabel}`;
}

/**
 * `ADSB_LOL_REALTIME_SPACING_MS` 환경값 → 실제 간격(ms).
 * 빈 값·숫자 아님은 기본값, 0~5000 범위로 자른다(테스트에서 0으로 돌린다).
 */
export function realtimeSpacingMs(raw?: string | null): number {
  const text = (raw ?? "").trim();
  if (!text) return ADSB_LOL_REALTIME_SPACING_MS;
  const n = Number(text);
  if (!Number.isFinite(n)) return ADSB_LOL_REALTIME_SPACING_MS;
  return Math.min(5000, Math.max(0, Math.round(n)));
}

/** 실시간 원 조회 주소 — 전 세계 군용 1회 + 감시 권역별 250NM 원 */
export function realtimeAircraftUrls(watchZones: readonly WatchZone[]): string[] {
  const urls = [ADSB_LOL_MIL_URL];
  for (const z of watchZones) {
    urls.push(adsbLolPointUrl(z.lat, z.lng, ADSB_LOL_POINT_RADIUS_NM));
  }
  return urls;
}

function mergeAircraft(list: RealtimeAircraft[], byHex: Map<string, RealtimeAircraft>): void {
  for (const a of list) {
    const prev = byHex.get(a.hex);
    if (!prev) {
      byHex.set(a.hex, a);
      continue;
    }
    // 같은 기체가 두 원에 걸쳐 잡히면 더 최신 위치를 남긴다
    const prevSeen = prev.seenPos ?? Number.POSITIVE_INFINITY;
    const nextSeen = a.seenPos ?? Number.POSITIVE_INFINITY;
    if (nextSeen < prevSeen) byHex.set(a.hex, a);
  }
}

export type CollectRealtimeOptions = {
  watchZones: readonly WatchZone[];
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  spacingMs?: number;
  timeoutMs?: number;
};

/**
 * adsb.lol 응답을 순서대로 받아 항공기 표본을 모은다.
 * 요청 사이에 간격을 두고, 429가 오면 남은 요청을 멈추고 그때까지 받은 것만 돌려준다.
 * 실패를 빈 배열로 바꿔 가짜 표본을 만들지 않는다 — 실패 수를 그대로 센다.
 */
export async function collectRealtimeAircraft(
  opts: CollectRealtimeOptions,
): Promise<RealtimeFetchResult> {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const sleep =
    opts.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const spacingMs = opts.spacingMs ?? ADSB_LOL_REALTIME_SPACING_MS;
  const timeoutMs = opts.timeoutMs ?? 8000;
  const urls = realtimeAircraftUrls(opts.watchZones);
  const byHex = new Map<string, RealtimeAircraft>();
  let requested = 0;
  let failed = 0;
  let rateLimited = false;
  for (let i = 0; i < urls.length; i += 1) {
    if (i > 0 && spacingMs > 0) await sleep(spacingMs);
    requested += 1;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetchImpl(urls[i]!, {
        signal: ctrl.signal,
        headers: { Accept: "application/json", "User-Agent": ADSB_LOL_REALTIME_UA },
        cache: "no-store",
      });
      if (res.status === 429) {
        rateLimited = true;
        failed += 1;
        break;
      }
      if (!res.ok) {
        failed += 1;
        continue;
      }
      const json = (await res.json()) as unknown;
      mergeAircraft(parseAdsbLolAircraft(json), byHex);
    } catch {
      failed += 1;
    } finally {
      clearTimeout(timer);
    }
  }
  return { aircraft: Array.from(byHex.values()), requested, failed, rateLimited };
}
