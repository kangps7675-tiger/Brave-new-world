/**
 * 발사지 → 착탄지 호 — 두 실제 좌표가 모두 있는 사건만 대권 호로 잇는다.
 *
 * 지금 살아 있는 피드 가운데 발사지와 착탄지 좌표를 함께 주는 소스는 없다(공식 미사일 발표 자료는
 * 과거 정적 기록뿐이다). 그래서 이 모듈은 조건부 트리거만 갖는다: `emitFxArc`에 양끝 좌표가
 * 실제로 들어오고 둘 다 유효할 때만 그리고, 아무것도 들어오지 않으면 조용히 있는다.
 * 출발지나 도착지를 추정해서 만들지 않는다.
 *
 * 경로는 구면 대권 보간(가짜 궤적·가짜 탄도 높이가 아니다). 숫자는 시작값이다.
 */

import { isValidFxPoint } from "./bus";
import type { FxFeature } from "./model";

export type FxArcEvent = {
  id: string;
  fromLat: number;
  fromLng: number;
  toLat: number;
  toLng: number;
  at: number;
  sev: 1 | 2 | 3;
};

export const FX_ARC_MS = 2_800;
export const FX_ARC_MAX = 3;
/** 호를 이루는 점 개수 */
export const FX_ARC_SAMPLES = 26;
export const FX_ARC_SEEN_MAX = 80;

const ARC_COLOR: Record<1 | 2 | 3, string> = { 3: "#ff4d3d", 2: "#ff9a3d", 1: "#ffd08a" };

/**
 * 단위 구 위 구면 선형 보간(SLERP). 반대편(사이각≈π)이거나 계산이 불안정하면 경도·위도 선형 보간으로 물러난다.
 * t=0이면 from, t=1이면 to.
 */
export function greatCirclePoint(
  fromLat: number,
  fromLng: number,
  toLat: number,
  toLng: number,
  t: number,
): [lat: number, lng: number] {
  const k = Number.isFinite(t) ? Math.min(1, Math.max(0, t)) : 0;
  const toRad = Math.PI / 180;
  const aLat = fromLat * toRad;
  const aLng = fromLng * toRad;
  const bLat = toLat * toRad;
  const bLng = toLng * toRad;
  const ax = Math.cos(aLat) * Math.cos(aLng);
  const ay = Math.cos(aLat) * Math.sin(aLng);
  const az = Math.sin(aLat);
  const bx = Math.cos(bLat) * Math.cos(bLng);
  const by = Math.cos(bLat) * Math.sin(bLng);
  const bz = Math.sin(bLat);
  const dot = Math.min(1, Math.max(-1, ax * bx + ay * by + az * bz));
  const omega = Math.acos(dot);
  if (omega < 1e-6 || Math.PI - omega < 1e-4) {
    return [fromLat + (toLat - fromLat) * k, fromLng + (toLng - fromLng) * k];
  }
  const sinO = Math.sin(omega);
  const wa = Math.sin((1 - k) * omega) / sinO;
  const wb = Math.sin(k * omega) / sinO;
  const x = ax * wa + bx * wb;
  const y = ay * wa + by * wb;
  const z = az * wa + bz * wb;
  const lat = Math.atan2(z, Math.hypot(x, y)) / toRad;
  const lng = Math.atan2(y, x) / toRad;
  return [lat, lng];
}

export function isValidFxArc(arc: FxArcEvent): boolean {
  return isValidFxPoint(arc.fromLat, arc.fromLng) && isValidFxPoint(arc.toLat, arc.toLng);
}

/**
 * 호의 점 피처 — 진행에 따라 출발지에서 착탄지 쪽으로 호가 그려지고 머리점이 빛난다.
 * 약한 기기·모션 줄이기에서는 그리지 않는다.
 */
export function buildFxArcFeatures(
  arcs: readonly FxArcEvent[],
  now: number,
  ctx: { lite?: boolean; reduced?: boolean } = {},
): FxFeature[] {
  if (ctx.lite === true || ctx.reduced === true) return [];
  const out: FxFeature[] = [];
  for (const arc of arcs.slice(-FX_ARC_MAX)) {
    const age = now - arc.at;
    if (age < 0 || age > FX_ARC_MS) continue;
    if (!isValidFxArc(arc)) continue;
    const p = age / FX_ARC_MS;
    const reveal = 1 - (1 - p) ** 2;
    const color = ARC_COLOR[arc.sev];
    // 출발지 표식
    out.push({
      type: "Feature",
      properties: { r: 3.4, f: 0, a: 0.8 * (1 - p * 0.4), w: 1.2, b: 0, c: color },
      geometry: { type: "Point", coordinates: [arc.fromLng, arc.fromLat] },
    });
    const n = FX_ARC_SAMPLES;
    for (let i = 0; i < n; i += 1) {
      const t = i / (n - 1);
      if (t > reveal) break;
      const [lat, lng] = greatCirclePoint(arc.fromLat, arc.fromLng, arc.toLat, arc.toLng, t);
      const taper = 0.35 + 0.45 * t;
      out.push({
        type: "Feature",
        properties: { r: 1.35, f: 0.82 * taper * (1 - p * 0.35), a: 0, w: 0, b: 0.2, c: color },
        geometry: { type: "Point", coordinates: [lng, lat] },
      });
    }
    // 호의 머리 — 밝은 점
    const [hLat, hLng] = greatCirclePoint(arc.fromLat, arc.fromLng, arc.toLat, arc.toLng, reveal);
    out.push({
      type: "Feature",
      properties: { r: 2.6 + (1 - p) * 1.6, f: 0.92 * (1 - p * 0.4), a: 0, w: 0, b: 0.45, c: "#ffffff" },
      geometry: { type: "Point", coordinates: [hLng, hLat] },
    });
    // 도착했으면 착탄지에 옅은 고리
    if (reveal >= 0.985) {
      out.push({
        type: "Feature",
        properties: { r: 5 + p * 10, f: 0, a: 0.7 * (1 - p), w: 1.3, b: 0, c: color },
        geometry: { type: "Point", coordinates: [arc.toLng, arc.toLat] },
      });
    }
  }
  return out;
}

/* ── 컴포넌트 밖 저장소 ───────────────────────────────────────────── */

let arcs: FxArcEvent[] = [];
const seen = new Set<string>();
const listeners = new Set<() => void>();

/** 두 실제 좌표가 모두 유효한 호만 받는다. 같은 id는 한 번만 */
export function emitFxArc(arc: FxArcEvent, now: number = Date.now()): boolean {
  if (!arc || !isValidFxArc(arc) || seen.has(arc.id)) return false;
  seen.add(arc.id);
  if (seen.size > FX_ARC_SEEN_MAX) {
    const first = seen.values().next().value;
    if (first !== undefined) seen.delete(first);
  }
  arcs = [...arcs, { ...arc, at: Number.isFinite(arc.at) ? arc.at : now }]
    .filter((a) => now - a.at <= FX_ARC_MS)
    .slice(-FX_ARC_MAX);
  for (const l of [...listeners]) {
    try {
      l();
    } catch {
      /* 구독자 오류 무시 */
    }
  }
  return true;
}

export function getFxArcs(now: number = Date.now()): readonly FxArcEvent[] {
  if (arcs.length > 0 && arcs.every((a) => now - a.at > FX_ARC_MS)) arcs = [];
  return arcs;
}

export function hasActiveFxArcs(now: number = Date.now()): boolean {
  return arcs.some((a) => now - a.at >= 0 && now - a.at <= FX_ARC_MS);
}

export function subscribeFxArcs(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function resetFxArcsForTest(): void {
  arcs = [];
  seen.clear();
  listeners.clear();
}
