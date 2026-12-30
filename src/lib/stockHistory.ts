/**
 * 거래 자산 차트 이력 — `/api/stock-tickers/history`의 순수 계산 + 원천 조회.
 *
 * COMMERCIAL-WARNING(yahoo-finance) — 노란불 4. query1.finance.yahoo.com 은 비상업 약관 소스다.
 * 상업 티어에서도 일부로 끄지 않는다(시장 보드 유지). 유료 출시 전에 FRED 확대 + Databento·CME 또는
 * 상업 시세 라이선스로 교체할 것. @see src/lib/commercial/yahooFinanceNotice.ts · docs/commercial-licensing.md
 *
 * 거래 자산(주식·선물·환율·원자재·ETF)은 Yahoo Finance v8 chart의 구간·간격을
 * `chartRanges.YAHOO_CHART_SPEC`(10단) 그대로 골라 받는다. 받은 봉은 종가만 남기고,
 * 구간을 넘는 봉은 «마지막 봉 시각» 기준으로 잘라내고, 점이 많으면 균등하게 솎는다.
 *
 * 정직 규칙
 *  - Yahoo가 준 봉만 쓴다. 종가가 비었거나 0 이하인 봉은 버린다 — 값을 지어내지 않는다.
 *  - 봉이 2점에 못 미치면(주말·장 마감·신규 상장) ok:false · points:[]로 비운다.
 *  - 장 마감으로 마지막 봉이 요청 창보다 오래됐으면 그 사실을 `requestedFrom`·`from`으로
 *    드러내고, 화면은 「마지막 거래 구간」 기준이라고 적는다.
 *  - Yahoo에 없는 FRED 전용 심볼(FEDFUNDS 등)은 FRED 공식 관측을 쓴다(월간).
 */

import {
  YAHOO_CHART_SPEC,
  chartTimeframe,
  downsampleChartPoints,
  isChartTimeframeKey,
  slicePointsByTimeframeDate,
  trimPointsToLastWindow,
  type ChartCadence,
  type ChartTimeframeKey,
} from "@/lib/chartRanges";
import { FRED_ONLY_TICKER_SYMBOLS, STOCK_TICKER_SYMBOLS, TICKER_DISPLAY_NAMES } from "@/lib/stockTickers";
import { FRED_SERIES_BY_SYMBOL } from "@/lib/fred";
import { SP500_YAHOO_SYMBOLS } from "@/lib/sp500";
import { fetchFredObservations } from "@/lib/macroDeskSignals";

export const YAHOO_CHART_BASE = "https://query1.finance.yahoo.com/v8/finance/chart";
const HTTP_USER_AGENT = "Mozilla/5.0 (compatible; CrossCheckGlobe/0.2; +https://www.crosscheckglobe.com)";
const FETCH_TIMEOUT_MS = 12_000;
/** FRED 관측을 받을 때 이 심볼은 월간 공식 금리다 */
const FRED_HISTORY_MAX_POINTS = 240;

export type StockHistoryPoint = {
  /** 봉 시각 (epoch ms) */
  t: number;
  /** 종가 */
  c: number;
  /** 시가·고가·저가 — Yahoo가 준 봉에만 있다(FRED 관측·옛 응답엔 없다). 봉 차트가 쓴다 */
  o?: number;
  h?: number;
  l?: number;
};

export type StockHistoryPayload = {
  ok: boolean;
  symbol: string;
  timeframe: ChartTimeframeKey;
  cadence: ChartCadence;
  /** 봉 간격 — Yahoo interval(5m·15m·30m·1h·1d·1wk·1mo) 또는 FRED cadence */
  granularity: string;
  points: StockHistoryPoint[];
  /** 실제 봉이 덮는 구간 (epoch ms). 점이 없으면 null */
  from: number | null;
  to: number | null;
  /** 요청 창 시작 — now − windowMs */
  requestedFrom: number;
  source: "yahoo" | "fred";
  sourceUrl: string;
  error?: string;
};

/** 앱이 실제로 쓰는 심볼만 이력 조회를 허용한다 — 임의 심볼 프록시 방지 */
const KNOWN_HISTORY_SYMBOLS: ReadonlySet<string> = new Set<string>([
  ...STOCK_TICKER_SYMBOLS.map((entry) => entry.symbol),
  ...FRED_ONLY_TICKER_SYMBOLS.map((entry) => entry.symbol),
  ...Object.keys(TICKER_DISPLAY_NAMES),
  ...Object.keys(FRED_SERIES_BY_SYMBOL),
  // 사건 반응 계산이 쓰는 벤치마크 지수
  "^GSPC",
  "^IXIC",
  // 트레이더 월 S&P 500 히트맵 — 타일을 누르면 그 종목 차트를 연다(구성 종목 503개만, 임의 심볼은 그대로 막는다)
  ...SP500_YAHOO_SYMBOLS,
]);

export function isKnownStockHistorySymbol(symbol: string): boolean {
  return KNOWN_HISTORY_SYMBOLS.has(symbol);
}

export function isFredOnlyHistorySymbol(symbol: string): boolean {
  return FRED_ONLY_TICKER_SYMBOLS.some((entry) => entry.symbol === symbol);
}

/** Yahoo v8 chart URL — 10단 구간·간격을 그대로 싣는다 */
export function yahooStockChartUrl(symbol: string, timeframe: ChartTimeframeKey): string {
  const spec = YAHOO_CHART_SPEC[timeframe];
  return `${YAHOO_CHART_BASE}/${encodeURIComponent(symbol)}?range=${encodeURIComponent(spec.range)}&interval=${encodeURIComponent(spec.interval)}`;
}

export function stockHistorySourceUrl(symbol: string, source: "yahoo" | "fred"): string {
  if (source === "fred") {
    const seriesId = FRED_SERIES_BY_SYMBOL[symbol] ?? symbol;
    return `https://fred.stlouisfed.org/series/${encodeURIComponent(seriesId)}`;
  }
  return `https://finance.yahoo.com/quote/${encodeURIComponent(symbol)}`;
}

export type YahooStockBar = { t: number; c: number };

function positiveNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
}

/**
 * 시가·고가·저가를 붙인다 — 셋 다 실제 값이고 고가 ≥ max(시가, 종가) ≥ min(시가, 종가) ≥ 저가일 때만.
 * 하나라도 빠지거나 앞뒤가 안 맞으면 종가만 둔다(봉을 지어내지 않는다).
 */
function withOhlc(point: StockHistoryPoint, open: unknown, high: unknown, low: unknown): StockHistoryPoint {
  const o = positiveNumber(open);
  const h = positiveNumber(high);
  const l = positiveNumber(low);
  if (o == null || h == null || l == null) return point;
  const top = Math.max(o, point.c);
  const bottom = Math.min(o, point.c);
  if (h + 1e-9 < top || l - 1e-9 > bottom || l > h) return point;
  return { ...point, o, h, l };
}

/**
 * Yahoo v8 chart JSON → 유효한 봉(종가만). 시각(초)은 ms로 바꾸고, 닫은 값이 없거나
 * 0 이하인 봉은 버린다. 같은 시각의 봉은 하나만 남긴다(정렬: 오래된 → 최신).
 */
export function parseYahooStockBars(json: unknown): StockHistoryPoint[] {
  const root = json as
    | {
        chart?: {
          result?: Array<{
            timestamp?: unknown;
            indicators?: { quote?: Array<{ close?: unknown; open?: unknown; high?: unknown; low?: unknown }> };
          }> | null;
        };
      }
    | null
    | undefined;
  const result = root?.chart?.result?.[0];
  const timestamps = result?.timestamp;
  const quote = result?.indicators?.quote?.[0];
  const closes = quote?.close;
  if (!Array.isArray(timestamps) || !Array.isArray(closes)) return [];
  const opens = Array.isArray(quote?.open) ? (quote.open as unknown[]) : null;
  const highs = Array.isArray(quote?.high) ? (quote.high as unknown[]) : null;
  const lows = Array.isArray(quote?.low) ? (quote.low as unknown[]) : null;

  const out: StockHistoryPoint[] = [];
  const length = Math.min(timestamps.length, closes.length);
  for (let i = 0; i < length; i += 1) {
    const ts = timestamps[i];
    const close = closes[i];
    if (typeof ts !== "number" || !Number.isFinite(ts)) continue;
    if (typeof close !== "number" || !Number.isFinite(close) || close <= 0) continue;
    out.push(withOhlc({ t: ts * 1000, c: close }, opens?.[i], highs?.[i], lows?.[i]));
  }
  out.sort((a, b) => a.t - b.t);
  const dedup: StockHistoryPoint[] = [];
  for (const point of out) {
    const prev = dedup[dedup.length - 1];
    if (prev && prev.t === point.t) {
      dedup[dedup.length - 1] = point;
    } else {
      dedup.push(point);
    }
  }
  return dedup;
}

/** 구간에 맞춰 자르고(마지막 봉 시각 기준) 점이 많으면 솎아 낸다 */
export function shapeStockHistory(
  points: readonly StockHistoryPoint[],
  timeframe: ChartTimeframeKey,
): StockHistoryPoint[] {
  const spec = YAHOO_CHART_SPEC[timeframe];
  let out = points.slice();
  if (spec.trimLastMs) out = trimPointsToLastWindow(out, spec.trimLastMs);
  out = downsampleChartPoints(out, spec.maxPoints);
  return out;
}

/** 관측일 간격의 중앙값으로 발표 주기를 짐작한다 — FRED 관측(일간·월간)에만 쓴다 */
export function cadenceFromObservationDates(dates: readonly string[]): ChartCadence {
  const times = dates
    .map((date) => Date.parse(`${date}T00:00:00Z`))
    .filter((ms) => Number.isFinite(ms))
    .sort((a, b) => a - b);
  if (times.length < 3) return "monthly";
  const gaps: number[] = [];
  for (let i = 1; i < times.length; i += 1) gaps.push(times[i]! - times[i - 1]!);
  gaps.sort((a, b) => a - b);
  const median = gaps[Math.floor(gaps.length / 2)]!;
  const day = 86_400_000;
  if (median >= 20 * day) return "monthly";
  if (median >= 4 * day) return "weekly";
  return "daily";
}

export type FetchStockHistoryOptions = {
  fetchImpl?: typeof fetch;
  now?: Date;
  fredApiKey?: string | null;
};

async function fetchYahooHistory(
  fetchImpl: typeof fetch,
  symbol: string,
  timeframe: ChartTimeframeKey,
): Promise<StockHistoryPoint[]> {
  const res = await fetchImpl(yahooStockChartUrl(symbol, timeframe), {
    headers: { Accept: "application/json", "User-Agent": HTTP_USER_AGENT },
    cache: "no-store",
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Yahoo HTTP ${res.status}`);
  const json = (await res.json()) as unknown;
  return parseYahooStockBars(json);
}

async function fetchFredHistory(
  fetchImpl: typeof fetch,
  symbol: string,
  timeframe: ChartTimeframeKey,
  options: { now: Date; fredApiKey?: string | null },
): Promise<{ points: StockHistoryPoint[]; dates: string[]; cadence: ChartCadence }> {
  const seriesId = FRED_SERIES_BY_SYMBOL[symbol] ?? symbol;
  const windowMs = chartTimeframe(timeframe).windowMs;
  const cosd = new Date(options.now.getTime() - windowMs).toISOString().slice(0, 10);
  const { observations } = await fetchFredObservations(fetchImpl, seriesId, {
    cosd,
    apiKey: options.fredApiKey ?? (process.env.FRED_API_KEY?.trim() || null),
  });
  const dated = observations
    .filter((o) => Number.isFinite(o.value) && /^\d{4}-\d{2}-\d{2}$/.test(o.date))
    .map((o) => ({ date: o.date, value: o.value }));
  const sliced = slicePointsByTimeframeDate(dated, timeframe);
  const cadence = cadenceFromObservationDates(sliced.map((o) => o.date));
  const points = downsampleChartPoints(
    sliced.map((o) => ({ t: Date.parse(`${o.date}T00:00:00Z`), c: o.value })),
    FRED_HISTORY_MAX_POINTS,
  );
  return { points, dates: sliced.map((o) => o.date), cadence };
}

export async function fetchStockHistory(
  symbol: string,
  timeframe: ChartTimeframeKey,
  options: FetchStockHistoryOptions = {},
): Promise<StockHistoryPayload> {
  if (!isChartTimeframeKey(timeframe)) {
    throw new Error(`unknown timeframe: ${String(timeframe)}`);
  }
  const fetchImpl = options.fetchImpl ?? fetch;
  const now = options.now ?? new Date();
  const requestedFrom = now.getTime() - chartTimeframe(timeframe).windowMs;
  const base = {
    symbol,
    timeframe,
    requestedFrom,
  };

  if (isFredOnlyHistorySymbol(symbol)) {
    try {
      const { points, cadence } = await fetchFredHistory(fetchImpl, symbol, timeframe, {
        now,
        fredApiKey: options.fredApiKey,
      });
      const ok = points.length >= 2;
      return {
        ...base,
        ok,
        cadence,
        granularity: cadence === "monthly" ? "1mo" : cadence === "weekly" ? "1wk" : "1d",
        points: ok ? points : [],
        from: ok ? points[0]!.t : null,
        to: ok ? points[points.length - 1]!.t : null,
        source: "fred",
        sourceUrl: stockHistorySourceUrl(symbol, "fred"),
        ...(ok ? {} : { error: "이 구간에 받은 관측이 2개 미만입니다" }),
      };
    } catch (error) {
      return {
        ...base,
        ok: false,
        cadence: "monthly",
        granularity: "1mo",
        points: [],
        from: null,
        to: null,
        source: "fred",
        sourceUrl: stockHistorySourceUrl(symbol, "fred"),
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  const spec = YAHOO_CHART_SPEC[timeframe];
  try {
    const raw = await fetchYahooHistory(fetchImpl, symbol, timeframe);
    const points = shapeStockHistory(raw, timeframe);
    const ok = points.length >= 2;
    return {
      ...base,
      ok,
      cadence: "intraday",
      granularity: spec.interval,
      points: ok ? points : [],
      from: ok ? points[0]!.t : null,
      to: ok ? points[points.length - 1]!.t : null,
      source: "yahoo",
      sourceUrl: stockHistorySourceUrl(symbol, "yahoo"),
      ...(ok ? {} : { error: "이 구간에 받은 시세 봉이 2개 미만입니다" }),
    };
  } catch (error) {
    return {
      ...base,
      ok: false,
      cadence: "intraday",
      granularity: spec.interval,
      points: [],
      from: null,
      to: null,
      source: "yahoo",
      sourceUrl: stockHistorySourceUrl(symbol, "yahoo"),
      error: error instanceof Error ? error.message : String(error),
    };
  }
}
