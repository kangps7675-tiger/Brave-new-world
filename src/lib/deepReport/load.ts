import { cleanExcerpt, parseFeed, type FeedItem } from "./feed";
import { fetchText } from "./http";
import { parseArticleMeta, parseListing, toFeedItem } from "./html";
import type { DeepReportFeed } from "./sources";

const ARTICLE_CONCURRENCY = 3;

/** RSS가 없는 사이트 — 목록 페이지에서 글을 찾고, 글마다 머리말의 요약만 읽는다 */
async function loadHtmlFeed(feed: DeepReportFeed): Promise<FeedItem[]> {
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

/** 피드 하나의 최근 글. RSS면 피드를, RSS가 없는 사이트면 목록 페이지를 읽는다 */
export async function loadFeedItems(feed: DeepReportFeed): Promise<FeedItem[]> {
  return feed.html ? loadHtmlFeed(feed) : parseFeed(await fetchText(feed.url), feed);
}
