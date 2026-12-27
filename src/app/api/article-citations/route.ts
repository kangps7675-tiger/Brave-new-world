import { NextResponse } from "next/server";
import { checkIpRateLimit, rateLimitJsonResponse, type RateLimitConfig } from "@/lib/apiRateLimit";
import { isApiStubMode } from "@/lib/apiStubMode";
import { checkArticleCitationUrl, fetchArticleCitationsCached } from "@/lib/citations/fetchArticleCitations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * 라우트 전용 한도 — 공용 RATE_PRESETS 를 건드리지 않아 병렬 PR 과 충돌하지 않는다.
 * 서버 캐시(30분)가 1차 방어, 이 한도는 상류 페이지 남용 방지용.
 */
const ARTICLE_CITATIONS_RATE_LIMIT: RateLimitConfig = { key: "article-citations", limit: 20, windowMs: 60_000 };

const CACHE_OK = "public, s-maxage=1800, stale-while-revalidate=3600";

/**
 * GET /api/article-citations?url=<기사 주소>
 *
 * 기사 HTML 본문에 링크된 외부 자료(1차 원문·기관지/싱크탱크·인용 보도)를 뽑아 돌려준다.
 * AI·번역 호출 0건 — 순수 HTML 파싱 + 규칙 분류만 한다.
 *
 * 응답:
 *  - 200 `{ status: "ok", url, finalUrl, citations: [...] }` — citations 가 비어 있어도 정직하게 ok
 *  - 200 `{ status: "blocked", citations: [], reason }`     — 401·403·429(유료벽·봇 차단)·robots 거부
 *  - 200 `{ status: "unavailable", citations: [], reason }` — 타임아웃·비HTML·대용량·네트워크 실패
 *  - 400 `{ status: "blocked", citations: [], reason }`     — 주소 없음·형식 오류·SSRF 차단(상류 호출 없음)
 */
export async function GET(request: Request) {
  const limited = checkIpRateLimit(request, ARTICLE_CITATIONS_RATE_LIMIT);
  if (!limited.ok) return rateLimitJsonResponse(limited, "Too many article citation requests");

  const target = (new URL(request.url).searchParams.get("url") ?? "").trim();
  const check = checkArticleCitationUrl(target);
  if (!check.ok) {
    return NextResponse.json(
      { status: "blocked", url: target, citations: [], reason: check.reason },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }
  const url = check.url.toString();

  if (isApiStubMode()) {
    return NextResponse.json(
      { status: "unavailable", url, citations: [], reason: "stub" },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  }

  const result = await fetchArticleCitationsCached(url);
  return NextResponse.json(result, {
    status: 200,
    headers: result.status === "ok" ? { "Cache-Control": CACHE_OK } : { "Cache-Control": "no-store" },
  });
}
