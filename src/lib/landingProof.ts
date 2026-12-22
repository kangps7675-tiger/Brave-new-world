/**
 * 랜딩 증거 카드 — 히어로의 「오늘 판정이 끝난 사건」 줄 아래에 붙는 같은 시간대 시세.
 *
 * 순수 함수만 둔다(React·네트워크 없음).
 *
 * 지키는 것
 *  - 판정이 「확인」이나 「유력」인 실제 사건에만 붙인다. 예시 카드, 「단독 보도」, 「자료 없음」에는 붙이지 않는다.
 *  - 시세는 `/api/stock-tickers` 응답에 실제로 있는 값만 쓰고, 속보 시각이 차트 시간축 안에 들어올 때만 핀을 찍는다.
 *    핀을 못 찍는 종목은 칩을 뺀다. 남는 칩이 없으면 null이다(차트 칸 전체가 서지 않는다).
 *  - 사건과 시세가 같은 시간대에 걸렸다는 데까지만 말한다. 원인은 따지지 않는다.
 */

import {
  axisTimesWithQuote,
  eventPinPoint,
  pickBreakingMarketChips,
  type BreakingMarketChip,
  type EventPinPoint,
} from "@/lib/breakingMarketLink";
import type { LandingCaseCard } from "@/lib/landingLiveCase";
import type { StockTickerItem } from "@/lib/stockTickers";

/** 차트 칸 크기 — 화면 SVG의 viewBox와 같다 */
export const LANDING_PROOF_CHART_WIDTH = 220;
export const LANDING_PROOF_CHART_HEIGHT = 48;

export type LandingProofChip = {
  chip: BreakingMarketChip;
  /** 화면에 적는 이름 — 응답의 `label`, 없으면 심볼 */
  label: string;
  /** 차트 시간축(응답 시각으로 끝을 맞춘 값) */
  times: number[];
  pin: EventPinPoint;
};

export type LandingProof = {
  eventAt: number;
  chips: LandingProofChip[];
};

/** 증거 카드를 붙일 수 있는 판정 — 확인과 유력만 */
export function proofEligible(card: LandingCaseCard | null | undefined): card is LandingCaseCard & { at: number } {
  if (!card || card.kind !== "live") return false;
  if (card.verdict !== "confirmed" && card.verdict !== "likely") return false;
  return typeof card.at === "number" && Number.isFinite(card.at);
}

/**
 * 사건 하나에 걸리는 시세 칩 최대 2개와 속보 시각 핀.
 * 조건에 못 미치면 null이다.
 */
export function landingProofFor(
  card: LandingCaseCard | null | undefined,
  tickers: readonly StockTickerItem[],
  receivedAt: number | null,
): LandingProof | null {
  if (!proofEligible(card)) return null;
  const text = [card.title, card.line ?? ""].join("\n");
  const chips = pickBreakingMarketChips(text, tickers);
  if (chips.length === 0) return null;

  const labels = new Map(tickers.map((ticker) => [ticker.symbol, ticker.label]));
  const out: LandingProofChip[] = [];
  for (const chip of chips) {
    const times = axisTimesWithQuote(chip.sparklineAt, receivedAt);
    const pin = eventPinPoint(
      chip.sparkline,
      times,
      card.at,
      LANDING_PROOF_CHART_WIDTH,
      LANDING_PROOF_CHART_HEIGHT,
    );
    if (!pin) continue;
    out.push({ chip, label: labels.get(chip.symbol) || chip.symbol, times, pin });
  }
  if (out.length === 0) return null;
  return { eventAt: card.at, chips: out };
}
