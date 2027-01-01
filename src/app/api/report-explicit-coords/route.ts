import { NextResponse } from "next/server";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { loadReportCoordPayload } from "@/lib/reportExplicitCoordsFeed";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * 지구본 「보고서 명시 좌표」 핀 목록.
 *
 * 연구기관 피드(본문 포함)·공식 문서 피드·뉴스 요약에서 원문에 **실제로 적힌** 좌표 표기만
 * 결정론적으로 읽어 돌려준다(LLM 0건). 좌표가 없는 글은 핀을 만들지 않는다.
 * 수집은 `src/lib/reportExplicitCoordsFeed.ts`, 파싱은 `src/lib/reportExplicitCoords.ts`.
 */
export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.reportExplicitCoords);
  if (limited) return limited;

  const payload = await loadReportCoordPayload();
  const headers: Record<string, string> =
    payload.state === "ok"
      ? { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" }
      : { "Cache-Control": "no-store" };
  return NextResponse.json(payload, { headers });
}
