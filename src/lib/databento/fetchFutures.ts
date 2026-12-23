/**
 * Databento Historical HTTP — ohlcv-1d → StockTickerItem 필드.
 * 키 없거나 실패 시 null (호출부가 Yahoo 폴백).
 */

import { getDatabentoApiKey } from "@/lib/databento/env";
import {
  databentoInstrumentForYahoo,
  DATABENTO_FUTURES_YAHOO_SYMBOLS,
  type DatabentoFuturesYahooSymbol,
} from "@/lib/databento/symbolMap";
import type { StockTickerItem } from "@/lib/stockTickers";
import { DATABENTO_JSON_PARAMS, parseDatabentoOhlcvBody } from "@/lib/databento/jsonRow";

const HIST_URL = "https://hist.databento.com/v0/timeseries.get_range";
const FETCH_TIMEOUT_MS = 18_000;
const SPARK_DAYS = 40;

function basicAuthHeader(apiKey: string): string {
  return `Basic ${Buffer.from(`${apiKey}:`, "utf8").toString("base64")}`;
}

function isoDateDaysAgo(days: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

async function fetchOhlcv1d(
  apiKey: string,
  yahooSymbol: DatabentoFuturesYahooSymbol,
): Promise<{ closes: number[]; times: number[] }> {
  const inst = databentoInstrumentForYahoo(yahooSymbol);
  if (!inst) return { closes: [], times: [] };

  const start = isoDateDaysAgo(SPARK_DAYS + 5);
  const end = isoDateDaysAgo(0);
  const body = new URLSearchParams({
    dataset: inst.dataset,
    symbols: inst.symbol,
    stype_in: inst.stypeIn,
    schema: "ohlcv-1d",
    ...DATABENTO_JSON_PARAMS,
    start,
    end,
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(HIST_URL, {
      method: "POST",
      headers: {
        Authorization: basicAuthHeader(apiKey),
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body,
      signal: controller.signal,
    });
    if (!res.ok) {
      // 조용히 Yahoo로 떨어지면 무엇이 막혔는지 아무도 모른다 — 상태와 본문 앞부분을 남긴다
      const detail = (await res.text().catch(() => "")).slice(0, 160).replace(/\s+/g, " ");
      console.warn(`[databento] ohlcv-1d ${inst.symbol} HTTP ${res.status} ${detail}`);
      return { closes: [], times: [] };
    }
    const bars = parseDatabentoOhlcvBody(await res.text());
    return {
      closes: bars.map((bar) => bar.close),
      times: bars.map((bar) => bar.tsMs),
    };
  } catch {
    return { closes: [], times: [] };
  } finally {
    clearTimeout(timer);
  }
}

function toTickerItem(
  yahooSymbol: DatabentoFuturesYahooSymbol,
  label: string,
  sparkline: number[],
  sparklineAt: number[] = [],
): StockTickerItem | null {
  if (sparkline.length < 1) return null;
  const price = sparkline[sparkline.length - 1]!;
  const prev = sparkline.length >= 2 ? sparkline[sparkline.length - 2]! : null;
  const changePercent =
    prev != null && prev !== 0 ? ((price - prev) / prev) * 100 : null;
  return {
    symbol: yahooSymbol,
    label,
    price,
    changePercent,
    changeBasis: "prev-day",
    // 마지막 봉의 날짜 — 응답을 받은 날이 아니다. 휴장·지연이면 이 날짜가 묵는다
    asOf:
      sparklineAt.length > 0
        ? new Date(sparklineAt[sparklineAt.length - 1]!).toISOString().slice(0, 10)
        : null,
    quoteSource: "databento",
    sparkline,
    sparklineAt,
  };
}

/**
 * 화이트리스트 선물에 대해 Databento ohlcv-1d를 가져와 Yahoo 심볼 키로 반환.
 * 부분 실패 시 성공분만 포함.
 */
export async function fetchDatabentoFuturesTickers(
  labelBySymbol: Map<string, string>,
): Promise<Map<string, StockTickerItem>> {
  const apiKey = getDatabentoApiKey();
  const out = new Map<string, StockTickerItem>();
  if (!apiKey) return out;

  await Promise.all(
    DATABENTO_FUTURES_YAHOO_SYMBOLS.map(async (yahooSymbol) => {
      const { closes, times } = await fetchOhlcv1d(apiKey, yahooSymbol);
      const label = labelBySymbol.get(yahooSymbol) ?? yahooSymbol;
      const item = toTickerItem(yahooSymbol, label, closes, times);
      if (item) out.set(yahooSymbol, item);
    }),
  );

  return out;
}
