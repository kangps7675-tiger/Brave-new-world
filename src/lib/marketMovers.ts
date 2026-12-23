/**
 * 오늘 시장이 크게 움직인 사안 — 첫 화면 카드에 올릴 1~3건을 고른다.
 *
 * 순수 함수만 둔다(React·네트워크 없음).
 *
 * 지키는 것
 *  - 24시간 변동(`change24h`)이 실제로 있는 마켓만 쓴다. 값이 없으면 0으로 채우지 않고 뺀다.
 *  - 원인은 단정하지 않는다. 마켓 질문에 사안으로 걸리는 속보가 있으면 «같은 시간대 속보»로만
 *    적고, 없으면 «자료 없음»이다. 「이 속보 때문에 올랐다」는 문장은 만들지 않는다.
 *  - 영향 자산 칩은 `/api/stock-tickers`에 실제로 있는 값만 쓴다(`pickBreakingMarketChips`).
 *  - 두 시장 괴리(`pickSpreadBadges`)는 벌어진 크기만 적고 어느 쪽이 맞는지는 말하지 않는다.
 *  - 무엇을 사라는 말은 하지 않는다. 움직인 사안, 같은 시간대 속보, 걸리는 자산까지만 보여 준다.
 */

import { pickBreakingMarketChips, type BreakingMarketChip } from "@/lib/breakingMarketLink";
import { closeState } from "@/lib/polymarket/markets";
import { issueMatchOf, prepareMarket } from "@/lib/polymarket/newsLinks";
import type { KalshiSpreadMatch } from "@/lib/kalshi/types";
import type { PolymarketMarket } from "@/lib/polymarket/types";
import type { StockTickerItem } from "@/lib/stockTickers";

/** 카드에 올리는 최대 건수 */
export const MOVER_MAX = 3;
/** 이보다 덜 움직인 사안은 올리지 않는다(퍼센트포인트) */
export const MOVER_MIN_MOVE_PP = 5;
/** 24시간 거래대금이 이보다 작으면 값이 튀기 쉬워 뺀다(달러) */
export const MOVER_MIN_VOLUME = 20_000;
/** 유동성 값이 있는데 이보다 작으면 뺀다(달러). 값이 없으면 이 기준은 쓰지 않는다 */
export const MOVER_MIN_LIQUIDITY = 5_000;
/** 원인 후보 속보를 찾는 시간 폭 */
export const MOVER_NEWS_WINDOW_HOURS = 24;

/** 원인 후보를 찾을 속보 한 건 — 매칭 글은 제목·본문·원문을 합친 것이다 */
export type MoverNews = {
  id: string;
  title: string;
  /** epoch ms */
  at: number;
  source: string | null;
  text: string;
};

export type MoverCause = {
  id: string;
  title: string;
  source: string | null;
  at: number;
  /** 지금으로부터 몇 시간 전(소수 한 자리) */
  ageHours: number;
};

export type MarketMover = {
  market: PolymarketMarket;
  /** 24시간 변동. 퍼센트포인트, 부호 있음 */
  deltaPp: number;
  /** 같은 시간대에 사안으로 걸린 속보. 없으면 null — 화면에는 「자료 없음」으로 적는다 */
  cause: MoverCause | null;
  chips: BreakingMarketChip[];
};

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** 순위 점수 — 많이 움직였고 거래가 클수록 높다 */
export function moverScore(market: PolymarketMarket): number {
  const move = Math.abs((market.change24h ?? 0) * 100);
  return move * Math.log10(1 + (market.volume24h ?? 0));
}

/** 올릴 수 있는 마켓인가 */
export function isMoverCandidate(market: PolymarketMarket, now: number): boolean {
  if (!isFiniteNumber(market.change24h)) return false;
  if (Math.abs(market.change24h * 100) < MOVER_MIN_MOVE_PP) return false;
  if (!isFiniteNumber(market.volume24h) || market.volume24h < MOVER_MIN_VOLUME) return false;
  if (isFiniteNumber(market.liquidity) && market.liquidity < MOVER_MIN_LIQUIDITY) return false;
  // 마감이 지났는데 아직 정산 전인 질문은 값이 의미 없다
  if (closeState(market.endDate, now) === "passed") return false;
  return true;
}

/**
 * 마켓 하나에 사안으로 걸리는 속보 중 가장 알맞은 한 건.
 * 걸린 핵심어가 많은 쪽, 같으면 더 최근 것. 같은 입력에는 늘 같은 답이 나온다.
 */
export function causeForMarket(
  market: PolymarketMarket,
  news: readonly MoverNews[],
  now: number,
): MoverCause | null {
  const since = now - MOVER_NEWS_WINDOW_HOURS * 3_600_000;
  const { signal } = prepareMarket(market);
  let best: { item: MoverNews; hits: number } | null = null;
  for (const item of news) {
    if (!isFiniteNumber(item.at) || item.at < since || item.at > now + 3_600_000) continue;
    const hit = issueMatchOf(item.text, signal);
    if (!hit) continue;
    const hits = hit.matched.length + (hit.entity === "subject" ? 0.5 : 0);
    if (
      !best ||
      hits > best.hits ||
      (hits === best.hits && item.at > best.item.at) ||
      (hits === best.hits && item.at === best.item.at && item.id < best.item.id)
    ) {
      best = { item, hits };
    }
  }
  if (!best) return null;
  return {
    id: best.item.id,
    title: best.item.title,
    source: best.item.source,
    at: best.item.at,
    ageHours: Math.max(0, Math.round(((now - best.item.at) / 3_600_000) * 10) / 10),
  };
}

/**
 * 첫 화면 카드에 올릴 사안.
 *
 * 같은 사건(`eventId`)에서 마켓이 둘 이상 올라오면 가장 큰 쪽 하나만 남긴다 —
 * 같은 이야기가 세 줄을 채우지 않게 한다.
 */
export function pickMarketMovers(
  markets: readonly PolymarketMarket[],
  news: readonly MoverNews[],
  tickers: readonly StockTickerItem[],
  now: number,
  max: number = MOVER_MAX,
): MarketMover[] {
  if (max <= 0) return [];
  const ranked = markets
    .filter((market) => isMoverCandidate(market, now))
    .sort((a, b) => moverScore(b) - moverScore(a) || (a.id < b.id ? -1 : 1));

  const seenEvents = new Set<string>();
  const out: MarketMover[] = [];
  for (const market of ranked) {
    if (out.length >= max) break;
    if (market.eventId && seenEvents.has(market.eventId)) continue;
    if (market.eventId) seenEvents.add(market.eventId);
    const cause = causeForMarket(market, news, now);
    const text = [market.question, market.eventTitle, cause?.title].filter(Boolean).join("\n");
    out.push({
      market,
      deltaPp: Math.round((market.change24h as number) * 1000) / 10,
      cause,
      chips: pickBreakingMarketChips(text, tickers),
    });
  }
  return out;
}

/** 두 시장 값이 이만큼(%p) 이상 벌어진 짝만 올린다 */
export const SPREAD_MIN_PP = 5;
/** 카드 맨 위에 올리는 최대 건수 */
export const SPREAD_MAX = 2;

/**
 * 폴리마켓과 칼시에서 같은 질문의 값이 크게 벌어진 짝.
 *
 * 짝 판정은 `lib/kalshi/match`가 한다(질문 낱말 유사도와 마감 차이). 여기서는 벌어진 크기와
 * 마감 여부만 거른다. 어느 쪽이 맞는지는 말하지 않는다.
 */
export function pickSpreadBadges(
  matches: readonly KalshiSpreadMatch[],
  now: number,
  max: number = SPREAD_MAX,
  minPp: number = SPREAD_MIN_PP,
): KalshiSpreadMatch[] {
  if (max <= 0) return [];
  return matches
    .filter((m) => {
      if (!Number.isFinite(m.spreadPp) || Math.abs(m.spreadPp) < minPp) return false;
      if (!Number.isFinite(m.polymarketProbability) || !Number.isFinite(m.kalshiProbability)) return false;
      if (closeState(m.polymarketEndDate, now) === "passed") return false;
      return true;
    })
    .sort(
      (a, b) =>
        Math.abs(b.spreadPp) - Math.abs(a.spreadPp) ||
        (a.polymarketId < b.polymarketId ? -1 : a.polymarketId > b.polymarketId ? 1 : 0),
    )
    .slice(0, max);
}
