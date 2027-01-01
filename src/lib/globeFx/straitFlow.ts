/**
 * 해협 통항 입자 흐름 — AIS로 실제로 받은 배들의 침로(COG)·속도(SOG)에서
 * 해협마다 «지배적인 흐름 방향»을 계산해, 그 방향으로만 미세한 입자를 흘린다.
 *
 * 해협별 흐름 방향 자료는 따로 없다. 그래서 방향을 지어내지 않고, 해협 상자 안에 실제로
 * 들어와 있는 배들의 벡터 합으로만 정한다. 배가 없거나 침로가 서로 반반이면(합 < 문턱) 흐리지 않고 비운다.
 * 바다는 AIS 표본이라 전체 통항량이 아니다 — 입자 개수도 표본 수에 비례해 작게 둔다.
 *
 * 숫자(문턱·개수·속도)는 화면을 보고 잡은 값이 아니라 시작값이다.
 */

import { OBSERVE_GATE_BBOX } from "@/lib/cesiumStraitScene";
import { fxSeed, type FxFeature } from "./model";

export const STRAIT_FLOW_MIN_ZOOM = 4.2;
export const STRAIT_FLOW_MIN_VESSELS = 2;
export const STRAIT_FLOW_MIN_SPEED_KN = 2;
/** 벡터 합의 크기 / 속도 합 — 이보다 작으면 흐름 방향이 흐릿해 그리지 않는다 */
export const STRAIT_FLOW_MIN_RESULTANT = 0.35;
export const STRAIT_FLOW_MAX_PARTICLES = 8;
export const STRAIT_FLOW_COLOR = "#67e8f9";
/** 입자가 상자를 가로지르는 데 걸리는 시간 (ms) */
export const STRAIT_FLOW_TRAVERSE_MS = 9_000;

export type StraitFlow = {
  gateId: string;
  /** 흐르는 방위(도, 북=0 시계 방향) */
  dirDeg: number;
  /** 0~1 — 방향이 얼마나 한쪽으로 모였는가 */
  strength: number;
  /** 상자 안 실제 배 수 */
  count: number;
};

type VesselLike = {
  lat: number;
  lng: number;
  courseOverGround?: number | null;
  trueHeading?: number | null;
  speedOverGround?: number | null;
};

export type GateBox = { latMin: number; lngMin: number; latMax: number; lngMax: number };

export const STRAIT_FLOW_GATES: readonly { id: string; box: GateBox }[] = Object.entries(OBSERVE_GATE_BBOX).map(
  ([id, box]) => ({ id, box }),
);

/** 해협 상자 안 실제 AIS 배들의 침로·속도에서 흐름을 계산한다. 없으면 빈 배열 */
export function computeStraitFlows(vessels: readonly VesselLike[]): StraitFlow[] {
  const out: StraitFlow[] = [];
  for (const gate of STRAIT_FLOW_GATES) {
    const b = gate.box;
    let sumE = 0;
    let sumN = 0;
    let sumSpeed = 0;
    let count = 0;
    for (const v of vessels) {
      if (!Number.isFinite(v.lat) || !Number.isFinite(v.lng)) continue;
      if (v.lat < b.latMin || v.lat > b.latMax || v.lng < b.lngMin || v.lng > b.lngMax) continue;
      const heading = v.courseOverGround ?? v.trueHeading;
      const speed = v.speedOverGround;
      if (typeof heading !== "number" || !Number.isFinite(heading)) continue;
      if (typeof speed !== "number" || !Number.isFinite(speed) || speed < STRAIT_FLOW_MIN_SPEED_KN) continue;
      const rad = (heading * Math.PI) / 180;
      sumE += Math.sin(rad) * speed;
      sumN += Math.cos(rad) * speed;
      sumSpeed += speed;
      count += 1;
    }
    if (count < STRAIT_FLOW_MIN_VESSELS || sumSpeed <= 0) continue;
    const mag = Math.hypot(sumE, sumN);
    const resultant = mag / sumSpeed;
    if (resultant < STRAIT_FLOW_MIN_RESULTANT) continue;
    const dirDeg = ((Math.atan2(sumE, sumN) * 180) / Math.PI + 360) % 360;
    out.push({ gateId: gate.id, dirDeg, strength: resultant, count });
  }
  return out;
}

/** 해협 흐름 입자 — 실제 흐름 방향으로만 움직인다. 약한 기기·모션 줄이기·저줌에서는 비운다 */
export function buildStraitFlowFeatures(
  flows: readonly StraitFlow[],
  now: number,
  zoom: number,
  ctx: { lite?: boolean; reduced?: boolean } = {},
): FxFeature[] {
  if (ctx.lite === true || ctx.reduced === true) return [];
  if (!Number.isFinite(zoom) || zoom < STRAIT_FLOW_MIN_ZOOM) return [];
  const out: FxFeature[] = [];
  for (const flow of flows) {
    const gate = STRAIT_FLOW_GATES.find((g) => g.id === flow.gateId);
    if (!gate) continue;
    const b = gate.box;
    const cLat = (b.latMin + b.latMax) / 2;
    const cLng = (b.lngMin + b.lngMax) / 2;
    const cos = Math.max(0.2, Math.cos((cLat * Math.PI) / 180));
    const rad = (flow.dirDeg * Math.PI) / 180;
    const e = Math.sin(rad);
    const n = Math.cos(rad);
    // 상자 긴 변을 따라 이동하되 상자 밖으로 나가지 않게 짧은 구간만 쓴다
    const spanUnit = Math.min((b.latMax - b.latMin) / Math.max(0.15, Math.abs(n)), ((b.lngMax - b.lngMin) * cos) / Math.max(0.15, Math.abs(e)));
    const travel = Math.min(1.2, spanUnit * 0.85);
    const nParticles = Math.min(STRAIT_FLOW_MAX_PARTICLES, 2 + flow.count);
    for (let i = 0; i < nParticles; i += 1) {
      const seed = fxSeed(flow.gateId, i + 1);
      const lateral = (fxSeed(flow.gateId, i + 40) - 0.5) * 0.7;
      const phase = ((now / STRAIT_FLOW_TRAVERSE_MS) + seed) % 1;
      const along = (phase - 0.5) * travel;
      const lat = Math.max(b.latMin, Math.min(b.latMax, cLat + n * along + e * lateral * 0.3));
      const lng = Math.max(b.lngMin, Math.min(b.lngMax, cLng + (e * along - n * lateral * 0.3) / cos));
      const fade = Math.sin(phase * Math.PI);
      out.push({
        type: "Feature",
        properties: {
          r: 1.45,
          f: (0.32 + 0.34 * flow.strength) * fade,
          a: 0,
          w: 0,
          b: 0.25,
          c: STRAIT_FLOW_COLOR,
        },
        geometry: { type: "Point", coordinates: [lng, lat] },
      });
    }
  }
  return out;
}

/* ── 컴포넌트 밖 저장소 ───────────────────────────────────────────── */

let flows: StraitFlow[] = [];
const listeners = new Set<() => void>();

export function setGlobeFxStraitFlows(next: readonly StraitFlow[]): void {
  if (next.length === 0 && flows.length === 0) return;
  flows = next.slice();
  for (const l of [...listeners]) {
    try {
      l();
    } catch {
      /* 구독자 오류 무시 */
    }
  }
}

export function getGlobeFxStraitFlows(): readonly StraitFlow[] {
  return flows;
}

export function subscribeGlobeFxStraitFlows(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function resetGlobeFxStraitFlowsForTest(): void {
  flows = [];
  listeners.clear();
}
