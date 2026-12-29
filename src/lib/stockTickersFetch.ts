/**
 * COMMERCIAL-WARNING(yahoo-finance) — Yahoo Finance(yahoo-finance2)는 비상업 약관 소스다(노란불 4).
 * 상업 티어에서도 시장 보드를 유지하려고 일부로 끄지 않는다. 유료 출시 전에 FRED 확대 +
 * Databento·CME 또는 상업 시세 라이선스로 교체할 것. @see src/lib/commercial/yahooFinanceNotice.ts · docs/commercial-licensing.md
 */
import YahooFinance from "yahoo-finance2";
import {
  FRED_ONLY_TICKER_SYMBOLS,
  STOCK_TICKER_SYMBOLS,
  type StockTickerItem,
  type StockTickerSymbol,
} from "@/lib/stockTickers";
import {
  fetchFredReadingsBySymbol,
  hasFredApiKey,
  symbolHasFredSeries,
} from "@/lib/fred";
import { applyQuoteFreshness, isNewerQuote } from "@/lib/quoteFreshness";
import { normalizeMarketState, pickExtendedSessionQuote } from "@/lib/quoteStatus";
import { hasDatabentoApiKey } from "@/lib/databento/env";
import { fetchDatabentoFuturesTickers } from "@/lib/databento/fetchFutures";

const yahooFinance = new YahooFinance({ suppressNotices: ["yahooSurvey"] });

const LIVE_FETCH_TIMEOUT_MS = 20_000;
/** 일봉 스파크라인 — 전일대비 추세용 */
const DAILY_SPARK_DAYS = 40;
/**
 * 일봉 이력 조회 기간 — 스파크라인(40일)에 더해 1개월·3개월 추세를 계산할 만큼 받는다.
 * Yahoo chart 호출은 심볼당 한 번 그대로라 추가 호출·추가 비용은 없다.
 */
const DAILY_TREND_DAYS = 120;
const DAY_MS = 24 * 60 * 60 * 1000;
/** 1개월 추세 — 마지막 봉보다 이 일수 전의 종가와 견준다 */
export const EQUITY_TREND_MONTH_LOOKBACK_DAYS = 30;
/** 3개월 추세 */
export const EQUITY_TREND_QUARTER_LOOKBACK_DAYS = 91;

let inflightLiveFetch: Promise<StockTickerItem[]> | null = null;

/** stub 모드용 — Yahoo 호출 없이 UI 레이아웃만 유지 */
export function stubStockTickers(): StockTickerItem[] {
  return [...STOCK_TICKER_SYMBOLS, ...FRED_ONLY_TICKER_SYMBOLS].map((config) => ({
    symbol: config.symbol,
    label: config.label,
    price: null,
    changePercent: null,
    changeBasis: "prev-day",
    asOf: null,
    marketCap: null,
    change1mPercent: null,
    change3mPercent: null,
    sparkline: [],
  }));
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timeout (${ms}ms)`)), ms);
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

function normalizeQuoteList(
  quotes: Awaited<ReturnType<typeof yahooFinance.quote>>,
): Array<Record<string, unknown>> {
  if (Array.isArray(quotes)) return quotes.filter((q): q is Record<string, unknown> => Boolean(q) && typeof q === "object");
  if (quotes && typeof quotes === "object") {
    // 일부 응답은 { quoteResponse: { result: [...] } } 로 한 겹 더 싸여 온다
    const wrapped = (quotes as { quoteResponse?: { result?: unknown } }).quoteResponse?.result;
    if (Array.isArray(wrapped)) return wrapped.filter((q): q is Record<string, unknown> => Boolean(q) && typeof q === "object");
    return [quotes as Record<string, unknown>];
  }
  return [];
}

/**
 * 숫자 칸 방어 — Yahoo는 같은 칸을 숫자로도 문자열로도 준다(형식이 바뀐 날 바로 터진다).
 * 숫자로 읽을 수 없으면 null이다. 0으로 둔갑시키지 않는다 — 0%는 거짓 정보다.
 */
function finiteNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

/**
 * 전 영업일 종가 대비 %.
 * 1) previousClose + 현재가 직접 계산
 * 2) Yahoo regularMarketChangePercent (이미 전일대비)
 * 3) 일봉 스파크라인 마지막 두 점
 */
function prevDayChangePercent(
  quote: Record<string, unknown> | undefined,
  sparkline: number[],
): number | null {
  const price = finiteNumber(quote?.regularMarketPrice);
  const prevClose = finiteNumber(quote?.regularMarketPreviousClose);
  if (price != null && prevClose != null && prevClose !== 0) {
    return ((price - prevClose) / prevClose) * 100;
  }

  const yahooDayChange = finiteNumber(quote?.regularMarketChangePercent);
  if (yahooDayChange != null) return yahooDayChange;

  if (sparkline.length >= 2) {
    const latest = sparkline[sparkline.length - 1]!;
    const prev = sparkline[sparkline.length - 2]!;
    if (prev !== 0) return ((latest - prev) / prev) * 100;
  }
  return null;
}

type DatedSparkline = {
  closes: number[];
  times: number[];
  /** 1개월 전 종가 대비 % — 이력이 모자라면 null */
  change1mPercent?: number | null;
  /** 3개월 전 종가 대비 % — 이력이 모자라면 null */
  change3mPercent?: number | null;
};

/**
 * 마지막 봉보다 `lookbackDays`일 전(그 시점 이전의 마지막 봉) 종가 대비 등락률(%).
 * 이력이 목표 시점까지 닿지 않으면 null — 값을 지어내지 않는다(「장기 이력 미확인」).
 */
export function lookbackChangePercent(
  closes: readonly number[],
  times: readonly number[],
  lookbackDays: number,
): number | null {
  if (closes.length < 2 || closes.length !== times.length) return null;
  const lastIdx = closes.length - 1;
  const lastClose = closes[lastIdx]!;
  const lastTime = times[lastIdx]!;
  if (!Number.isFinite(lastClose) || lastClose <= 0 || !Number.isFinite(lastTime)) return null;
  const target = lastTime - lookbackDays * DAY_MS;
  // 첫 봉이 목표 시점보다 뒤에 있으면 그만큼 거슬러 갈 이력이 없다
  if (!(times[0]! <= target)) return null;
  let baseIdx = -1;
  for (let i = lastIdx; i >= 0; i -= 1) {
    if (times[i]! <= target) {
      baseIdx = i;
      break;
    }
  }
  if (baseIdx < 0) return null;
  const baseClose = closes[baseIdx]!;
  if (!Number.isFinite(baseClose) || baseClose <= 0) return null;
  return ((lastClose - baseClose) / baseClose) * 100;
}

/** 스파크라인 창 — 마지막 봉보다 `days`일 안의 봉만 남긴다(예전 40일 창과 같은 모양) */
function sliceDatedWindow(
  closes: readonly number[],
  times: readonly number[],
  days: number,
): DatedSparkline {
  if (closes.length !== times.length || closes.length === 0) return { closes: [...closes], times: [...times] };
  const lastTime = times[times.length - 1]!;
  if (!Number.isFinite(lastTime)) return { closes: [...closes], times: [...times] };
  const cutoff = lastTime - days * DAY_MS;
  const outCloses: number[] = [];
  const outTimes: number[] = [];
  for (let i = 0; i < closes.length; i += 1) {
    if (times[i]! >= cutoff) {
      outCloses.push(closes[i]!);
      outTimes.push(times[i]!);
    }
  }
  return outCloses.length > 0 ? { closes: outCloses, times: outTimes } : { closes: [...closes], times: [...times] };
}

function barTimeMs(value: unknown): number | null {
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof value === "string" || typeof value === "number") {
    const ms = new Date(value).getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  return null;
}

/** Yahoo 시각 칸(초 단위 숫자·문자열·Date) → epoch ms. 못 읽으면 null */
function epochMs(value: unknown): number | null {
  const ms = barTimeMs(value);
  if (ms == null) return null;
  const normalized = ms > 0 && ms < 1e11 ? ms * 1000 : ms;
  return Number.isFinite(normalized) && normalized > 0 ? normalized : null;
}

/** 차트 봉 목록 → 같은 순서·길이의 종가와 시각. 닫은 값이나 시각이 깨진 봉은 둘 다 버린다 */
function chartQuotesToSparkline(
  quotes: Array<{ date?: Date | string | null; close?: number | null }>,
): DatedSparkline {
  const closes: number[] = [];
  const times: number[] = [];
  for (const bar of quotes) {
    const close = finiteNumber(bar.close);
    const time = barTimeMs(bar.date);
    if (close == null || time == null) continue;
    closes.push(close);
    times.push(time);
  }
  return { closes, times };
}

/** Yahoo 값의 날짜 — 시세 시각(regularMarketTime)이 있으면 그걸, 없으면 마지막 일봉 날짜 */
export function yahooAsOf(
  quote: Record<string, unknown> | undefined,
  sparklineAt: readonly number[] = [],
): string | null {
  const quoteMs = barTimeMs(quote?.regularMarketTime);
  // yahoo-finance2는 Date를 주지만, 초 단위 숫자가 오면 밀리초로 바꾼다
  const ms =
    quoteMs != null && quoteMs > 0 && quoteMs < 1e11 ? quoteMs * 1000 : quoteMs;
  const last = sparklineAt.length > 0 ? sparklineAt[sparklineAt.length - 1]! : null;
  const pick = ms != null && Number.isFinite(ms) && ms > 0 ? ms : last;
  if (pick == null || !Number.isFinite(pick)) return null;
  return new Date(pick).toISOString().slice(0, 10);
}

function toTickerItem(
  config: StockTickerSymbol,
  quote: Record<string, unknown> | undefined,
  sparkline: number[],
  sparklineAt: number[] = [],
  trend: { change1mPercent?: number | null; change3mPercent?: number | null } = {},
): StockTickerItem {
  const regularPrice = finiteNumber(quote?.regularMarketPrice);
  const marketState = normalizeMarketState(quote?.marketState);
  const regularTimeMs = epochMs(quote?.regularMarketTime);

  // 프리·애프터마켓(PRE·POST)인 상장 종목은 Yahoo가 준 그 시간대 가격·등락률을 먼저 쓴다.
  // 선물·외환·크립토는 장전·장후에도 계속 거래되므로 여기서 갈아타지 않고 정규 시세를 그대로 읽는다.
  const extended = pickExtendedSessionQuote(config.symbol, marketState, {
    prePrice: finiteNumber(quote?.preMarketPrice),
    preChangePercent: finiteNumber(quote?.preMarketChangePercent),
    preTimeMs: epochMs(quote?.preMarketTime),
    postPrice: finiteNumber(quote?.postMarketPrice),
    postChangePercent: finiteNumber(quote?.postMarketChangePercent),
    postTimeMs: epochMs(quote?.postMarketTime),
    previousClose: finiteNumber(quote?.regularMarketPreviousClose),
  });

  const price = extended?.price ?? regularPrice;
  const changePercent = extended
    ? (extended.changePercent ?? prevDayChangePercent(quote, sparkline))
    : prevDayChangePercent(quote, sparkline);
  const quoteTimeMs = extended?.timeMs ?? regularTimeMs;
  const delayRaw = finiteNumber(quote?.exchangeDataDelayedBy);
  // 실제 시가총액 — Yahoo가 이미 준 quote 응답의 marketCap을 그대로 옮긴다(추가 호출 없음).
  // 주식이 아니거나(Yahoo가 안 주거나) 값이 양수가 아니면 null — 지어내지 않는다.
  const marketCapRaw = finiteNumber(quote?.marketCap);
  const marketCap = marketCapRaw != null && marketCapRaw > 0 ? marketCapRaw : null;

  return {
    symbol: config.symbol,
    label: config.label,
    price,
    changePercent,
    marketCap,
    changeBasis: "prev-day",
    asOf: price != null ? yahooAsOf(quote, sparklineAt) : null,
    quoteSource: price != null ? "yahoo" : undefined,
    ...(marketState ? { marketState } : {}),
    ...(delayRaw != null ? { exchangeDataDelayedBy: Math.round(delayRaw) } : {}),
    ...(quoteTimeMs != null ? { quoteTime: new Date(quoteTimeMs).toISOString() } : {}),
    sparkline,
    sparklineAt,
    ...(trend.change1mPercent !== undefined ? { change1mPercent: trend.change1mPercent } : {}),
    ...(trend.change3mPercent !== undefined ? { change3mPercent: trend.change3mPercent } : {}),
  };
}

/**
 * 사건(뉴스) 발생 시점 근처 종가 — "이 사건 이후 종목이 얼마나 움직였나" 계산용 앵커 가격.
 * - 최근(~5일): 15분봉 ±45분
 * - 그 이전(개전일 등): 일봉으로 역추적 — Yahoo 15분봉은 수년 전을 못 줌
 */
export async function fetchPriceNearTimestamp(
  symbol: string,
  atMs: number,
): Promise<number | null> {
  const ageMs = Date.now() - atMs;
  const useDaily = ageMs > 5 * 24 * 60 * 60 * 1000;

  try {
    if (useDaily) {
      const period1 = new Date(atMs - 10 * 24 * 60 * 60 * 1000);
      const period2 = new Date(atMs + 10 * 24 * 60 * 60 * 1000);
      const chart = await yahooFinance.chart(symbol, {
        period1,
        period2,
        interval: "1d",
      });
      return closestBarClose(chartQuotes(chart), atMs);
    }

    const period1 = new Date(atMs - 45 * 60 * 1000);
    const period2 = new Date(atMs + 45 * 60 * 1000);
    const chart = await yahooFinance.chart(symbol, { period1, period2, interval: "15m" });
    return closestBarClose(chartQuotes(chart), atMs);
  } catch {
    // 15분 실패 시 일봉 폴백 (경계 구간)
    try {
      const period1 = new Date(atMs - 14 * 24 * 60 * 60 * 1000);
      const period2 = new Date(atMs + 14 * 24 * 60 * 60 * 1000);
      const chart = await yahooFinance.chart(symbol, {
        period1,
        period2,
        interval: "1d",
      });
      return closestBarClose(chartQuotes(chart), atMs);
    } catch {
      return null;
    }
  }
}

function closestBarClose(
  quotes: Array<{ date?: Date | string | null; close?: number | null }>,
  atMs: number,
): number | null {
  let closest: number | null = null;
  let closestDiff = Infinity;
  for (const bar of quotes) {
    const close = finiteNumber(bar.close);
    if (close == null) continue;
    const barDate =
      bar.date instanceof Date ? bar.date : new Date(bar.date as unknown as string);
    if (!Number.isFinite(barDate.getTime())) continue;
    const diff = Math.abs(barDate.getTime() - atMs);
    if (diff < closestDiff) {
      closest = close;
      closestDiff = diff;
    }
  }
  return closest;
}

/**
 * 사건 반응 "판정"용 평소 변동폭 — 최근 30일 일간 수익률의 표준편차(%).
 *
 * 원시 변동률(-1.2% 등)만으로는 그게 이례적인지 평범한지 알 수 없다.
 * 이 값으로 나눠서 σ(시그마) 단위로 환산해야 "영향 있음/없음" 판정이 가능하다.
 * 하루 단위로 거의 안 변하므로 호출부에서 길게 캐시할 것.
 */
export async function fetchDailyVolatilityPercent(symbol: string): Promise<number | null> {
  try {
    const chart = await yahooFinance.chart(symbol, {
      period1: new Date(Date.now() - 45 * 24 * 60 * 60 * 1000),
      interval: "1d",
    });
    const closes = chartQuotes(chart)
      .map((bar) => finiteNumber(bar.close))
      .filter((value): value is number => value != null);
    if (closes.length < 10) return null;

    const returns: number[] = [];
    for (let i = 1; i < closes.length; i += 1) {
      const prev = closes[i - 1];
      if (!prev) continue;
      returns.push(((closes[i] - prev) / prev) * 100);
    }
    if (returns.length < 5) return null;

    const mean = returns.reduce((sum, r) => sum + r, 0) / returns.length;
    const variance =
      returns.reduce((sum, r) => sum + (r - mean) ** 2, 0) / (returns.length - 1);
    const stdev = Math.sqrt(variance);
    return Number.isFinite(stdev) && stdev > 0 ? stdev : null;
  } catch {
    return null;
  }
}

/** 미국 정규장 개장 여부 (대략) — 장 마감 중엔 "영향 없음"이 아니라 "판정 보류"여야 한다 */
export function isUsMarketLikelyOpen(at: Date = new Date()): boolean {
  // 미 동부시각으로 환산 (DST는 무시한 근사 — 판정 보류 여부만 가르면 되므로 충분)
  const etHour = (at.getUTCHours() - 5 + 24) % 24;
  const etDay = at.getUTCDay();
  if (etDay === 0 || etDay === 6) return false;
  // 09:30~16:00 ET
  if (etHour < 9 || etHour >= 16) return false;
  if (etHour === 9 && at.getUTCMinutes() < 30) return false;
  return true;
}

/** 차트 응답의 봉 목록 — 없거나 배열이 아니면 빈 목록 */
function chartQuotes(chart: unknown): Array<{ date?: Date | string | null; close?: number | null }> {
  const quotes = (chart as { quotes?: unknown } | null | undefined)?.quotes;
  return Array.isArray(quotes) ? (quotes as Array<{ date?: Date | string | null; close?: number | null }>) : [];
}

/** 일봉 이력에서 스파크라인(최근 40일)과 1개월·3개월 추세를 함께 뽑는다 */
function chartQuotesToTrend(quotes: Array<{ date?: Date | string | null; close?: number | null }>): DatedSparkline {
  const full = chartQuotesToSparkline(quotes);
  const spark = sliceDatedWindow(full.closes, full.times, DAILY_SPARK_DAYS);
  return {
    ...spark,
    change1mPercent: lookbackChangePercent(full.closes, full.times, EQUITY_TREND_MONTH_LOOKBACK_DAYS),
    change3mPercent: lookbackChangePercent(full.closes, full.times, EQUITY_TREND_QUARTER_LOOKBACK_DAYS),
  };
}

/** 일봉 종가 스파크라인 — 전일대비 추세와 같은 축. 봉 시각도 같이 들고 온다 */
async function fetchDailySparkline(symbol: string): Promise<DatedSparkline> {
  try {
    const chart = await yahooFinance.chart(symbol, {
      period1: new Date(Date.now() - DAILY_TREND_DAYS * DAY_MS),
      interval: "1d",
    });
    return chartQuotesToTrend(chartQuotes(chart));
  } catch {
    return { closes: [], times: [], change1mPercent: null, change3mPercent: null };
  }
}

export async function fetchStockTickers(): Promise<StockTickerItem[]> {
  if (inflightLiveFetch) return inflightLiveFetch;

  inflightLiveFetch = withTimeout(fetchStockTickersLive(), LIVE_FETCH_TIMEOUT_MS, "yahoo-finance").finally(
    () => {
      inflightLiveFetch = null;
    },
  );

  return inflightLiveFetch;
}

/**
 * FININT 티커 — 등락은 전부 전일(직전 관측) 대비.
 *
 * - Yahoo: 현재가 + previousClose로 전일대비 %, 일봉 스파크라인.
 * - Databento 키가 있으면: CME 선물(CL/BZ/NG/…)은 Databento ohlcv-1d 우선.
 * - FRED 키가 있으면: 값이 비었거나 FRED 관측일이 더 새로울 때만 FRED로 채운다.
 *   예전에는 FRED가 Yahoo 시세를 늘 덮어써서, 며칠 늦게 올라오는 FRED 값(천연가스 12/08)이
 *   「전일 대비」로 떴다. FRED 전용 계열(연방기금 금리)은 그대로 FRED다.
 * - 마지막에 날짜를 보고 묵은 값의 등락률을 비운다(`applyQuoteFreshness`).
 */
async function fetchStockTickersLive(): Promise<StockTickerItem[]> {
  const yahooItems = await fetchYahooTickers(STOCK_TICKER_SYMBOLS);
  const bySymbol = new Map(yahooItems.map((item) => [item.symbol, item]));

  if (hasDatabentoApiKey()) {
    const labelBySymbol = new Map(
      STOCK_TICKER_SYMBOLS.map((c) => [c.symbol, c.label] as const),
    );
    const dbTickers = await fetchDatabentoFuturesTickers(labelBySymbol);
    for (const [symbol, item] of dbTickers) {
      bySymbol.set(symbol, preferQuote(bySymbol.get(symbol), item));
    }
  }

  if (hasFredApiKey()) {
    const fredOnly = new Set(FRED_ONLY_TICKER_SYMBOLS.map((c) => c.symbol));
    const overlaySymbols = [
      ...STOCK_TICKER_SYMBOLS.filter((c) => symbolHasFredSeries(c.symbol)).map((c) => c.symbol),
      ...FRED_ONLY_TICKER_SYMBOLS.map((c) => c.symbol),
    ];
    const fredReadings = await fetchFredReadingsBySymbol(overlaySymbols);
    const allConfigs = [...STOCK_TICKER_SYMBOLS, ...FRED_ONLY_TICKER_SYMBOLS];
    for (const config of allConfigs) {
      const fred = fredReadings.get(config.symbol);
      if (!fred || fred.price == null) continue;
      const current = bySymbol.get(config.symbol);
      const useFred =
        fredOnly.has(config.symbol) ||
        current == null ||
        current.price == null ||
        isNewerQuote(fred.asOf, current.asOf);
      if (!useFred) continue;
      bySymbol.set(config.symbol, {
        symbol: config.symbol,
        label: config.label,
        price: fred.price,
        changePercent: fred.changePercent,
        changeBasis: "prev-day",
        asOf: fred.asOf,
        quoteSource: "fred",
        sparkline:
          fred.sparkline.length > 0
            ? fred.sparkline
            : (current?.sparkline ?? []),
        sparklineAt:
          fred.sparkline.length > 0
            ? fred.sparklineAt
            : (current?.sparklineAt ?? []),
        ...(current?.change1mPercent !== undefined ? { change1mPercent: current.change1mPercent } : {}),
        ...(current?.change3mPercent !== undefined ? { change3mPercent: current.change3mPercent } : {}),
      });
    }
  }

  const ordered = [...STOCK_TICKER_SYMBOLS, ...FRED_ONLY_TICKER_SYMBOLS];
  const items = ordered.map(
    (config) =>
      bySymbol.get(config.symbol) ?? {
        symbol: config.symbol,
        label: config.label,
        price: null,
        changePercent: null,
        changeBasis: "prev-day" as const,
        asOf: null,
        change1mPercent: null,
        change3mPercent: null,
        sparkline: [],
      },
  );
  /**
   * 한 건도 못 읽었으면 빈 시세를 200으로 내보내지 않는다.
   * 빈 값은 12분 캐시에 앉아 화면을 그대로 비워 두기 때문에, 실패로 밝혀야 다음 요청이 다시 받는다.
   */
  if (items.length > 0 && items.every((item) => item.price == null)) {
    throw new Error("시세를 한 건도 읽지 못했습니다(Yahoo 빈 응답·형식 오류)");
  }
  return applyQuoteFreshness(items);
}

/**
 * Databento 일봉과 Yahoo 시세 중 하나. Databento는 거래소 원천이라 날짜가 같거나 더 새로우면 쓰고,
 * Yahoo가 더 새로운 날짜를 들고 있으면(Databento 일봉이 하루 늦게 닫히는 경우) Yahoo를 지킨다.
 */
export function preferQuote(
  current: StockTickerItem | undefined,
  databento: StockTickerItem,
): StockTickerItem {
  if (!current || current.price == null) return databento;
  if (databento.price == null) return current;
  return isNewerQuote(current.asOf, databento.asOf) ? current : databento;
}

/** 한 번에 여러 종목 시세를 받되, 묶음 호출이 통째로 터지면 종목별로 다시 시도한다 */
const QUOTE_FALLBACK_CONCURRENCY = 4;

async function quoteEachSymbol(symbols: string[]): Promise<Array<Record<string, unknown>>> {
  const out: Array<Record<string, unknown>> = [];
  for (let i = 0; i < symbols.length; i += QUOTE_FALLBACK_CONCURRENCY) {
    const chunk = symbols.slice(i, i + QUOTE_FALLBACK_CONCURRENCY);
    const settled = await Promise.allSettled(chunk.map((symbol) => yahooFinance.quote(symbol)));
    for (const result of settled) {
      if (result.status === "fulfilled") out.push(...normalizeQuoteList(result.value));
    }
  }
  return out;
}

/**
 * Yahoo 묶음 시세 — 형식이 깨졌거나 한 종목 때문에 통째로 실패해도 나머지는 살린다.
 *
 * 예전에는 `yahooFinance.quote(symbols)` 하나가 던지면 응답 전체가 502가 됐다(같은
 * “시세 형식 오류” 로그가 하루에도 몇 번). 지금은 묶음이 실패하면 종목별로 다시 물어
 * 읽힌 종목만 쓴다. 하나도 못 읽었을 때만 빈 목록이고, 그때는 호출부가 밝힌다.
 */
async function quoteSymbolsSafely(symbols: string[]): Promise<Array<Record<string, unknown>>> {
  try {
    return normalizeQuoteList(await yahooFinance.quote(symbols));
  } catch {
    return quoteEachSymbol(symbols);
  }
}

/** Yahoo quote + 일봉 스파크라인 — 전일대비 등락 */
async function fetchYahooTickers(
  configs: StockTickerSymbol[],
): Promise<StockTickerItem[]> {
  if (configs.length === 0) return [];
  const symbols = configs.map((item) => item.symbol);
  const [quotes, sparklines] = await Promise.all([
    quoteSymbolsSafely(symbols),
    Promise.all(configs.map((config) => fetchDailySparkline(config.symbol))),
  ]);
  const quoteBySymbol = new Map<string, Record<string, unknown>>();

  for (const quote of quotes) {
    const symbol = typeof quote.symbol === "string" ? quote.symbol : null;
    if (symbol) quoteBySymbol.set(symbol, quote);
  }

  return configs.map((config, index) => {
    const spark = sparklines[index] ?? { closes: [], times: [] };
    return toTickerItem(
      config,
      quoteBySymbol.get(config.symbol),
      spark.closes,
      spark.times,
      { change1mPercent: spark.change1mPercent ?? null, change3mPercent: spark.change3mPercent ?? null },
    );
  });
}
