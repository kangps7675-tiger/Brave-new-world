import { logApiRoute } from "@/lib/apiRouteLog";
import type { FeedItem } from "./feed";
import { loadFeedItems } from "./load";
import { DEEP_REPORT_FEEDS } from "./sources";

/**
 * 연구기관 최근 글 전체(제목·요약) — 사건 파일의 「더 읽을거리」가 쓴다.
 * 서버 메모리에 30분 둔다. 하나도 못 받았으면 기억하지 않아 다음 요청이 바로 다시 시도한다.
 */
const TTL_MS = 30 * 60_000;
const MAX_AGE_DAYS = 60;

let cache: { at: number; items: FeedItem[]; ok: number } | null = null;

export type Corpus = { items: FeedItem[]; ok: number; total: number };

export async function loadCorpus(): Promise<Corpus> {
  if (cache && Date.now() - cache.at < TTL_MS) return { items: cache.items, ok: cache.ok, total: DEEP_REPORT_FEEDS.length };
  const settled = await Promise.allSettled(DEEP_REPORT_FEEDS.map((f) => loadFeedItems(f)));
  let ok = 0;
  const seen = new Set<string>();
  const since = Date.now() - MAX_AGE_DAYS * 86_400_000;
  const items: FeedItem[] = [];
  settled.forEach((r, i) => {
    if (r.status === "rejected") {
      logApiRoute("/api/dossier-reading", "error", "feed_failed", { feed: DEEP_REPORT_FEEDS[i]!.id });
      return;
    }
    ok += 1;
    for (const item of r.value) {
      if (seen.has(item.url) || Date.parse(item.at) < since) continue;
      seen.add(item.url);
      items.push(item);
    }
  });
  if (ok > 0) cache = { at: Date.now(), items, ok };
  return { items, ok, total: DEEP_REPORT_FEEDS.length };
}
