/**
 * 「원형 체공(Racetrack / Holding Pattern)」 감지 — 같은 상공을 반복해서 도는 기체를
 * 관측 좌표 시계열만으로 찾는 순수 모듈.
 *
 * 공중급유 대기(orbit)·ISR 정찰기는 직선 통과가 아니라 한 지점 주변을 되도는 궤적으로 남는다.
 * 합성·보간한 점은 쓰지 않고 호출측이 넘긴 실제 관측 좌표만 본다.
 *
 * 판정에 쓰는 값
 *  - 누적 회전량(`cumulativeTurnDeg`): 중심에서 본 기체 방위각의 부호 있는 누적 변화(unwrap)의
 *    절대값. 한 바퀴면 360°, 1.5바퀴면 540°. 궤적에 heading이 있으면 heading의 unwrap 누적 변화와
 *    비교해 더 큰 값을 쓴다.
 *  - 바운딩 반경(`radiusKm`): 중심에서 가장 먼 점까지의 거리.
 *  - 관측 시간(`durationMinutes`), 점 수(`pointCount`), 고도.
 *
 * 안전장치
 *  - 점 < minPoints(6) 또는 관측 시간 < minDurationMinutes(20분) → 판정하지 않는다.
 *  - 고도 < minAltitudeFt(8,000ft) 점은 버린다 — 공항 이착륙 장주(場周) 오탐 제외.
 *  - 반경 < minRadiusKm(3km, GPS 흔들림) 또는 > maxRadiusKm(150km, 직선 통과) → 제외.
 *  - 시간 간격 > maxGapMinutes(90분)인 곳에서 끊어 구간을 따로 본다.
 *  - 고도가 확인되지 않은 점이 섞이면 confidence를 possible_orbit으로 낮춘다.
 *    고도가 확인된 점이 minPoints 미만이면 판정하지 않는다(requireAltitude 기본 true).
 *
 * 국가·지역 하드코딩 없음. React·네트워크·저장소 없음.
 */

export type RacetrackPoint = {
  lat: number;
  lng: number;
  /** ISO 8601 문자열 또는 에폭 밀리초(1e11 미만 숫자는 초로 본다) */
  timestamp: string | number;
  heading?: number | null;
  callsign?: string | null;
  type?: string | null;
  /** 고도(ft). null·undefined면 미확인 */
  altitude?: number | null;
};

export type RacetrackTrackInput = {
  aircraftId: string;
  points: ReadonlyArray<RacetrackPoint>;
};

export type RacetrackTrackPointsByAircraft =
  | Readonly<Record<string, ReadonlyArray<RacetrackPoint>>>
  | ReadonlyArray<RacetrackTrackInput>;

export type RacetrackDetectorOptions = {
  minPoints?: number;
  minDurationMinutes?: number;
  minAltitudeFt?: number;
  minCumulativeTurnDeg?: number;
  /** 이 이상 회전하고 고도가 확인되면 observed_orbit */
  observedTurnDeg?: number;
  maxRadiusKm?: number;
  minRadiusKm?: number;
  maxGapMinutes?: number;
  /** true면 고도가 확인된 점이 minPoints 미만인 궤적은 판정하지 않는다 */
  requireAltitude?: boolean;
};

export type ResolvedRacetrackOptions = {
  minPoints: number;
  minDurationMinutes: number;
  minAltitudeFt: number;
  minCumulativeTurnDeg: number;
  observedTurnDeg: number;
  maxRadiusKm: number;
  minRadiusKm: number;
  maxGapMs: number;
  requireAltitude: boolean;
};

export const RACETRACK_DEFAULTS = {
  minPoints: 6,
  minDurationMinutes: 20,
  minAltitudeFt: 8_000,
  minCumulativeTurnDeg: 360,
  observedTurnDeg: 540,
  maxRadiusKm: 150,
  minRadiusKm: 3,
  maxGapMinutes: 90,
  requireAltitude: true,
} as const;

export type RacetrackConfidence = "observed_orbit" | "possible_orbit";

export type RacetrackPattern = {
  id: string;
  aircraftId: string;
  callsign: string | null;
  type: string | null;
  center: { lat: number; lng: number };
  radiusKm: number;
  cumulativeTurnDeg: number;
  durationMinutes: number;
  pointCount: number;
  confidence: RacetrackConfidence;
  /** cumulativeTurnDeg / 360, 소수 첫째 자리 */
  loops: number;
  /** 시작점과 끝점 사이 거리(km) */
  returnKm: number;
  startAt: string;
  endAt: string;
  minAltitudeFt: number | null;
  maxAltitudeFt: number | null;
  /** 모든 점의 고도가 minAltitudeFt 이상으로 확인됐는가 */
  altitudeVerified: boolean;
};

type CleanPoint = {
  lat: number;
  lng: number;
  ts: number;
  heading: number | null;
  altitude: number | null;
  callsign: string | null;
  type: string | null;
};

type AugPoint = CleanPoint & { lngU: number };

const EARTH_RADIUS_KM = 6371.0088;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function finiteOr(value: unknown, fallback: number): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function positiveOr(value: unknown, fallback: number): number {
  const n = finiteOr(value, fallback);
  return n > 0 ? n : fallback;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** 두 좌표 사이 대권 거리(km, haversine) */
export function greatCircleKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const p1 = toRad(a.lat);
  const p2 = toRad(b.lat);
  const dp = toRad(b.lat - a.lat);
  const dl = toRad(b.lng - a.lng);
  const h =
    Math.sin(dp / 2) * Math.sin(dp / 2) +
    Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** from → to 초기 방위각(도, 0~360, 북=0) */
export function bearingDeg(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number },
): number {
  const p1 = toRad(from.lat);
  const p2 = toRad(to.lat);
  const dl = toRad(to.lng - from.lng);
  const y = Math.sin(dl) * Math.cos(p2);
  const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
  const deg = (Math.atan2(y, x) * 180) / Math.PI;
  return (deg + 360) % 360;
}

/** 연속 각도 차이를 (-180, 180]으로 접는다 */
export function unwrapDelta(deltaDeg: number): number {
  let d = deltaDeg % 360;
  if (d > 180) d -= 360;
  if (d <= -180) d += 360;
  return d;
}

function unwrapLng(lng: number, ref: number): number {
  let d = lng - ref;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return ref + d;
}

function normalizeLng(lng: number): number {
  const n = ((lng + 180) % 360 + 360) % 360 - 180;
  return n === -180 ? 180 : n;
}

function toMs(timestamp: string | number): number | null {
  if (typeof timestamp === "number") {
    if (!Number.isFinite(timestamp)) return null;
    return timestamp < 1e11 ? timestamp * 1000 : timestamp;
  }
  if (typeof timestamp !== "string" || timestamp.trim().length === 0) return null;
  const ms = Date.parse(timestamp);
  return Number.isFinite(ms) ? ms : null;
}

function cleanText(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const t = value.trim();
  return t.length > 0 ? t : null;
}

export function resolveRacetrackOptions(
  options: RacetrackDetectorOptions = {},
): ResolvedRacetrackOptions {
  const minPoints = Math.max(3, Math.round(positiveOr(options.minPoints, RACETRACK_DEFAULTS.minPoints)));
  const minCumulativeTurnDeg = positiveOr(
    options.minCumulativeTurnDeg,
    RACETRACK_DEFAULTS.minCumulativeTurnDeg,
  );
  let observedTurnDeg = positiveOr(options.observedTurnDeg, RACETRACK_DEFAULTS.observedTurnDeg);
  if (observedTurnDeg < minCumulativeTurnDeg) observedTurnDeg = minCumulativeTurnDeg;
  const minRadiusKm = positiveOr(options.minRadiusKm, RACETRACK_DEFAULTS.minRadiusKm);
  let maxRadiusKm = positiveOr(options.maxRadiusKm, RACETRACK_DEFAULTS.maxRadiusKm);
  if (maxRadiusKm < minRadiusKm) maxRadiusKm = minRadiusKm;
  return {
    minPoints,
    minDurationMinutes: positiveOr(options.minDurationMinutes, RACETRACK_DEFAULTS.minDurationMinutes),
    minAltitudeFt: finiteOr(options.minAltitudeFt, RACETRACK_DEFAULTS.minAltitudeFt),
    minCumulativeTurnDeg,
    observedTurnDeg,
    maxRadiusKm,
    minRadiusKm,
    maxGapMs: positiveOr(options.maxGapMinutes, RACETRACK_DEFAULTS.maxGapMinutes) * 60_000,
    requireAltitude: options.requireAltitude !== false,
  };
}

function normalizeTracks(input: RacetrackTrackPointsByAircraft): RacetrackTrackInput[] {
  if (Array.isArray(input)) {
    return (input as ReadonlyArray<RacetrackTrackInput>).filter(
      (t): t is RacetrackTrackInput => Boolean(t && typeof t.aircraftId === "string" && Array.isArray(t.points)),
    );
  }
  const record = input as Readonly<Record<string, ReadonlyArray<RacetrackPoint>>>;
  return Object.entries(record ?? {}).map(([aircraftId, points]) => ({
    aircraftId,
    points: Array.isArray(points) ? points : [],
  }));
}

function cleanPoints(points: ReadonlyArray<RacetrackPoint>): CleanPoint[] {
  const out: CleanPoint[] = [];
  for (const p of points) {
    if (!p) continue;
    const lat = Number(p.lat);
    const lng = Number(p.lng);
    const ts = toMs(p.timestamp);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || ts == null) continue;
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) continue;
    const headingRaw = p.heading == null ? null : Number(p.heading);
    const heading =
      headingRaw != null && Number.isFinite(headingRaw) ? ((headingRaw % 360) + 360) % 360 : null;
    const altRaw = p.altitude == null ? null : Number(p.altitude);
    const altitude = altRaw != null && Number.isFinite(altRaw) ? altRaw : null;
    out.push({
      lat,
      lng,
      ts,
      heading,
      altitude,
      callsign: cleanText(p.callsign),
      type: cleanText(p.type),
    });
  }
  out.sort((a, b) => a.ts - b.ts);
  const dedup: CleanPoint[] = [];
  for (const p of out) {
    if (dedup.length > 0 && dedup[dedup.length - 1].ts === p.ts) continue;
    dedup.push(p);
  }
  return dedup;
}

function splitSegments(points: CleanPoint[], maxGapMs: number): CleanPoint[][] {
  if (points.length === 0) return [];
  const segments: CleanPoint[][] = [];
  let current: CleanPoint[] = [points[0]!];
  for (let i = 1; i < points.length; i += 1) {
    const p = points[i]!;
    const prev = points[i - 1]!;
    if (p.ts - prev.ts > maxGapMs) {
      segments.push(current);
      current = [p];
    } else {
      current.push(p);
    }
  }
  segments.push(current);
  return segments;
}

function evaluateSegment(
  aircraftId: string,
  seg: CleanPoint[],
  opts: ResolvedRacetrackOptions,
): RacetrackPattern | null {
  if (seg.length < opts.minPoints) return null;
  const first = seg[0]!;
  const last = seg[seg.length - 1]!;
  const durationMinutes = (last.ts - first.ts) / 60_000;
  if (durationMinutes < opts.minDurationMinutes) return null;

  const altKnownPoints = seg.filter((p) => p.altitude != null);
  if (opts.requireAltitude && altKnownPoints.length < opts.minPoints) return null;

  // 경도가 날짜변경선을 넘을 수 있으니 첫 점 기준으로 펴서 중심을 낸다
  const refLng = first.lng;
  const pts: AugPoint[] = seg.map((p) => ({ ...p, lngU: unwrapLng(p.lng, refLng) }));
  let sumLat = 0;
  let sumLng = 0;
  for (const p of pts) {
    sumLat += p.lat;
    sumLng += p.lngU;
  }
  const center = { lat: sumLat / pts.length, lng: normalizeLng(sumLng / pts.length) };

  let radiusKm = 0;
  for (const p of pts) {
    const d = greatCircleKm(center, p);
    if (d > radiusKm) radiusKm = d;
  }
  if (radiusKm > opts.maxRadiusKm || radiusKm < opts.minRadiusKm) return null;

  // 중심에서 본 방위각의 부호 있는 누적 변화(unwrap)
  let prevAz: number | null = null;
  let bearingNet = 0;
  for (const p of pts) {
    if (greatCircleKm(center, p) < 0.5) continue; // 중심 위 — 방위각 불명
    const az = bearingDeg(center, p);
    if (prevAz != null) bearingNet += unwrapDelta(az - prevAz);
    prevAz = az;
  }
  const bearingTurnDeg = Math.abs(bearingNet);

  // heading(track)이 대부분 있으면 unwrap 누적 변화를 견줘 더 큰 쪽을 쓴다
  let headingTurnDeg: number | null = null;
  const headings = pts.filter((p) => p.heading != null).map((p) => p.heading as number);
  if (headings.length >= Math.max(4, Math.ceil(pts.length * 0.6))) {
    let prevH: number | null = null;
    let headingNet = 0;
    for (const h of headings) {
      if (prevH != null) headingNet += unwrapDelta(h - prevH);
      prevH = h;
    }
    headingTurnDeg = Math.abs(headingNet);
  }

  const cumulativeTurnDeg = round1(Math.max(bearingTurnDeg, headingTurnDeg ?? 0));
  if (cumulativeTurnDeg < opts.minCumulativeTurnDeg) return null;

  const altitudeVerified = altKnownPoints.length === seg.length;
  const confidence: RacetrackConfidence =
    cumulativeTurnDeg >= opts.observedTurnDeg && altitudeVerified
      ? "observed_orbit"
      : "possible_orbit";

  let callsign: string | null = null;
  let type: string | null = null;
  for (const p of pts) {
    if (p.callsign) callsign = p.callsign;
    if (p.type) type = p.type;
  }

  const altitudes = altKnownPoints.map((p) => p.altitude as number);
  const startIso = new Date(first.ts).toISOString();
  const endIso = new Date(last.ts).toISOString();
  return {
    id: `${aircraftId}:${startIso}`,
    aircraftId,
    callsign,
    type,
    center: { lat: round2(center.lat), lng: round2(center.lng) },
    radiusKm: round1(radiusKm),
    cumulativeTurnDeg,
    durationMinutes: round1(durationMinutes),
    pointCount: seg.length,
    confidence,
    loops: round1(cumulativeTurnDeg / 360),
    returnKm: round1(greatCircleKm(first, last)),
    startAt: startIso,
    endAt: endIso,
    minAltitudeFt: altitudes.length > 0 ? Math.min(...altitudes) : null,
    maxAltitudeFt: altitudes.length > 0 ? Math.max(...altitudes) : null,
    altitudeVerified,
  };
}

function comparePatterns(a: RacetrackPattern, b: RacetrackPattern): number {
  if (a.confidence !== b.confidence) return a.confidence === "observed_orbit" ? -1 : 1;
  if (a.cumulativeTurnDeg !== b.cumulativeTurnDeg) {
    return b.cumulativeTurnDeg - a.cumulativeTurnDeg;
  }
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/**
 * 기체별 관측 좌표 시계열에서 원형 체공 궤적을 찾는다.
 *
 * 입력은 `{ [hex]: point[] }` 또는 `[{ aircraftId, points }]`.
 * 반환은 `observed_orbit`을 먼저, 같은 등급이면 누적 회전량이 큰 순으로 세운다.
 */
export function detectRacetrackPatterns(
  trackPointsByAircraft: RacetrackTrackPointsByAircraft,
  options: RacetrackDetectorOptions = {},
): RacetrackPattern[] {
  const opts = resolveRacetrackOptions(options);
  const tracks = normalizeTracks(trackPointsByAircraft);
  const patterns: RacetrackPattern[] = [];
  for (const track of tracks) {
    const pts = cleanPoints(track.points);
    if (pts.length < opts.minPoints) continue;
    // 저고도 점(공항 장주)은 버린다. 고도 미확인(null)은 남겨 두고 confidence로 낮춘다
    const altitudeFiltered = pts.filter(
      (p) => p.altitude == null || p.altitude >= opts.minAltitudeFt,
    );
    if (altitudeFiltered.length < opts.minPoints) continue;
    for (const seg of splitSegments(altitudeFiltered, opts.maxGapMs)) {
      const pattern = evaluateSegment(track.aircraftId, seg, opts);
      if (pattern) patterns.push(pattern);
    }
  }
  patterns.sort(comparePatterns);
  return patterns;
}
