import { NextResponse } from "next/server";
import { publicErrorMessage } from "@/lib/auth/clientIdentity";
import { flattenNewsStreamPayload } from "@/lib/macroNews";
import { selectCorporateFlash } from "@/lib/corporateFlash";
import { parseLangParam, resolveNewsStream } from "@/lib/news/newsStreamService";
import { CDN_CACHE, cdnOnlyCacheHeaders } from "@/lib/httpCacheHeaders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/**
 * GET /api/corporate-flash?lang=ko|en
 *
 * 트레이더 월 좌측 「기업 속보 · 시장 영향」 — 이미 도는 경제 판 뉴스(`geo-trader`)를 다시 읽어
 * S&P 500 기업 기사만 고르고 사건 갈래·보도 판정을 붙인다(`corporateFlash.ts`). 새 유료 API·AI 0건.
 * 편집 데스크가 접은 같은 사건 기사(`folded`)는 판정의 교차확인에만 쓴다.
 * 시장 영향 등급(A·B·C)은 화면이 히트맵 시가총액으로 매긴다.
 */
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const lang = parseLangParam(url.searchParams.get("lang"));
    const { payload } = await resolveNewsStream({ packages: ["geo-trader"], lang });
    const pool = flattenNewsStreamPayload(payload);
    const items = selectCorporateFlash(pool, { lang, verdictPool: payload.folded ?? [] });
    const pending = items.length === 0 && Boolean(payload.pending);
    const headers: Record<string, string> = {
      "Cache-Control": pending ? "no-store" : "public, max-age=60, stale-while-revalidate=120",
      ...(pending ? {} : cdnOnlyCacheHeaders(CDN_CACHE.newsStream)),
    };
    if (pending) headers["X-News-Pending"] = "1";
    return NextResponse.json({ fetchedAt: new Date().toISOString(), pending, items }, { headers });
  } catch (error) {
    const message = publicErrorMessage(error, "기업 속보 로드 실패");
    return NextResponse.json(
      { fetchedAt: new Date().toISOString(), pending: false, items: [], error: message },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  }
}
