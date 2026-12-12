/**
 * 해상군사활동 보도 수집 — 해군·해경 관련 기사만 좁혀 받는 해양 전문지 RSS + 질의.
 *
 * 사이트 기본 속보 피드(뉴스 스트림)는 전선·경제 뉴스가 대부분이라
 * "해군 순항훈련 입항" 같은 문장이 하루 몇 건 섞이는 정도다. 그래서
 * ① 해양 전문지 RSS를 직접 읽고 ② 나라별 해군·해경 질의를 따로 던진다.
 *
 *  · 해양 전문지(USNI·Naval News·Naval Technology·gCaptain·TWZ)는 함정 이름과
 *    함대 기동을 꾸준히 올린다.
 *  · 한국어 질의는 국내 매체의 해군·해경 보도를, 영어 질의는 나라별 해군 공식
 *    발표와 국제 매체를 잡는다. 자국어 이름(Marine nationale·海上自衛隊·TNI AL)도
 *    함께 넣어 영문 기사로 안 넘어오는 소식을 건진다.
 *
 * 여기서는 **받아 오기만** 한다. 활동 여부·국가 판정은 `navalActivity.ts`가
 * 본문을 보고 한다. 국가를 못 정한 기사는 그 단계에서 버린다.
 */

import { parseRssXml } from "@/lib/news/rssParser";
import { safeArticleUrl } from "@/lib/missileTrack";

export type NavalNewsFeed =
  | { kind: "google"; lang: "ko" | "en"; label: string; query: string }
  | { kind: "rss"; label: string; url: string };

/**
 * 수집 창. 하루 이틀치만 보면 나라별로 비는 칸이 생겨서 2주를 기본으로 잡고,
 * 정리·중복 제거는 아래에서 한다.
 */
export const NAVAL_NEWS_WINDOW_DAYS = 14;

export const NAVAL_NEWS_FEEDS: readonly NavalNewsFeed[] = [
  // —— 해양 전문지 (RSS) ——
  { kind: "rss", label: "USNI News", url: "https://news.usni.org/feed" },
  { kind: "rss", label: "Naval News", url: "https://www.navalnews.com/feed/" },
  { kind: "rss", label: "Naval Technology", url: "https://www.naval-technology.com/feed/" },
  { kind: "rss", label: "gCaptain", url: "https://gcaptain.com/feed/" },
  { kind: "rss", label: "The War Zone", url: "https://www.twz.com/feed" },

  // —— 한국어 보도 ——
  {
    kind: "google",
    lang: "ko",
    label: "해군 훈련·기동",
    query: '"해군" (훈련 OR 실사격 OR 기동 OR 전개 OR 입항 OR 출항) when:14d',
  },
  {
    kind: "google",
    lang: "ko",
    label: "해경 충돌·나포",
    query: '(해경 OR 해안경비대) (나포 OR 충돌 OR 대치 OR 물대포 OR 검문) when:14d',
  },
  {
    kind: "google",
    lang: "ko",
    label: "함정·항모",
    query: '(항모 OR 항공모함 OR 구축함 OR 잠수함 OR 상륙함) 해군 when:14d',
  },

  // —— 영어: 뉴스 + 나라별 해군 ——
  {
    kind: "google",
    lang: "en",
    label: "navy activity",
    query:
      'navy OR naval exercise OR warship OR destroyer OR "carrier strike group" OR "live fire" when:14d',
  },
  {
    kind: "google",
    lang: "en",
    label: "Japan · Korea navy",
    query:
      '(JMSDF OR 海上自衛隊 OR "Republic of Korea Navy" OR "ROK Navy" OR 합동참모본부) when:14d',
  },
  {
    kind: "google",
    lang: "en",
    label: "Europe navies",
    query:
      '("Royal Navy" OR "Marine nationale" OR "Deutsche Marine" OR "Marina Militare" OR "Armada Española" OR "Turkish navy" OR "Norwegian navy" OR "Polish navy" OR "Royal Netherlands Navy") when:14d',
  },
  {
    kind: "google",
    lang: "en",
    label: "China · Russia · India navy",
    query:
      '("PLA Navy" OR "China Coast Guard" OR "Russian navy" OR ВМФ OR "Indian Navy" OR "Indian Coast Guard") when:14d',
  },
  {
    kind: "google",
    lang: "en",
    label: "Middle East navies",
    query:
      '("Israeli navy" OR "Iranian navy" OR "IRGC navy" OR "Saudi navy" OR "UAE navy" OR (Houthi AND (naval OR warship OR "sea drone"))) when:14d',
  },
  {
    kind: "google",
    lang: "en",
    label: "Asia-Pacific navies",
    query:
      '("Philippine Navy" OR "Philippine Coast Guard" OR "Taiwan navy" OR "Taiwan Coast Guard" OR "Australian navy" OR "Indonesian navy" OR "TNI AL" OR "Vietnamese navy" OR "Royal Canadian Navy" OR "New Zealand navy") when:14d',
  },
  {
    kind: "google",
    lang: "en",
    label: "Americas · Africa navies",
    query:
      '("Brazilian navy" OR "Marinha do Brasil" OR "Chilean navy" OR "Peruvian navy" OR "Mexican navy" OR "South African navy" OR "Nigerian navy") when:14d',
  },
  {
    kind: "google",
    lang: "en",
    label: "coast guard standoff",
    query: '"coast guard" (clash OR collision OR "water cannon" OR seized OR detained) when:14d',
  },
  {
    kind: "google",
    lang: "en",
    label: "carrier · fleet deployment",
    query:
      '("carrier strike group" OR "amphibious ready group" OR "fleet deployment" OR "strait transit") when:14d',
  },
];

export function navalNewsFeedUrl(feed: NavalNewsFeed): string {
  if (feed.kind === "rss") return feed.url;
  const locale = feed.lang === "en" ? "hl=en-US&gl=US&ceid=US:en" : "hl=ko&gl=KR&ceid=KR:ko";
  return `https://news.google.com/rss/search?q=${encodeURIComponent(feed.query)}&${locale}`;
}

export type NavalNewsCandidate = {
  id: string;
  title: string;
  summary: string | null;
  publisher: string | null;
  url: string;
  publishedAt: string;
};

export type NavalNewsCollection = {
  candidates: NavalNewsCandidate[];
  /** 실제로 응답한 피드 수 — 화면은 "없음"과 "못 받음"을 가른다 */
  feedsOk: number;
  feedsFailed: number;
  /** 응답은 했지만 조건에 맞는 기사가 없었는지 */
  received: number;
};

const MAX_PER_FEED = 24;
const MAX_TOTAL = 320;
const WINDOW_DAYS = 30;
/** 한 번에 동시에 치는 피드 수 — 16개를 한꺼번에 보내면 상대가 막는다 */
const CONCURRENCY = 6;

/** 같은 사건을 여러 매체가 쓴 기사 — 제목 앞부분이 같으면 한 건으로 본다 */
function titleKey(title: string): string {
  return title
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\[[^\]]*\]|\([^)]*\)/g, " ")
    .replace(/[^0-9a-z가-힣]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function stableId(seed: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16);
}

function titleTokens(key: string): Set<string> {
  return new Set(key.split(" ").filter((token) => token.length >= 2));
}

/** 같은 사건을 여러 매체가 쓴 기사 — 표현이 조금 달라도 한 건으로 본다 */
function isDuplicate(candidate: NavalNewsCandidate, seen: NavalNewsCandidate[]): boolean {
  const key = titleKey(candidate.title);
  if (key.length < 8) return false;
  const tokens = titleTokens(key);
  return seen.some((other) => {
    const otherKey = titleKey(other.title);
    if (otherKey.length < 8) return false;
    if (otherKey === key) return true;
    // 짧은 쪽이 긴 쪽에 통째로 들어가면 같은 제목
    const [short, long] = key.length <= otherKey.length ? [key, otherKey] : [otherKey, key];
    if (short.length >= 20 && long.includes(short)) return true;
    // 단어가 70% 이상 겹치면 같은 사건으로 본다
    const otherTokens = titleTokens(otherKey);
    const smaller = Math.min(tokens.size, otherTokens.size);
    if (smaller < 3) return false;
    let shared = 0;
    for (const token of tokens) if (otherTokens.has(token)) shared += 1;
    return shared / smaller >= 0.7;
  });
}

async function fetchFeed(
  feed: NavalNewsFeed,
  timeoutMs: number,
): Promise<ReturnType<typeof parseRssXml>> {
  const response = await fetch(navalNewsFeedUrl(feed), {
    signal: AbortSignal.timeout(timeoutMs),
    headers: { Accept: "application/rss+xml, application/xml, text/xml" },
    next: { revalidate: 600 },
  });
  if (!response.ok) throw new Error(`feed HTTP ${response.status}`);
  const xml = await response.text();
  if (!/<rss\b|<feed\b/i.test(xml)) throw new Error("invalid feed");
  return parseRssXml(xml);
}

/**
 * 해상군사 보도 후보를 모은다. 한 피드가 실패해도 나머지는 그대로 쓴다.
 * 네트워크가 막혀도 예외를 던지지 않는다 — 호출부가 `feedsFailed`를 본다.
 */
export async function collectNavalNews(options?: {
  timeoutMs?: number;
  now?: number;
}): Promise<NavalNewsCollection> {
  const timeoutMs = options?.timeoutMs ?? 8_000;
  const now = options?.now ?? Date.now();

  const outcomes: Array<{ ok: true; items: ReturnType<typeof parseRssXml> } | { ok: false }> = [];
  for (let start = 0; start < NAVAL_NEWS_FEEDS.length; start += CONCURRENCY) {
    const chunk = NAVAL_NEWS_FEEDS.slice(start, start + CONCURRENCY);
    const settled = await Promise.allSettled(chunk.map((feed) => fetchFeed(feed, timeoutMs)));
    for (const result of settled) {
      outcomes.push(
        result.status === "fulfilled" ? { ok: true, items: result.value } : { ok: false },
      );
    }
  }

  const candidates: NavalNewsCandidate[] = [];
  let feedsOk = 0;
  let feedsFailed = 0;
  let received = 0;

  for (const outcome of outcomes) {
    if (!outcome.ok) {
      feedsFailed += 1;
      continue;
    }
    feedsOk += 1;
    // 상한에 닿아도 피드 집계는 끝까지 센다 — "몇 곳이 응답했는지"가 화면에 쓰인다
    if (candidates.length >= MAX_TOTAL) continue;
    for (const item of outcome.items.slice(0, MAX_PER_FEED)) {
      const url = safeArticleUrl(item.link);
      const published = Date.parse(item.pubDate);
      if (!url || !Number.isFinite(published)) continue;
      if (published > now + 3_600_000) continue;
      if (published < now - WINDOW_DAYS * 86_400_000) continue;
      const title = item.title.replace(/\s+/g, " ").trim();
      if (!title) continue;
      received += 1;
      const candidate: NavalNewsCandidate = {
        id: stableId(url || title),
        title,
        summary: item.summary ?? null,
        publisher: item.publisher ?? null,
        url,
        publishedAt: new Date(published).toISOString(),
      };
      if (isDuplicate(candidate, candidates)) continue;
      candidates.push(candidate);
      if (candidates.length >= MAX_TOTAL) break;
    }
  }

  candidates.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  return { candidates, feedsOk, feedsFailed, received };
}
