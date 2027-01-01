/**
 * 항공기·선박 꼬리 — 지금 받은 실제 위치·침로·속도에서 뒤쪽으로 짧은 꼬리 두 마디를 뻗는다.
 *
 * 항적 이력을 지어내지 않는다: 과거 경로를 저장한 자료가 없는 기체·선박은 «지금 침로와 속도»만으로
 * 방금 지나온 방향을 짧게 보여 줄 뿐이다(관측 이력이 아니다). 방위나 속도가 없으면 그리지 않는다.
 * 꼬리 길이는 실제 속도에 비례한다(항공 70초, 선박 7분을 간 거리, 상한을 둔다).
 *
 * 숫자는 화면을 보고 잡은 값이 아니라 시작값이다.
 */

import { isValidFxPoint } from "./bus";

export type FxTrafficTail = {
  id: string;
  kind: "air" | "ship";
  lat: number;
  lng: number;
  headingDeg: number;
  speedKn: number;
};

export const FX_TAIL_MAX_AIR = 140;
export const FX_TAIL_MAX_SHIP = 140;
export const FX_TAIL_AIR_BACK_SEC = 70;
export const FX_TAIL_SHIP_BACK_SEC = 420;
export const FX_TAIL_AIR_MAX_KM = 28;
export const FX_TAIL_SHIP_MAX_KM = 8;
export const FX_TAIL_AIR_MIN_KN = 40;
export const FX_TAIL_SHIP_MIN_KN = 0.8;
export const FX_TAIL_AIR_COLOR = "#bfdbfe";
export const FX_TAIL_SHIP_COLOR = "#f5c16c";

const EARTH_KM = 6371;

/** 위도·경도에서 방위(북=0, 시계 방향)로 distKm 떨어진 점 */
export function destinationPoint(lat: number, lng: number, bearingDeg: number, distKm: number): [lat: number, lng: number] {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || !Number.isFinite(bearingDeg) || !Number.isFinite(distKm) || distKm <= 0) {
    return [lat, lng];
  }
  const rad = Math.PI / 180;
  const d = distKm / EARTH_KM;
  const b = bearingDeg * rad;
  const lat1 = lat * rad;
  const lng1 = lng * rad;
  const lat2 = Math.asin(Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(b));
  const lng2 = lng1 + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(lat1), Math.cos(d) - Math.sin(lat1) * Math.sin(lat2));
  return [lat2 / rad, ((lng2 / rad + 540) % 360) - 180];
}

function tailDistanceKm(kind: "air" | "ship", speedKn: number): number {
  const backSec = kind === "air" ? FX_TAIL_AIR_BACK_SEC : FX_TAIL_SHIP_BACK_SEC;
  const maxKm = kind === "air" ? FX_TAIL_AIR_MAX_KM : FX_TAIL_SHIP_MAX_KM;
  const km = speedKn * 1.852 * (backSec / 3600);
  return Math.min(maxKm, Math.max(0.2, km));
}

export type FxTrafficFeature = {
  type: "Feature";
  properties: { c: string; a: number; w: number };
  geometry: { type: "LineString"; coordinates: [[number, number], [number, number]] };
};

/** 꼬리 두 마디(가까운 쪽 밝게, 먼 쪽 옅게). 약한 기기에서는 비운다 */
export function buildTrafficTailFeatures(
  tails: readonly FxTrafficTail[],
  ctx: { lite?: boolean } = {},
): { type: "FeatureCollection"; features: FxTrafficFeature[] } {
  if (ctx.lite === true) return { type: "FeatureCollection", features: [] };
  const features: FxTrafficFeature[] = [];
  let air = 0;
  let ship = 0;
  for (const t of tails) {
    if (t.kind === "air" ? air >= FX_TAIL_MAX_AIR : ship >= FX_TAIL_MAX_SHIP) continue;
    if (!isValidFxPoint(t.lat, t.lng)) continue;
    if (!Number.isFinite(t.headingDeg) || !Number.isFinite(t.speedKn)) continue;
    if (t.kind === "air" && t.speedKn < FX_TAIL_AIR_MIN_KN) continue;
    if (t.kind === "ship" && t.speedKn < FX_TAIL_SHIP_MIN_KN) continue;
    const km = tailDistanceKm(t.kind, t.speedKn);
    // 침로의 반대쪽으로 꼬리를 뻗는다
    const back = (t.headingDeg + 180) % 360;
    const [midLat, midLng] = destinationPoint(t.lat, t.lng, back, km * 0.45);
    const [endLat, endLng] = destinationPoint(t.lat, t.lng, back, km);
    const color = t.kind === "air" ? FX_TAIL_AIR_COLOR : FX_TAIL_SHIP_COLOR;
    features.push({
      type: "Feature",
      properties: { c: color, a: 0.5, w: 1.7 },
      geometry: { type: "LineString", coordinates: [[t.lng, t.lat], [midLng, midLat]] },
    });
    features.push({
      type: "Feature",
      properties: { c: color, a: 0.2, w: 1 },
      geometry: { type: "LineString", coordinates: [[midLng, midLat], [endLng, endLat]] },
    });
    if (t.kind === "air") air += 1;
    else ship += 1;
  }
  return { type: "FeatureCollection", features };
}

type AircraftLike = {
  id?: string;
  hex?: string;
  lat: number;
  lng: number;
  track?: number | null;
  trueHeading?: number | null;
  magHeading?: number | null;
  groundSpeed?: number | null;
  onGround?: boolean | null;
};

type VesselLike = {
  id: string;
  lat: number;
  lng: number;
  courseOverGround?: number | null;
  trueHeading?: number | null;
  speedOverGround?: number | null;
};

function pickHeading(...values: Array<number | null | undefined>): number | null {
  for (const v of values) if (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 360) return v;
  return null;
}

/** 피드 목록 → 꼬리 목록. 실제 방위·속도가 있는 것만 남긴다 */
export function collectTrafficTails(
  aircraft: readonly AircraftLike[],
  vessels: readonly VesselLike[],
): FxTrafficTail[] {
  const out: FxTrafficTail[] = [];
  for (const a of aircraft) {
    if (a.onGround === true) continue;
    if (!isValidFxPoint(a.lat, a.lng)) continue;
    const heading = pickHeading(a.track, a.trueHeading, a.magHeading);
    const speed = a.groundSpeed;
    if (heading == null || typeof speed !== "number" || !Number.isFinite(speed)) continue;
    if (speed < FX_TAIL_AIR_MIN_KN) continue;
    out.push({ id: `air:${a.hex ?? a.id ?? `${a.lat},${a.lng}`}`, kind: "air", lat: a.lat, lng: a.lng, headingDeg: heading, speedKn: speed });
  }
  for (const v of vessels) {
    if (!isValidFxPoint(v.lat, v.lng)) continue;
    const heading = pickHeading(v.courseOverGround, v.trueHeading);
    const speed = v.speedOverGround;
    if (heading == null || typeof speed !== "number" || !Number.isFinite(speed)) continue;
    if (speed < FX_TAIL_SHIP_MIN_KN) continue;
    out.push({ id: `ship:${v.id}`, kind: "ship", lat: v.lat, lng: v.lng, headingDeg: heading, speedKn: speed });
  }
  return out;
}

/* ── 컴포넌트 밖 저장소 ───────────────────────────────────────────── */

let tails: FxTrafficTail[] = [];
const listeners = new Set<() => void>();

export function setGlobeFxTrafficTails(next: readonly FxTrafficTail[]): void {
  if (next.length === 0 && tails.length === 0) return;
  tails = next.slice();
  for (const l of [...listeners]) {
    try {
      l();
    } catch {
      /* 구독자 오류 무시 */
    }
  }
}

export function getGlobeFxTrafficTails(): readonly FxTrafficTail[] {
  return tails;
}

export function subscribeGlobeFxTrafficTails(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function resetGlobeFxTrafficTailsForTest(): void {
  tails = [];
  listeners.clear();
}
