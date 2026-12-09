import { NextResponse } from "next/server";
import { logApiRoute } from "@/lib/apiRouteLog";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { normalizeDeepCategories, type DeepReportCategoryId } from "@/lib/deepReportCategories";
import { classifyItem } from "@/lib/deepReport/classify";
import { clusterItems, type Cluster } from "@/lib/deepReport/cluster";
import { cleanExcerpt, parseFeed, type FeedItem } from "@/lib/deepReport/feed";
import { parseArticleMeta, parseListing, toFeedItem } from "@/lib/deepReport/html";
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
 * GET /api/deep-report-sources?category=nuclear&cluster=1&minOrgs=3 — 같은 사안을 서로 다른 기관 minOrgs곳 이상이 다룬 묶음(다각도 인용용)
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
/** 묶음 계산에 쓰는 원본 글(요약 포함). 응답에는 싣지 않는다 */
let rawItems: FeedItem[] = [];

let cache: { at: number; payload: Payload } | null = null;

const ARTICLE_CONCURRENCY = 3;

async function fetchText(url: string): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      headers: { Accept: "text/html,application/xhtml+xml,application/rss+xml,application/xml", "User-Agent": USER_AGENT },
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`http_${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

/** RSS가 없는 사이트 — 목록 페이지에서 글을 찾고, 글마다 머리말의 요약만 읽는다 */
async function loadHtmlFeed(feed: (typeof DEEP_REPORT_FEEDS)[number]): Promise<FeedItem[]> {
  const spec = feed.html!;
  const listing = parseListing(await fetchText(spec.listUrl), spec.listUrl, spec.linkPattern).slice(0, spec.max ?? 6);
  const items: FeedItem[] = [];
  for (let i = 0; i < listing.length; i += ARTICLE_CONCURRENCY) {
    const chunk = listing.slice(i, i + ARTICLE_CONCURRENCY);
    const built = await Promise.all(
      chunk.map(async (entry) => {
        // 글 하나가 안 열려도 나머지는 쓴다. 요약 없이 헤드라인만 남긴다
        const meta = await fetchText(entry.url).then(parseArticleMeta).catch(() => null);
        const item = toFeedItem(feed, entry, meta);
        if (item) item.excerpt = cleanExcerpt(item.excerpt).slice(0, 3000);
        return item;
      }),
    );
    items.push(...built.filter((x): x is FeedItem => x !== null));
  }
  return items;
}

async function loadFeed(feed: (typeof DEEP_REPORT_FEEDS)[number]): Promise<{ rows: Row[]; raw: FeedItem[]; status: SourceStatus }> {
  try {
    const items = feed.html ? await loadHtmlFeed(feed) : parseFeed(await fetchText(feed.url), feed);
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
    return { rows, raw: items, status: { id: feed.id, ok: true, count: rows.length } };
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown";
    logApiRoute("/api/deep-report-sources", "error", "feed_failed", { feed: feed.id, message });
    return { rows: [], raw: [], status: { id: feed.id, ok: false, count: 0, error: message } };
  }
}

async function loadAll(): Promise<Payload> {
  const loaded = await Promise.all(DEEP_REPORT_FEEDS.map(loadFeed));
  // 같은 기관이 피드 두 개로 같은 글을 주기도 한다 — 글 주소로 한 번만 센다
  const seen = new Set<string>();
  const items = loaded
    .flatMap((l) => l.rows)
    .filter((row) => (seen.has(row.id) ? false : (seen.add(row.id), true)))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  rawItems = loaded.flatMap((l) => l.raw).filter((item, i, all) => all.findIndex((o) => o.id === item.id) === i);
  // 같은 기관의 피드 둘이 한 항목으로 세어지도록 상태는 기관(id)마다 합친다
  const statusById = new Map<string, SourceStatus>();
  for (const { status } of loaded) {
    const prev = statusById.get(status.id);
    statusById.set(status.id, prev ? { id: status.id, ok: prev.ok || status.ok, count: prev.count + status.count, error: prev.ok || status.ok ? undefined : status.error } : status);
  }
  return { items, sources: [...statusById.values()], fetchedAt: new Date().toISOString() };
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
  if (url.searchParams.get("cluster") === "1") {
    const minOrgs = Math.min(8, Math.max(2, Number(url.searchParams.get("minOrgs")) || 3));
    const recent = rawItems.filter((item) => Date.parse(item.at) >= since);
    const inCategory =
      wanted.length === 0 ? recent : recent.filter((item) => classifyItem(item).some((c) => wanted.includes(c)));
    const clusters: Cluster[] = clusterItems(inCategory, wanted[0], minOrgs);
    return NextResponse.json(
      {
        clusters: clusters.map((c) => ({
          orgs: c.orgs,
          regions: c.regions,
          specialists: c.specialists,
          members: c.members.map((m) => ({ source: m.item.source, title: m.item.title, url: m.item.url, at: m.item.at, citations: m.citations })),
        })),
        sources: cache.payload.sources,
        fetchedAt: cache.payload.fetchedAt,
      },
      { headers: { "Cache-Control": "public, s-maxage=1800" } },
    );
  }
  const items = cache.payload.items.filter(
    (row) => Date.parse(row.at) >= since && (wanted.length === 0 || row.categories.some((c) => wanted.includes(c))),
  );
  return NextResponse.json(
    { items, sources: cache.payload.sources, fetchedAt: cache.payload.fetchedAt },
    { headers: { "Cache-Control": "public, s-maxage=1800" } },
  );
}
