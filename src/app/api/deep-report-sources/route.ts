import { NextResponse } from "next/server";
import { logApiRoute } from "@/lib/apiRouteLog";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { normalizeDeepCategories, type DeepReportCategoryId } from "@/lib/deepReportCategories";
import { classifyItem } from "@/lib/deepReport/classify";
import { parseFeed } from "@/lib/deepReport/feed";
import { extractQuotes, toCitation, verifyQuote, type Citation } from "@/lib/deepReport/quotes";
import { DEEP_REPORT_FEEDS } from "@/lib/deepReport/sources";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * 심층 보고서 인용 근거 — 연구기관 RSS에서 분야별로 최근 글과 그대로 따온 인용 문장을 돌려준다.
 *
 * 원칙
 *  - 인용은 피드가 준 요약 글의 문장 그대로다. 응답에 담기 전에 verifyQuote로 다시 확인한다.
 *  - 분야는 낱말이 충분히 겹칠 때만 붙는다. 애매한 글은 분야 없이 `uncategorized`로 센다.
 *  - 피드를 못 받으면 못 받았다고 sources에 밝힌다. 빈 목록을 「근거 없음」으로 읽히게 하지 않는다.
 *  - 못 받은 결과는 기억하지 않는다.
 *
 * GET /api/deep-report-sources?category=nuclear,diplomacy&days=14
 */
const FETCH_TIMEOUT_MS = 20_000;
const CACHE_TTL_MS = 30 * 60_000;
const DEFAULT_DAYS = 14;
const MAX_DAYS = 60;
const USER_AGENT = "StraitDesk/1.0 (+https://conflict-view.vercel.app; research feed excerpts with attribution)";

type SourceStatus = { id: string; ok: boolean; count: number; error?: string };
type Row = {
  id: string;
  source: string;
  title: string;
  url: string;
  at: string;
  categories: DeepReportCategoryId[];
  citations: Citation[];
};
type Payload = { items: Row[]; sources: SourceStatus[]; fetchedAt: string };

let cache: { at: number; payload: Payload } | null = null;

async function loadFeed(feed: (typeof DEEP_REPORT_FEEDS)[number]): Promise<{ rows: Row[]; status: SourceStatus }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(feed.url, {
      headers: { Accept: "application/rss+xml, application/xml, text/xml", "User-Agent": USER_AGENT },
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`http_${res.status}`);
    const items = parseFeed(await res.text(), feed);
    const rows: Row[] = items.map((item) => ({
      id: item.id,
      source: item.source,
      title: item.title,
      url: item.url,
      at: item.at,
      categories: classifyItem(item),
      citations: extractQuotes(item)
        .filter((quote) => verifyQuote(quote, item))
        .map((quote) => toCitation(item, quote)),
    }));
    return { rows, status: { id: feed.id, ok: true, count: rows.length } };
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown";
    logApiRoute("/api/deep-report-sources", "error", "feed_failed", { feed: feed.id, message });
    return { rows: [], status: { id: feed.id, ok: false, count: 0, error: message } };
  } finally {
    clearTimeout(timer);
  }
}

async function loadAll(): Promise<Payload> {
  const loaded = await Promise.all(DEEP_REPORT_FEEDS.map(loadFeed));
  const items = loaded.flatMap((l) => l.rows).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  return { items, sources: loaded.map((l) => l.status), fetchedAt: new Date().toISOString() };
}

export async function GET(request: Request) {
  const limited = enforceIpRateLimit(request, RATE_PRESETS.deepReportSources);
  if (limited) return limited;

  if (!cache || Date.now() - cache.at >= CACHE_TTL_MS) {
    const payload = await loadAll();
    // 하나도 못 받았으면 기억하지 않는다. 다음 요청이 바로 다시 시도한다
    if (payload.sources.some((s) => s.ok)) cache = { at: Date.now(), payload };
    else return NextResponse.json(payload, { headers: { "Cache-Control": "no-store" } });
  }

  const url = new URL(request.url);
  const wanted = normalizeDeepCategories(url.searchParams.get("category") ?? "");
  const days = Math.min(MAX_DAYS, Math.max(1, Number(url.searchParams.get("days")) || DEFAULT_DAYS));
  const since = Date.now() - days * 86_400_000;
  const items = cache.payload.items.filter(
    (row) => Date.parse(row.at) >= since && (wanted.length === 0 || row.categories.some((c) => wanted.includes(c))),
  );
  return NextResponse.json(
    { items, sources: cache.payload.sources, fetchedAt: cache.payload.fetchedAt },
    { headers: { "Cache-Control": "public, s-maxage=1800" } },
  );
}
