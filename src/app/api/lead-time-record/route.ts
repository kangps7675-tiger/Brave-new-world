import { NextResponse } from "next/server";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { loadLeadTimeRecord } from "@/lib/leadTimeRecordStore";
import { unavailableLeadTimeRecord } from "@/lib/leadTimeRecord";
import { CDN_CACHE, NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const LEAD_TIME_CDN = publicCacheHeaders(CDN_CACHE.leadTimeRecord);

/**
 * GET /api/lead-time-record — 공개 선행 적중 기록(Track Record)
 *
 * D1 `retroactive_followup_watches` 에서 **발동한** 줄만 읽어, 선행신호가 후속 속보보다
 * 얼마나 먼저였는지(선행신호 시각 → 후속 속보 시각 → `leadMinutes`)를 익명 사건 기록으로
 * 돌려준다. 같은 신호가 구독자 수만큼 쌓여 있어도 신호 하나를 한 건으로 센다.
 *
 *  - 읽기 전용. 추가 유료 API 호출은 0원(D1 읽기만 한다).
 *  - 구독자 client_key·푸시 endpoint·행 id 같은 개인정보는 조회도 응답도 하지 않는다.
 *  - 발동 기록이 아직 없으면 200 · status "collecting" · summary.verifiedCount 0 이다.
 *    저장소를 못 읽었을 때는 「0건」과 섞지 않도록 503 · ok:false 로 답하고 캐시하지 않는다.
 *  - 같은 표를 모든 방문자가 받으므로 60초 기억하고 엣지 CDN 에도 60초 둔다(s-maxage=60, swr=120).
 *  - 한 IP 분당 30회를 넘기면 429.
 */
export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.leadTimeRecord);
  if (limited) return limited;

  const { searchParams } = new URL(request.url);
  const rawLimit = searchParams.get("limit");

  try {
    const payload = await loadLeadTimeRecord({ limit: rawLimit });
    if (!payload.ok) {
      return NextResponse.json(payload, { status: 503, headers: NO_STORE_HEADERS });
    }
    return NextResponse.json(payload, { headers: LEAD_TIME_CDN });
  } catch {
    return NextResponse.json(unavailableLeadTimeRecord(), {
      status: 503,
      headers: NO_STORE_HEADERS,
    });
  }
}
