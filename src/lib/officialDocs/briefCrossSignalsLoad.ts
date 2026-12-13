/**
 * 교차 신호를 실제 저장소·피드에서 읽어 `buildCrossReport`에 넘긴다.
 *
 * 서버에서만 부른다. 다섯 축을 각각 `Promise.allSettled`와 짧은 타임아웃으로 읽고, 한 곳이 죽어도
 * 나머지로 보고서를 만든다. 읽지 못한 축은 `looked=false`로 남긴다. 빈 목록과 조회 실패를 섞지 않는다.
 *
 * 원칙
 *  - 이미 있는 테이블·피드 목록만 쓴다(D1 `news_stream_items`·`telegram_alerts`·`gdelt_points`·`official_doc_feed`,
 *    `DEEP_REPORT_FEEDS`, `data/analysisFeeds.json`). 없는 자료를 지어내지 않는다.
 *  - 원격 피드는 30분 동안 프로세스에 들고 있는다. 문서를 열 때마다 스무 곳을 다시 긁지 않는다.
 *  - 짧은 타임아웃(2.5초)을 넘긴 조회는 결과를 버린다. 브리핑이 피드 하나를 기다리지 않는다.
 */

import { desc, gte, inArray } from "drizzle-orm";
import analysisFeeds from "@/data/analysisFeeds.json";
import { getDb } from "@/db";
import { gdeltPoints, newsStreamItems, officialDocFeed, telegramAlerts } from "@/db/schema";
import { parseAnalysisFeed, type AnalysisSource } from "@/lib/analysis/feed";
import { ingestWorkerBase } from "@/lib/d1LiveSnapshots";
import { parseFeed } from "@/lib/deepReport/feed";
import { DEEP_REPORT_FEEDS } from "@/lib/deepReport/sources";
import {
  buildCrossReport,
  type CrossAxisInput,
  type CrossSignalReport,
  type CrossSignalSeed,
} from "@/lib/officialDocs/briefCrossSignals";
import type { DocBriefInput } from "@/lib/officialDocs/docBrief";
import { isPublishableStoredDoc } from "@/lib/officialDocs/federalRegister";

const DB_TIMEOUT_MS = 2500;
const FEED_TIMEOUT_MS = 2500;
const THINK_TANK_CACHE_MS = 30 * 60_000;
/** 매칭에 넣는 신호 상한. 문서 한 건에 수천 건을 맞대지 않는다 */
const MAX_SIGNALS_PER_AXIS = 260;
/** 팩트시트·관보 축에서 볼 기간. 조약·관보는 오래됐어도 배경이 된다 */
const DOC_AXIS_DAYS = 365;

const RSS_LIMIT = 180;
const TELEGRAM_LIMIT = 250;
const GDELT_LIMIT = 1200;
const DOC_LIMIT = 400;

/** 국내 매체 RSS 제목은 한국어라 매칭에 약하므로 원문 제목과 번역 제목을 함께 넘긴다 */
type RssRow = typeof newsStreamItems.$inferSelect;
type TelegramRow = typeof telegramAlerts.$inferSelect;

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(fallback), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        clearTimeout(timer);
        resolve(fallback);
      },
    );
  });
}

function cap(signals: CrossSignalSeed[]): CrossSignalSeed[] {
  return signals.length > MAX_SIGNALS_PER_AXIS ? signals.slice(0, MAX_SIGNALS_PER_AXIS) : signals;
}

async function loadRss(): Promise<CrossAxisInput> {
  try {
    const rows = await withTimeout<RssRow[] | null>(
      getDb().then((db) =>
        db
          .select()
          .from(newsStreamItems)
          .where(inArray(newsStreamItems.role, ["verified", "hero"]))
          .orderBy(desc(newsStreamItems.ingestedAt))
          .limit(RSS_LIMIT),
      ),
      DB_TIMEOUT_MS,
      null,
    );
    if (!rows) return { id: "rss", looked: false, scanned: 0, signals: [], error: "db-timeout" };
    const seen = new Set<string>();
    const signals: CrossSignalSeed[] = [];
    for (const row of rows) {
      if (!row.link || seen.has(row.link)) continue;
      seen.add(row.link);
      signals.push({
        id: row.itemId || row.id,
        title: row.title,
        text: [row.title, row.summary ?? ""].filter(Boolean).join(" "),
        source: row.publisher || row.source || "RSS",
        at: row.pubDate || null,
        url: row.link,
      });
    }
    return { id: "rss", looked: true, scanned: rows.length, signals: cap(signals) };
  } catch (error) {
    return { id: "rss", looked: false, scanned: 0, signals: [], error: briefError(error) };
  }
}

async function loadTelegram(): Promise<CrossAxisInput> {
  try {
    const rows = await withTimeout<TelegramRow[] | null>(
      getDb().then((db) =>
        db.select().from(telegramAlerts).orderBy(desc(telegramAlerts.receivedAt)).limit(TELEGRAM_LIMIT),
      ),
      DB_TIMEOUT_MS,
      null,
    );
    if (!rows) return { id: "telegram", looked: false, scanned: 0, signals: [], error: "db-timeout" };
    const signals: CrossSignalSeed[] = rows
      .filter((row) => row.text && row.text.trim().length > 0)
      .map((row) => ({
        id: row.id,
        title: firstLine(row.text),
        text: row.text,
        source: row.channelTitle || row.channelUsername,
        at: row.receivedAt,
        url: row.messageUrl,
      }));
    // D1이 비어 있으면 cron 워커 공개 목록으로 한 번 더 본다(Vercel처럼 바인딩이 없는 환경)
    if (signals.length === 0) {
      const fromWorker = await loadTelegramFromWorker();
      if (fromWorker) return fromWorker;
    }
    return { id: "telegram", looked: true, scanned: rows.length, signals: cap(signals) };
  } catch (error) {
    return { id: "telegram", looked: false, scanned: 0, signals: [], error: briefError(error) };
  }
}

async function loadTelegramFromWorker(): Promise<CrossAxisInput | null> {
  const base = ingestWorkerBase();
  if (!base) return null;
  try {
    const res = await fetch(`${base}/telegram?limit=200`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(FEED_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const payload = (await res.json()) as {
      alerts?: Array<{ id?: string; channelUsername?: string; channelTitle?: string; text?: string; messageUrl?: string; receivedAt?: string }>;
    };
    const alerts = Array.isArray(payload.alerts) ? payload.alerts : [];
    if (alerts.length === 0) return null;
    const signals: CrossSignalSeed[] = alerts
      .filter((row) => typeof row.text === "string" && row.text.trim().length > 0)
      .map((row) => ({
        id: String(row.id ?? row.messageUrl ?? row.text!.slice(0, 40)),
        title: firstLine(String(row.text)),
        text: String(row.text),
        source: String(row.channelTitle || row.channelUsername || "Telegram"),
        at: row.receivedAt ?? null,
        url: row.messageUrl ?? null,
      }));
    return { id: "telegram", looked: true, scanned: alerts.length, signals: cap(signals) };
  } catch {
    return null;
  }
}

async function loadGdelt(): Promise<CrossAxisInput> {
  try {
    const rows = await withTimeout<Array<{ id: string; name: string | null; url: string | null; mentionCount: number | null; queryTag: string | null }> | null>(
      getDb().then((db) =>
        db
          .select({
            id: gdeltPoints.id,
            name: gdeltPoints.name,
            url: gdeltPoints.url,
            mentionCount: gdeltPoints.mentionCount,
            queryTag: gdeltPoints.queryTag,
          })
          .from(gdeltPoints)
          .orderBy(desc(gdeltPoints.ingestedAt))
          .limit(GDELT_LIMIT),
      ),
      DB_TIMEOUT_MS,
      null,
    );
    if (!rows) return { id: "gdelt", looked: false, scanned: 0, signals: [], error: "db-timeout" };
    const signals: CrossSignalSeed[] = rows.map((row) => ({
      id: row.id,
      title: [row.name, row.queryTag].filter(Boolean).join(" · ") || row.id,
      // GDELT 점은 문장이 아니라 지명과 검색 태그뿐이다. 그 둘로만 맞댄다
      text: [row.name ?? "", row.queryTag ?? ""].join(" "),
      source: `GDELT ${row.queryTag ?? ""}`.trim(),
      // 점에는 사건 시각이 없다. 전체 건수에는 넣고 24·72시간 집중도에는 넣지 않는다
      at: null,
      url: row.url,
    }));
    return { id: "gdelt", looked: true, scanned: rows.length, signals: cap(signals) };
  } catch (error) {
    return { id: "gdelt", looked: false, scanned: 0, signals: [], error: briefError(error) };
  }
}

async function loadOfficialDocs(input: DocBriefInput): Promise<CrossAxisInput> {
  try {
    const since = new Date(Date.now() - DOC_AXIS_DAYS * 86_400_000).toISOString().slice(0, 10);
    const rows = await withTimeout<
      Array<{
        id: string;
        title: string;
        titleKo: string;
        titleEn: string;
        summary: string;
        summaryKo: string;
        summaryEn: string;
        tags: string;
        publishedAt: string | null;
        url: string;
        agency: string;
        issuerId: string;
        kind: string;
      }> | null
    >(
      getDb().then((db) =>
        db
          .select({
            id: officialDocFeed.id,
            title: officialDocFeed.title,
            titleKo: officialDocFeed.titleKo,
            titleEn: officialDocFeed.titleEn,
            summary: officialDocFeed.summary,
            summaryKo: officialDocFeed.summaryKo,
            summaryEn: officialDocFeed.summaryEn,
            tags: officialDocFeed.tags,
            publishedAt: officialDocFeed.publishedAt,
            url: officialDocFeed.url,
            agency: officialDocFeed.agency,
            issuerId: officialDocFeed.issuerId,
            kind: officialDocFeed.kind,
          })
          .from(officialDocFeed)
          .where(
            gte(officialDocFeed.publishedAt, since),
          )
          .orderBy(desc(officialDocFeed.publishedAt))
          .limit(DOC_LIMIT),
      ),
      DB_TIMEOUT_MS,
      null,
    );
    if (!rows) return { id: "factsheet", looked: false, scanned: 0, signals: [], error: "db-timeout" };
    /**
     * 발행일이 아직 오지 않은 문서(연방관보 사전 공개분)와, 규칙을 고치기 전에 적재된 관보 잡음 행은
     * 메일의 교차 근거로도 쓰지 않는다. 화면(`/api/official-docs`)과 같은 기준을 쓴다.
     */
    const todayKst = new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10);
    const usable = rows.filter(
      (row) =>
        (!row.publishedAt || row.publishedAt <= todayKst) &&
        isPublishableStoredDoc({ url: row.url, title: row.title, summary: row.summary }),
    );
    // 이 문서 자신은 빼고, 팩트시트·관보처럼 참고 자료가 되는 갈래만 본다
    const kinds = new Set(["factsheet", "gazette", "treaty", "joint-statement"]);
    const signals: CrossSignalSeed[] = [];
    for (const row of usable) {
      if (row.id === input.sourceId) continue;
      if (!kinds.has(row.kind)) continue;
      signals.push({
        id: row.id,
        title: row.titleKo || row.title,
        text: [row.title, row.titleEn, row.summary, row.summaryEn, row.summaryKo, row.tags].filter(Boolean).join(" "),
        source: row.agency || row.issuerId,
        at: row.publishedAt,
        url: row.url,
      });
    }
    return { id: "factsheet", looked: true, scanned: usable.length, signals: cap(signals) };
  } catch (error) {
    return { id: "factsheet", looked: false, scanned: 0, signals: [], error: briefError(error) };
  }
}

type ThinkTankCache = { at: number; signals: CrossSignalSeed[]; scanned: number; feeds: number };
let thinkTankCache: ThinkTankCache | null = null;

async function fetchFeedText(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: {
      Accept: "application/rss+xml, application/xml, text/xml, */*",
      "User-Agent": "StraitDesk/1.0 (+https://conflict-view.vercel.app; official document brief)",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(FEED_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`http_${res.status}`);
  return await res.text();
}

/** 싱크탱크 피드(연구기관 RSS + 분석 피드)를 30분 캐시로 모은다 */
async function loadThinkTank(): Promise<CrossAxisInput> {
  if (thinkTankCache && Date.now() - thinkTankCache.at < THINK_TANK_CACHE_MS) {
    return { id: "thinktank", looked: true, scanned: thinkTankCache.scanned, signals: thinkTankCache.signals };
  }
  const rssFeeds = DEEP_REPORT_FEEDS.filter((feed) => !feed.html);
  const analysis = analysisFeeds as AnalysisSource[];
  const jobs: Array<Promise<CrossSignalSeed[]>> = [
    ...rssFeeds.map((feed) =>
      fetchFeedText(feed.url).then((xml) =>
        parseFeed(xml, feed).map((item) => ({
          id: item.id,
          title: item.title,
          text: [item.title, item.excerpt].filter(Boolean).join(" "),
          source: item.source,
          at: item.at,
          url: item.url,
        })),
      ),
    ),
    ...analysis.map((source) =>
      fetchFeedText(source.url).then((xml) =>
        parseAnalysisFeed(xml, source).map((item) => ({
          id: item.url,
          title: item.title,
          text: [item.title, item.tags.join(" "), item.summary].filter(Boolean).join(" "),
          source: `${item.source.org} · ${item.source.name}`,
          at: item.publishedAt,
          url: item.url,
        })),
      ),
    ),
  ];
  const settled = await Promise.allSettled(jobs);
  const ok = settled.filter((row) => row.status === "fulfilled");
  if (ok.length === 0) {
    return { id: "thinktank", looked: false, scanned: 0, signals: [], error: "feeds-unreachable" };
  }
  const seen = new Set<string>();
  const signals: CrossSignalSeed[] = [];
  for (const row of ok) {
    for (const signal of row.value) {
      if (seen.has(signal.id)) continue;
      seen.add(signal.id);
      signals.push(signal);
    }
  }
  signals.sort((a, b) => (b.at ?? "").localeCompare(a.at ?? ""));
  const kept = cap(signals);
  thinkTankCache = { at: Date.now(), signals: kept, scanned: signals.length, feeds: ok.length };
  return { id: "thinktank", looked: true, scanned: signals.length, signals: kept };
}

function firstLine(text: string): string {
  const line = text.split("\n").find((part) => part.trim().length > 0) ?? text;
  return line.trim().slice(0, 140);
}

function briefError(error: unknown): string {
  if (error instanceof Error) return error.message.slice(0, 80);
  return "unknown";
}

/**
 * 문서 하나에 대한 다섯 축 교차 신호 보고서.
 * 어느 축이 죽어도 보고서는 돌아온다. 못 본 축은 보고서에 `looked=false`로 남는다.
 */
export async function collectBriefCrossSignals(input: DocBriefInput, now: number = Date.now()): Promise<CrossSignalReport> {
  const axes = await Promise.all([
    withTimeout(loadRss(), DB_TIMEOUT_MS + 1500, {
      id: "rss" as const,
      looked: false,
      scanned: 0,
      signals: [],
      error: "timeout",
    }),
    withTimeout(loadTelegram(), DB_TIMEOUT_MS + 3000, {
      id: "telegram" as const,
      looked: false,
      scanned: 0,
      signals: [],
      error: "timeout",
    }),
    withTimeout(loadGdelt(), DB_TIMEOUT_MS + 1500, {
      id: "gdelt" as const,
      looked: false,
      scanned: 0,
      signals: [],
      error: "timeout",
    }),
    withTimeout(loadThinkTank(), 5000, {
      id: "thinktank" as const,
      looked: false,
      scanned: 0,
      signals: [],
      error: "timeout",
    }),
    withTimeout(loadOfficialDocs(input), DB_TIMEOUT_MS + 1500, {
      id: "factsheet" as const,
      looked: false,
      scanned: 0,
      signals: [],
      error: "timeout",
    }),
  ]);
  return buildCrossReport(input, axes, now);
}

/** 테스트가 프로세스 캐시를 비울 때 쓴다 */
export function resetBriefCrossCachesForTests(): void {
  thinkTankCache = null;
}
