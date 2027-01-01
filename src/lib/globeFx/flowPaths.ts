/**
 * 케이블·항로 빛 알갱이 흐름 — 해저케이블·해상 항로 레이어가 실제로 그린 선 지오메트리 위로
 * 아주 미세한 저채도 빛 알갱이가 천천히(4~10초 주기) 흐른다.
 *
 * 선은 화면이 이미 받아 둔 경로 자료(`submarine-cables` · `shipping-lanes`)만 쓴다. 없는 선을 만들지 않는다.
 * 전송 속도나 용량을 말하지 않는다 — 방향은 선이 그려진 좌표 순서를 따른다.
 * 약한 기기·모션 줄이기에서는 비운다.
 */

import { fxSeed, type FxFeature } from "./model";

export const FLOW_PATH_LANE_COLOR = "#9fb7c9";
export const FLOW_PATH_CABLE_COLOR = "#a5c8ff";
export const FLOW_PATH_MAX_LANES = 60;
export const FLOW_PATH_MAX_CABLES = 40;
export const FLOW_PATH_LANE_MIN_MS = 4_000;
export const FLOW_PATH_LANE_SPAN_MS = 6_000;
export const FLOW_PATH_CABLE_MIN_MS = 6_000;
export const FLOW_PATH_CABLE_SPAN_MS = 4_000;
export const FLOW_PATH_GAP_MS = 220;
const MAX_VERTICES_PER_PATH = 400;

export type FlowPathKind = "lane" | "cable";

export type FlowPath = {
  id: string;
  kind: FlowPathKind;
  pts: [lng: number, lat: number][];
  cum: number[];
  total: number;
};

type PathLike = { id?: string; kind?: string; points?: unknown };
type PointLike = { lat?: unknown; lng?: unknown };

function toFlowPath(raw: PathLike, kind: FlowPathKind, fallbackId: string): FlowPath | null {
  const points = raw?.points;
  if (!Array.isArray(points)) return null;
  const pts: [number, number][] = [];
  for (const p of points as PointLike[]) {
    if (pts.length >= MAX_VERTICES_PER_PATH) break;
    const lat = Number(p?.lat);
    const lng = Number(p?.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) continue;
    const prev = pts[pts.length - 1];
    if (prev && prev[0] === lng && prev[1] === lat) continue;
    pts.push([lng, lat]);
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
  return { id: typeof raw.id === "string" && raw.id ? raw.id : fallbackId, kind, pts, cum, total };
}

/** 경로 목록에서 실제 선만 꺼낸다. 종류가 맞지 않거나 점이 모자라면 버린다 */
export function extractFlowPaths(
  paths: readonly PathLike[] | null | undefined,
  kind: FlowPathKind,
): FlowPath[] {
  if (!Array.isArray(paths)) return [];
  const max = kind === "lane" ? FLOW_PATH_MAX_LANES : FLOW_PATH_MAX_CABLES;
  const out: FlowPath[] = [];
  for (let i = 0; i < paths.length && out.length < max; i += 1) {
    const raw = paths[i];
    // 종류가 적혀 있는데 다른 종류면 버린다(항로 목록에 섞인 케이블 등)
    if (typeof raw?.kind === "string" && raw.kind.length > 0) {
      if (kind === "lane" && !raw.kind.includes("lane") && !raw.kind.includes("maritime")) continue;
      if (kind === "cable" && !raw.kind.includes("cable")) continue;
    }
    const p = toFlowPath(raw, kind, `${kind}-${i}`);
    if (p) out.push(p);
  }
  return out;
}

function pointAt(path: FlowPath, frac: number): [lng: number, lat: number] {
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
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

/** 선 위를 천천히 흐르는 빛 알갱이. 약한 기기·모션 줄이기면 빈 배열 */
export function buildFlowPathFeatures(
  paths: readonly FlowPath[],
  now: number,
  ctx: { lite?: boolean; reduced?: boolean } = {},
): FxFeature[] {
  if (ctx.lite === true || ctx.reduced === true) return [];
  if (paths.length === 0) return [];
  const out: FxFeature[] = [];
  for (const path of paths) {
    const isLane = path.kind === "lane";
    const period = isLane
      ? FLOW_PATH_LANE_MIN_MS + fxSeed(path.id, 1) * FLOW_PATH_LANE_SPAN_MS
      : FLOW_PATH_CABLE_MIN_MS + fxSeed(path.id, 1) * FLOW_PATH_CABLE_SPAN_MS;
    const offset = fxSeed(path.id, 2);
    // 긴 선은 알갱이 둘로 나눠 흐른다
    const grains = path.total > 3 ? 2 : 1;
    for (let g = 0; g < grains; g += 1) {
      const frac = ((now / period) + offset + g / grains) % 1;
      const [lng, lat] = pointAt(path, frac);
      if (!Number.isFinite(lng) || !Number.isFinite(lat)) continue;
      const fade = Math.sin(frac * Math.PI);
      out.push({
        type: "Feature",
        properties: {
          r: 1.25,
          f: (isLane ? 0.42 : 0.4) * fade,
          a: 0,
          w: 0,
          b: 0.45,
          c: isLane ? FLOW_PATH_LANE_COLOR : FLOW_PATH_CABLE_COLOR,
        },
        geometry: { type: "Point", coordinates: [lng, lat] },
      });
    }
  }
  return out;
}

/* ── 컴포넌트 밖 저장소 ───────────────────────────────────────────── */

let flowPaths: FlowPath[] = [];
let lastLanes: unknown = null;
let lastCables: unknown = null;
const listeners = new Set<() => void>();

export function setGlobeFxFlowPaths(lanes: readonly PathLike[] | null | undefined, cables: readonly PathLike[] | null | undefined): void {
  if (lanes === lastLanes && cables === lastCables) return;
  lastLanes = lanes;
  lastCables = cables;
  flowPaths = [...extractFlowPaths(lanes, "lane"), ...extractFlowPaths(cables, "cable")];
  for (const l of [...listeners]) {
    try {
      l();
    } catch {
      /* 구독자 오류 무시 */
    }
  }
}

export function getGlobeFxFlowPaths(): readonly FlowPath[] {
  return flowPaths;
}

export function subscribeGlobeFxFlowPaths(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function resetGlobeFxFlowPathsForTest(): void {
  flowPaths = [];
  lastLanes = null;
  lastCables = null;
  listeners.clear();
}
