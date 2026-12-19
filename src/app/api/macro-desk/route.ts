import { NextResponse } from "next/server";
import { getCached, setCached } from "@/lib/apiCache";
import { logApiRoute } from "@/lib/apiRouteLog";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import {
  emptyMacroDeskPayload,
  fetchMacroDeskSignals,
  type MacroDeskPayload,
} from "@/lib/macroDeskSignals";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/macro-desk
 *
 * 기관 매크로 데스크 네 지표를 한 응답으로 준다.
 *  - 연준 순유동성(WALCL − TGA − ON RRP)
 *  - ^MOVE · 하이일드 OAS(BAMLH0A0HYM2)
 *  - 10Y–2Y(T10Y2Y) · 실질금리(DFII10)
 *  - 기대인플레(T10YIE) · 구리/금 비율(HG=F ÷ GC=F)
 *
 * FRED는 `FRED_API_KEY`가 있으면 API, 없거나 실패하면 키 없는 fredgraph.csv를 쓴다.
 * Yahoo·Treasury·NY Fed는 키가 필요 없다. 하나가 실패하면 그 계열만 ok:false로 두고
 * 나머지를 싣는다. 넷 다 실패하면 전체 ok:false이며 CDN에 붙이지 않는다(no-store).
 *
 * FRED 일간·주간 관측과 TGA·RRP 일간 잔액이 원천이라 30분 메모리 캐시와
 * CDN 10분(s-maxage) 캐시로 충분하다.
 */

const CACHE_KEY = "macro-desk:v1";
const CACHE_TTL_MS = 30 * 60_000;
const PUBLIC_HEADERS = publicCacheHeaders({ sMaxAge: 600, swr: 1200 });

type MacroDeskRouteResponse = MacroDeskPayload & {
  cached: boolean;
  error?: string;
};

export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.macroDesk);
  if (limited) return limited;

  try {
    const hit = getCached<MacroDeskPayload>(CACHE_KEY);
    if (hit) {
      const payload: MacroDeskRouteResponse = { ...hit, cached: true };
      return NextResponse.json(payload, { headers: hit.ok ? PUBLIC_HEADERS : NO_STORE_HEADERS });
    }

    const feed = await fetchMacroDeskSignals();
    if (feed.ok) setCached(CACHE_KEY, feed, CACHE_TTL_MS);
    const payload: MacroDeskRouteResponse = { ...feed, cached: false };
    return NextResponse.json(payload, { headers: feed.ok ? PUBLIC_HEADERS : NO_STORE_HEADERS });
  } catch (error) {
    const message = publicErrorMessage(error, "기관 매크로 자료를 불러오지 못했습니다");
    logApiRoute("/api/macro-desk", "error", "build_failed", { message });
    const payload: MacroDeskRouteResponse = {
      ...emptyMacroDeskPayload(message),
      cached: false,
      error: message,
    };
    return NextResponse.json(payload, { headers: NO_STORE_HEADERS });
  }
}
