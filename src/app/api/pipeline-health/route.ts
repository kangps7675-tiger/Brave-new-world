import { NextResponse } from "next/server";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { HEALTH_CACHE_TTL_MS, getPipelineHealth } from "@/lib/pipelineHealth";
import { NO_STORE_HEADERS } from "@/lib/httpCacheHeaders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/pipeline-health — 실시간 파이프라인 생존 상태
 *
 * 무료 1차 출처 다섯 곳(USGS·미국 연방관보·IODA·Polymarket Gamma·ADSB.lol 군용기)을
 * 실제로 찔러 상태(ok/degraded/down)·지연(ms)·확인 시각·원문 주소를 돌려준다.
 * 결과는 5분 기억한다(`getPipelineHealth`). 상류가 죽었으면 그 출처만 `ok:false`다.
 *
 * 상태는 응답에서만 만든다. 라우트가 실패하면 `ok:false`를 돌려주고, 화면은
 * 「정상」으로 채우지 않고 「확인 불가」로 적는다.
 */
export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.pipelineHealth);
  if (limited) return limited;

  try {
    const payload = await getPipelineHealth();
    return NextResponse.json(payload, { headers: NO_STORE_HEADERS });
  } catch {
    return NextResponse.json(
      {
        ok: false,
        allOk: false,
        checkedAt: new Date().toISOString(),
        cached: false,
        cacheTtlMs: HEALTH_CACHE_TTL_MS,
        sources: [],
        summary: { total: 0, ok: 0, degraded: 0, down: 0 },
        error: "unavailable",
      },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }
}
