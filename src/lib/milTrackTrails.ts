/**
 * 군용기(ADS-B) · 해군 함정(AIS)의 시간 감쇠 꼬리선과 대치·근접 관측 지점.
 *
 * 데이터 출처는 이미 수집 중인 D1 이력 두 표뿐이다 — 새 유료 API 호출 0원.
 *  - `adsb_track_history`    : 군용기(mode='mil') 30분 버킷당 1점
 *  - `ais_position_history`  : AIS 로 관측된 함정(현재 스냅숏 category='military' mmsi) 30분 버킷당 1점
 *
 * 지어낸 경로는 없다.
 *  - 관측 점이 2개 이상이고, 시간·속도 갭(또는 날짜변경선 점프)을 넘으면 선을 끊는다.
 *  - 창(window) 밖 점은 아예 버리고, 창 안의 점은 나이에 비례해 opacity 1.0 → 0.0 으로 감쇠한다.
 *  - 대치·근접 지점은 서로 다른 진영(서방 ↔ CRINK)으로 **식별된** 기체·함정이
 *    같은 시각 창(±45분) 안에서 가까운 거리(항공 80 km · 함정 40 km)에 포착됐을 때만 만든다.
 *    국적·진영을 모르면(등록번호 접두사 미판독, MMSI MID 미등재) 추정하지 않는다.
 */

import { greatCircleKm } from "@/lib/tankerGlobalPlaces";
import {
  nationalityForAircraft,
  nationalityFromMmsi,
  type NationalityInfo,
} from "@/lib/entityNationality";

/* ── 창 · 상한 ─────────────────────────────────────────────────────────── */

/** 꼬리선을 남기는 시간 창 — 이보다 오래된 점은 사라지고 opacity 는 0 이 된다 */
export const MIL_TRAIL_WINDOW_HOURS = 24;
export const MIL_TRAIL_WINDOW_MS = MIL_TRAIL_WINDOW_HOURS * 3_600_000;
/** 서버 응답에서 기체·함정 한 대당 점 상한 (30분 버킷 × 48 = 24시간) */
export const MIL_TRAIL_MAX_HISTORY_POINTS = 48;
/** 현재 스냅숏 위치까지 붙인 뒤의 점 상한 */
export const MIL_TRAIL_MAX_EFFECTIVE_POINTS = 64;
/** 화면에 꼬리선을 그릴 최대 트랙 수 (최신 관측 순) */
export const MIL_TRAIL_MAX_AIRCRAFT_TRACKS = 250;
export const MIL_TRAIL_MAX_SHIP_TRACKS = 120;
/** 한 화면에 굽는 선분 피처 상한 — 과도한 이력이 와도 렌더를 지킨다 */
export const MIL_TRAIL_MAX_SEGMENT_FEATURES = 6000;

/**
 * 30분 버킷 이력에서 이보다 벌어지면 같은 기체·함정이어도 선을 끊는다.
 * 75분 = 두 버킷 연속 누락까지 허용, 세 번째 버킷부터는 새 구간.
 */
export const MIL_TRAIL_MAX_GAP_MINUTES = 75;
/** 암시 속도가 이보다 빠르면 좌표 오류·기체 바뀜으로 보고 선을 끊는다 (kn) */
/** 35차 점검: 두바이→크림반도처럼 튀는 항적 — 900kn는 30분 버킷에서 대륙 사이 점프를 못 끊었다 */
export const AIRCRAFT_TRAIL_MAX_SPEED_KN = 650;
export const SHIP_TRAIL_MAX_SPEED_KN = 50;
/** 시계 오차 허용 — 이보다 미래 시각의 점은 버린다 */
export const MIL_TRAIL_FUTURE_SLACK_MS = 10 * 60_000;
/** 선분 opacity 가 이보다 낮으면 피처를 만들지 않는다 */
export const MIL_TRAIL_MIN_OPACITY = 0.03;

/* ── 레이어 id · 색 ──────────────────────────────────────────────────── */

export const MIL_TRAIL_SOURCE_ID = "mil-track-trail-source";
export const MIL_TRAIL_AIRCRAFT_LAYER_ID = "mil-track-trail-aircraft";
export const MIL_TRAIL_SHIP_LAYER_ID = "mil-track-trail-ship";
export const MIL_STANDOFF_SOURCE_ID = "mil-standoff-source";
export const MIL_STANDOFF_RING_LAYER_ID = "mil-standoff-ring";

/** 군용기 꼬리선 — 스틸블루 계열 얇은 선 */
export const MIL_TRAIL_AIRCRAFT_COLOR = "#8fb3d9";
/** 해군 함정 꼬리선 — 앰버 계열 얇은 선 */
export const MIL_TRAIL_SHIP_COLOR = "#d7a04a";
/** 대치·근접 링 — 하늘(항공기 대 항공기)은 스틸블루 */
export const MIL_STANDOFF_AIR_COLOR = "#7cb7ea";
/** 대치·근접 링 — 바다가 낀 쪽(함정 포함)은 앰버 */
export const MIL_STANDOFF_SEA_COLOR = "#f2b04a";

/* ── 진영 판정 ───────────────────────────────────────────────────────── */

export type TrackFaction = "west" | "crink";

/**
 * public/data/{lite,full}/allied-bloc-countries.json 의 bloc 표를 ISO2 로 옮긴 것 (2026-12-27 기준).
 * 서방: NATO(30) · AUKUS · QUAD · 미 양자조약 · 미 기지 주둔. 반서방: CRINK · CSTO(CRINK 연계).
 * 이 목록에 없는 나라는 진영 미상으로 두고 대치 추정에 쓰지 않는다.
 */
export const WEST_FACTION_ISO2: ReadonlySet<string> = new Set([
  // NATO
  "AL", "BE", "BG", "CA", "HR", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IS", "IT",
  "LV", "LT", "LU", "ME", "NL", "MK", "NO", "PL", "PT", "RO", "SK", "SI", "ES", "SE", "TR",
  // AUKUS · QUAD · 미 양자조약 · 미 기지 주둔
  "GB", "US", "AU", "JP", "IN", "KR", "PH", "TH", "QA", "BH",
]);

export const CRINK_FACTION_ISO2: ReadonlySet<string> = new Set([
  "CN", "RU", "KP", "IR",
  // CSTO (러시아 주도 · CRINK 연계)
  "BY", "AM", "KZ", "KG", "TJ",
]);

/** ISO2 → 진영. 목록에 없으면 null (미상) — 대치 표시 금지 */
export function factionOfIso2(code: string | null | undefined): TrackFaction | null {
  if (!code) return null;
  const c = String(code).trim().toUpperCase();
  if (WEST_FACTION_ISO2.has(c)) return "west";
  if (CRINK_FACTION_ISO2.has(c)) return "crink";
  return null;
}

/* ── 입력 · 출력 타입 ─────────────────────────────────────────────────── */

/** API가 내려 주는 궤적 점 (시각 ISO) */
export type MilTrailPoint = { lat: number; lng: number; at: string };

export type MilAircraftTrack = {
  hex: string;
  callsign: string | null;
  registration: string | null;
  type: string | null;
  points: MilTrailPoint[];
};

export type MilShipTrack = {
  mmsi: string;
  shipName: string | null;
  points: MilTrailPoint[];
};

/** 화면이 현재 받은 스냅숏 위치 — 이력 끝에 이으면 꼬리선이 마커까지 닿는다 */
export type MilTrailLiveAircraftFix = {
  hex: string;
  lat: number;
  lng: number;
  timestamp?: string | null;
};
export type MilTrailLiveShipFix = {
  mmsi: string;
  lat: number;
  lng: number;
  timestamp?: string | null;
};

export type EffectiveTrailPoint = { lat: number; lng: number; atMs: number };

export type EffectiveMilTrack = {
  id: string;
  kind: "aircraft" | "ship";
  label: string;
  /** 항공기 등록번호(국적 판정용). 함정은 null — MMSI 로 판정한다 */
  registration: string | null;
  points: EffectiveTrailPoint[];
};

export type MilTrailSegment = {
  trackKind: "aircraft" | "ship";
  id: string;
  coordinates: [[number, number], [number, number]];
  opacity: number;
};

export type MilStandoffParticipant = {
  kind: "aircraft" | "ship";
  id: string;
  label: string;
  countryCode: string;
  countryNameKo: string;
  countryNameEn: string;
  faction: TrackFaction;
  lat: number;
  lng: number;
  at: string;
};

export type MilStandoff = {
  id: string;
  lat: number;
  lng: number;
  distanceKm: number;
  /** 두 관측 중 더 늦은 시각 (ISO) */
  at: string;
  /** air = 항공기 대 항공기 · sea = 함정이 낀 경우 */
  tone: "air" | "sea";
  a: MilStandoffParticipant;
  b: MilStandoffParticipant;
};

/* ── 작은 도우미 ─────────────────────────────────────────────────────── */

function isValidCoord(lat: number, lng: number): boolean {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return false;
  if (lat === 0 && lng === 0) return false;
  return true;
}

function parseIsoMs(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : null;
}

function round5(n: number): number {
  return Math.round(n * 1e5) / 1e5;
}

/** 호출부호 잡음("@", "?")만 있는 값은 버린다 */
function cleanLabel(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const s = raw.trim();
  if (s === "" || !/[A-Za-z0-9]/.test(s)) return null;
  return s;
}

/* ── 점 정규화 ───────────────────────────────────────────────────────── */

export type NormalizeTrailPointOptions = {
  nowMs: number;
  windowMs?: number;
};

/**
 * 궤적 점을 창 안으로 거르고 시간순으로 세운다.
 * - 좌표가 이상하거나(0,0 · 범위 밖) 시각이 없는 점은 버린다 (갭·감쇠를 판단할 수 없다).
 * - 창 밖(오래된 점 · 미래 과다) 점은 완전히 제거한다.
 */
export function normalizeTrackPoints(
  points: readonly { lat: number; lng: number; at?: string | null }[] | null | undefined,
  opts: NormalizeTrailPointOptions,
): EffectiveTrailPoint[] {
  if (!Array.isArray(points) || points.length === 0) return [];
  const windowMs = Math.max(60_000, opts.windowMs ?? MIL_TRAIL_WINDOW_MS);
  const minMs = opts.nowMs - windowMs;
  const maxMs = opts.nowMs + MIL_TRAIL_FUTURE_SLACK_MS;
  const out: EffectiveTrailPoint[] = [];
  for (const p of points) {
    if (!p) continue;
    const lat = Number(p.lat);
    const lng = Number(p.lng);
    if (!isValidCoord(lat, lng)) continue;
    const atMs = parseIsoMs(p.at);
    if (atMs == null) continue;
    if (atMs < minMs || atMs > maxMs) continue;
    out.push({ lat, lng, atMs });
  }
  if (out.length <= 1) return out;
  out.sort((a, b) => a.atMs - b.atMs);
  const dedup: EffectiveTrailPoint[] = [];
  for (const pt of out) {
    const last = dedup[dedup.length - 1];
    if (last && last.atMs === pt.atMs) dedup[dedup.length - 1] = pt;
    else dedup.push(pt);
  }
  return dedup;
}

/** 점의 시간 감쇠 opacity — 지금=1.0, 창 끝=0.0, 창 밖=0 */
export function pointFadeOpacity(
  atMs: number,
  nowMs: number,
  windowMs: number = MIL_TRAIL_WINDOW_MS,
): number {
  if (!Number.isFinite(atMs) || !Number.isFinite(nowMs) || !(windowMs > 0)) return 0;
  const age = nowMs - atMs;
  if (age <= 0) return 1;
  if (age >= windowMs) return 0;
  return Math.round((1 - age / windowMs) * 1000) / 1000;
}

/**
 * 두 관측 점을 같은 꼬리선으로 이어도 되는가.
 * - 시간이 뒤로 가거나 0 이하 → 끊는다
 * - 시간 갭 > 75분 → 끊는다 (새 구간)
 * - 날짜변경선을 넘는 점프 → 끊는다 (지구를 한 바퀴 가로지르는 선 방지)
 * - 암시 속도가 기종 한계(항공기 900 kn · 함정 50 kn) 초과 → 끊는다 (좌표 오류·다른 개체)
 */
export function canConnectTrailPoints(
  a: EffectiveTrailPoint,
  b: EffectiveTrailPoint,
  kind: "aircraft" | "ship",
): boolean {
  if (!a || !b) return false;
  const dtMs = b.atMs - a.atMs;
  if (!(dtMs > 0)) return false;
  const dtMin = dtMs / 60_000;
  if (dtMin > MIL_TRAIL_MAX_GAP_MINUTES) return false;
  if (Math.abs(b.lng - a.lng) > 180) return false;
  if (!isValidCoord(a.lat, a.lng) || !isValidCoord(b.lat, b.lng)) return false;
  const km = greatCircleKm(a, b);
  const speedKn = km / (dtMin / 60) / 1.852;
  const maxKn = kind === "aircraft" ? AIRCRAFT_TRAIL_MAX_SPEED_KN : SHIP_TRAIL_MAX_SPEED_KN;
  return speedKn <= maxKn;
}

/* ── 유효 트랙 만들기 (이력 + 현재 스냅숏 위치) ───────────────────────── */

export type BuildEffectiveMilTracksInput = {
  aircraft?: readonly MilAircraftTrack[] | null;
  ships?: readonly MilShipTrack[] | null;
  liveAircraft?: readonly MilTrailLiveAircraftFix[] | null;
  liveShips?: readonly MilTrailLiveShipFix[] | null;
  /** live fix 에 자체 timestamp 가 없을 때 쓰는 기준 시각 */
  liveAt?: string | null;
  nowMs: number;
  windowMs?: number;
  maxPoints?: number;
  maxAircraftTracks?: number;
  maxShipTracks?: number;
};

function appendLivePoint(
  points: EffectiveTrailPoint[],
  fix: { lat: number; lng: number; atMs: number },
  maxPoints: number,
): EffectiveTrailPoint[] {
  if (!isValidCoord(fix.lat, fix.lng) || !Number.isFinite(fix.atMs)) return points;
  const last = points[points.length - 1];
  if (last) {
    // 이력이 이미 같은 시각이거나 더 새 관측이면 붙이지 않는다
    if (fix.atMs < last.atMs) return points;
    if (fix.atMs === last.atMs) return points;
    if (greatCircleKm(last, fix) < 0.05) {
      // 같은 자리에서 새로 관측됨 — 위치는 그대로, 시각만 새 관측으로
      return [...points.slice(0, -1), { ...last, atMs: fix.atMs }];
    }
  }
  const next = [...points, fix].sort((a, b) => a.atMs - b.atMs);
  return next.length > maxPoints ? next.slice(-maxPoints) : next;
}

/**
 * 이력 트랙 + 현재 스냅숏 위치를 합쳐 화면이 쓸 유효 트랙을 만든다.
 * 현재 위치는 같은 개체(hex/mmsi)의 트랙이 있을 때만 붙인다 — 이력에 없는 개체를 새로 만들지 않는다.
 */
export function buildEffectiveMilTracks(input: BuildEffectiveMilTracksInput): {
  aircraft: EffectiveMilTrack[];
  ships: EffectiveMilTrack[];
} {
  const nowMs = Number.isFinite(input.nowMs) ? input.nowMs : Date.now();
  const windowMs = Math.max(60_000, input.windowMs ?? MIL_TRAIL_WINDOW_MS);
  const maxPoints = Math.max(2, input.maxPoints ?? MIL_TRAIL_MAX_EFFECTIVE_POINTS);
  const liveFallbackMs = parseIsoMs(input.liveAt);

  const liveAirById = new Map<string, MilTrailLiveAircraftFix>();
  for (const fix of input.liveAircraft ?? []) {
    const key = (fix?.hex ?? "").trim().toLowerCase();
    if (key) liveAirById.set(key, fix);
  }
  const liveShipById = new Map<string, MilTrailLiveShipFix>();
  for (const fix of input.liveShips ?? []) {
    const key = (fix?.mmsi ?? "").trim();
    if (key) liveShipById.set(key, fix);
  }

  const air: EffectiveMilTrack[] = [];
  for (const track of input.aircraft ?? []) {
    const id = (track?.hex ?? "").trim().toLowerCase();
    if (!id) continue;
    let points = normalizeTrackPoints(track.points, { nowMs, windowMs });
    const fix = liveAirById.get(id);
    if (fix) {
      let fixMs = parseIsoMs(fix.timestamp) ?? liveFallbackMs ?? nowMs;
      if (fixMs > nowMs) fixMs = nowMs;
      points = appendLivePoint(points, { lat: Number(fix.lat), lng: Number(fix.lng), atMs: fixMs }, maxPoints);
    }
    if (points.length === 0) continue;
    const registration = (track.registration ?? "").trim() || null;
    air.push({
      id,
      kind: "aircraft",
      label: cleanLabel(track.callsign) ?? registration ?? id.toUpperCase(),
      registration,
      points,
    });
  }

  const ships: EffectiveMilTrack[] = [];
  for (const track of input.ships ?? []) {
    const id = (track?.mmsi ?? "").trim();
    if (!id) continue;
    let points = normalizeTrackPoints(track.points, { nowMs, windowMs });
    const fix = liveShipById.get(id);
    if (fix) {
      let fixMs = parseIsoMs(fix.timestamp) ?? liveFallbackMs ?? nowMs;
      if (fixMs > nowMs) fixMs = nowMs;
      points = appendLivePoint(points, { lat: Number(fix.lat), lng: Number(fix.lng), atMs: fixMs }, maxPoints);
    }
    if (points.length === 0) continue;
    ships.push({
      id,
      kind: "ship",
      label: cleanLabel(track.shipName) ?? id,
      registration: null,
      points,
    });
  }

  const latest = (t: EffectiveMilTrack) => t.points[t.points.length - 1]!.atMs;
  air.sort((a, b) => latest(b) - latest(a));
  ships.sort((a, b) => latest(b) - latest(a));
  return {
    aircraft: air.slice(0, Math.max(0, input.maxAircraftTracks ?? MIL_TRAIL_MAX_AIRCRAFT_TRACKS)),
    ships: ships.slice(0, Math.max(0, input.maxShipTracks ?? MIL_TRAIL_MAX_SHIP_TRACKS)),
  };
}

/* ── 꼬리선 선분 · GeoJSON ───────────────────────────────────────────── */

/**
 * 트랙들을 점 하나씩 잇는 짧은 선분으로 쪼갠다. 각 선분은 불투명도(opacity)를 가진다.
 * - 갭·속도·날짜변경선 조건을 넘으면 선분 자체를 만들지 않는다 (새 구간)
 * - 선분 불투명도 = 양 끝 점 감쇠의 평균 (새 끝 = 1.0, 창 끝 = 0.0)
 */
export function buildMilTrailSegments(
  tracks: readonly EffectiveMilTrack[] | null | undefined,
  nowMs: number,
  windowMs: number = MIL_TRAIL_WINDOW_MS,
  maxSegments: number = MIL_TRAIL_MAX_SEGMENT_FEATURES,
): MilTrailSegment[] {
  const segments: MilTrailSegment[] = [];
  if (!Array.isArray(tracks) || tracks.length === 0) return segments;
  for (const track of tracks) {
    if (!track || !Array.isArray(track.points) || track.points.length < 2) continue;
    for (let i = 1; i < track.points.length; i += 1) {
      const a = track.points[i - 1]!;
      const b = track.points[i]!;
      if (!canConnectTrailPoints(a, b, track.kind)) continue;
      const opacity =
        (pointFadeOpacity(a.atMs, nowMs, windowMs) + pointFadeOpacity(b.atMs, nowMs, windowMs)) / 2;
      if (opacity < MIL_TRAIL_MIN_OPACITY) continue;
      if (greatCircleKm(a, b) < 0.05) continue; // 제자리 관측 — 선분 없음
      segments.push({
        trackKind: track.kind,
        id: track.id,
        coordinates: [
          [round5(a.lng), round5(a.lat)],
          [round5(b.lng), round5(b.lat)],
        ],
        opacity: Math.round(opacity * 1000) / 1000,
      });
      if (segments.length >= maxSegments) return segments;
    }
  }
  return segments;
}

/** 꼬리선 GeoJSON — 피처 하나가 선분 하나(opacity 는 피처 속성) */
export function buildMilTrailsGeoJson(
  tracks: readonly EffectiveMilTrack[] | null | undefined,
  nowMs: number,
  windowMs: number = MIL_TRAIL_WINDOW_MS,
): GeoJSON.FeatureCollection {
  const segments = buildMilTrailSegments(tracks ?? [], nowMs, windowMs);
  return {
    type: "FeatureCollection",
    features: segments.map((seg) => ({
      type: "Feature",
      geometry: { type: "LineString", coordinates: seg.coordinates },
      properties: {
        kind: "mil-trail",
        trackKind: seg.trackKind,
        id: seg.id,
        opacity: seg.opacity,
      },
    })),
  };
}

/* ── 대치·근접 관측 지점 ─────────────────────────────────────────────── */

/** 같은 시각 창 — 두 관측 시각의 차가 이보다 작아야 "동시에" 로 본다 */
export const STANDOFF_TIME_WINDOW_MINUTES = 45;
export const STANDOFF_TIME_WINDOW_MS = STANDOFF_TIME_WINDOW_MINUTES * 60_000;
/** 근접 거리 문턱 (km) — 항공기 대 항공기 80 · 항공기 대 함정 80 · 함정 대 함정 40 */
export const STANDOFF_MAX_DISTANCE_KM = { airAir: 80, airSea: 80, seaSea: 40 } as const;
/** 이 반경 안의 근접 지점은 하나로 묶어 링이 겹치지 않게 한다 (km) */
export const STANDOFF_MIN_SEPARATION_KM = 80;
export const STANDOFF_MAX_RESULTS = 24;

function standoffThreshold(aKind: "aircraft" | "ship", bKind: "aircraft" | "ship"): number {
  if (aKind === "ship" && bKind === "ship") return STANDOFF_MAX_DISTANCE_KM.seaSea;
  if (aKind === "aircraft" && bKind === "aircraft") return STANDOFF_MAX_DISTANCE_KM.airAir;
  return STANDOFF_MAX_DISTANCE_KM.airSea;
}

function midpointLatLng(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): { lat: number; lng: number } {
  let lngB = b.lng;
  const d = b.lng - a.lng;
  if (d > 180) lngB -= 360;
  else if (d < -180) lngB += 360;
  let lng = (a.lng + lngB) / 2;
  if (lng > 180) lng -= 360;
  if (lng < -180) lng += 360;
  return { lat: (a.lat + b.lat) / 2, lng };
}

function closestApproach(
  aPoints: readonly EffectiveTrailPoint[],
  bPoints: readonly EffectiveTrailPoint[],
  maxKm: number,
  timeWindowMs: number,
): { a: EffectiveTrailPoint; b: EffectiveTrailPoint; km: number } | null {
  let best: { a: EffectiveTrailPoint; b: EffectiveTrailPoint; km: number } | null = null;
  let j0 = 0;
  for (const a of aPoints) {
    while (j0 < bPoints.length && bPoints[j0]!.atMs < a.atMs - timeWindowMs) j0 += 1;
    for (let j = j0; j < bPoints.length; j += 1) {
      const b = bPoints[j]!;
      if (b.atMs > a.atMs + timeWindowMs) break;
      const km = greatCircleKm(a, b);
      if (km <= maxKm && (!best || km < best.km)) best = { a, b, km };
    }
  }
  return best;
}

/**
 * 대치·근접 관측 지점 탐지.
 * 서로 다른 진영으로 **식별된** 트랙 쌍만, 같은 시각 창 안에서 문턱 거리 이내에
 * 가장 가까웠던 한 지점을 만든다. 진영 미상(국적 미판독)은 아예 후보에서 뺀다.
 */
export function detectMilStandoffs(
  tracks: readonly EffectiveMilTrack[] | null | undefined,
  options: {
    timeWindowMs?: number;
    maxResults?: number;
    minSeparationKm?: number;
    /** 테스트용 거리 문턱 덮어쓰기 (없으면 종류별 기본 문턱) */
    maxDistanceKm?: number;
  } = {},
): MilStandoff[] {
  const list = (tracks ?? []).filter((t): t is EffectiveMilTrack => Boolean(t && t.points.length > 0));
  if (list.length < 2) return [];

  type Eligible = { track: EffectiveMilTrack; nat: NationalityInfo; faction: TrackFaction };
  const eligible: Eligible[] = [];
  for (const track of list) {
    const nat =
      track.kind === "aircraft"
        ? nationalityForAircraft(track.registration)
        : nationalityFromMmsi(track.id);
    const faction = factionOfIso2(nat.code);
    if (!faction || !nat.code) continue; // 진영 미상 — 가짜 대치 금지
    eligible.push({ track, nat, faction });
  }
  if (eligible.length < 2) return [];

  const timeWindowMs = options.timeWindowMs ?? STANDOFF_TIME_WINDOW_MS;
  const maxResults = Math.max(1, options.maxResults ?? STANDOFF_MAX_RESULTS);
  const minSep = options.minSeparationKm ?? STANDOFF_MIN_SEPARATION_KM;

  type Candidate = {
    aIdx: number;
    bIdx: number;
    aPoint: EffectiveTrailPoint;
    bPoint: EffectiveTrailPoint;
    km: number;
    lat: number;
    lng: number;
    atMs: number;
    tone: "air" | "sea";
  };
  const candidates: Candidate[] = [];
  for (let i = 0; i < eligible.length; i += 1) {
    for (let j = i + 1; j < eligible.length; j += 1) {
      const A = eligible[i]!;
      const B = eligible[j]!;
      if (A.faction === B.faction) continue;
      const threshold =
        options.maxDistanceKm ?? standoffThreshold(A.track.kind, B.track.kind);
      const hit = closestApproach(A.track.points, B.track.points, threshold, timeWindowMs);
      if (!hit) continue;
      const mid = midpointLatLng(hit.a, hit.b);
      candidates.push({
        aIdx: i,
        bIdx: j,
        aPoint: hit.a,
        bPoint: hit.b,
        km: hit.km,
        lat: mid.lat,
        lng: mid.lng,
        atMs: Math.max(hit.a.atMs, hit.b.atMs),
        tone: A.track.kind === "aircraft" && B.track.kind === "aircraft" ? "air" : "sea",
      });
    }
  }
  if (candidates.length === 0) return [];

  candidates.sort((x, y) => x.km - y.km || y.atMs - x.atMs);
  const accepted: Candidate[] = [];
  for (const c of candidates) {
    if (accepted.length >= maxResults) break;
    let tooClose = false;
    for (const s of accepted) {
      if (greatCircleKm({ lat: s.lat, lng: s.lng }, { lat: c.lat, lng: c.lng }) < minSep) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;
    accepted.push(c);
  }
  accepted.sort((x, y) => y.atMs - x.atMs);

  const participant = (
    e: Eligible,
    p: EffectiveTrailPoint,
  ): MilStandoffParticipant => ({
    kind: e.track.kind,
    id: e.track.id,
    label: e.track.label,
    countryCode: e.nat.code ?? "",
    countryNameKo: e.nat.nameKo,
    countryNameEn: e.nat.nameEn,
    faction: e.faction,
    lat: round5(p.lat),
    lng: round5(p.lng),
    at: new Date(p.atMs).toISOString(),
  });

  return accepted.map((c, index) => ({
    id: `standoff-${index + 1}`,
    lat: round5(c.lat),
    lng: round5(c.lng),
    distanceKm: Math.round(c.km * 10) / 10,
    at: new Date(c.atMs).toISOString(),
    tone: c.tone,
    a: participant(eligible[c.aIdx]!, c.aPoint),
    b: participant(eligible[c.bIdx]!, c.bPoint),
  }));
}

/** 대치·근접 링 GeoJSON — index 로 MilStandoff 배열을 찾는다 */
export function buildMilStandoffGeoJson(
  standoffs: readonly MilStandoff[] | null | undefined,
): GeoJSON.FeatureCollection {
  const list = Array.isArray(standoffs) ? standoffs : [];
  return {
    type: "FeatureCollection",
    features: list.map((s, index) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [s.lng, s.lat] },
      properties: {
        index,
        id: s.id,
        tone: s.tone,
        color: s.tone === "air" ? MIL_STANDOFF_AIR_COLOR : MIL_STANDOFF_SEA_COLOR,
      },
    })),
  };
}

/* ── D1 이력 행 → 트랙 묶기 (서버 라우트용) ─────────────────────────── */

export type AircraftHistoryRow = {
  hex: string;
  callsign?: string | null;
  registration?: string | null;
  type?: string | null;
  lat: number;
  lng: number;
  sampledAt: string;
};

export type ShipHistoryRow = {
  mmsi: string;
  shipName?: string | null;
  lat: number;
  lng: number;
  sampledAt: string;
};

function pushHistoryPoint(
  entry: { points: Map<string, MilTrailPoint>; latestMs: number },
  lat: number,
  lng: number,
  sampledAt: string,
): void {
  const atMs = parseIsoMs(sampledAt);
  if (atMs == null) return;
  const at = new Date(atMs).toISOString();
  entry.points.set(at, { lat: round5(lat), lng: round5(lng), at });
  if (atMs > entry.latestMs) entry.latestMs = atMs;
}

function sortedPointsFromEntry(entry: { points: Map<string, MilTrailPoint> }, maxPoints: number): MilTrailPoint[] {
  const points = [...entry.points.values()].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  return points.length > maxPoints ? points.slice(-maxPoints) : points;
}

/** `adsb_track_history` 행들 → hex 별 트랙 (시간순 · 최신 관측 순 정렬) */
export function groupAircraftHistoryRows(
  rows: readonly AircraftHistoryRow[] | null | undefined,
  maxPoints: number = MIL_TRAIL_MAX_HISTORY_POINTS,
): MilAircraftTrack[] {
  if (!Array.isArray(rows) || rows.length === 0) return [];
  const byHex = new Map<
    string,
    {
      points: Map<string, MilTrailPoint>;
      latestMs: number;
      callsign: string | null;
      registration: string | null;
      type: string | null;
    }
  >();
  for (const row of rows) {
    if (!row) continue;
    const hex = (row.hex ?? "").trim().toLowerCase();
    if (!hex) continue;
    const lat = Number(row.lat);
    const lng = Number(row.lng);
    if (!isValidCoord(lat, lng)) continue;
    const atMs = parseIsoMs(row.sampledAt);
    if (atMs == null) continue;
    let entry = byHex.get(hex);
    if (!entry) {
      entry = { points: new Map(), latestMs: -Infinity, callsign: null, registration: null, type: null };
      byHex.set(hex, entry);
    }
    pushHistoryPoint(entry, lat, lng, row.sampledAt);
    if (atMs >= entry.latestMs) {
      entry.callsign = cleanLabel(row.callsign) ?? entry.callsign;
      entry.registration = (row.registration ?? "").trim() || entry.registration;
      entry.type = (row.type ?? "").trim() || entry.type;
    }
  }
  const out: MilAircraftTrack[] = [];
  for (const [hex, entry] of byHex) {
    const points = sortedPointsFromEntry(entry, maxPoints);
    if (points.length === 0) continue;
    out.push({
      hex,
      callsign: entry.callsign,
      registration: entry.registration,
      type: entry.type,
      points,
    });
  }
  out.sort((a, b) => (b.points[b.points.length - 1]!.at > a.points[a.points.length - 1]!.at ? 1 : -1));
  return out;
}

/** `ais_position_history` 행들 → mmsi 별 트랙 (시간순 · 최신 관측 순 정렬) */
export function groupShipHistoryRows(
  rows: readonly ShipHistoryRow[] | null | undefined,
  maxPoints: number = MIL_TRAIL_MAX_HISTORY_POINTS,
): MilShipTrack[] {
  if (!Array.isArray(rows) || rows.length === 0) return [];
  const byMmsi = new Map<
    string,
    { points: Map<string, MilTrailPoint>; latestMs: number; shipName: string | null }
  >();
  for (const row of rows) {
    if (!row) continue;
    const mmsi = (row.mmsi ?? "").trim();
    if (!mmsi) continue;
    const lat = Number(row.lat);
    const lng = Number(row.lng);
    if (!isValidCoord(lat, lng)) continue;
    const atMs = parseIsoMs(row.sampledAt);
    if (atMs == null) continue;
    let entry = byMmsi.get(mmsi);
    if (!entry) {
      entry = { points: new Map(), latestMs: -Infinity, shipName: null };
      byMmsi.set(mmsi, entry);
    }
    pushHistoryPoint(entry, lat, lng, row.sampledAt);
    if (atMs >= entry.latestMs) {
      entry.shipName = cleanLabel(row.shipName) ?? entry.shipName;
    }
  }
  const out: MilShipTrack[] = [];
  for (const [mmsi, entry] of byMmsi) {
    const points = sortedPointsFromEntry(entry, maxPoints);
    if (points.length === 0) continue;
    out.push({ mmsi, shipName: entry.shipName, points });
  }
  out.sort((a, b) => (b.points[b.points.length - 1]!.at > a.points[a.points.length - 1]!.at ? 1 : -1));
  return out;
}
