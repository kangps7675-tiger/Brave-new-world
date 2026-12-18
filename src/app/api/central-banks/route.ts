import { NextResponse } from "next/server";
import { getCached, setCached } from "@/lib/apiCache";
import { logApiRoute } from "@/lib/apiRouteLog";
import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { loadCentralBankFeed, type CentralBankFeedPayload } from "@/lib/centralBankFeed";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/central-banks
 *
 * Fed·ECB·BOJ의 공식 RSS에서 최신 발표를 읽어 한 목록으로 준다.
 * 5분 메모리 캐시 + CDN 캐시(5분, stale-while-revalidate 10분). 한 기관이 실패해도 나머지를 싣고,
 * 셋 다 실패하면 `ok:false`와 빈 배열이다 — 가짜 발표는 만들지 않는다. 그때는 CDN에 붙이지 않는다.
 */

const CACHE_KEY = "central-banks:v1";
const CACHE_TTL_MS = 5 * 60_000;
const PUBLIC_HEADERS = publicCacheHeaders({ sMaxAge: 300, swr: 600 });

type CentralBankRouteResponse = CentralBankFeedPayload & {
  cached: boolean;
  error?: string;
};

export async function GET() {
  try {
    const hit = getCached<CentralBankFeedPayload>(CACHE_KEY);
    if (hit) {
      const payload: CentralBankRouteResponse = { ...hit, cached: true };
      return NextResponse.json(payload, { headers: hit.ok ? PUBLIC_HEADERS : NO_STORE_HEADERS });
    }

    const feed = await loadCentralBankFeed();
    if (feed.ok) setCached(CACHE_KEY, feed, CACHE_TTL_MS);
    const payload: CentralBankRouteResponse = { ...feed, cached: false };
    return NextResponse.json(payload, { headers: feed.ok ? PUBLIC_HEADERS : NO_STORE_HEADERS });
  } catch (error) {
    const message = publicErrorMessage(error, "중앙은행 발표를 불러오지 못했습니다");
    logApiRoute("/api/central-banks", "error", "build_failed", { message });
    const payload: CentralBankRouteResponse = {
      ok: false,
      fetchedAt: new Date().toISOString(),
      items: [],
      sources: [],
      cached: false,
      error: message,
    };
    return NextResponse.json(payload, { headers: NO_STORE_HEADERS });
  }
}
