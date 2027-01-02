import { NextResponse } from "next/server";
import { getCached, setCached } from "@/lib/apiCache";
import { logApiRoute } from "@/lib/apiRouteLog";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { EASA_CZIB_LIST_URL, fetchEasaCzib, type EasaCzibPayload } from "@/lib/easaCzib";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/easa-czib
 *
 * EASA가 내는 분쟁지역 공지(CZIB) 중 지금 유효한 것을 나라 코드와 함께 준다. 원천은 EASA가 직접 주는 CSV 한 장이다.
 * 공지는 며칠에서 몇 달에 한 번 바뀌므로 1시간 메모리 캐시와 CDN 1시간 캐시를 둔다.
 * 원천이 실패하면 ok:false와 빈 목록이며 CDN에 붙이지 않는다(no-store).
 */

const CACHE_KEY = "easa-czib:v1";
const CACHE_TTL_MS = 60 * 60_000;
const PUBLIC_HEADERS = publicCacheHeaders({ sMaxAge: 3600, swr: 7200 });

type EasaCzibRouteResponse = EasaCzibPayload & { cached: boolean };

export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.easaCzib);
  if (limited) return limited;

  try {
    const hit = getCached<EasaCzibPayload>(CACHE_KEY);
    if (hit) {
      const payload: EasaCzibRouteResponse = { ...hit, cached: true };
      return NextResponse.json(payload, { headers: PUBLIC_HEADERS });
    }
    const feed = await fetchEasaCzib();
    if (feed.ok) setCached(CACHE_KEY, feed, CACHE_TTL_MS);
    const payload: EasaCzibRouteResponse = { ...feed, cached: false };
    return NextResponse.json(payload, { headers: feed.ok ? PUBLIC_HEADERS : NO_STORE_HEADERS });
  } catch (error) {
    logApiRoute("/api/easa-czib", "error", "build_failed", {
      message: error instanceof Error ? error.message : "unknown",
    });
    const payload: EasaCzibRouteResponse = {
      ok: false,
      fetchedAt: new Date().toISOString(),
      items: [],
      sourceUrl: EASA_CZIB_LIST_URL,
      error: "EASA 공지를 불러오지 못했습니다",
      cached: false,
    };
    return NextResponse.json(payload, { status: 200, headers: NO_STORE_HEADERS });
  }
}
