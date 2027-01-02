/**
 * 조기 징후 패널이 이미 들고 있는 자료를 4축 수렴 사다리로 옮기는 순수 조립 함수.
 * 새 네트워크 호출은 없다 — 여행경보 저장소 · 속보 풀 · 기억된 수렴 경보만 읽는다.
 */

import type { ConvergenceSpotlightTarget } from "@/lib/convergenceSpotlight";
import type { NewsStreamItem } from "@/lib/news/types";
import type { TravelAdvisoryItem } from "@/lib/travelAdvisorySignal";
import {
  diplomaticSignalsFromAdvisories,
  newsSurgeSignals,
  physicalSignalsFromConvergenceAlerts,
} from "@/lib/fourAxisAdapters";
import {
  evaluateFourAxisConvergence,
  type FourAxisEvaluation,
  type FourAxisSignal,
} from "@/lib/fourAxisConvergence";

export type FourAxisLiveInput = {
  now: number;
  travelAdvisories?: readonly TravelAdvisoryItem[] | null;
  newsItems?: readonly NewsStreamItem[] | null;
  convergenceAlerts?: readonly ConvergenceSpotlightTarget[] | null;
  /** 호출부가 이미 계산한 다른 축 신호(예: 예측시장 속도) — 있으면 함께 센다 */
  extraSignals?: readonly FourAxisSignal[] | null;
};

export function buildFourAxisLiveSignals(input: FourAxisLiveInput): FourAxisSignal[] {
  return [
    ...diplomaticSignalsFromAdvisories(input.travelAdvisories),
    ...physicalSignalsFromConvergenceAlerts(input.convergenceAlerts),
    ...newsSurgeSignals(input.newsItems, { nowMs: input.now }),
    ...(input.extraSignals ?? []),
  ];
}

export function buildFourAxisLiveEvaluation(input: FourAxisLiveInput): FourAxisEvaluation {
  return evaluateFourAxisConvergence(buildFourAxisLiveSignals(input), { now: input.now });
}
