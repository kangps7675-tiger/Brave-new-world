import { NextResponse } from "next/server";
import { getCached, setCached } from "@/lib/apiCache";
import { logApiRoute } from "@/lib/apiRouteLog";
import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { loadSecFilingsFeed, type SecFilingsFeedPayload } from "@/lib/secFilings";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/sec-filings
 *
 * 방산·반도체·에너지 대형주 8곳(LMT·RTX·NOC·NVDA·INTC·TSM·XOM·CVX)의 최근 8-K(TSM은 6-K)
 * 공시를 SEC EDGAR 제출 이력에서 읽는다. 10분 메모리 캐시 + CDN 캐시(5분, stale-while-revalidate 10분).
 * 회사 하나가 실패해도 나머지를 싣고, 전부 실패하면 `ok:false`와 빈 배열이다 — 공시를 지어내지 않는다.
 * 그때는 CDN에 붙이지 않는다.
 */

const CACHE_KEY = "sec-filings:v1";
const CACHE_TTL_MS = 10 * 60_000;
const PUBLIC_HEADERS = publicCacheHeaders({ sMaxAge: 300, swr: 600 });

type SecFilingsRouteResponse = SecFilingsFeedPayload & {
  cached: boolean;
  error?: string;
};

export async function GET() {
  try {
    const hit = getCached<SecFilingsFeedPayload>(CACHE_KEY);
    if (hit) {
      const payload: SecFilingsRouteResponse = { ...hit, cached: true };
      return NextResponse.json(payload, { headers: hit.ok ? PUBLIC_HEADERS : NO_STORE_HEADERS });
    }

    const feed = await loadSecFilingsFeed();
    if (feed.ok) setCached(CACHE_KEY, feed, CACHE_TTL_MS);
    const payload: SecFilingsRouteResponse = { ...feed, cached: false };
    return NextResponse.json(payload, { headers: feed.ok ? PUBLIC_HEADERS : NO_STORE_HEADERS });
  } catch (error) {
    const message = publicErrorMessage(error, "SEC 공시를 불러오지 못했습니다");
    logApiRoute("/api/sec-filings", "error", "build_failed", { message });
    const payload: SecFilingsRouteResponse = {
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
