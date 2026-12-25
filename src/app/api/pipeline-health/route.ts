import { NextResponse } from "next/server";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { HEALTH_CACHE_TTL_MS, getPipelineHealth } from "@/lib/pipelineHealth";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import { isOpsDiagnosticsAuthorized, readOpsChecks } from "@/lib/opsChecks";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/pipeline-health — 실시간 파이프라인 생존 상태
 *
 * 무료 1차 출처 다섯 곳(USGS·미국 연방관보·IODA·Polymarket Gamma·ADSB.lol 군용기)을
 * 실제로 찔러 상태(ok/degraded/down)·지연(ms)·확인 시각·원문 주소를 돌려준다.
 * 결과는 5분 기억한다(`getPipelineHealth`). 상류가 죽었으면 그 출처만 `ok:false`다.
 * 같은 보고서가 모든 방문자에게 똑같이 내려가므로 엣지 CDN 에도 5분 둔다(s-maxage=300, swr=600) —
 * 수십만이 같은 순간에 상태줄을 열어도 함수가 방문자 수만큼 돌지 않는다.
 * 실패(503)는 캐시하지 않는다.
 *
 * 상태는 응답에서만 만든다. 라우트가 실패하면 `ok:false`를 돌려주고, 화면은
 * 「정상」으로 채우지 않고 「확인 불가」로 적는다.
 *
 * ── 운영 자가진단 (`?ops=1`) ───────────────────────────────────────
 * `GET /api/pipeline-health?ops=1` + `Authorization: Bearer <INGEST_CRON_SECRET | CASE_EDITOR_SECRET>`.
 * 인증된 이 호출에만 `opsChecks`(시크릿 유무 · D1 0069 표 · 봇 가드 · 라이선스 플래그)를 붙인다.
 *  - 값·길이·해시 같은 시크릿 내용은 싣지 않는다(불리언만).
 *  - `?ops=1` 이 붙은 응답은 auth 여부와 관계없이 CDN 에 캐시하지 않는다(private, no-store).
 *    쿼리가 다르면 CDN 캐시 키도 달라진다 — 공개 캐시 응답이 인증 호출에 섞이거나, 인증 응답이 공개로 새지 않는다.
 *  - 인증 없이 `?ops=1` 을 부르면 401. 공개 호출에는 opsChecks 자체가 없다.
 */
export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.pipelineHealth);
  if (limited) return limited;

  const wantsOps = new URL(request.url).searchParams.get("ops") === "1";
  if (wantsOps && !isOpsDiagnosticsAuthorized(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: NO_STORE_HEADERS });
  }

  try {
    const payload = await getPipelineHealth();
    if (!wantsOps) {
      // 상태 보고서는 방문자마다 다르지 않고 서버가 이미 5분 기억한다 — 엣지에도 같은 시간 둔다
      return NextResponse.json(payload, { headers: publicCacheHeaders({ sMaxAge: 300, swr: 600 }) });
    }
    const opsChecks = await readOpsChecks();
    return NextResponse.json({ ...payload, opsChecks }, { headers: NO_STORE_HEADERS });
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
