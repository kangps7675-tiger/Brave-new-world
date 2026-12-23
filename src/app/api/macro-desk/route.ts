import { NextResponse } from "next/server";
import { getCached, setCached } from "@/lib/apiCache";
import { logApiRoute } from "@/lib/apiRouteLog";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { parseSearchParams, macroDeskQuerySchema } from "@/lib/apiQuerySchemas";
import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import {
  emptyMacroDeskPayload,
  fetchMacroDeskSignals,
  macroLongHistorySpec,
  type MacroDeskPayload,
} from "@/lib/macroDeskSignals";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/macro-desk  (선택: ?timeframe=3Y|5Y|10Y)
 *
 * 기관 매크로 데스크 네 지표를 한 응답으로 준다.
 *  - 연준 순유동성(WALCL − TGA − ON RRP)
 *  - ^MOVE · 하이일드 OAS(BAMLH0A0HYM2)
 *  - 10Y–2Y(T10Y2Y) · 실질금리(DFII10)
 *  - 기대인플레(T10YIE) · 구리/금 비율(HG=F ÷ GC=F)
 *
 * 기본(기간 없음·1년 이하)은 최근 1년 이력을 준다. `timeframe=3Y|5Y|10Y`를 주면 그 구간을
 * 되돌아보며 읽어 계열 `history`만 그 구간(최대 200~220점으로 솎음)으로 채운다 — 최신값·
 * 직전 대비·래더 분위수 같은 통계 창은 1년 그대로다. 기간별로 따로 캐시한다.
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
  /** 요청한 차트 기간 — 없으면 기본 1년 응답 */
  timeframe?: string;
  error?: string;
};

export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.macroDesk);
  if (limited) return limited;

  const { searchParams } = new URL(request.url);
  const parsed = parseSearchParams(searchParams, macroDeskQuerySchema);
  if (!parsed.ok) {
    return NextResponse.json(
      { error: parsed.error, issues: parsed.issues },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }
  const timeframe = parsed.data.timeframe ?? null;
  const longSpec = timeframe ? macroLongHistorySpec(timeframe) : null;
  const cacheKey = longSpec && timeframe ? `${CACHE_KEY}:${timeframe}` : CACHE_KEY;

  try {
    const hit = getCached<MacroDeskPayload>(cacheKey);
    if (hit) {
      const payload: MacroDeskRouteResponse = {
        ...hit,
        cached: true,
        ...(longSpec && timeframe ? { timeframe } : {}),
      };
      return NextResponse.json(payload, { headers: hit.ok ? PUBLIC_HEADERS : NO_STORE_HEADERS });
    }

    const feed = await fetchMacroDeskSignals(
      longSpec
        ? {
            lookbackDays: longSpec.lookbackDays,
            chartWindowDays: longSpec.chartWindowDays,
            chartHistoryLimit: longSpec.chartHistoryLimit,
          }
        : {},
    );
    if (feed.ok) setCached(cacheKey, feed, CACHE_TTL_MS);
    const payload: MacroDeskRouteResponse = {
      ...feed,
      cached: false,
      ...(longSpec && timeframe ? { timeframe } : {}),
    };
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
