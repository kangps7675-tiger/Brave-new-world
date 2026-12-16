/**
 * 속보는 먼저 떴는데 그 질문의 마켓은 아직 잠잠한 사안.
 *
 * 「오늘 시장이 움직인 사안」(`marketMovers`)의 반대쪽이다. 최근 3시간 안에 질문에 걸린 속보가 있고,
 * 거래가 충분한 마켓의 24시간 변동이 작을 때만 올린다.
 *
 * 말할 수 있는 것은 «속보가 있고 값은 안 움직였다»까지다. 잠잠한 이유(이미 값에 들어 있었는지,
 * 관련이 약한지)는 모르므로 화면에도 적지 않고, 사라는 말도 하지 않는다.
 * 순수 함수만 둔다(React·네트워크 없음).
 */

import { pickBreakingMarketChips, type BreakingMarketChip } from "@/lib/breakingMarketLink";
import type { MoverNews } from "@/lib/marketMovers";
import { closeState } from "@/lib/polymarket/markets";
import { issueMatchOf, prepareMarket } from "@/lib/polymarket/newsLinks";
import type { PolymarketMarket } from "@/lib/polymarket/types";
import type { StockTickerItem } from "@/lib/stockTickers";

/** 속보가 이만큼(시간) 안에 떴어야 «방금»이다 */
export const LEAD_NEWS_WINDOW_HOURS = 3;
/** 24시간 변동이 이 값(%p) 미만이면 잠잠하다고 본다 */
export const LEAD_MAX_MOVE_PP = 2;
/** 거래가 이보다 작으면 잠잠한 게 아니라 거래가 없는 것이라 뺀다(달러) */
export const LEAD_MIN_VOLUME = 50_000;
/** 확률이 양 끝(5% 미만·95% 초과)이면 속보가 떠도 값이 거의 안 움직이는 게 당연해서 뺀다 */
export const LEAD_PROB_MIN = 0.05;
export const LEAD_PROB_MAX = 0.95;
export const LEAD_MAX = 2;

export type LeadSignal = {
  market: PolymarketMarket;
  /** 24시간 변동, 퍼센트포인트 */
  deltaPp: number;
  news: { id: string; title: string; source: string | null; at: number; ageMinutes: number };
  chips: BreakingMarketChip[];
};

export function isLeadCandidate(market: PolymarketMarket, now: number): boolean {
  if (typeof market.change24h !== "number" || !Number.isFinite(market.change24h)) return false;
  if (Math.abs(market.change24h * 100) >= LEAD_MAX_MOVE_PP) return false;
  if (typeof market.volume24h !== "number" || !(market.volume24h >= LEAD_MIN_VOLUME)) return false;
  if (!(market.probability >= LEAD_PROB_MIN && market.probability <= LEAD_PROB_MAX)) return false;
  if (closeState(market.endDate, now) === "passed") return false;
  return true;
}

export function pickLeadSignals(
  markets: readonly PolymarketMarket[],
  news: readonly MoverNews[],
  tickers: readonly StockTickerItem[],
  now: number,
  excludeIds: ReadonlySet<string> = new Set(),
  max: number = LEAD_MAX,
): LeadSignal[] {
  if (max <= 0) return [];
  const since = now - LEAD_NEWS_WINDOW_HOURS * 3_600_000;
  const recent = news.filter((n) => Number.isFinite(n.at) && n.at >= since && n.at <= now + 600_000);
  if (recent.length === 0) return [];

  const found: Array<LeadSignal & { hits: number }> = [];
  const seenEvents = new Set<string>();
  const ordered = [...markets].sort(
    (a, b) => (b.volume24h ?? 0) - (a.volume24h ?? 0) || (a.id < b.id ? -1 : 1),
  );
  for (const market of ordered) {
    if (excludeIds.has(market.id) || !isLeadCandidate(market, now)) continue;
    const { signal } = prepareMarket(market);
    let best: { item: MoverNews; hits: number } | null = null;
    for (const item of recent) {
      const hit = issueMatchOf(item.text, signal);
      if (!hit) continue;
      const hits = hit.matched.length + (hit.entity === "subject" ? 0.5 : 0);
      if (!best || hits > best.hits || (hits === best.hits && item.at > best.item.at)) {
        best = { item, hits };
      }
    }
    if (!best) continue;
    found.push({
      market,
      deltaPp: Math.round((market.change24h as number) * 1000) / 10,
      news: {
        id: best.item.id,
        title: best.item.title,
        source: best.item.source,
        at: best.item.at,
        ageMinutes: Math.max(0, Math.round((now - best.item.at) / 60_000)),
      },
      chips: pickBreakingMarketChips(
        [market.question, market.eventTitle, best.item.title].filter(Boolean).join("\n"),
        tickers,
      ),
      hits: best.hits,
    });
  }
  // 걸린 핵심어가 많은 순, 같으면 더 최근 속보, 그래도 같으면 거래가 큰 쪽(이미 정렬돼 있다)
  found.sort((a, b) => b.hits - a.hits || b.news.at - a.news.at);
  const out: LeadSignal[] = [];
  for (const entry of found) {
    if (out.length >= max) break;
    if (entry.market.eventId && seenEvents.has(entry.market.eventId)) continue;
    if (entry.market.eventId) seenEvents.add(entry.market.eventId);
    out.push({ market: entry.market, deltaPp: entry.deltaPp, news: entry.news, chips: entry.chips });
  }
  return out;
}
