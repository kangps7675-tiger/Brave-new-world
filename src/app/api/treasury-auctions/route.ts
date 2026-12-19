import { NextResponse } from "next/server";
import { getCached, setCached } from "@/lib/apiCache";
import { logApiRoute } from "@/lib/apiRouteLog";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import {
  emptyTreasuryAuctionsPayload,
  loadTreasuryAuctions,
  type TreasuryAuctionsPayload,
} from "@/lib/treasuryAuctions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/treasury-auctions
 *
 * U.S. Treasury Fiscal Data에서 2년·5년·10년·30년 국채 입찰 결과(응찰배율·고수익률·낙찰 비중)를
 * 읽어 만기별 최신 입찰과 직전 입찰 대비를 준다. 키가 필요 없다.
 * 결과가 없으면 값을 지어내지 않고 `ok:false`로 답하며 CDN에 붙이지 않는다(no-store).
 *
 * 입찰 결과는 보통 발표 뒤 몇 시간 안에 실리므로 30분 메모리 캐시와 CDN 30분(s-maxage) 캐시를 쓴다.
 */

const CACHE_KEY = "treasury-auctions:v1";
const CACHE_TTL_MS = 30 * 60_000;
const PUBLIC_HEADERS = publicCacheHeaders({ sMaxAge: 1800, swr: 3600 });

type TreasuryAuctionsRouteResponse = TreasuryAuctionsPayload & { cached: boolean };

export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.treasuryAuctions);
  if (limited) return limited;

  try {
    const hit = getCached<TreasuryAuctionsPayload>(CACHE_KEY);
    if (hit) {
      const payload: TreasuryAuctionsRouteResponse = { ...hit, cached: true };
      return NextResponse.json(payload, { headers: hit.ok ? PUBLIC_HEADERS : NO_STORE_HEADERS });
    }

    const feed = await loadTreasuryAuctions();
    if (feed.ok) setCached(CACHE_KEY, feed, CACHE_TTL_MS);
    else logApiRoute("/api/treasury-auctions", "error", "upstream_failed", { message: feed.error ?? "unknown" });

    const payload: TreasuryAuctionsRouteResponse = { ...feed, cached: false };
    return NextResponse.json(payload, { headers: feed.ok ? PUBLIC_HEADERS : NO_STORE_HEADERS });
  } catch (error) {
    const message = publicErrorMessage(error, "미 국채 입찰 자료를 불러오지 못했습니다");
    logApiRoute("/api/treasury-auctions", "error", "build_failed", { message });
    const payload: TreasuryAuctionsRouteResponse = {
      ...emptyTreasuryAuctionsPayload(message),
      cached: false,
    };
    return NextResponse.json(payload, { headers: NO_STORE_HEADERS });
  }
}
