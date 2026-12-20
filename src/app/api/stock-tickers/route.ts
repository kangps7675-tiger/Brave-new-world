import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { NextResponse } from "next/server";
import { cachedFetchJson } from "@/lib/apiCache";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { logApiRoute } from "@/lib/apiRouteLog";
import { isApiStubMode } from "@/lib/apiStubMode";
import { fetchStockTickers, stubStockTickers } from "@/lib/stockTickersFetch";
import { FRED_ATTRIBUTION, hasFredApiKey } from "@/lib/fred";
import { hasDatabentoApiKey } from "@/lib/databento/env";
import { STOCK_TICKERS_CACHE_KEY, STOCK_TICKERS_CACHE_TTL_MS } from "@/lib/stockTickersCache";
import {
  CDN_CACHE,
  NO_STORE_HEADERS,
  publicCacheHeaders,
} from "@/lib/httpCacheHeaders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STOCK_CDN = publicCacheHeaders(CDN_CACHE.stock);

function stockAttribution(): string {
  const parts = ["전일 대비 등락", "Yahoo Finance"];
  if (hasDatabentoApiKey()) parts.push("Databento (CME 선물)");
  if (hasFredApiKey()) parts.push(`${FRED_ATTRIBUTION} (원자재·달러·환율·금리)`);
  return parts.join(" · ");
}

export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.stock);
  if (limited) return limited;

  try {
    if (isApiStubMode()) {
      return NextResponse.json(
        {
          receivedAt: new Date().toISOString(),
          cached: false,
          stub: true,
          tickers: stubStockTickers(),
          changeBasis: "prev-day",
          attribution: "Stub mode — Yahoo Finance disabled",
        },
        { headers: NO_STORE_HEADERS },
      );
    }

    const { data, cached, fetchedAt } = await cachedFetchJson(
      STOCK_TICKERS_CACHE_KEY,
      STOCK_TICKERS_CACHE_TTL_MS,
      fetchStockTickers,
    );
    return NextResponse.json(
      {
        // 요청 시각이 아니라 실제로 시세를 받아 둔 스냅샷 시각(캐시 히트면 그 시점)
        receivedAt: fetchedAt,
        cached,
        tickers: data,
        changeBasis: "prev-day",
        attribution: stockAttribution(),
      },
      { headers: STOCK_CDN },
    );
  } catch (error) {
    const message = publicErrorMessage(error, "stock-tickers failed");
    logApiRoute("/api/stock-tickers", "error", "fetch_failed", { message });
    return NextResponse.json(
      {
        receivedAt: new Date().toISOString(),
        cached: false,
        tickers: [],
        error: message,
      },
      { status: 502, headers: NO_STORE_HEADERS },
    );
  }
}
