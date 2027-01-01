import { NextResponse } from "next/server";
import { assessAlertHealth } from "@/lib/alertHealth";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import { readNewsStreamFromD1 } from "@/lib/news/d1NewsSnapshots";
import { newsCacheKey } from "@/lib/news/newsStreamService";
import { getPipelineHealth } from "@/lib/pipelineHealth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/alert-health — 문제가 없으면 200, 손봐야 하면 503과 이유 코드 */
export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.pipelineHealth);
  if (limited) return limited;

  try {
    const [health, news] = await Promise.all([
      getPipelineHealth(),
      readNewsStreamFromD1(newsCacheKey(undefined, "ko")),
    ]);
    const newsFetchedAt = news?.payload.fetchedAt ?? null;
    const articleDates = news ? [...news.payload.verified, ...news.payload.stateMedia].map((item) => item.pubDate) : [];
    const reasons = assessAlertHealth({ health, newsFetchedAt, articleDates, nowMs: Date.now() });
    const ok = reasons.length === 0;
    return NextResponse.json(
      { ok, reasons, newsFetchedAt },
      {
        status: ok ? 200 : 503,
        headers: ok ? publicCacheHeaders({ sMaxAge: 60, swr: 0 }) : NO_STORE_HEADERS,
      },
    );
  } catch {
    return NextResponse.json({ ok: false, reasons: ["unavailable"] }, { status: 503, headers: NO_STORE_HEADERS });
  }
}
