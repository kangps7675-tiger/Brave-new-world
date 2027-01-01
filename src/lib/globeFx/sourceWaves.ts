/**
 * 지진·열점 물결 — USGS 지진과 NASA FIRMS 열점 소스마다 «새 건»의 기준선을 따로 들고,
 * 기준선 뒤에 새로 들어온 실제 좌표에만 동심 물결을 띄운다.
 *
 * 가짜 데이터 금지: 처음 받은 목록은 기준선으로만 기억하고 아무것도 띄우지 않는다.
 * 좌표가 없거나 깨진 건은 기준선에만 남기고 그리지 않는다. 소스가 아직 안 왔으면(available=false)
 * 기준선을 세우지 않는다 — 로딩 중 빈 목록을 기준선으로 삼으면 첫 응답이 전부 «새 건»이 된다.
 *
 * 숫자(반경·지속·문턱)는 화면을 보고 잡은 값이 아니라 시작값이다.
 */

import { isValidFxPoint } from "./bus";
import type { FxFeature } from "./model";

export type FxWaveKind = "quake" | "fire";

export type FxWaveEvent = {
  id: string;
  kind: FxWaveKind;
  lat: number;
  lng: number;
  /** 기준선 뒤 새로 받아들인 시각(epoch ms) */
  at: number;
  sev: 1 | 2 | 3;
};

/** 물결이 퍼지는 시간 */
export const FX_WAVE_MS = 2_600;
export const FX_WAVE_RINGS = 3;
export const FX_WAVE_RING_GAP_MS = 320;
/** 한 번에 띄우는 새 건 상한 — 화면이 물결로 덮이지 않게 */
export const FX_WAVE_MAX_PER_SOURCE = 4;
/** 열점 물결을 띄우는 최소 FRP(MW). 평소 플레어를 거르는 시작값 */
export const FX_WAVE_FIRE_MIN_FRP = 20;
/** 기준선에 기억하는 id 상한 */
export const FX_WAVE_BASELINE_MAX = 600;
/** 저장소가 들고 있는 물결 상한 */
export const FX_WAVE_STORE_MAX = 12;

export const WAVE_COLOR: Record<FxWaveKind, string> = { quake: "#7dd3fc", fire: "#ff9a3d" };

export type WaveQuakeInput = { id: string; lat: number; lng: number; magnitude?: number | null };
export type WaveFireInput = { id: string; lat: number; lng: number; frp?: number | null };

export type WaveSourceInput<T> = { available: boolean; items: readonly T[] };

export type WaveTrackerState = {
  quakePrimed: boolean;
  firePrimed: boolean;
  quakeIds: string[];
  fireIds: string[];
};

export function createWaveTracker(): WaveTrackerState {
  return { quakePrimed: false, firePrimed: false, quakeIds: [], fireIds: [] };
}

export function quakeWaveSeverity(magnitude: number | null | undefined): 1 | 2 | 3 {
  if (typeof magnitude !== "number" || !Number.isFinite(magnitude)) return 1;
  return magnitude >= 6.5 ? 3 : magnitude >= 5.8 ? 2 : 1;
}

export function fireWaveSeverity(frp: number | null | undefined): 1 | 2 | 3 {
  if (typeof frp !== "number" || !Number.isFinite(frp)) return 1;
  return frp >= 100 ? 3 : frp >= 50 ? 2 : 1;
}

/** 물결 한 겹 — 아직 안 시작했거나 끝났으면 null */
export function waveRing(
  ageMs: number,
  index: number,
  kind: FxWaveKind,
): { r: number; a: number; w: number } | null {
  const t = ageMs - index * FX_WAVE_RING_GAP_MS;
  if (t < 0 || t > FX_WAVE_MS) return null;
  const p = t / FX_WAVE_MS;
  const ease = 1 - (1 - p) ** 3;
  const maxR = kind === "quake" ? 46 : 34;
  return { r: 5 + maxR * ease, a: 0.62 * (1 - p) ** 1.5, w: 1.8 - 0.9 * p };
}

function appendBaseline(ids: readonly string[], next: readonly string[]): string[] {
  if (next.length === 0) return ids as string[];
  const merged = [...ids, ...next];
  return merged.length > FX_WAVE_BASELINE_MAX ? merged.slice(-FX_WAVE_BASELINE_MAX) : merged;
}

/**
 * 새 스냅숏을 받아 «기준선 뒤 새 건»만 물결로 돌려준다.
 * 소스마다 첫 가용 스냅숏은 기준선만 세운다(available=false면 아직 세우지 않는다).
 */
export function observeSourceWaves(
  state: WaveTrackerState,
  input: {
    quakes: WaveSourceInput<WaveQuakeInput>;
    fires: WaveSourceInput<WaveFireInput>;
  },
  now: number,
): { state: WaveTrackerState; waves: FxWaveEvent[] } {
  const waves: FxWaveEvent[] = [];
  let quakeIds = state.quakeIds;
  let fireIds = state.fireIds;
  let quakePrimed = state.quakePrimed;
  let firePrimed = state.firePrimed;

  if (input.quakes.available) {
    const items = input.quakes.items;
    if (!quakePrimed) {
      quakePrimed = true;
      quakeIds = appendBaseline(quakeIds, items.map((q) => q.id));
    } else {
      const known = new Set(quakeIds);
      const fresh = items.filter((q) => !known.has(q.id)).slice(0, FX_WAVE_MAX_PER_SOURCE);
      for (const q of fresh) {
        if (!isValidFxPoint(q.lat, q.lng)) continue;
        waves.push({
          id: `quake:${q.id}`,
          kind: "quake",
          lat: q.lat,
          lng: q.lng,
          at: now,
          sev: quakeWaveSeverity(q.magnitude),
        });
      }
      quakeIds = appendBaseline(quakeIds, fresh.map((q) => q.id));
    }
  }

  if (input.fires.available) {
    const items = input.fires.items;
    if (!firePrimed) {
      firePrimed = true;
      fireIds = appendBaseline(fireIds, items.map((f) => f.id));
    } else {
      const known = new Set(fireIds);
      const fresh = items.filter((f) => !known.has(f.id)).slice(0, FX_WAVE_MAX_PER_SOURCE);
      for (const f of fresh) {
        if (!isValidFxPoint(f.lat, f.lng)) continue;
        if (typeof f.frp !== "number" || !Number.isFinite(f.frp) || f.frp < FX_WAVE_FIRE_MIN_FRP) continue;
        waves.push({
          id: `fire:${f.id}`,
          kind: "fire",
          lat: f.lat,
          lng: f.lng,
          at: now,
          sev: fireWaveSeverity(f.frp),
        });
      }
      fireIds = appendBaseline(fireIds, fresh.map((f) => f.id));
    }
  }

  if (
    quakePrimed === state.quakePrimed &&
    firePrimed === state.firePrimed &&
    quakeIds === state.quakeIds &&
    fireIds === state.fireIds
  ) {
    return { state, waves };
  }
  return { state: { quakePrimed, firePrimed, quakeIds, fireIds }, waves };
}

/** 물결을 지도 점 피처로. 약한 기기에서는 그리지 않고, 모션 줄이기에서는 퍼지지 않는 한 겹만 남긴다 */
export function buildFxWaveFeatures(
  waves: readonly FxWaveEvent[],
  now: number,
  ctx: { lite?: boolean; reduced?: boolean } = {},
): FxFeature[] {
  if (ctx.lite === true) return [];
  const out: FxFeature[] = [];
  for (const w of waves.slice(-FX_WAVE_STORE_MAX)) {
    const age = now - w.at;
    if (age < 0 || age > FX_WAVE_MS) continue;
    const p = age / FX_WAVE_MS;
    const color = WAVE_COLOR[w.kind];
    if (ctx.reduced === true) {
      out.push({
        type: "Feature",
        properties: { r: 16, f: 0, a: 0.5 * (1 - p), w: 1, b: 0.2, c: color },
        geometry: { type: "Point", coordinates: [w.lng, w.lat] },
      });
      continue;
    }
    for (let i = 0; i < FX_WAVE_RINGS; i += 1) {
      const ring = waveRing(age, i, w.kind);
      if (!ring) continue;
      out.push({
        type: "Feature",
        properties: { r: ring.r, f: 0, a: ring.a, w: ring.w, b: 0.15, c: color },
        geometry: { type: "Point", coordinates: [w.lng, w.lat] },
      });
    }
    // 가운데 점 — 규모/FRP 세기가 클수록 조금 더 오래 남는다
    if (p < 0.45) {
      out.push({
        type: "Feature",
        properties: { r: 2 + w.sev * 0.7, f: 0.75 * (1 - p / 0.45), a: 0, w: 0, b: 0.3, c: color },
        geometry: { type: "Point", coordinates: [w.lng, w.lat] },
      });
    }
  }
  return out;
}

/* ── 컴포넌트 밖 저장소 ───────────────────────────────────────────── */

let waves: FxWaveEvent[] = [];
const waveListeners = new Set<() => void>();

export function getFxWaves(now: number = Date.now()): readonly FxWaveEvent[] {
  if (waves.length === 0) return waves;
  if (waves.every((w) => now - w.at > FX_WAVE_MS)) {
    waves = [];
    return waves;
  }
  return waves;
}

export function pushFxWaves(next: readonly FxWaveEvent[], now: number = Date.now()): number {
  if (next.length === 0) return 0;
  const seen = new Set(waves.map((w) => w.id));
  const accepted = next.filter((w) => {
    if (seen.has(w.id)) return false;
    if (!isValidFxPoint(w.lat, w.lng)) return false;
    seen.add(w.id);
    return true;
  });
  if (accepted.length === 0) return 0;
  waves = [...waves, ...accepted]
    .filter((w) => now - w.at <= FX_WAVE_MS)
    .slice(-FX_WAVE_STORE_MAX);
  for (const l of [...waveListeners]) {
    try {
      l();
    } catch {
      /* 한 구독자 오류가 다른 구독자를 막지 않는다 */
    }
  }
  return accepted.length;
}

export function subscribeFxWaves(listener: () => void): () => void {
  waveListeners.add(listener);
  return () => {
    waveListeners.delete(listener);
  };
}

/** 지금 물결이 도는 중인가 — 루프 갱신 간격 판단용 */
export function hasActiveFxWaves(now: number = Date.now()): boolean {
  return waves.some((w) => now - w.at >= 0 && now - w.at <= FX_WAVE_MS);
}

export function resetFxWavesForTest(): void {
  waves = [];
  waveListeners.clear();
}
