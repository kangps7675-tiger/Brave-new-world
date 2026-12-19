import { NextResponse } from "next/server";
import { getCached, setCached } from "@/lib/apiCache";
import { logApiRoute } from "@/lib/apiRouteLog";
import { enforceIpRateLimit } from "@/lib/apiRateLimit";
import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import {
  emptyM2LiquidityPayload,
  fetchM2Liquidity,
  type M2LiquidityPayload,
} from "@/lib/m2Liquidity";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/m2-liquidity
 *
 * 미국 M2 통화량(FRED M2SL 월간 · WM2NS 주간)을 최신값·YoY·3개월 연환산·최근 24점으로 준다.
 * FRED_API_KEY가 있으면 API를 먼저 읽고, 없거나 실패하면 키 없는 fredgraph.csv로 받는다.
 * 한 번 받으면 6시간 메모리 캐시와 CDN 1시간 캐시에 둔다(M2SL은 월 1회 갱신).
 * 값이 없으면 0으로 채우지 않고 ok:false와 null을 내보내며 CDN에 붙이지 않는다.
 */

const CACHE_KEY = "m2-liquidity:v1";
const CACHE_TTL_MS = 6 * 60 * 60_000;
const PUBLIC_HEADERS = publicCacheHeaders({ sMaxAge: 3600, swr: 7200 });
const RATE_LIMIT = { key: "m2-liquidity", limit: 30, windowMs: 60_000 };

type M2LiquidityRouteResponse = M2LiquidityPayload & {
  cached: boolean;
  stale?: boolean;
};

let lastGood: M2LiquidityPayload | null = null;
let inflight: Promise<M2LiquidityPayload> | null = null;

async function loadFresh(): Promise<M2LiquidityPayload> {
  if (!inflight) {
    inflight = fetchM2Liquidity().finally(() => {
      inflight = null;
    });
  }
  return inflight;
}

export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_LIMIT);
  if (limited) return limited;

  try {
    const hit = getCached<M2LiquidityPayload>(CACHE_KEY);
    if (hit) {
      const payload: M2LiquidityRouteResponse = { ...hit, cached: true };
      return NextResponse.json(payload, { headers: hit.ok ? PUBLIC_HEADERS : NO_STORE_HEADERS });
    }

    const fresh = await loadFresh();
    if (fresh.ok) {
      setCached(CACHE_KEY, fresh, CACHE_TTL_MS);
      lastGood = fresh;
      const payload: M2LiquidityRouteResponse = { ...fresh, cached: false };
      return NextResponse.json(payload, { headers: PUBLIC_HEADERS });
    }

    if (lastGood) {
      const payload: M2LiquidityRouteResponse = {
        ...lastGood,
        cached: false,
        stale: true,
        fetchedAt: new Date().toISOString(),
      };
      return NextResponse.json(payload, { headers: PUBLIC_HEADERS });
    }

    const payload: M2LiquidityRouteResponse = { ...fresh, cached: false };
    return NextResponse.json(payload, { headers: NO_STORE_HEADERS });
  } catch (error) {
    const message = publicErrorMessage(error, "M2 유동성 자료를 불러오지 못했습니다");
    logApiRoute("/api/m2-liquidity", "error", "build_failed", { message });
    const payload: M2LiquidityRouteResponse = {
      ...emptyM2LiquidityPayload(message),
      cached: false,
      error: message,
    };
    return NextResponse.json(payload, { headers: NO_STORE_HEADERS });
  }
}
