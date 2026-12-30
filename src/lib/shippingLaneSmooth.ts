/**
 * 해상 항로(shipping-lane) 표시용 연속화 — 2026-12-27 「해상항로 레이어는 끊어지게 말고 부드럽게」.
 *
 * 원인(실측, public/data/shipping-lanes.json 239구간 · 28,766좌표):
 *  - 세그먼트 길이 p99 2.44° · 최대 53.7° — 1° 넘는 직선 척추가 579개. MapLibre 지구본(globe)은
 *    꼭짓점을 구면에 투영한 뒤 **직선(chord)** 으로 잇기 때문에 긴 선분의 중간이 구면 아래로
 *    숨거나 각지게 꺾여 보인다.
 *  - 꺾임각 16° 초과 코너 700여 개.
 *  - 좌표 자체는 Benden(2022) CC BY 4.0 원본 그대로(육지 A*·재설계 없음).
 *
 * 그래서 **새 항로를 만들지 않고** 원본 선분 위에서만 세 가지를 한다:
 *  1) 긴 선분 세분화 — 기존 선분을 같은 방향(경위도 직선, 날짜변경선 wrap 안전)으로 ≤0.5° 간격으로 쪼갠다.
 *     (지도 투영에서 선이 구면을 따라가게 할 뿐, 평면 지도에서는 동일한 선)
 *  2) 꺾임 라운딩 — 16°~140° 코너에만, 인접 선분의 25%·최대 0.08° 반지름의 2차 베지어 필렛.
 *     필렛 위의 점과 변이 1° 육지 마스크(oceanRoute.segmentCrossesLand / isLandLngLat)에서
 *     육지로 걸리면 필렛을 포기하고 원본 꼭짓점을 그대로 둔다.
 *  3) 작은 틈 연속화 — 서로의 최근접 끝점이면서(상호 최근접) 0.002°~0.15° 사이로 벌어진 틈만,
 *     육지를 지나지 않을 때 상대 끝점 좌표를 덧붙여 선이 맞닿게 한다.
 *
 * 한계: 육지 판정은 공용 1° 격자 마스크라 그보다 가는 해안선(수 km)은 구분하지 못한다.
 * 필렛의 최대 컷 깊이는 0.08°(약 9 km)보다 작고 대부분 2~3 km 수준이다.
 */

import type { TransportPath, TransportPathPoint } from "@/data/geoTypes";
import { isLandLngLat } from "@/lib/landMask1deg";
import { segmentCrossesLand } from "@/lib/oceanRoute";

/** [lng, lat] */
export type ShippingLngLat = [lng: number, lat: number];

const DEG = Math.PI / 180;

/** 긴 선분을 쪼개는 최대 간격(도). 지구본에서 chord가 구면을 뚫지 않을 만큼 촘촘히 */
export const SHIPPING_DENSIFY_MAX_SEGMENT_DEG = 0.5;
/** 이보다 짧은 선분은 반복 분할하지 않는다(최대 360°급 안전판) */
const MAX_DENSIFY_STEPS = 720;

/** 꺾임 라운딩 최소·최대 회전각(도) — 완만한 굴곡은 그대로, 180° 되돌림 스파이크는 제외 */
export const SHIPPING_CORNER_MIN_TURN_DEG = 16;
export const SHIPPING_CORNER_MAX_TURN_DEG = 140;
/** 필렛 반지름 = 인접 선분 길이 × 비율 (두 선분 중 짧은 쪽 기준) */
export const SHIPPING_CORNER_FILLET_RATIO = 0.25;
/** 필렛 반지름 상한(도). 컷 깊이는 이보다 작다(직각 코너에서 ≈0.29×) */
export const SHIPPING_CORNER_MAX_FILLET_DEG = 0.08;
/** 이보다 작은 필렛은 시각 효과가 없어 건너뛴다 */
export const SHIPPING_CORNER_MIN_FILLET_DEG = 0.002;

/** 짧은 틈 연속화 — 상호 최근접 끝점 사이 거리 허용 범위(도) */
export const SHIPPING_GAP_BRIDGE_MIN_DEG = 0.002;
export const SHIPPING_GAP_BRIDGE_MAX_DEG = 0.15;

/** 좌표 중복 제거 기준(도) — 약 1 m */
const MIN_POINT_GAP_DEG = 1e-5;

function wrapDeltaLng(from: number, to: number): number {
  return ((to - from + 540) % 360) - 180;
}

/** 두 [lng, lat] 사이 각거리(도) — 경도는 위도 cos로 보정, 날짜변경선 wrap 안전 */
export function shippingSegmentDeg(a: ShippingLngLat, b: ShippingLngLat): number {
  const dLat = b[1] - a[1];
  const dLng = wrapDeltaLng(a[0], b[0]);
  const k = Math.cos(((a[1] + b[1]) / 2) * DEG);
  return Math.hypot(dLat, dLng * k);
}

function lerpLngLat(a: ShippingLngLat, b: ShippingLngLat, t: number): ShippingLngLat {
  const dLng = wrapDeltaLng(a[0], b[0]);
  let lng = a[0] + dLng * t;
  if (lng > 180) lng -= 360;
  if (lng < -180) lng += 360;
  return [lng, a[1] + (b[1] - a[1]) * t];
}

function pushIfDistinct(out: ShippingLngLat[], p: ShippingLngLat): void {
  const last = out[out.length - 1];
  if (last && shippingSegmentDeg(last, p) <= MIN_POINT_GAP_DEG) return;
  out.push(p);
}

/**
 * 원본 꼭짓점은 좌표를 그대로 남긴다 — 직전 세분화·필렛 점이 사실상 같은 자리(≤1e-5°)면
 * 그 점을 빼고 원본을 정확히 넣는다(업스트림 완전 중복 vertex는 하나만).
 */
function pushOriginal(out: ShippingLngLat[], p: ShippingLngLat): void {
  const last = out[out.length - 1];
  if (last) {
    const d = shippingSegmentDeg(last, p);
    if (d === 0) return;
    if (d <= MIN_POINT_GAP_DEG) {
      out.pop();
      const prev = out[out.length - 1];
      if (prev && shippingSegmentDeg(prev, p) === 0) return;
    }
  }
  out.push(p);
}

/** 코너 V에서의 꺾임각(0~180°) */
function cornerTurnDeg(a: ShippingLngLat, v: ShippingLngLat, b: ShippingLngLat): number {
  const k = Math.cos(v[1] * DEG);
  const inX = wrapDeltaLng(a[0], v[0]) * k;
  const inY = v[1] - a[1];
  const outX = wrapDeltaLng(v[0], b[0]) * k;
  const outY = b[1] - v[1];
  const inLen = Math.hypot(inX, inY);
  const outLen = Math.hypot(outX, outY);
  if (inLen < 1e-12 || outLen < 1e-12) return 0;
  const cos = (inX * outX + inY * outY) / (inLen * outLen);
  return (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI;
}

/**
 * 1) 긴 선분 세분화 — 기존 선분을 같은 방향으로 ≤maxSegmentDeg 간격의 점으로 나눈다.
 *    원본 꼭짓점은 그대로 남기고, 중간 점만 경위도 보간(날짜변경선 wrap 처리)해 끼워 넣는다.
 */
export function densifyShippingLanePoints(
  points: readonly ShippingLngLat[],
  maxSegmentDeg: number = SHIPPING_DENSIFY_MAX_SEGMENT_DEG,
): ShippingLngLat[] {
  if (points.length < 2) return points.slice();
  const out: ShippingLngLat[] = [points[0]!];
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const len = shippingSegmentDeg(a, b);
    const steps =
      len > maxSegmentDeg
        ? Math.min(MAX_DENSIFY_STEPS, Math.ceil(len / maxSegmentDeg))
        : 1;
    for (let s = 1; s < steps; s += 1) {
      pushIfDistinct(out, lerpLngLat(a, b, s / steps));
    }
    pushOriginal(out, b);
  }
  return out;
}

/** 코너 (a → v → b)의 필렛 점 목록. 육지로 걸리거나 각이 범위 밖이면 null(원본 유지) */
function cornerFillet(
  a: ShippingLngLat,
  v: ShippingLngLat,
  b: ShippingLngLat,
): ShippingLngLat[] | null {
  const turn = cornerTurnDeg(a, v, b);
  if (turn < SHIPPING_CORNER_MIN_TURN_DEG || turn > SHIPPING_CORNER_MAX_TURN_DEG) {
    return null;
  }
  const lenPrev = shippingSegmentDeg(a, v);
  const lenNext = shippingSegmentDeg(v, b);
  if (lenPrev <= 0 || lenNext <= 0) return null;
  const d = Math.min(
    SHIPPING_CORNER_FILLET_RATIO * lenPrev,
    SHIPPING_CORNER_FILLET_RATIO * lenNext,
    SHIPPING_CORNER_MAX_FILLET_DEG,
  );
  if (d < SHIPPING_CORNER_MIN_FILLET_DEG) return null;

  const aPrime = lerpLngLat(v, a, d / lenPrev);
  const bPrime = lerpLngLat(v, b, d / lenNext);

  // 2차 베지어(A′ → V → B′)를 V 기준 상대 경도로 계산 — 날짜변경선 근처도 안전
  const ax = wrapDeltaLng(v[0], aPrime[0]);
  const ay = aPrime[1] - v[1];
  const bx = wrapDeltaLng(v[0], bPrime[0]);
  const by = bPrime[1] - v[1];
  const at = (t: number): ShippingLngLat => {
    const w0 = (1 - t) * (1 - t);
    const w2 = t * t;
    let lng = v[0] + w0 * ax + w2 * bx;
    if (lng > 180) lng -= 360;
    if (lng < -180) lng += 360;
    return [lng, v[1] + w0 * ay + w2 * by];
  };

  const chain: ShippingLngLat[] = [aPrime, at(0.25), at(0.5), at(0.75), bPrime];
  // 육지 침범 검증 — 필렛 위 점과 변이 모두 공용 1° 육지 마스크에서 바다여야 채택
  for (const p of chain) {
    if (isLandLngLat(p[0], p[1])) return null;
  }
  for (let i = 1; i < chain.length; i += 1) {
    const p0 = chain[i - 1]!;
    const p1 = chain[i]!;
    if (
      segmentCrossesLand(
        { lng: p0[0], lat: p0[1] },
        { lng: p1[0], lat: p1[1] },
        4,
      )
    ) {
      return null;
    }
  }
  return chain;
}

/**
 * 2) 꺾임 라운딩 — 각 꼭짓점의 코너를 2차 베지어 필렛으로 바꾼다.
 *    인접 선분이 너무 짧거나 육지에 걸리면 원본 꼭짓점을 그대로 둔다.
 */
export function roundShippingLaneCorners(
  points: readonly ShippingLngLat[],
): ShippingLngLat[] {
  const n = points.length;
  if (n < 3) return points.slice();
  const out: ShippingLngLat[] = [points[0]!];
  for (let i = 1; i < n - 1; i += 1) {
    const a = points[i - 1]!;
    const v = points[i]!;
    const b = points[i + 1]!;
    const fillet = cornerFillet(a, v, b);
    if (!fillet) {
      pushOriginal(out, v);
      continue;
    }
    for (const p of fillet) pushIfDistinct(out, p);
  }
  pushOriginal(out, points[n - 1]!);
  return out;
}

function toLngLat(points: readonly TransportPathPoint[]): ShippingLngLat[] {
  return points.map((p) => [p.lng, p.lat]);
}

function fromLngLat(points: readonly ShippingLngLat[]): TransportPathPoint[] {
  return points.map(([lng, lat]) => ({ lat, lng }));
}

const smoothCache = new WeakMap<TransportPath, TransportPath>();

/** 해상 항로 한 구간 — 세분화 + 꺾임 라운딩(원본 vertex 보존·육지 침범 0 검증) */
export function smoothShippingLanePath(path: TransportPath): TransportPath {
  if (path.kind !== "shipping-lane" || !path.points || path.points.length < 2) {
    return path;
  }
  const cached = smoothCache.get(path);
  if (cached) return cached;
  const lngLat = toLngLat(path.points);
  const smoothed = roundShippingLaneCorners(densifyShippingLanePoints(lngLat));
  const next: TransportPath = { ...path, points: fromLngLat(smoothed) };
  smoothCache.set(path, next);
  return next;
}

type LaneEnd = { pi: number; side: "start" | "end"; pt: ShippingLngLat };

/** 틈 연결선이 육지를 지나지 않는지 — 양 끝점과 연결 변 모두 공용 1° 육지 마스크에서 바다여야 한다 */
export function shippingBridgeLandFree(a: ShippingLngLat, b: ShippingLngLat): boolean {
  if (isLandLngLat(a[0], a[1]) || isLandLngLat(b[0], b[1])) return false;
  return !segmentCrossesLand(
    { lng: a[0], lat: a[1] },
    { lng: b[0], lat: b[1] },
    6,
  );
}

/**
 * 3) 작은 틈 연속화 — 서로의 최근접 끝점(상호 최근접)이고 간격이 0.002°~0.15°이며
 *    연결선이 육지를 지나지 않을 때만, 상대 끝점 좌표를 덧붙여 선이 맞닿게 한다.
 *    원본 좌표는 옮기지 않고 끝점 하나만 잇는다(bbox는 원본 그대로 — 차이가 0.15° 미만).
 */
export function bridgeShippingLaneGaps(paths: TransportPath[]): TransportPath[] {
  const ends: LaneEnd[] = [];
  paths.forEach((path, pi) => {
    if (path.kind !== "shipping-lane" || !path.points || path.points.length < 2) return;
    const first = path.points[0]!;
    const last = path.points[path.points.length - 1]!;
    ends.push({ pi, side: "start", pt: [first.lng, first.lat] });
    ends.push({ pi, side: "end", pt: [last.lng, last.lat] });
  });
  if (ends.length < 2) return paths;

  const nearest: Array<{ j: number; d: number }> = ends.map((e, i) => {
    let best = { j: -1, d: Infinity };
    for (let j = 0; j < ends.length; j += 1) {
      if (j === i) continue;
      const other = ends[j]!;
      if (other.pi === e.pi) continue;
      const d = shippingSegmentDeg(e.pt, other.pt);
      if (d < best.d) best = { j, d };
    }
    return best;
  });

  const out = paths.slice();
  const copied = new Set<number>();
  const copyPoints = (pi: number): TransportPathPoint[] => {
    if (!copied.has(pi)) {
      out[pi] = { ...paths[pi]!, points: paths[pi]!.points.slice() };
      copied.add(pi);
    }
    return out[pi]!.points;
  };

  for (let i = 0; i < ends.length; i += 1) {
    const near = nearest[i]!;
    const j = near.j;
    if (j < 0 || j < i) continue;
    if (nearest[j]!.j !== i) continue;
    if (near.d < SHIPPING_GAP_BRIDGE_MIN_DEG || near.d > SHIPPING_GAP_BRIDGE_MAX_DEG) {
      continue;
    }
    const a = ends[i]!;
    const b = ends[j]!;
    if (!shippingBridgeLandFree(a.pt, b.pt)) continue;

    if (a.side === "end") {
      // A 끝에 B의 끝점을 덧붙인다 (B가 end든 start든 선이 맞닿는다)
      copyPoints(a.pi).push(fromLngLat([b.pt])[0]!);
    } else if (b.side === "end") {
      copyPoints(b.pi).push(fromLngLat([a.pt])[0]!);
    } else {
      // 둘 다 시작점 — B 앞에 A의 시작점을 붙여 맞닿게
      copyPoints(b.pi).unshift(fromLngLat([a.pt])[0]!);
    }
  }
  return out;
}

/** 여러 구간 일괄 — 각 구간 세분화·라운딩 후 작은 틈 연속화 */
export function smoothShippingLanes(paths: TransportPath[]): TransportPath[] {
  const smoothed = paths.map(smoothShippingLanePath);
  return bridgeShippingLaneGaps(smoothed);
}
