import { NextResponse } from "next/server";
import { getCached, setCached } from "@/lib/apiCache";
import { logApiRoute } from "@/lib/apiRouteLog";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { fetchCftcCot, type CftcCotPayload } from "@/lib/cftcCot";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/cftc-cot
 *
 * CFTC COT 보고서에서 주요 선물 6종(WTI 원유·금·구리·미 10년 국채·일본 엔다·S&P 500 E-mini)의
 * 비상업 순포지션과 최근 5년 표본 백분위를 준다. 상품 3종에는 관리형 머니 순포지션도 붙는다.
 * 보고서는 매주 금요일에 한 번 나오므로 6시간 메모리 캐시와 CDN 1시간 캐시를 둔다.
 * 원천이 실패하면 ok:false와 빈 목록이며 CDN에 붙이지 않는다(no-store).
 */

const CACHE_KEY = "cftc-cot:v1";
const CACHE_TTL_MS = 6 * 60 * 60_000;
const PUBLIC_HEADERS = publicCacheHeaders({ sMaxAge: 3600, swr: 7200 });

type CftcCotRouteResponse = CftcCotPayload & {
  cached: boolean;
  error?: string;
};

export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.cftcCot);
  if (limited) return limited;

  try {
    const hit = getCached<CftcCotPayload>(CACHE_KEY);
    if (hit) {
      const payload: CftcCotRouteResponse = { ...hit, cached: true };
      return NextResponse.json(payload, { headers: hit.ok ? PUBLIC_HEADERS : NO_STORE_HEADERS });
    }

    const feed = await fetchCftcCot();
    if (feed.ok) setCached(CACHE_KEY, feed, CACHE_TTL_MS);
    const payload: CftcCotRouteResponse = { ...feed, cached: false };
    return NextResponse.json(payload, { headers: feed.ok ? PUBLIC_HEADERS : NO_STORE_HEADERS });
  } catch (error) {
    const message = publicErrorMessage(error, "CFTC COT 자료를 불러오지 못했습니다");
    logApiRoute("/api/cftc-cot", "error", "build_failed", { message });
    const payload: CftcCotRouteResponse = {
      ok: false,
      fetchedAt: new Date().toISOString(),
      cached: false,
      reportDate: null,
      windowWeeks: 0,
      markets: [],
      sources: [
        { id: "cftc-legacy", ok: false, count: 0, error: message },
        { id: "cftc-disaggregated", ok: false, count: 0, error: message },
      ],
      notes: [],
      error: message,
    };
    return NextResponse.json(payload, { headers: NO_STORE_HEADERS });
  }
}
