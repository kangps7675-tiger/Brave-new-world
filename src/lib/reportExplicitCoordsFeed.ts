/**
 * 보고서 명시 좌표 수집 파이프라인 (서버).
 *
 * 실제로 이 서비스가 이미 받고 있는 원문 글에서만 좌표를 읽는다.
 *  1) 연구기관 피드(`src/lib/deepReport/sources.ts` — CSIS·38 North·FAS·RUSI·SIPRI·ISW 등):
 *     출판사가 RSS에 실어 보낸 제목·요약·본문(`content:encoded`)을 읽는다. 원문 페이지를 긁지 않는다.
 *  2) 공식 문서 피드(D1 `official_doc_feed` — .gov/.mil 등 발행 기관 문서): 제목·요약을 읽는다.
 *  3) 뉴스 스트림 D1 스냅샷(`default:ko`·`default:en`): 기사 제목·원문 요약을 읽는다.
 *
 * LLM 호출 0건. 정적 시드·더미 데이터 0건. 좌표가 적혀 있지 않은 글은 핀이 되지 않는다.
 */

import { desc, gte } from "drizzle-orm";
import { getDb } from "@/db";
import { officialDocFeed } from "@/db/schema";
import { DEEP_REPORT_FEEDS, type DeepReportFeed } from "@/lib/deepReport/sources";
import { cleanExcerpt, parseFeedDate, plainText } from "@/lib/deepReport/feed";
import { fetchText } from "@/lib/deepReport/http";
import { loadFeedItems } from "@/lib/deepReport/load";
import { docIssuerName } from "@/lib/officialDocs/issuerDisplay";
import { readNewsStreamFromD1 } from "@/lib/news/d1NewsSnapshots";
import {
  collectReportCoordRecords,
  groupReportCoordPins,
  type ReportCoordPayload,
  type ReportCoordSource,
} from "@/lib/reportExplicitCoords";

/** 피드 한 건에서 읽는 본문 최대 길이. 피드가 전문을 통째로 싣는 곳이 있어 상한을 둔다 */
export const MAX_FEED_BODY_CHARS = 16_000;
/** 공식 문서를 이 기간(일) 안에서만 읽는다 */
export const OFFICIAL_DOC_WINDOW_DAYS = 30;
export const OFFICIAL_DOC_ROW_LIMIT = 500;
/** 뉴스 스트림 D1 사본을 이 나이(ms)까지 읽는다 */
export const NEWS_SNAPSHOT_MAX_AGE_MS = 24 * 60 * 60_000;
/** 이 응답은 인스턴스에 이만큼 기억한다 (원천 캐시보다 짧게) */
export const PAYLOAD_MEMORY_TTL_MS = 10 * 60_000;

export type FeedSourceState = "ok" | "unavailable";
export type ReportCoordSourceStates = { research: FeedSourceState; official: FeedSourceState; news: FeedSourceState };

export type ReportCoordSourceBundle = {
  research: ReportCoordSource[];
  official: ReportCoordSource[];
  news: ReportCoordSource[];
  sources: ReportCoordSourceStates;
};

/* ────────────────────────── 연구기관 피드 (RSS · HTML) ────────────────────────── */

function tag(block: string, name: string): string {
  const match = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i").exec(block);
  return match ? match[1]! : "";
}

function clip(text: string, max: number): string {
  return text.length > max ? text.slice(0, max) : text;
}

export type FullFeedItem = {
  id: string;
  sourceId: string;
  source: string;
  title: string;
  url: string;
  at: string;
  /** 피드가 준 요약과 본문(`content:encoded`) 가운데 긴 쪽 */
  text: string;
};

/**
 * RSS XML을 읽어 제목·날짜·링크와 함께 **피드가 실어 보낸 본문까지** 남긴다.
 * `parseFeed`(심층 보고서 인용용)는 요약만 쓰기 때문에 좌표가 본문 깊이 있는 글은 여기서 잡는다.
 */
export function parseReportFeedXml(xml: string, source: { id: string; label: string }): FullFeedItem[] {
  const out: FullFeedItem[] = [];
  const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? [];
  for (const block of blocks) {
    const title = plainText(tag(block, "title"));
    const url = plainText(tag(block, "link"));
    const at = parseFeedDate(plainText(tag(block, "pubDate")));
    if (!title || !/^https?:\/\//.test(url) || !at) continue;
    // 영어가 아닌 번역판(/es/, /uk/ 같은 언어 길)은 같은 글이 겹쳐 들어오므로 뺀다
    if (/^https?:\/\/[^/]+\/[a-z]{2}\//.test(url)) continue;
    const description = cleanExcerpt(tag(block, "description"));
    const content = cleanExcerpt(tag(block, "content:encoded"));
    const body = clip(content.length > description.length ? content : description, MAX_FEED_BODY_CHARS);
    out.push({
      id: `${source.id}-${url}`,
      sourceId: source.id,
      source: source.label,
      title,
      url,
      at,
      text: body,
    });
  }
  return out;
}

async function loadFeedFullItems(feed: DeepReportFeed): Promise<FullFeedItem[]> {
  if (feed.html) {
    // 목록 페이지에서 읽는 곳(머리말 요약만 있다)은 기존 로더를 그대로 쓴다
    const items = await loadFeedItems(feed);
    return items.map((item) => ({
      id: item.id,
      sourceId: item.sourceId,
      source: item.source,
      title: item.title,
      url: item.url,
      at: item.at,
      text: clip(item.excerpt, MAX_FEED_BODY_CHARS),
    }));
  }
  return parseReportFeedXml(await fetchText(feed.url), { id: feed.id, label: feed.label });
}

export type ResearchFeedLoader = (feed: DeepReportFeed) => Promise<FullFeedItem[]>;

/** 연구기관 피드 전체를 읽어 글 목록으로 바꾼다. 피드 하나가 실패해도 나머지는 살린다 */
export async function loadResearchSources(
  loader: ResearchFeedLoader = loadFeedFullItems,
): Promise<{ sources: ReportCoordSource[]; state: FeedSourceState }> {
  const settled = await Promise.allSettled(DEEP_REPORT_FEEDS.map((feed) => loader(feed)));
  let okFeeds = 0;
  const seen = new Set<string>();
  const sources: ReportCoordSource[] = [];
  for (const result of settled) {
    if (result.status !== "fulfilled") continue;
    okFeeds += 1;
    for (const item of result.value) {
      if (seen.has(item.url)) continue;
      seen.add(item.url);
      sources.push({
        id: item.id,
        title: item.title,
        url: item.url,
        at: item.at,
        source: item.source,
        origin: "research",
        text: item.text,
      });
    }
  }
  return { sources, state: okFeeds > 0 ? "ok" : "unavailable" };
}

/* ────────────────────────── 공식 문서 (D1) ────────────────────────── */

export type OfficialDocCoordRow = {
  id: string;
  issuerId: string;
  agency: string;
  title: string;
  summary: string;
  url: string;
  publishedAt: string | null;
};

export function sourcesFromOfficialDocs(rows: readonly OfficialDocCoordRow[]): ReportCoordSource[] {
  const out: ReportCoordSource[] = [];
  for (const row of rows) {
    const title = (row.title ?? "").trim();
    const summary = (row.summary ?? "").trim();
    if (!title && !summary) continue;
    const source = docIssuerName({ agency: row.agency, issuerId: row.issuerId, url: row.url }, "en");
    const sourceKo = docIssuerName({ agency: row.agency, issuerId: row.issuerId, url: row.url }, "ko");
    out.push({
      id: `official-${row.id}`,
      title,
      url: row.url,
      at: row.publishedAt ?? "",
      source: source || row.agency || row.issuerId,
      ...(sourceKo ? { sourceKo } : {}),
      origin: "official",
      text: summary,
    });
  }
  return out;
}

async function loadOfficialSources(now: number): Promise<{ sources: ReportCoordSource[]; state: FeedSourceState }> {
  try {
    const db = await getDb();
    const since = new Date(now - OFFICIAL_DOC_WINDOW_DAYS * 86_400_000).toISOString();
    const rows = await db
      .select({
        id: officialDocFeed.id,
        issuerId: officialDocFeed.issuerId,
        agency: officialDocFeed.agency,
        title: officialDocFeed.title,
        summary: officialDocFeed.summary,
        url: officialDocFeed.url,
        publishedAt: officialDocFeed.publishedAt,
      })
      .from(officialDocFeed)
      .where(gte(officialDocFeed.publishedAt, since))
      .orderBy(desc(officialDocFeed.publishedAt))
      .limit(OFFICIAL_DOC_ROW_LIMIT);
    return { sources: sourcesFromOfficialDocs(rows), state: "ok" };
  } catch {
    return { sources: [], state: "unavailable" };
  }
}

/* ────────────────────────── 뉴스 스트림 (D1 스냅샷) ────────────────────────── */

export type NewsCoordRow = {
  id: string;
  title: string;
  link: string;
  source: string;
  pubDate: string;
  summary?: string;
};

/** 뉴스 스냅샷에서 기사 한 건씩 꺼내 원문 제목·요약을 파서에 넣을 글 목록으로 바꾼다 */
export function sourcesFromNewsPayload(raw: unknown): ReportCoordSource[] {
  if (!raw || typeof raw !== "object") return [];
  const payload = raw as Record<string, unknown>;
  const rows: unknown[] = [];
  for (const key of ["hero", "flashHeroes", "verified", "stateMedia"]) {
    const value = payload[key];
    if (Array.isArray(value)) rows.push(...value);
    else if (value && typeof value === "object") rows.push(value);
  }
  const seen = new Set<string>();
  const out: ReportCoordSource[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const item = row as Partial<NewsCoordRow>;
    if (typeof item.id !== "string" || typeof item.title !== "string" || typeof item.link !== "string") continue;
    const key = `${item.id}|${item.link}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      id: `news-${item.id}`,
      title: item.title,
      url: item.link,
      at: typeof item.pubDate === "string" ? item.pubDate : "",
      source: typeof item.source === "string" ? item.source : "",
      origin: "news",
      // 번역 요약(bodyKo)은 같은 좌표를 두 번 세게 하므로 원문 제목·요약만 읽는다
      text: typeof item.summary === "string" ? item.summary : "",
    });
  }
  return out;
}

async function loadNewsSources(): Promise<{ sources: ReportCoordSource[]; state: FeedSourceState }> {
  try {
    const seen = new Set<string>();
    const out: ReportCoordSource[] = [];
    let ok = false;
    for (const cacheKey of ["default:ko", "default:en"] as const) {
      const snap = await readNewsStreamFromD1(cacheKey, NEWS_SNAPSHOT_MAX_AGE_MS, NEWS_SNAPSHOT_MAX_AGE_MS);
      if (!snap?.payload) continue;
      ok = true;
      for (const source of sourcesFromNewsPayload(snap.payload)) {
        if (seen.has(source.url)) continue;
        seen.add(source.url);
        out.push(source);
      }
    }
    return { sources: out, state: ok ? "ok" : "unavailable" };
  } catch {
    return { sources: [], state: "unavailable" };
  }
}

/* ────────────────────────── 응답 조립 ────────────────────────── */

/** 수집한 글 목록을 응답 본문으로 바꾼다 (좌표 표기가 없는 글은 핀이 되지 않는다) */
export function buildReportCoordPayload(bundle: ReportCoordSourceBundle, now: number = Date.now()): ReportCoordPayload {
  const anyOk = bundle.sources.research === "ok" || bundle.sources.official === "ok" || bundle.sources.news === "ok";
  const records = collectReportCoordRecords([...bundle.research, ...bundle.official, ...bundle.news]);
  const items = groupReportCoordPins(records);
  return {
    state: anyOk ? "ok" : "unavailable",
    generatedAt: new Date(now).toISOString(),
    items: anyOk ? items : [],
    checked: {
      research: bundle.research.length,
      official: bundle.official.length,
      news: bundle.news.length,
    },
    sources: bundle.sources,
  };
}

export type ReportCoordSourceLoaders = {
  research?: () => Promise<{ sources: ReportCoordSource[]; state: FeedSourceState }>;
  official?: () => Promise<{ sources: ReportCoordSource[]; state: FeedSourceState }>;
  news?: () => Promise<{ sources: ReportCoordSource[]; state: FeedSourceState }>;
  now?: () => number;
};

/** 세 원천을 동시에 읽어 응답을 만든다. 한 원천이 실패해도 나머지로 계속한다 */
export async function gatherReportCoordPayload(loaders: ReportCoordSourceLoaders = {}): Promise<ReportCoordPayload> {
  const now = loaders.now?.() ?? Date.now();
  const [research, official, news] = await Promise.all([
    (loaders.research ?? loadResearchSources)().catch(() => ({ sources: [], state: "unavailable" as const })),
    (loaders.official ?? (() => loadOfficialSources(now)))().catch(() => ({ sources: [], state: "unavailable" as const })),
    (loaders.news ?? loadNewsSources)().catch(() => ({ sources: [], state: "unavailable" as const })),
  ]);
  return buildReportCoordPayload(
    {
      research: research.sources,
      official: official.sources,
      news: news.sources,
      sources: { research: research.state, official: official.state, news: news.state },
    },
    now,
  );
}

let memoryCache: { at: number; payload: ReportCoordPayload } | null = null;
let inflight: Promise<ReportCoordPayload> | null = null;

/**
 * `/api/report-explicit-coords`가 쓰는 창구. 인스턴스에 10분 기억하고,
 * 동시에 들어온 요청은 한 번의 수집을 함께 기다린다. 실패(unavailable)는 기억하지 않는다.
 */
export async function loadReportCoordPayload(
  loaders: ReportCoordSourceLoaders = {},
  now: number = Date.now(),
): Promise<ReportCoordPayload> {
  if (memoryCache && now - memoryCache.at < PAYLOAD_MEMORY_TTL_MS) return memoryCache.payload;
  if (inflight) return inflight;
  inflight = gatherReportCoordPayload({ ...loaders, now: () => now })
    .then((payload) => {
      if (payload.state === "ok") memoryCache = { at: now, payload };
      return payload;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

/** 테스트 전용 — 인스턴스 기억을 비운다 */
export function __resetReportCoordFeedCacheForTests(): void {
  memoryCache = null;
  inflight = null;
}
