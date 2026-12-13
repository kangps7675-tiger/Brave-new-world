import { and, desc, gte, inArray, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { firmsFires, newsStreamSnapshots, officialDocFeed, telegramAlerts, theaterSignalDaily } from "@/db/schema";
import { TELEGRAM_WHALE_CHANNELS } from "@/data/telegramChannels";
import { getCached, setCached } from "@/lib/apiCache";
import type { NewsStreamPayload, NewsStreamItem } from "@/lib/news/types";
import type {
  EvidenceContext,
  EvidenceDocItem,
  EvidenceNewsItem,
  EvidenceSignalDay,
  EvidenceWhalePost,
} from "@/lib/polymarket/types";

/**
 * Polymarket 마켓에 붙일 근거를 D1에서 한 번에 읽는다.
 *
 * 뉴스 스트림·공식문서·전선 일별 지표·화재 지점은 다른 화면이 이미 쓰는 표다.
 * 새 수집기를 만들지 않고 그 표를 읽기만 한다(외부 LLM 호출 없음, 비용 0원).
 * 한 번 읽은 묶음은 5분 동안 메모리에 두고, 표 하나가 실패해도 나머지는 쓴다.
 */

const CONTEXT_KEY = "polymarket:evidence-context:v1";
const CONTEXT_TTL_MS = 5 * 60_000;
const NEWS_ITEMS_LIMIT = 320;
const DOCS_LIMIT = 400;
const DOC_LOOKBACK_DAYS = 14;
const SIGNAL_LOOKBACK_DAYS = 8;
const FIRMS_LOOKBACK_DAYS = 7;
/** D1 응답을 기다리는 한도. 넘으면 그 표는 비운 채로 넘어간다. */
const CONTEXT_BUDGET_MS = 2_000;

function withTimeout<T>(task: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), ms);
    task.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        clearTimeout(timer);
        resolve(null);
      },
    );
  });
}

function isoDate(ts: number): string {
  return new Date(ts).toISOString().slice(0, 10);
}

function parsePayload(raw: string): NewsStreamPayload | null {
  try {
    const parsed = JSON.parse(raw) as NewsStreamPayload;
    if (!parsed || typeof parsed !== "object") return null;
    if (!Array.isArray(parsed.verified)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function toNewsItem(item: NewsStreamItem): EvidenceNewsItem | null {
  const at = Date.parse(item.pubDate);
  if (!Number.isFinite(at)) return null;
  const link = item.link?.trim();
  if (!link) return null;
  return {
    title: item.title ?? "",
    titleKo: item.titleKo?.trim() || null,
    summary: `${item.summary ?? ""} ${item.bodyKo ?? ""}`.trim(),
    source: item.source ?? item.publisher ?? "news",
    url: link,
    at: new Date(at).toISOString(),
    theater: item.theater ?? null,
  };
}

async function loadNews(now: number): Promise<{ items: EvidenceNewsItem[]; asOf: string | null }> {
  const db = await getDb();
  const rows = await db
    .select({ payloadJson: newsStreamSnapshots.payloadJson, fetchedAt: newsStreamSnapshots.fetchedAt })
    .from(newsStreamSnapshots)
    .orderBy(desc(newsStreamSnapshots.fetchedAt))
    .limit(1);
  const row = rows[0];
  if (!row?.payloadJson) return { items: [], asOf: null };
  const payload = parsePayload(row.payloadJson);
  if (!payload) return { items: [], asOf: null };
  const all = [payload.hero, ...(payload.flashHeroes ?? []), ...payload.verified, ...payload.stateMedia]
    .filter((item): item is NewsStreamItem => Boolean(item))
    .map(toNewsItem)
    .filter((item): item is EvidenceNewsItem => item != null);
  const since = now - 8 * 86_400_000;
  const seen = new Set<string>();
  const items = all
    .filter((item) => {
      if (seen.has(item.url)) return false;
      if (Date.parse(item.at) < since) return false;
      seen.add(item.url);
      return true;
    })
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, NEWS_ITEMS_LIMIT);
  return { items, asOf: row.fetchedAt };
}

async function loadDocs(now: number): Promise<{ items: EvidenceDocItem[]; asOf: string | null }> {
  const since = isoDate(now - DOC_LOOKBACK_DAYS * 86_400_000);
  const db = await getDb();
  const rows = await db
    .select({
      title: officialDocFeed.title,
      titleKo: officialDocFeed.titleKo,
      summary: officialDocFeed.summary,
      summaryKo: officialDocFeed.summaryKo,
      url: officialDocFeed.url,
      publishedAt: officialDocFeed.publishedAt,
      issuerId: officialDocFeed.issuerId,
    })
    .from(officialDocFeed)
    .where(gte(officialDocFeed.publishedAt, since))
    .orderBy(desc(officialDocFeed.publishedAt))
    .limit(DOCS_LIMIT);
  return {
    items: rows
      .filter((row) => Boolean(row.publishedAt))
      .map((row) => ({
        title: row.title,
        titleKo: row.titleKo?.trim() || null,
        summary: row.summary ?? "",
        summaryKo: row.summaryKo ?? "",
        url: row.url,
        publishedAt: row.publishedAt!,
        issuerId: row.issuerId,
      })),
    asOf: new Date(now).toISOString(),
  };
}

async function loadSignals(now: number): Promise<EvidenceSignalDay[]> {
  const since = isoDate(now - SIGNAL_LOOKBACK_DAYS * 86_400_000);
  const db = await getDb();
  const rows = await db
    .select({
      date: theaterSignalDaily.signalDate,
      theater: theaterSignalDaily.theaterId,
      mentions: theaterSignalDaily.mentions,
      fireCount: theaterSignalDaily.fireCount,
      telegramCount: theaterSignalDaily.telegramCount,
    })
    .from(theaterSignalDaily)
    .where(gte(theaterSignalDaily.signalDate, since));
  return rows.map((row) => ({
    date: row.date,
    theater: row.theater,
    mentions: Number(row.mentions) || 0,
    fireCount: Number(row.fireCount) || 0,
    telegramCount: Number(row.telegramCount) || 0,
  }));
}

const WHALE_POST_WINDOW_HOURS = 48;
const WHALE_POST_LIMIT = 300;

/** 고래 알람 채널 글 — 마켓 제목과 체결 금액이 들어 있어 시각과 함께 쓸 수 있다 */
async function loadWhalePosts(now: number): Promise<EvidenceWhalePost[]> {
  const usernames = TELEGRAM_WHALE_CHANNELS.map((ch) => ch.username);
  if (usernames.length === 0) return [];
  const since = new Date(now - WHALE_POST_WINDOW_HOURS * 3_600_000).toISOString();
  const db = await getDb();
  const rows = await db
    .select({
      channel: telegramAlerts.channelUsername,
      text: telegramAlerts.text,
      at: telegramAlerts.receivedAt,
      url: telegramAlerts.messageUrl,
    })
    .from(telegramAlerts)
    .where(and(inArray(telegramAlerts.channelUsername, usernames), gte(telegramAlerts.receivedAt, since)))
    .orderBy(desc(telegramAlerts.receivedAt))
    .limit(WHALE_POST_LIMIT);
  return rows.map((row) => ({
    channel: row.channel,
    text: row.text,
    at: row.at,
    url: row.url,
  }));
}

async function loadFirms(now: number): Promise<Record<string, number>> {
  const since = isoDate(now - FIRMS_LOOKBACK_DAYS * 86_400_000);
  const db = await getDb();
  const rows = await db
    .select({
      theater: firmsFires.theater,
      count: sql<number>`count(*)`,
    })
    .from(firmsFires)
    .where(gte(firmsFires.acqDate, since))
    .groupBy(firmsFires.theater);
  const out: Record<string, number> = {};
  for (const row of rows) {
    if (!row.theater) continue;
    out[row.theater] = Number(row.count) || 0;
  }
  return out;
}

export function emptyEvidenceContext(): EvidenceContext {
  return {
    news: [],
    docs: [],
    signals: [],
    firmsByTheater: {},
    whalePosts: [],
    newsFailed: true,
    docsFailed: true,
    signalsFailed: true,
    whalePostsFailed: true,
    newsAsOf: null,
    docsAsOf: null,
  };
}

/** 5분 캐시. 표별 실패는 따로 기록하고 나머지 축은 계속 쓴다. */
export async function loadEvidenceContext(now = Date.now()): Promise<EvidenceContext> {
  const hit = getCached<EvidenceContext>(CONTEXT_KEY);
  if (hit) return hit;

  const results = await Promise.all([
    withTimeout(loadNews(now), CONTEXT_BUDGET_MS),
    withTimeout(loadDocs(now), CONTEXT_BUDGET_MS),
    withTimeout(loadSignals(now), CONTEXT_BUDGET_MS),
    withTimeout(loadFirms(now), CONTEXT_BUDGET_MS),
    withTimeout(loadWhalePosts(now), CONTEXT_BUDGET_MS),
  ]);
  const [news, docs, signals, firms, whalePosts] = results;

  const ctx: EvidenceContext = {
    news: news?.items ?? [],
    docs: docs?.items ?? [],
    signals: signals ?? [],
    firmsByTheater: firms ?? {},
    whalePosts: whalePosts ?? [],
    newsFailed: news == null,
    docsFailed: docs == null,
    signalsFailed: signals == null,
    whalePostsFailed: whalePosts == null,
    newsAsOf: news?.asOf ?? null,
    docsAsOf: docs?.asOf ?? null,
  };
  // 하나도 못 읽었으면 30초 뒤에 다시 본다
  const empty = ctx.newsFailed && ctx.docsFailed && ctx.signalsFailed && ctx.whalePostsFailed;
  setCached(CONTEXT_KEY, ctx, empty ? 30_000 : CONTEXT_TTL_MS);
  return ctx;
}
