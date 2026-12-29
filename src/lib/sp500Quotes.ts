/**
 * S&P 500 503종목 · 나스닥 100 101종목 시세 묶음 — `/api/sp500-heatmap`이 쓴다(서버 전용).
 *
 * 기존 시세 라우트와 같은 Yahoo Finance quote(yahoo-finance2)를 종목 100개씩 묶어 부른다.
 * 나스닥 100(`?universe=nasdaq100`)은 101종목이라 두 묶음뿐이고, S&P 500 기본 진입 때는 추가 호출이 없다.
 * 묶음이 통째로 실패하면 그 묶음만 비우고 나머지는 살린다(값을 지어내지 않는다).
 * 화면에 필요한 칸만 남긴다: 현재가 · 전일 대비 등락률 · 시가총액 · 시세 시각 · 장 상태.
 *
 * 약관: Yahoo 이용약관은 개인·비상업 이용만 허락한다(`sourceCatalog.ts`의 `market-quotes-sp500`).
 *
 * COMMERCIAL-WARNING(yahoo-finance) — 노란불 4. 상업 티어에서도 일부로 끄지 않는다(시장 보드 유지).
 * 유료 출시 전에 유료 시세 라이선스/Databento·CME 로 교체할 것.
 * @see src/lib/commercial/yahooFinanceNotice.ts · docs/commercial-licensing.md
 */

import YahooFinance from "yahoo-finance2";
import { SP500_YAHOO_SYMBOLS } from "@/lib/sp500";
import { heatmapUniverseSymbols, type HeatmapUniverse } from "@/lib/nasdaq100";

const yahooFinance = new YahooFinance({ suppressNotices: ["yahooSurvey"] });

export const SP500_QUOTE_CHUNK = 100;
export const SP500_QUOTE_CONCURRENCY = 2;
export const SP500_QUOTE_TIMEOUT_MS = 20_000;
/** 서버 메모리 캐시 수명 — 30초 폴링이 몰려도 Yahoo는 1분에 한 번만 부른다 */
export const SP500_HEATMAP_CACHE_TTL_MS = 60_000;
export const SP500_HEATMAP_CACHE_KEY = "sp500-heatmap:v1";
/** 나스닥 100 히트맵은 따로 캐시한다 — S&P 500 캐시와 섞이지 않는다 */
export const NASDAQ100_HEATMAP_CACHE_KEY = "sp500-heatmap:nasdaq100:v1";

export function heatmapCacheKey(universe: HeatmapUniverse = "sp500"): string {
  return universe === "nasdaq100" ? NASDAQ100_HEATMAP_CACHE_KEY : SP500_HEATMAP_CACHE_KEY;
}

/** 한 종목 — 키를 짧게 둔다(503줄이라 응답 크기를 아낀다) */
export type Sp500QuoteRow = {
  /** Yahoo 심볼 */
  s: string;
  /** 현재가 */
  p: number | null;
  /** 전일 대비 등락률(%) */
  c: number | null;
  /** 시가총액(달러) */
  m: number | null;
  /** 시세 시각(epoch ms) */
  t: number | null;
};

export type Sp500MarketState = "PRE" | "REGULAR" | "POST" | "CLOSED" | "UNKNOWN";

export type Sp500HeatmapPayload = {
  ok: boolean;
  fetchedAt: string;
  cached: boolean;
  /** 응답에 든 종목 수 / 구성 종목 수 */
  count: number;
  total: number;
  /** 가장 많은 종목이 보인 장 상태 */
  marketState: Sp500MarketState;
  rows: Sp500QuoteRow[];
  source: "yahoo";
  attribution: string;
  stub?: boolean;
  error?: string;
};

function finiteNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function epochMs(value: unknown): number | null {
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  const n = finiteNumber(value);
  if (n == null || n <= 0) return null;
  // 초 단위면 밀리초로
  return n < 1e12 ? n * 1000 : n;
}

function normalizeQuoteList(quotes: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(quotes)) return quotes.filter((q): q is Record<string, unknown> => Boolean(q) && typeof q === "object");
  if (quotes && typeof quotes === "object") {
    const wrapped = (quotes as { quoteResponse?: { result?: unknown } }).quoteResponse?.result;
    if (Array.isArray(wrapped)) return wrapped.filter((q): q is Record<string, unknown> => Boolean(q) && typeof q === "object");
    return [quotes as Record<string, unknown>];
  }
  return [];
}

/** Yahoo quote 한 건 → 화면 한 줄. 심볼이 없으면 null */
export function toSp500QuoteRow(quote: Record<string, unknown>): Sp500QuoteRow | null {
  const symbol = typeof quote.symbol === "string" ? quote.symbol : null;
  if (!symbol) return null;
  const price = finiteNumber(quote.regularMarketPrice);
  const prev = finiteNumber(quote.regularMarketPreviousClose);
  let change = finiteNumber(quote.regularMarketChangePercent);
  if (price != null && prev != null && prev > 0) change = ((price - prev) / prev) * 100;
  const cap = finiteNumber(quote.marketCap);
  return {
    s: symbol,
    p: price != null && price > 0 ? price : null,
    c: change != null ? Math.round(change * 100) / 100 : null,
    m: cap != null && cap > 0 ? cap : null,
    t: epochMs(quote.regularMarketTime),
  };
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`sp500 quote timeout (${ms}ms)`)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/** 장 상태 — 가장 많이 보인 값 */
export function dominantMarketState(states: readonly unknown[]): Sp500MarketState {
  const counts = new Map<Sp500MarketState, number>();
  for (const raw of states) {
    const value = typeof raw === "string" ? raw.toUpperCase() : "";
    const state: Sp500MarketState =
      value === "REGULAR"
        ? "REGULAR"
        : value.startsWith("PRE")
          ? "PRE"
          : value.startsWith("POST")
            ? "POST"
            : value === "CLOSED"
              ? "CLOSED"
              : "UNKNOWN";
    counts.set(state, (counts.get(state) ?? 0) + 1);
  }
  let best: Sp500MarketState = "UNKNOWN";
  let bestCount = 0;
  for (const [state, count] of counts) {
    if (state === "UNKNOWN") continue;
    if (count > bestCount) {
      best = state;
      bestCount = count;
    }
  }
  return best;
}

export type Sp500QuoteFetcher = (symbols: string[]) => Promise<unknown>;

const defaultFetcher: Sp500QuoteFetcher = (symbols) =>
  withTimeout(yahooFinance.quote(symbols) as Promise<unknown>, SP500_QUOTE_TIMEOUT_MS);

/** 503종목을 묶음으로 부른다. 묶음 하나가 실패해도 나머지는 살린다 */
export async function fetchSp500Quotes(
  fetcher: Sp500QuoteFetcher = defaultFetcher,
  symbols: readonly string[] = SP500_YAHOO_SYMBOLS,
): Promise<Omit<Sp500HeatmapPayload, "fetchedAt" | "cached">> {
  const chunks: string[][] = [];
  for (let i = 0; i < symbols.length; i += SP500_QUOTE_CHUNK) chunks.push(symbols.slice(i, i + SP500_QUOTE_CHUNK));
  const rows: Sp500QuoteRow[] = [];
  const states: unknown[] = [];
  let failedChunks = 0;
  for (let i = 0; i < chunks.length; i += SP500_QUOTE_CONCURRENCY) {
    const batch = chunks.slice(i, i + SP500_QUOTE_CONCURRENCY);
    const settled = await Promise.allSettled(batch.map((chunk) => fetcher(chunk)));
    for (const result of settled) {
      if (result.status !== "fulfilled") {
        failedChunks += 1;
        continue;
      }
      for (const quote of normalizeQuoteList(result.value)) {
        const row = toSp500QuoteRow(quote);
        if (!row) continue;
        rows.push(row);
        states.push(quote.marketState);
      }
    }
  }
  const allowed = new Set(symbols);
  const seen = new Set<string>();
  const clean = rows.filter((row) => {
    if (!allowed.has(row.s) || seen.has(row.s)) return false;
    seen.add(row.s);
    return true;
  });
  const ok = clean.length > 0;
  return {
    ok,
    count: clean.length,
    total: symbols.length,
    marketState: dominantMarketState(states),
    rows: clean,
    source: "yahoo",
    attribution: "Yahoo Finance · 전일 대비 등락 · 시가총액",
    ...(ok ? {} : { error: failedChunks > 0 ? "all quote batches failed" : "no quotes" }),
  };
}

/** stub 모드 — 바깥 호출 없이 빈 시세 */
export function stubSp500Heatmap(universe: HeatmapUniverse = "sp500"): Omit<Sp500HeatmapPayload, "fetchedAt" | "cached"> {
  return {
    ok: false,
    count: 0,
    total: heatmapUniverseSymbols(universe).length,
    marketState: "UNKNOWN",
    rows: [],
    source: "yahoo",
    attribution: "Stub mode — Yahoo Finance disabled",
    stub: true,
  };
}
