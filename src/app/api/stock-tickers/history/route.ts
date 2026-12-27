import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { NextResponse } from "next/server";
import { getCached, setCached } from "@/lib/apiCache";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { logApiRoute } from "@/lib/apiRouteLog";
import { isApiStubMode } from "@/lib/apiStubMode";
import { parseSearchParams, stockHistoryQuerySchema } from "@/lib/apiQuerySchemas";
import {
  fetchStockHistory,
  isFredOnlyHistorySymbol,
  isKnownStockHistorySymbol,
  stockHistorySourceUrl,
  type StockHistoryPayload,
} from "@/lib/stockHistory";
import { chartTimeframe, type ChartTimeframeKey } from "@/lib/chartRanges";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/stock-tickers/history?symbol=ES%3DF&timeframe=6H
 *
 * 거래 자산 차트의 기간 10단(6H·1D·1W·1M·3M·6M·1Y·3Y·5Y·10Y) 이력.
 * 기간마다 Yahoo Finance v8 chart의 구간·간격을 `chartRanges.YAHOO_CHART_SPEC`대로 고른다.
 * 앱이 쓰는 심볼만 허용한다(임의 심볼 프록시 방지). 받은 봉이 2개 미만이면 ok:false ·
 * points:[]로 비워 두며 값을 지어내지 않는다.
 *
 * 기간·심볼별로 3~60분 메모리 캐시하고, 성공 응답만 CDN에 붙인다.
 */

interface HistoryRouteResponse extends StockHistoryPayload {
  cached: boolean;
}

function ttlMsFor(timeframe: ChartTimeframeKey): number {
  switch (timeframe) {
    case "6H":
    case "1D":
    case "1W":
      return 3 * 60_000;
    case "1M":
      return 10 * 60_000;
    case "3M":
    case "6M":
    case "1Y":
      return 30 * 60_000;
    default:
      return 60 * 60_000;
  }
}

function cacheHeadersFor(timeframe: ChartTimeframeKey) {
  switch (timeframe) {
    case "6H":
    case "1D":
    case "1W":
      return publicCacheHeaders({ sMaxAge: 60, swr: 120 });
    case "1M":
    case "3M":
    case "6M":
      return publicCacheHeaders({ sMaxAge: 300, swr: 600 });
    default:
      return publicCacheHeaders({ sMaxAge: 1800, swr: 3600 });
  }
}

export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.stockHistory);
  if (limited) return limited;

  const { searchParams } = new URL(request.url);
  const parsed = parseSearchParams(searchParams, stockHistoryQuerySchema);
  if (!parsed.ok) {
    return NextResponse.json(
      { error: parsed.error, issues: parsed.issues },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }
  const { symbol, timeframe } = parsed.data;

  if (!isKnownStockHistorySymbol(symbol)) {
    return NextResponse.json(
      { error: "unknown_symbol", symbol, timeframe },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const source = isFredOnlyHistorySymbol(symbol) ? "fred" : "yahoo";

  if (isApiStubMode()) {
    const payload: HistoryRouteResponse = {
      ok: false,
      cached: false,
      symbol,
      timeframe,
      cadence: source === "fred" ? "monthly" : "intraday",
      granularity: timeframe === "10Y" ? "1mo" : "1d",
      points: [],
      from: null,
      to: null,
      requestedFrom: Date.now() - chartTimeframe(timeframe).windowMs,
      source,
      sourceUrl: stockHistorySourceUrl(symbol, source),
      error: "Stub mode — market history disabled",
    };
    return NextResponse.json(payload, { headers: NO_STORE_HEADERS });
  }

  const cacheKey = `stock-history:v2-ohlc:${symbol}:${timeframe}`;
  try {
    const hit = getCached<StockHistoryPayload>(cacheKey);
    if (hit) {
      const payload: HistoryRouteResponse = { ...hit, cached: true };
      return NextResponse.json(payload, {
        headers: hit.ok ? cacheHeadersFor(timeframe) : NO_STORE_HEADERS,
      });
    }

    const fresh = await fetchStockHistory(symbol, timeframe);
    if (fresh.ok) setCached(cacheKey, fresh, ttlMsFor(timeframe));
    const payload: HistoryRouteResponse = { ...fresh, cached: false };
    return NextResponse.json(payload, {
      headers: fresh.ok ? cacheHeadersFor(timeframe) : NO_STORE_HEADERS,
    });
  } catch (error) {
    const message = publicErrorMessage(error, "종목 차트 이력을 불러오지 못했습니다");
    logApiRoute("/api/stock-tickers/history", "error", "fetch_failed", { message });
    const payload: HistoryRouteResponse = {
      ok: false,
      cached: false,
      symbol,
      timeframe,
      cadence: source === "fred" ? "monthly" : "intraday",
      granularity: "—",
      points: [],
      from: null,
      to: null,
      requestedFrom: Date.now() - chartTimeframe(timeframe).windowMs,
      source,
      sourceUrl: stockHistorySourceUrl(symbol, source),
      error: message,
    };
    return NextResponse.json(payload, { status: 502, headers: NO_STORE_HEADERS });
  }
}
