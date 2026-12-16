/**
 * 잠잠한 사안의 «시점 단위» 읽기.
 *
 * 24시간·1주 변동만으로는 «속보보다 먼저 올랐나, 속보 뒤에 안 움직였나»를 가를 수 없다.
 * 마켓의 분 단위 가격 이력과 속보가 들어온 시각을 맞대어 두 구간의 변동을 따로 잰다.
 *   앞 구간: 속보 3시간 전 → 속보 시각
 *   뒤 구간: 속보 시각 → 가장 최근 점
 *
 * 점이 모자라거나 시각이 너무 벌어지면 그 구간은 null이다(0으로 채우지 않는다).
 * 말할 수 있는 것은 «그 구간에서 값이 얼마 움직였다»까지이고, 원인은 말하지 않는다.
 * 속보 시각은 우리 수집기에 도착한 시각이라 실제 보도보다 늦을 수 있다.
 * 순수 함수만 둔다(React·네트워크 없음).
 */

import { pickPriceAt } from "@/lib/polymarket/trackRecord";
import type { PolymarketHistoryPoint } from "@/lib/polymarket/types";

/** 속보 앞쪽을 이만큼(시간) 본다 */
export const TIMING_LOOKBACK_HOURS = 3;
/** 한 구간에 점이 이보다 적으면 그 구간은 읽지 않는다 */
export const TIMING_MIN_POINTS = 3;
/** 기준 시각 뒤로 이만큼(분) 안에 있는 점까지만 «그 시각의 값»으로 쓴다 */
export const TIMING_TOLERANCE_MIN = 30;
/** 가장 최근 점이 지금보다 이만큼(분) 넘게 오래됐으면 뒤 구간은 읽지 않는다 */
export const TIMING_MAX_STALE_MIN = 45;
/** 속보 뒤 이만큼(분)이 안 지났으면 뒤 구간은 아직 읽지 않는다 */
export const TIMING_MIN_AFTER_MIN = 10;
/** 속보 전에 이 값(%p) 이상 움직였으면 «이미 움직인 뒤»로 적는다 */
export const TIMING_MOVED_BEFORE_PP = 3;

export type LeadTiming = {
  /** 속보 3시간 전 → 속보 시각 변동(%p). 읽을 수 없으면 null */
  beforePp: number | null;
  /** 속보 시각 → 가장 최근 점 변동(%p). 읽을 수 없으면 null */
  afterPp: number | null;
  /** 뒤 구간의 길이(분). afterPp가 null이면 null */
  afterMinutes: number | null;
  /** 앞 구간 변동이 «이미 움직인 뒤»로 볼 만큼 큰가 */
  movedBefore: boolean;
};

const EMPTY: LeadTiming = { beforePp: null, afterPp: null, afterMinutes: null, movedBefore: false };

function countIn(points: readonly PolymarketHistoryPoint[], fromSec: number, toSec: number): number {
  let n = 0;
  for (const p of points) if (p.t >= fromSec && p.t <= toSec) n += 1;
  return n;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * @param points 오래된 것 → 최근. 초 단위 시각과 0~1 확률
 * @param newsAtMs 속보가 들어온 시각(ms)
 * @param nowMs 지금(ms)
 */
export function leadTimingOf(
  points: readonly PolymarketHistoryPoint[],
  newsAtMs: number,
  nowMs: number,
): LeadTiming {
  if (!Number.isFinite(newsAtMs) || !Number.isFinite(nowMs) || points.length < TIMING_MIN_POINTS) return EMPTY;
  const newsSec = Math.floor(newsAtMs / 1000);
  const nowSec = Math.floor(nowMs / 1000);
  const tolSec = TIMING_TOLERANCE_MIN * 60;
  const startSec = newsSec - TIMING_LOOKBACK_HOURS * 3600;

  const atNews = pickPriceAt(points, newsSec, tolSec);

  let beforePp: number | null = null;
  const atStart = pickPriceAt(points, startSec, tolSec);
  if (atStart && atNews && countIn(points, startSec, newsSec) >= TIMING_MIN_POINTS) {
    beforePp = round1((atNews.p - atStart.p) * 100);
  }

  let afterPp: number | null = null;
  let afterMinutes: number | null = null;
  const last = points[points.length - 1]!;
  const staleSec = nowSec - last.t;
  const afterSec = last.t - newsSec;
  if (
    atNews &&
    staleSec <= TIMING_MAX_STALE_MIN * 60 &&
    afterSec >= TIMING_MIN_AFTER_MIN * 60 &&
    countIn(points, newsSec, last.t) >= TIMING_MIN_POINTS - 1
  ) {
    afterPp = round1((last.p - atNews.p) * 100);
    afterMinutes = Math.round(afterSec / 60);
  }

  return {
    beforePp,
    afterPp,
    afterMinutes,
    movedBefore: beforePp !== null && Math.abs(beforePp) >= TIMING_MOVED_BEFORE_PP,
  };
}

/** 읽은 구간이 하나라도 있는가 */
export function hasTiming(timing: LeadTiming): boolean {
  return timing.beforePp !== null || timing.afterPp !== null;
}
