/**
 * 예측시장(폴리마켓) 급등·급락의 평시 대비 배수 — 「5분 만에 3%p」가 그 마켓에서 평소의 몇 배인가.
 *
 * 원천
 *  - `/api/polymarket/history?tokenId=…&interval=1d&pins=0` (Data API 무료 가격 시계열).
 *  - 추가 유료 API 호출 0원. 급변 카드가 뜬 마켓 하나에 대해서만 한 번 읽는다.
 *
 * 계산
 *  - 24시간 시계열에서 같은 창(기본 5분) 간격의 |확률 변화| 표본을 만든다.
 *  - 지금 급변의 |변화|(|delta|)를 표본 평균·표준편차와 비교해 배수(×N.N)·Z를 낸다.
 *  - 표본이 minSamples(기본 12)보다 적으면 숫자를 만들지 않고 `collecting`(기준선 수집 중).
 *
 * 한계
 *  - 시계열 점 간격이 5분보다 성기면 창 조건(0.75~2배)을 벗어나는 점은 표본에서 뺀다.
 *  - 시계열은 24시간(1일)만 본다 — 「24시간 기준」으로 표시한다.
 */

import type { PolymarketHistoryPoint } from "@/lib/polymarket/types";
import { computeSignalBaseline, type SignalBaseline } from "@/lib/signalBaseline";

/** 급변 판정 창과 같은 5분 */
export const SPIKE_BASELINE_WINDOW_MS = 5 * 60_000;
/** 배수를 만들 최소 표본 수 */
export const SPIKE_BASELINE_MIN_SAMPLES = 12;
/** 기준선 창(일) — 1일 시계열 */
export const SPIKE_BASELINE_WINDOW_DAYS = 1;

export type SpikeBaselinePoint = { t: number; p: number };

/** 시계열 점 정리 — 유한한 시각·확률만, 시각순·중복 시각은 마지막 값 */
export function cleanSpikeHistoryPoints(points: readonly unknown[]): SpikeBaselinePoint[] {
  const byTime = new Map<number, number>();
  for (const raw of points) {
    if (!raw || typeof raw !== "object") continue;
    const rec = raw as Partial<PolymarketHistoryPoint>;
    const t = typeof rec.t === "number" && Number.isFinite(rec.t) ? rec.t : null;
    const p = typeof rec.p === "number" && Number.isFinite(rec.p) ? rec.p : null;
    if (t == null || p == null || p < 0 || p > 1) continue;
    byTime.set(t, p);
  }
  return [...byTime.entries()].sort((a, b) => a[0] - b[0]).map(([t, p]) => ({ t, p }));
}

/**
 * 같은 창(windowMs) 간격의 |확률 변화| 표본.
 * 각 점 j에서 «j − windowMs 이하의 가장 가까운 점» i를 찾아 |p_j − p_i|를 모은다.
 * 점 간격이 창과 너무 다르면(0.75배 미만·2배 초과) 표본에서 뺀다 — 창이 다르면 비교가 아니다.
 */
export function windowMoveSamples(
  points: readonly SpikeBaselinePoint[],
  windowMs: number = SPIKE_BASELINE_WINDOW_MS,
): number[] {
  const out: number[] = [];
  if (!Array.isArray(points) || points.length < 2 || !(windowMs > 0)) return out;
  let i = 0;
  for (let j = 1; j < points.length; j += 1) {
    const target = points[j]!.t - windowMs;
    while (i + 1 < j && points[i + 1]!.t <= target) i += 1;
    const dt = points[j]!.t - points[i]!.t;
    if (dt < windowMs * 0.75 || dt > windowMs * 2) continue;
    out.push(Math.abs(points[j]!.p - points[i]!.p));
  }
  return out;
}

/**
 * 급변 폭(|delta|)을 24시간 5분 변화 표본과 비교한 배수·Z.
 * 표본이 모자라면 `collecting`, 시계열이 비었으면 `collecting`(0표본)을 돌려준다.
 */
export function computeSpikeMoveBaseline(
  rawPoints: readonly unknown[],
  currentDelta: number,
  opts: { windowMs?: number; minSamples?: number; windowDays?: number; maxSamples?: number } = {},
): SignalBaseline {
  const points = cleanSpikeHistoryPoints(rawPoints);
  const samples = windowMoveSamples(points, opts.windowMs ?? SPIKE_BASELINE_WINDOW_MS);
  return computeSignalBaseline({
    current: Math.abs(currentDelta),
    samples,
    windowDays: opts.windowDays ?? SPIKE_BASELINE_WINDOW_DAYS,
    minSamples: opts.minSamples ?? SPIKE_BASELINE_MIN_SAMPLES,
    maxSamples: opts.maxSamples ?? 120,
  });
}
