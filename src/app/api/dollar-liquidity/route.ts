import { NextResponse } from "next/server";
import { getCached, setCached } from "@/lib/apiCache";
import { logApiRoute } from "@/lib/apiRouteLog";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { fetchDollarLiquidity, type DollarLiquidityPayload } from "@/lib/dollarLiquidity";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/dollar-liquidity
 *
 * 재무부 TGA 잔액, 연준 ON RRP 잔액, SOFR을 공식 JSON에서 읽어 한 응답으로 준다.
 * 세 원천 모두 키가 필요 없다. 하나가 실패하면 그 계열만 ok:false로 두고 나머지를 싣는다.
 * 셋 다 실패하면 전체 ok:false이며 CDN에 붙이지 않는다(no-store).
 *
 * TGA·RRP는 하루 한 번, SOFR은 다음 영업일 아침에 갱신되므로 30분 메모리 캐시와
 * CDN 10분(s-maxage) 캐시로 충분하다.
 */

const CACHE_KEY = "dollar-liquidity:v1";
const CACHE_TTL_MS = 30 * 60_000;
const PUBLIC_HEADERS = publicCacheHeaders({ sMaxAge: 600, swr: 1200 });

type DollarLiquidityRouteResponse = DollarLiquidityPayload & {
  cached: boolean;
  error?: string;
};

export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.dollarLiquidity);
  if (limited) return limited;

  try {
    const hit = getCached<DollarLiquidityPayload>(CACHE_KEY);
    if (hit) {
      const payload: DollarLiquidityRouteResponse = { ...hit, cached: true };
      return NextResponse.json(payload, { headers: hit.ok ? PUBLIC_HEADERS : NO_STORE_HEADERS });
    }

    const feed = await fetchDollarLiquidity();
    if (feed.ok) setCached(CACHE_KEY, feed, CACHE_TTL_MS);
    const payload: DollarLiquidityRouteResponse = { ...feed, cached: false };
    return NextResponse.json(payload, { headers: feed.ok ? PUBLIC_HEADERS : NO_STORE_HEADERS });
  } catch (error) {
    const message = publicErrorMessage(error, "달러 유동성 자료를 불러오지 못했습니다");
    logApiRoute("/api/dollar-liquidity", "error", "build_failed", { message });
    const payload: DollarLiquidityRouteResponse = {
      ok: false,
      fetchedAt: new Date().toISOString(),
      cached: false,
      tga: emptySeries("usd_bn", "treasury-tga", "https://fiscaldata.treasury.gov/datasets/daily-treasury-statement/operating-cash-balance", message),
      rrp: emptySeries("usd_bn", "nyfed-rrp", "https://www.newyorkfed.org/markets/desk-operations/reverse-repo", message),
      sofr: emptySeries("pct", "nyfed-sofr", "https://www.newyorkfed.org/markets/reference-rates/sofr", message),
      net: { ok: false, date: null, reason: "missing_series", dailyDrainBn: null, weeklyDrainBn: null, direction: null },
      sources: [
        { id: "treasury-tga", ok: false, error: message },
        { id: "nyfed-rrp", ok: false, error: message },
        { id: "nyfed-sofr", ok: false, error: message },
      ],
      notes: [],
      error: message,
    };
    return NextResponse.json(payload, { headers: NO_STORE_HEADERS });
  }
}

function emptySeries(
  unit: "usd_bn" | "pct",
  sourceId: "treasury-tga" | "nyfed-rrp" | "nyfed-sofr",
  sourceUrl: string,
  error: string,
): DollarLiquidityPayload["tga"] {
  return {
    ok: false,
    value: null,
    date: null,
    change: null,
    previousDate: null,
    weeklyChange: null,
    weekAgoDate: null,
    unit,
    sourceId,
    sourceUrl,
    error,
  };
}
