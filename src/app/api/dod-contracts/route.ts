import { NextResponse } from "next/server";
import { getCached, setCached } from "@/lib/apiCache";
import { logApiRoute } from "@/lib/apiRouteLog";
import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { loadDodContractsFeed, type DodContractsFeedPayload } from "@/lib/dodContracts";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/dod-contracts
 *
 * 미 국방부(war.gov, 옛 defense.gov) 일일 계약 공고. RSS(`ContentType=400`)로 일자별 공고를 받고,
 * 최신 1~2일 본문이 열리면 소단위 계약 문단에서 업체·금액·무기 체계 낱말을 뽑는다.
 * 본문이 403 등으로 막히면 `items`는 빈 배열이고 `days`에 일자 공고 제목만 남는다(`articleStatus: "blocked"`).
 * 10분 메모리 캐시 + CDN 캐시(5분, stale-while-revalidate 10분). RSS조차 실패하면 `ok:false`·no-store다.
 */

const CACHE_KEY = "dod-contracts:v1";
const CACHE_TTL_MS = 10 * 60_000;
const PUBLIC_HEADERS = publicCacheHeaders({ sMaxAge: 300, swr: 600 });

type DodContractsRouteResponse = DodContractsFeedPayload & {
  cached: boolean;
  error?: string;
};

export async function GET() {
  try {
    const hit = getCached<DodContractsFeedPayload>(CACHE_KEY);
    if (hit) {
      const payload: DodContractsRouteResponse = { ...hit, cached: true };
      return NextResponse.json(payload, { headers: hit.ok ? PUBLIC_HEADERS : NO_STORE_HEADERS });
    }

    const feed = await loadDodContractsFeed();
    if (feed.ok) setCached(CACHE_KEY, feed, CACHE_TTL_MS);
    const payload: DodContractsRouteResponse = { ...feed, cached: false };
    return NextResponse.json(payload, { headers: feed.ok ? PUBLIC_HEADERS : NO_STORE_HEADERS });
  } catch (error) {
    const message = publicErrorMessage(error, "국방부 계약 공고를 불러오지 못했습니다");
    logApiRoute("/api/dod-contracts", "error", "build_failed", { message });
    const payload: DodContractsRouteResponse = {
      ok: false,
      fetchedAt: new Date().toISOString(),
      items: [],
      days: [],
      articleStatus: "none",
      sources: [],
      cached: false,
      error: message,
    };
    return NextResponse.json(payload, { headers: NO_STORE_HEADERS });
  }
}
