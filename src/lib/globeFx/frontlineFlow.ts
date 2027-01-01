/**
 * 전선 점선 흐름 — 확대했을 때 활전선(defense-line) 위로 미세한 점이 선을 따라 흐른다.
 *
 * 전선 경계 레이어가 실제로 들고 있는 선 지오메트리(우크라이나 전선 GeoJSON, role="defense-line")만 쓴다.
 * 그릴 선이 없으면 아무것도 그리지 않는다. 약한 기기·모션 줄이기·저줌에서는 비운다.
 *
 * 점의 위치는 선 위를 균등하게 나눈 분율의 주기 이동이다 — 실제 진격 방향·속도를 주장하지 않는다.
 */

import { isValidFxPoint } from "./bus";
import type { FxFeature } from "./model";

export const FRONTLINE_FLOW_MIN_ZOOM = 6.5;
export const FRONTLINE_FLOW_GAP_MS = 110;
/** 점 하나가 선을 한 바퀴 도는 시간 (ms, 시작값) */
export const FRONTLINE_FLOW_CYCLE_MS = 7_000;
export const FRONTLINE_FLOW_COLOR = "#7dd3fc";
export const FRONTLINE_FLOW_MAX_PATHS = 40;
export const FRONTLINE_FLOW_MAX_FEATURES = 120;
const MAX_VERTICES = 3_000;

export type FrontlineFlowPath = {
  pts: [lng: number, lat: number][];
  /** 누적 길이(경위도 근사 도 단위) — 마지막 값이 전체 길이 */
  cum: number[];
  total: number;
};

type Geom = { type?: string; coordinates?: unknown };
type FeatureLike = { properties?: Record<string, unknown> | null; geometry?: Geom | null };
type CollectionLike = { type?: string; features?: unknown };

function isLngLat(pair: unknown): pair is [number, number] {
  if (!Array.isArray(pair) || pair.length < 2) return false;
  const lng = Number(pair[0]);
  const lat = Number(pair[1]);
  return Number.isFinite(lng) && Number.isFinite(lat) && Math.abs(lng) <= 180 && Math.abs(lat) <= 90;
}

function makePath(coords: readonly unknown[]): FrontlineFlowPath | null {
  const pts: [number, number][] = [];
  for (const c of coords) {
    if (!isLngLat(c)) continue;
    const prev = pts[pts.length - 1];
    if (prev && prev[0] === c[0] && prev[1] === c[1]) continue;
    pts.push([c[0], c[1]]);
  }
  if (pts.length < 2) return null;
  const cum: number[] = [0];
  let total = 0;
  for (let i = 1; i < pts.length; i += 1) {
    const [lng0, lat0] = pts[i - 1]!;
    const [lng1, lat1] = pts[i]!;
    const cos = Math.cos((((lat0 + lat1) / 2) * Math.PI) / 180);
    total += Math.hypot((lng1 - lng0) * Math.max(0.1, cos), lat1 - lat0);
    cum.push(total);
  }
  if (total <= 0) return null;
  return { pts, cum, total };
}

/** 전선 GeoJSON에서 활전선(role="defense-line") LineString만 꺼낸다 */
export function extractFrontlineFlowPaths(fc: unknown): FrontlineFlowPath[] {
  const collection = fc as CollectionLike | null | undefined;
  const features = collection?.features;
  if (!Array.isArray(features)) return [];
  const out: FrontlineFlowPath[] = [];
  let vertices = 0;
  for (const f of features as FeatureLike[]) {
    if (out.length >= FRONTLINE_FLOW_MAX_PATHS || vertices >= MAX_VERTICES) break;
    const role = f?.properties?.role;
    if (role !== "defense-line") continue;
    const geom = f.geometry;
    if (!geom || !Array.isArray(geom.coordinates)) continue;
    if (geom.type === "LineString") {
      const p = makePath(geom.coordinates as unknown[]);
      if (p) {
        out.push(p);
        vertices += p.pts.length;
      }
    } else if (geom.type === "MultiLineString") {
      for (const line of geom.coordinates as unknown[]) {
        if (out.length >= FRONTLINE_FLOW_MAX_PATHS || vertices >= MAX_VERTICES) break;
        if (!Array.isArray(line)) continue;
        const p = makePath(line);
        if (p) {
          out.push(p);
          vertices += p.pts.length;
        }
      }
    }
  }
  return out;
}

function pointAt(path: FrontlineFlowPath, frac: number): [lat: number, lng: number] | null {
  const f = Math.min(1, Math.max(0, frac)) * path.total;
  let lo = 0;
  let hi = path.cum.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (path.cum[mid]! <= f) lo = mid;
    else hi = mid;
  }
  const a = path.pts[lo]!;
  const b = path.pts[hi]!;
  const span = path.cum[hi]! - path.cum[lo]!;
  const t = span > 0 ? (f - path.cum[lo]!) / span : 0;
  const lng = a[0] + (b[0] - a[0]) * t;
  const lat = a[1] + (b[1] - a[1]) * t;
  if (!isValidFxPoint(lat, lng)) return null;
  return [lat, lng];
}

/** 활전선 위를 흐르는 점 피처. 약한 기기·모션 줄이기·저줌·선 없음이면 빈 배열 */
export function buildFrontlineFlowFeatures(
  paths: readonly FrontlineFlowPath[],
  now: number,
  zoom: number,
  ctx: { lite?: boolean; reduced?: boolean } = {},
): FxFeature[] {
  if (ctx.lite === true || ctx.reduced === true) return [];
  if (!Number.isFinite(zoom) || zoom < FRONTLINE_FLOW_MIN_ZOOM) return [];
  if (paths.length === 0) return [];
  const out: FxFeature[] = [];
  for (let pi = 0; pi < paths.length && out.length < FRONTLINE_FLOW_MAX_FEATURES; pi += 1) {
    const path = paths[pi]!;
    const n = Math.min(14, Math.max(2, Math.ceil(path.total * 2)));
    const offset = (pi % 5) / 5;
    for (let k = 0; k < n && out.length < FRONTLINE_FLOW_MAX_FEATURES; k += 1) {
      const frac = ((now / FRONTLINE_FLOW_CYCLE_MS) + offset + k / n) % 1;
      const pt = pointAt(path, frac);
      if (!pt) continue;
      const fade = Math.sin(frac * Math.PI);
      out.push({
        type: "Feature",
        properties: { r: 1.55, f: 0.72 * fade, a: 0, w: 0, b: 0.3, c: FRONTLINE_FLOW_COLOR },
        geometry: { type: "Point", coordinates: [pt[1], pt[0]] },
      });
    }
  }
  return out;
}

/* ── 컴포넌트 밖 저장소 ───────────────────────────────────────────── */

let paths: FrontlineFlowPath[] = [];
let lastSource: unknown = null;
const listeners = new Set<() => void>();

export function setGlobeFxFrontlines(fc: unknown): void {
  if (fc === lastSource) return;
  lastSource = fc;
  paths = extractFrontlineFlowPaths(fc);
  for (const l of [...listeners]) {
    try {
      l();
    } catch {
      /* 구독자 오류 무시 */
    }
  }
}

export function getGlobeFxFrontlines(): readonly FrontlineFlowPath[] {
  return paths;
}

export function subscribeGlobeFxFrontlines(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function resetGlobeFxFrontlinesForTest(): void {
  paths = [];
  lastSource = null;
  listeners.clear();
}
