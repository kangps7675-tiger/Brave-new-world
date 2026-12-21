import { NextResponse } from "next/server";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { loadVerdictAccuracy } from "@/lib/verdictAccuracyStore";
import { unavailableVerdictAccuracy } from "@/lib/verdictAccuracy";
import { CDN_CACHE, NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VERDICT_ACCURACY_CDN = publicCacheHeaders(CDN_CACHE.verdictAccuracy);

/**
 * GET /api/verdict-accuracy — 사건 배지 판정 적중률 (공개 읽기)
 *
 * 뉴스 스트림 빌드가 D1 `verdict_accuracy_records`에 남긴 초기 배지와 사후 채점을 읽어
 * 누적 기록 수·채점 완료 수·판정별 적중률·최근 채점 사례를 돌려준다.
 *
 *  - 기록이 0건이면 200 · status "collecting" · hitRate null 이다.
 *    「실측 누적 중 (N건 기록 · 채점 대기)」로 적고 비율을 지어내지 않는다.
 *  - 저장소를 못 읽었으면 「0건」과 섞지 않도록 503 · ok:false 로 답하고 캐시하지 않는다.
 *  - 같은 표를 모든 방문자가 받으므로 60초 기억하고 엣지 CDN에도 60초 둔다(s-maxage=60, swr=120).
 *  - 한 IP 분당 30회를 넘기면 429.
 *  - 읽기 접근 가드(apiAccessGuard)는 미들웨어가 다른 /api 읽기와 같은 규칙으로 건다.
 */
export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.verdictAccuracy);
  if (limited) return limited;

  const { searchParams } = new URL(request.url);
  const rawLimit = searchParams.get("limit");

  try {
    const payload = await loadVerdictAccuracy({ limit: rawLimit });
    if (!payload.ok) {
      return NextResponse.json(payload, { status: 503, headers: NO_STORE_HEADERS });
    }
    return NextResponse.json(payload, { headers: VERDICT_ACCURACY_CDN });
  } catch {
    return NextResponse.json(unavailableVerdictAccuracy(), {
      status: 503,
      headers: NO_STORE_HEADERS,
    });
  }
}
