import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { NextResponse } from "next/server";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { logApiRoute } from "@/lib/apiRouteLog";
import { isApiStubMode } from "@/lib/apiStubMode";
import { hasDatabentoApiKey, isDatabentoEnabled } from "@/lib/databento/env";
import {
  FUTURES_LIVE_CHANGE_WINDOW_SEC,
} from "@/lib/databento/futuresLiveConstants";
import {
  fetchFuturesLiveTickersCached,
  getFuturesLiveIssue,
  type FuturesLiveTicker,
} from "@/lib/databento/fetchFuturesLive";
import { DATABENTO_FUTURES_YAHOO_SYMBOLS } from "@/lib/databento/symbolMap";
import { tickerDisplayName } from "@/lib/stockTickers";
import { NO_STORE_HEADERS } from "@/lib/httpCacheHeaders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function stubTickers(): FuturesLiveTicker[] {
  return DATABENTO_FUTURES_YAHOO_SYMBOLS.map((symbol) => ({
    symbol,
    label: tickerDisplayName(symbol, "en"),
    price: null,
    changePercent: null,
    changeWindowSec: FUTURES_LIVE_CHANGE_WINDOW_SEC,
    asOf: null,
  }));
}

export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.stockFuturesLive);
  if (limited) return limited;

  try {
    if (isApiStubMode() || !hasDatabentoApiKey()) {
      return NextResponse.json(
        {
          receivedAt: new Date().toISOString(),
          tickers: stubTickers(),
          changeWindowSec: FUTURES_LIVE_CHANGE_WINDOW_SEC,
          // Databento는 유료라 기본으로 꺼 둔다(DATABENTO_ENABLED). 꺼진 것을 «키 없음»이라 적지 않는다(2026-12-23 5차 점검)
          attribution: isApiStubMode()
            ? "Stub mode — Databento disabled"
            : isDatabentoEnabled()
              ? "Databento key missing"
              : "Databento off — paid live futures not subscribed",
          available: false,
          reason: isApiStubMode() ? "stub" : isDatabentoEnabled() ? "key_missing" : "disabled",
        },
        { headers: NO_STORE_HEADERS },
      );
    }

    const tickers = await fetchFuturesLiveTickersCached();
    // 값이 하나도 없으면 «사용 가능»이라고 적지 않고 이유를 함께 돌려준다(2026-12-23 점검: 8종 모두 null인데 available:true였다)
    const hasPrice = tickers.some((t) => t.price != null);
    const issue = hasPrice ? null : getFuturesLiveIssue();
    return NextResponse.json(
      {
        receivedAt: new Date().toISOString(),
        tickers,
        changeWindowSec: FUTURES_LIVE_CHANGE_WINDOW_SEC,
        attribution: "Databento (CME · ohlcv-1s)",
        available: hasPrice,
        ...(hasPrice ? {} : { reason: issue?.reason ?? "no_rows", availableEnd: issue?.availableEnd ?? null }),
      },
      { headers: NO_STORE_HEADERS },
    );
  } catch (error) {
    const message = publicErrorMessage(error, "futures-live failed");
    logApiRoute("/api/stock-tickers/futures-live", "error", "fetch_failed", {
      message,
    });
    return NextResponse.json(
      {
        receivedAt: new Date().toISOString(),
        tickers: [],
        error: message,
        available: false,
      },
      { status: 502, headers: NO_STORE_HEADERS },
    );
  }
}
