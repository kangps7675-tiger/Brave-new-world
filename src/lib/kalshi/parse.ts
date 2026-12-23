import { classifyTopic } from "@/lib/polymarket/keywords";
import { isPinnedPrice } from "@/lib/polymarket/markets";
import type { PolymarketTopic } from "@/lib/polymarket/types";
import type { KalshiMarket } from "@/lib/kalshi/types";

/**
 * Kalshi v2 응답을 우리 목록 모양으로 바꾼다.
 *
 * v2의 값은 대부분 문자열이다(`"0.3400"`, `"150.00"`). 숫자로 바꿀 수 없으면 null로 두고,
 * 절대 다른 값으로 채우지 않는다. 확률은 호가 중간값을 먼저 보고, 호가가 비어 있으면
 * 마지막 체결가를 쓴다. 둘 다 없으면 화면에 「—」로 남는다.
 */

export type KalshiV2Market = {
  ticker?: string;
  event_ticker?: string;
  title?: string;
  yes_sub_title?: string | null;
  status?: string;
  close_time?: string;
  yes_bid_dollars?: string | number | null;
  yes_ask_dollars?: string | number | null;
  last_price_dollars?: string | number | null;
  volume_fp?: string | number | null;
  volume_24h_fp?: string | number | null;
  open_interest_fp?: string | number | null;
  market_type?: string;
  mve_collection_ticker?: string | null;
};

export type KalshiV2Event = {
  event_ticker?: string;
  series_ticker?: string | null;
  title?: string;
  sub_title?: string | null;
  category?: string | null;
  mutually_exclusive?: boolean;
  markets?: KalshiV2Market[];
};

/** "0.3400" → 0.34. 0~1 밖이거나 못 읽으면 null */
export function parseCents(raw: string | number | null | undefined): number | null {
  if (raw == null) return null;
  const text = typeof raw === "number" ? null : String(raw).trim();
  if (text === "") return null;
  const value = typeof raw === "number" ? raw : Number(text);
  if (!Number.isFinite(value)) return null;
  if (value < 0 || value > 1) return null;
  return value;
}

/** "150.00" → 150. 계약 수·달러 공통 */
export function parseDecimal(raw: string | number | null | undefined): number | null {
  if (raw == null) return null;
  const text = typeof raw === "number" ? null : String(raw).trim();
  if (text === "") return null;
  const value = typeof raw === "number" ? raw : Number(text);
  return Number.isFinite(value) ? value : null;
}

/**
 * Yes 확률 하나를 고른다.
 *
 * 1) 매수·매도 호가가 둘 다 있으면 그 중간값 — Polymarket의 `outcomePrices`와 같은 성격이다.
 * 2) 한쪽만 있거나 호가가 0/1로 비어 있으면 마지막 체결가.
 * 3) 둘 다 없으면 null. 0%로 채우지 않는다.
 */
export function resolveKalshiPrice(market: KalshiV2Market): {
  probability: number | null;
  basis: "mid" | "last" | null;
} {
  const bid = parseCents(market.yes_bid_dollars);
  const ask = parseCents(market.yes_ask_dollars);
  if (bid != null && ask != null && bid > 0 && ask > 0 && ask >= bid) {
    return { probability: Number(((bid + ask) / 2).toFixed(4)), basis: "mid" };
  }
  const last = parseCents(market.last_price_dollars);
  if (last != null && last > 0) return { probability: last, basis: "last" };
  return { probability: null, basis: null };
}

/** 마감까지 남은 날. 이미 지났으면 0, 날짜가 없으면 null */
export function daysUntilClose(closeTime: string | null, now: number): number | null {
  if (!closeTime) return null;
  const ts = Date.parse(closeTime);
  if (!Number.isFinite(ts)) return null;
  return Math.max(0, Math.ceil((ts - now) / 86_400_000));
}

function isoOrNull(raw: string | undefined): string | null {
  const text = raw?.trim();
  if (!text) return null;
  const ts = Date.parse(text);
  return Number.isFinite(ts) ? new Date(ts).toISOString() : null;
}

/** 사건 페이지 주소. 시리즈 코드만 있으면 Kalshi가 그 시리즈 첫 사건으로 넘겨 준다. */
export function kalshiEventUrl(seriesTicker: string | null, eventTicker: string): string {
  const series = (seriesTicker ?? "").trim().toLowerCase();
  if (series) return `https://kalshi.com/markets/${encodeURIComponent(series)}`;
  return `https://kalshi.com/markets/${encodeURIComponent(eventTicker.trim().toLowerCase())}`;
}

export type KalshiMarketRow = {
  market: KalshiV2Market;
  probability: number;
  basis: "mid" | "last";
};

/** 사건 안에서 살아 움직이는 마켓 하나 — 거래대금이 가장 큰 것, 없으면 50%에 가까운 것 */
export function pickLiveMarket(event: KalshiV2Event): KalshiMarketRow | null {
  const rows: KalshiMarketRow[] = [];
  for (const market of event.markets ?? []) {
    if (market.status !== "active") continue;
    // 여러 사건을 묶은 MVE 마켓은 사건 하나의 확률로 읽을 수 없다
    if (market.mve_collection_ticker || market.market_type === "mve") continue;
    const resolved = resolveKalshiPrice(market);
    if (resolved.probability == null || resolved.basis == null) continue;
    if (isPinnedPrice(resolved.probability)) continue;
    rows.push({ market, probability: resolved.probability, basis: resolved.basis });
  }
  if (rows.length === 0) return null;
  rows.sort((a, b) => {
    const av = parseDecimal(a.market.volume_24h_fp) ?? 0;
    const bv = parseDecimal(b.market.volume_24h_fp) ?? 0;
    if (bv !== av) return bv - av;
    return Math.abs(a.probability - 0.5) - Math.abs(b.probability - 0.5);
  });
  return rows[0]!;
}

/** 사건 + 대표 마켓 → 화면 한 줄 */
export function toKalshiMarket(event: KalshiV2Event, row: KalshiMarketRow, now: number): KalshiMarket | null {
  const ticker = row.market.ticker?.trim();
  const eventTicker = (event.event_ticker ?? row.market.event_ticker ?? "").trim();
  const question = row.market.title?.trim();
  if (!ticker || !eventTicker || !question) return null;

  const seriesTicker = event.series_ticker?.trim() || null;
  const eventTitle = event.title?.trim() || question;
  const category = event.category?.trim() || null;
  const closeTime = isoOrNull(row.market.close_time);
  const topic: PolymarketTopic = classifyTopic([question, eventTitle, event.sub_title, category]);

  return {
    ticker,
    eventTicker,
    seriesTicker,
    eventTitle,
    question,
    subtitle: row.market.yes_sub_title?.trim() || event.sub_title?.trim() || null,
    topic,
    category,
    probability: row.probability,
    priceBasis: row.basis,
    yesBid: parseCents(row.market.yes_bid_dollars),
    yesAsk: parseCents(row.market.yes_ask_dollars),
    lastPrice: parseCents(row.market.last_price_dollars),
    volume24h: parseDecimal(row.market.volume_24h_fp) ?? parseDecimal(row.market.volume_fp),
    openInterest: parseDecimal(row.market.open_interest_fp),
    closeTime,
    daysToClose: daysUntilClose(closeTime, now),
    url: kalshiEventUrl(seriesTicker, eventTicker),
  };
}

export function countByTopic(markets: KalshiMarket[]): Record<PolymarketTopic, number> {
  const counts: Record<PolymarketTopic, number> = { maritime: 0, conflict: 0, leadership: 0, other: 0 };
  for (const market of markets) counts[market.topic] += 1;
  return counts;
}

/**
 * 받아 온 사건들 → 목록. 사건마다 대표 마켓 하나만 올리고 24시간 거래대금 순으로 줄을 세운다.
 * 거래대금이 0인 사건도 남긴다. 이 제품에서 「아직 아무도 안 건 질문」은 값이 있다.
 */
export function buildKalshiList(options: {
  events: KalshiV2Event[];
  now: number;
  limit: number;
  topic: PolymarketTopic | "all";
}): KalshiMarket[] {
  const rows: KalshiMarket[] = [];
  for (const event of options.events) {
    if ((event.markets ?? []).length === 0) continue;
    const picked = pickLiveMarket(event);
    if (!picked) continue;
    const market = toKalshiMarket(event, picked, options.now);
    if (market) rows.push(market);
  }
  const filtered = options.topic === "all" ? rows : rows.filter((row) => row.topic === options.topic);
  filtered.sort((a, b) => (b.volume24h ?? -1) - (a.volume24h ?? -1));
  return filtered.slice(0, options.limit);
}
