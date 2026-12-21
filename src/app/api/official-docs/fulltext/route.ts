import { NextResponse } from "next/server";
import { checkIpRateLimit, rateLimitJsonResponse, RATE_PRESETS } from "@/lib/apiRateLimit";
import { isApiStubMode } from "@/lib/apiStubMode";
import { checkOfficialFulltextUrl, fetchOfficialFulltextCached } from "@/lib/officialDocs/fulltext";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * GET /api/official-docs/fulltext?url=<공식 원문 페이지 주소>
 *
 * A4 공식 원문 창이 발췌(≤600자)만으로는 부족할 때 원문 HTML 페이지의 본문을 읽어 전문(최대 24,000자)으로 돌려준다.
 * 정부·군·국제기구 도메인과 우리 공식 피드 호스트만 연다(SSRF 가드). PDF·차단·대용량·본문 없음은
 * `{ ok:false, reason }`으로 답하고 화면은 기존 발췌와 「원문 열기 ↗」를 그대로 유지한다.
 */
export async function GET(request: Request) {
  const limited = checkIpRateLimit(request, RATE_PRESETS.officialDocFulltext);
  if (!limited.ok) return rateLimitJsonResponse(limited, "Too many official full-text requests");

  const target = (new URL(request.url).searchParams.get("url") ?? "").trim();
  const check = checkOfficialFulltextUrl(target);
  if (!check.ok) {
    return NextResponse.json({ ok: false, url: target, reason: check.reason }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  if (isApiStubMode()) {
    return NextResponse.json({ ok: false, url: check.url.toString(), reason: "stub" }, { headers: { "Cache-Control": "no-store" } });
  }

  const result = await fetchOfficialFulltextCached(check.url.toString());
  return NextResponse.json(result, {
    headers: result.ok
      ? { "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=3600" }
      : { "Cache-Control": "no-store" },
  });
}
