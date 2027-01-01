import { NextResponse } from "next/server";
import { CDN_CACHE, cdnOnlyCacheHeaders } from "@/lib/httpCacheHeaders";
import {
  CSIS_ANALYSIS_FEED_URL,
  parseCsisNewAnalysis,
  type CsisNewAnalysisItem,
} from "@/lib/csisNewAnalysis";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 20;

const MEMORY_TTL_MS = 15 * 60_000;
let memo: { at: number; items: CsisNewAnalysisItem[] } | null = null;

/**
 * CSIS 새 분석 글(유형 미확인) 목록. 구글 뉴스 RSS의 제목·링크·시각만 쓴다.
 * GET /api/csis-new-analysis
 */
export async function GET() {
  try {
    if (!memo || Date.now() - memo.at >= MEMORY_TTL_MS) {
      const res = await fetch(CSIS_ANALYSIS_FEED_URL, {
        headers: { "User-Agent": "CrossCheckGlobe/1.0 (contact@crosscheckglobe.com)" },
        signal: AbortSignal.timeout(8000),
        cache: "no-store",
      });
      if (!res.ok) throw new Error("feed unavailable");
      const xml = await res.text();
      if (!/<rss\b/i.test(xml)) throw new Error("invalid feed");
      memo = { at: Date.now(), items: parseCsisNewAnalysis(xml) };
    }
    return NextResponse.json(
      { ok: true, fetchedAt: new Date(memo.at).toISOString(), items: memo.items },
      {
        headers: {
          "Cache-Control": "public, max-age=300, stale-while-revalidate=600",
          ...cdnOnlyCacheHeaders(CDN_CACHE.csisNewAnalysis),
        },
      },
    );
  } catch {
    // 지난 사본이 있으면 그대로 내고, 없으면 빈 목록을 no-store로 낸다
    return NextResponse.json(
      { ok: false, fetchedAt: memo ? new Date(memo.at).toISOString() : null, items: memo?.items ?? [] },
      { headers: { "Cache-Control": "no-store" } },
    );
  }
}
