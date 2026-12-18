import { NextResponse } from "next/server";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { getCached, setCached } from "@/lib/apiCache";
import { logApiRoute } from "@/lib/apiRouteLog";
import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { isApiStubMode } from "@/lib/apiStubMode";
import {
  buildCommodityOverlay,
  commodityOverlayConfig,
  invalidOverlayPayload,
  type CommodityOverlayPayload,
} from "@/lib/commodityPolymarketOverlay";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** 원자재·폴리마켓 시계열 — Yahoo·Gamma·Data API를 합쳐 만든 결과라 5분 캐시 */
const TTL_MS = 5 * 60_000;
const CDN_OK = publicCacheHeaders({ sMaxAge: 180, swr: 300 });

function failurePayload(
  symbol: string,
  unavailable: CommodityOverlayPayload["unavailable"],
  notes: string[],
): CommodityOverlayPayload {
  const generatedAt = new Date().toISOString();
  const config = commodityOverlayConfig(symbol);
  if (!config) {
    const base = invalidOverlayPayload(symbol, generatedAt);
    return { ...base, unavailable, notes };
  }
  return {
    ok: false,
    symbol: config.symbol,
    name: config.name,
    unit: config.unit,
    generatedAt,
    commodity: null,
    polymarket: null,
    aligned: [],
    axes: null,
    divergence: null,
    unavailable,
    notes,
  };
}

/**
 * GET /api/commodity-overlay?symbol=CL=F
 *
 * 왼쪽 축 원자재 일봉 종가(Yahoo chart) + 오른쪽 축 연관 Polymarket Yes 확률
 * (Gamma로 토큰을 찾고 Data API prices-history)을 같은 시간축으로 돌려준다.
 * 한쪽이라도 못 받으면 점을 채우지 않고 `ok:false`·`unavailable`로 그 사실만 밝힌다.
 */
export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.stock);
  if (limited) return limited;

  const { searchParams } = new URL(request.url);
  const symbol = (searchParams.get("symbol") ?? "").trim();
  if (!commodityOverlayConfig(symbol)) {
    return NextResponse.json(invalidOverlayPayload(symbol, new Date().toISOString()), {
      status: 400,
      headers: NO_STORE_HEADERS,
    });
  }

  if (isApiStubMode()) {
    return NextResponse.json(
      failurePayload(symbol, ["yahoo", "polymarket"], ["stub_mode"]),
      { headers: NO_STORE_HEADERS },
    );
  }

  const cacheKey = `commodity-overlay-v1:${symbol}`;
  const hit = getCached<CommodityOverlayPayload>(cacheKey);
  if (hit) {
    return NextResponse.json({ ...hit, cached: true }, { headers: CDN_OK });
  }

  try {
    const data = await buildCommodityOverlay(symbol);
    if (data.ok) setCached(cacheKey, data, TTL_MS);
    else {
      logApiRoute("/api/commodity-overlay", "warn", "series_unavailable", {
        symbol,
        unavailable: data.unavailable.join(","),
      });
    }
    return NextResponse.json(
      { ...data, cached: false },
      { headers: data.ok ? CDN_OK : NO_STORE_HEADERS },
    );
  } catch (error) {
    const message = publicErrorMessage(error, "commodity-overlay failed");
    logApiRoute("/api/commodity-overlay", "error", "fetch_failed", { symbol, message });
    return NextResponse.json(
      failurePayload(symbol, ["yahoo", "polymarket"], [message]),
      { status: 502, headers: NO_STORE_HEADERS },
    );
  }
}
