import { NextResponse } from "next/server";
import { getCached, setCached } from "@/lib/apiCache";
import { logApiRoute } from "@/lib/apiRouteLog";
import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { loadUnscIaeaFeed, type UnscIaeaFeedPayload } from "@/lib/unscIaea";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/unsc-iaea
 *
 * UN 안보리 공식 보도자료(press.un.org RSS)와 IAEA 핵 관련 발표(News·Top News RSS)를 한 목록으로 준다.
 * 피드 하나가 실패하면 그 피드만 `sources[].ok=false`로 남기고 나머지를 돌려준다.
 * 10분 메모리 캐시 + CDN 캐시(5분, stale-while-revalidate 10분). 모두 실패하면 `ok:false`·빈 배열·no-store다.
 */

const CACHE_KEY = "unsc-iaea:v1";
const CACHE_TTL_MS = 10 * 60_000;
const PUBLIC_HEADERS = publicCacheHeaders({ sMaxAge: 300, swr: 600 });

type UnscIaeaRouteResponse = UnscIaeaFeedPayload & {
  cached: boolean;
  error?: string;
};

export async function GET() {
  try {
    const hit = getCached<UnscIaeaFeedPayload>(CACHE_KEY);
    if (hit) {
      const payload: UnscIaeaRouteResponse = { ...hit, cached: true };
      return NextResponse.json(payload, { headers: hit.ok ? PUBLIC_HEADERS : NO_STORE_HEADERS });
    }

    const feed = await loadUnscIaeaFeed();
    if (feed.ok) setCached(CACHE_KEY, feed, CACHE_TTL_MS);
    const payload: UnscIaeaRouteResponse = { ...feed, cached: false };
    return NextResponse.json(payload, { headers: feed.ok ? PUBLIC_HEADERS : NO_STORE_HEADERS });
  } catch (error) {
    const message = publicErrorMessage(error, "UN 안보리·IAEA 발표를 불러오지 못했습니다");
    logApiRoute("/api/unsc-iaea", "error", "build_failed", { message });
    const payload: UnscIaeaRouteResponse = {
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
