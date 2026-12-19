import { NextResponse } from "next/server";
import { getCached, setCached } from "@/lib/apiCache";
import { logApiRoute } from "@/lib/apiRouteLog";
import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { loadDscaFmsFeed, type DscaFmsFeedPayload } from "@/lib/dscaFms";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/dsca-fms
 *
 * 미 국방부 DSCA 대외군사판매(FMS) 통보. dsca.mil 직접 주소는 이 서버에서 Akamai 403으로
 * 막히므로(상태는 sources에 남긴다) 같은 DSCA 36(b) 통보를 연방관보(Federal Register)에
 * 국방부가 공식 게재한 「Arms Sales Notification」 문서에서 읽는다.
 * 10분 메모리 캐시 + CDN 캐시(5분, stale-while-revalidate 10분). 실패하면 `ok:false`와 빈 배열이다 —
 * 통보를 지어내지 않는다. 그때는 CDN에 붙이지 않는다.
 */

const CACHE_KEY = "dsca-fms:v1";
const CACHE_TTL_MS = 10 * 60_000;
const PUBLIC_HEADERS = publicCacheHeaders({ sMaxAge: 300, swr: 600 });

type DscaFmsRouteResponse = DscaFmsFeedPayload & {
  cached: boolean;
  error?: string;
};

export async function GET() {
  try {
    const hit = getCached<DscaFmsFeedPayload>(CACHE_KEY);
    if (hit) {
      const payload: DscaFmsRouteResponse = { ...hit, cached: true };
      return NextResponse.json(payload, { headers: hit.ok ? PUBLIC_HEADERS : NO_STORE_HEADERS });
    }

    const feed = await loadDscaFmsFeed();
    if (feed.ok) setCached(CACHE_KEY, feed, CACHE_TTL_MS);
    const payload: DscaFmsRouteResponse = { ...feed, cached: false };
    return NextResponse.json(payload, { headers: feed.ok ? PUBLIC_HEADERS : NO_STORE_HEADERS });
  } catch (error) {
    const message = publicErrorMessage(error, "미 해외 무기수출 공고를 불러오지 못했습니다");
    logApiRoute("/api/dsca-fms", "error", "build_failed", { message });
    const payload: DscaFmsRouteResponse = {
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
