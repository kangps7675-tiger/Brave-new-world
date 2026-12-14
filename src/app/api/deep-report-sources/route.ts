import { NextResponse } from "next/server";
import { logApiRoute } from "@/lib/apiRouteLog";
import { enforceIpRateLimit, RATE_PRESETS } from "@/lib/apiRateLimit";
import { normalizeDeepCategories, type DeepReportCategoryId } from "@/lib/deepReportCategories";
import { classifyItem } from "@/lib/deepReport/classify";
import { clusterItems, type Cluster } from "@/lib/deepReport/cluster";
import type { FeedItem } from "@/lib/deepReport/feed";
import { extractQuotes, toCitation, verifyQuote, type Citation } from "@/lib/deepReport/quotes";
import { loadFeedItems } from "@/lib/deepReport/load";
import { UpstreamCooldownError, UpstreamHttpError } from "@/lib/deepReport/http";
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
const CACHE_TTL_MS = 30 * 60_000;
const DEFAULT_DAYS = 14;
const MAX_DAYS = 60;
/** 묶음 응답에 싣는 글 요약의 한도. 메일 프롬프트의 근거 요약 한도와 맞춘다 */
const CLUSTER_SUMMARY_CHARS = 900;

type SourceStatus = { id: string; ok: boolean; count: number; error?: string };

/**
 * 피드 실패를 어떻게 남길지 정한다.
 *
 * 403(차단)·429(제한)은 같은 답이 몇 시간 계속된다. 쿨다운에 들어간 그 한 번만 warn으로
 * 남기고, 그 뒤로는 상류를 부르지도 로그를 찍지도 않는다. 상태에는 이유를 그대로 실어
 * 화면이 「못 받음」으로 적을 수 있게 한다.
 */
function describeFeedFailure(error: unknown): { message: string; level: "warn" | "error"; log: boolean } {
  if (error instanceof UpstreamCooldownError) {
    return { message: error.message, level: "warn", log: false };
  }
  if (error instanceof UpstreamHttpError) {
    return { message: error.message, level: "warn", log: error.enteredCooldown };
  }
  return { message: error instanceof Error ? error.message : "unknown", level: "error", log: true };
}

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

async function loadFeed(feed: (typeof DEEP_REPORT_FEEDS)[number]): Promise<{ rows: Row[]; raw: FeedItem[]; status: SourceStatus }> {
  try {
    const items = await loadFeedItems(feed);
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
    const failure = describeFeedFailure(error);
    if (failure.log) {
      logApiRoute("/api/deep-report-sources", failure.level, "feed_failed", { feed: feed.id, message: failure.message });
    }
    return { rows: [], raw: [], status: { id: feed.id, ok: false, count: 0, error: failure.message } };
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
          anchor: c.anchor,
          // summary는 피드가 실어 온 글 요약이다. 인용 문장의 앞뒤 맥락을 메일·모델이 읽는 재료이고, 인용은 citations만 쓴다
          members: c.members.map((m) => ({
            source: m.item.source,
            title: m.item.title,
            url: m.item.url,
            at: m.item.at,
            citations: m.citations,
            summary: m.item.excerpt.slice(0, CLUSTER_SUMMARY_CHARS),
          })),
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
