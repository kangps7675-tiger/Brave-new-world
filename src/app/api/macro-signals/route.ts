import { NextResponse } from "next/server";
import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { logApiRoute } from "@/lib/apiRouteLog";
import { loadCommodityQuotes } from "@/lib/macro/commodityFeed";
import { loadYieldSpread } from "@/lib/macro/fredSpread";
import { loadRatePath } from "@/lib/macro/ratePathFeed";
import type { MacroSignalsPayload } from "@/lib/macro/types";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/macro-signals
 *
 * 매크로 세 갈래를 한 번에 준다.
 * - `ratePath`: 폴리마켓 연준 회의 시장의 결과별 확률과 회의별 기대 변화(10분 캐시)
 * - `spread`: FRED T10Y2Y 최신 관측·역전 여부(3시간 캐시)
 * - `commodities`: 사안에 붙일 원자재 시세. `/api/stock-tickers`와 같은 캐시를 읽는다
 *
 * 셋 다 서로를 기다리지 않는다. 한 갈래가 실패해도 나머지는 그대로 나가고, 실패한 갈래는
 * `ok:false`와 사유만 싣는다. 화면은 그 칸을 비우지 숫자를 채우지 않는다.
 */
export async function GET() {
  try {
    const [ratePath, spread, commodities] = await Promise.all([
      loadRatePath(),
      loadYieldSpread(),
      loadCommodityQuotes(),
    ]);

    const payload: MacroSignalsPayload = {
      ok: ratePath.ok || spread.ok || commodities.ok,
      fetchedAt: new Date().toISOString(),
      ratePath,
      spread,
      commodities,
    };

    // 값이 하나도 없으면 CDN에 빈 응답을 오래 붙이지 않는다
    const headers = payload.ok
      ? publicCacheHeaders({ sMaxAge: 300, swr: 600 })
      : NO_STORE_HEADERS;

    return NextResponse.json(payload, { headers });
  } catch (error) {
    const message = publicErrorMessage(error, "매크로 신호를 만들지 못했습니다");
    logApiRoute("/api/macro-signals", "error", "build_failed", { message });
    return NextResponse.json(
      {
        ok: false,
        fetchedAt: new Date().toISOString(),
        error: message,
        ratePath: { ok: false, source: "empty", notes: [message], windows: [], anchor: null },
        spread: { ok: false, reason: message, stale: false },
        commodities: { ok: false, quotes: [], notes: [message] },
      } satisfies MacroSignalsPayload & { error: string },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  }
}
