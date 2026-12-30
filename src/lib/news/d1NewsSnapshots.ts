import { and, desc, eq, lt, sql } from "drizzle-orm";
import { dbBackend, getDb } from "@/db";
import { newsStreamItems, newsStreamSnapshots } from "@/db/schema";
import { dropRepeatedImages } from "@/lib/news/imageRepeat";
import { isPlausibleArticleImageUrl } from "@/lib/news/imageUrl";
import type { NewsStreamItem, NewsStreamPayload } from "@/lib/news/types";

/** D1 스냅샷을 신선하다고 볼 최대 나이 (기본 10분 — Cron 주기와 맞춤) */
export const NEWS_D1_TTL_MS = 10 * 60_000;

/**
 * 신선하지 않아도 이 나이까지는 그냥 내려보낸다.
 * 새 RSS를 긁어 번역하는 데 20~60초가 걸리므로, 기다리게 하는 대신 지난 스냅샷을
 * 먼저 주고 뒤에서 새로 긁는다(stale-while-revalidate).
 */
// 38차 점검: 미리 데우기가 12/29 16:18 UTC에 멈추자 2시간 뒤(18:18)부터 첫 화면이 비었다가 18:32 첫 방문자가
// 빌드를 일으킨 뒤에야 찼다. 빈 화면보다 몇 시간 된 사본(stale 표시)을 먼저 주고 뒤에서 새로 긁는다.
export const NEWS_D1_STALE_TTL_MS = 12 * 60 * 60_000;

export type D1NewsSnapshot = {
  payload: NewsStreamPayload;
  cacheKey: string;
  source: "d1";
  ageMs: number;
  /** TTL은 지났지만 아직 보여 줄 만한 스냅샷 (뒤에서 갱신 중) */
  stale: boolean;
};

/**
 * 마지막 D1 읽기·쓰기 결과 — 운영에서 「모으는 중」이 왜 나가는지 가르는 진단값(2026-12-23).
 * 읽기·쓰기 모두 오류를 삼키고 null·false만 돌려줘서, 사본이 없는지·오래됐는지·쓰기가 실패하는지 알 길이 없었다.
 * 인스턴스(아이솔레이트)마다 따로 남는다. 오류 문구는 앞 160자만 둔다.
 */
export type NewsD1Diagnostics = {
  lastRead?: { cacheKey: string; at: string; result: string };
  lastWrite?: { cacheKey: string; at: string; result: string; bytes: number; payloadFetchedAt?: string };
  /** 키마다 마지막 쓰기 — 다른 키의 쓰기가 lastWrite를 덮어 default:ko 결과를 못 봤다 */
  writes?: Record<string, { at: string; result: string; bytes: number; payloadFetchedAt?: string }>;
  /** 키마다 마지막 빌드 시작·끝 — 시작만 있고 끝이 없으면 응답 뒤 작업 시간 안에 못 끝난 것이다 */
  builds?: Record<string, { startedAt: string; finishedAt?: string; result?: string }>;
  /** 이 인스턴스가 붙은 D1 경로(`binding`·`http`) */
  backend?: string | null;
};

const diagnostics: NewsD1Diagnostics = {};

export function newsD1Diagnostics(): NewsD1Diagnostics {
  return {
    ...diagnostics,
    backend: dbBackend(),
    writes: diagnostics.writes ? { ...diagnostics.writes } : undefined,
    builds: diagnostics.builds ? { ...diagnostics.builds } : undefined,
  };
}

/** 빌드 시작·끝을 남긴다(`newsStreamService.ts`) */
export function noteNewsBuild(cacheKey: string, phase: "start" | "ok" | "error", detail?: unknown): void {
  const builds = (diagnostics.builds ??= {});
  const at = new Date().toISOString();
  if (phase === "start") {
    builds[cacheKey] = { startedAt: at };
    return;
  }
  const prev = builds[cacheKey] ?? { startedAt: at };
  builds[cacheKey] = { ...prev, finishedAt: at, result: phase === "ok" ? "ok" : `error:${errorText(detail)}` };
}

/**
 * Drizzle은 「Failed query: insert into …」로 감싸고 D1의 실제 오류(D1_ERROR …)는 cause에 둔다.
 * 앞 160자가 SQL로 다 차서 원인을 못 봤다(2026-12-23). cause가 있으면 cause를 앞에 둔다.
 */
function errorText(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  const cause = error instanceof Error && error.cause != null ? (error.cause instanceof Error ? error.cause.message : String(error.cause)) : "";
  const raw = cause ? `${cause} | ${message}` : message;
  return raw.replace(/\s+/g, " ").slice(0, 160);
}

/**
 * D1은 한 문장에 묶는 값을 100개까지만 받는다. news_stream_items는 17칸이라 40줄(680개)씩 넣던
 * 쓰기가 한 번도 성공하지 못했다(2026-12-23 진단). 칸 수로 한 번에 넣을 줄 수를 정한다.
 */
export const D1_MAX_BOUND_PARAMS = 100;
export function d1RowsPerInsert(columns: number): number {
  return Math.max(1, Math.floor(D1_MAX_BOUND_PARAMS / Math.max(1, columns)));
}

function isFresh(fetchedAt: string, maxAgeMs: number): boolean {
  const ts = Date.parse(fetchedAt);
  if (!Number.isFinite(ts)) return false;
  return Date.now() - ts <= maxAgeMs;
}

function parsePayload(raw: string): NewsStreamPayload | null {
  try {
    const parsed = JSON.parse(raw) as NewsStreamPayload;
    if (!parsed || typeof parsed !== "object") return null;
    if (!Array.isArray(parsed.verified) || !Array.isArray(parsed.stateMedia)) return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Cron/API가 쌓아 둔 뉴스 스냅샷을 D1에서 읽는다.
 * maxAgeMs가 지났어도 staleMaxAgeMs 안쪽이면 stale로 표시해 돌려준다.
 */
/**
 * 지금 D1에 든 판마다의 `fetched_at` — 기사 내용 없이 시각만. 저장 ok인데 다른 인스턴스가 옛 사본을 읽을 때
 * (2026-12-23 12차 점검) 이 인스턴스가 붙은 데이터베이스에 실제로 무엇이 있는지 본다. `?diag=1`에서만 쓴다.
 */
export async function probeNewsSnapshots(): Promise<{ backend: string | null; keys?: Record<string, string>; error?: string }> {
  try {
    const db = await getDb();
    const rows = await db
      .select({ cacheKey: newsStreamSnapshots.cacheKey, fetchedAt: newsStreamSnapshots.fetchedAt })
      .from(newsStreamSnapshots)
      .limit(200);
    const keys: Record<string, string> = {};
    for (const row of rows) keys[row.cacheKey] = row.fetchedAt;
    return { backend: dbBackend(), keys };
  } catch (error) {
    return { backend: dbBackend(), error: errorText(error) };
  }
}

export async function readNewsStreamFromD1(
  cacheKey: string,
  maxAgeMs = NEWS_D1_TTL_MS,
  staleMaxAgeMs = NEWS_D1_STALE_TTL_MS,
): Promise<D1NewsSnapshot | null> {
  const note = (result: string) => {
    diagnostics.lastRead = { cacheKey, at: new Date().toISOString(), result };
  };
  try {
    const db = await getDb();
    const rows = await db
      .select()
      .from(newsStreamSnapshots)
      .where(eq(newsStreamSnapshots.cacheKey, cacheKey))
      .limit(1);
    const row = rows[0];
    if (!row?.payloadJson) {
      note("no_row");
      return null;
    }
    if (!isFresh(row.fetchedAt, staleMaxAgeMs)) {
      note(`too_old:${row.fetchedAt}`);
      return null;
    }
    const payload = parsePayload(row.payloadJson);
    if (!payload) {
      note("parse_failed");
      return null;
    }
    note(`hit:${row.fetchedAt}`);
    return {
      source: "d1",
      cacheKey,
      payload,
      ageMs: Math.max(0, Date.now() - Date.parse(row.fetchedAt)),
      stale: !isFresh(row.fetchedAt, maxAgeMs),
    };
  } catch (error) {
    note(`error:${errorText(error)}`);
    return null;
  }
}

type ItemRole = "verified" | "stateMedia" | "hero";

function flattenItems(
  cacheKey: string,
  payload: NewsStreamPayload,
  ingestedAt: string,
): Array<typeof newsStreamItems.$inferInsert> {
  const rows: Array<typeof newsStreamItems.$inferInsert> = [];

  const push = (item: NewsStreamItem, role: ItemRole) => {
    rows.push({
      id: `${cacheKey}:${item.id}:${role}`,
      cacheKey,
      itemId: item.id,
      trustTier: item.trustTier,
      theater: item.theater,
      title: item.title,
      link: item.link,
      source: item.source,
      publisher: item.publisher ?? null,
      pubDate: item.pubDate,
      feedTopic: item.feedTopic ?? null,
      econGenre: item.econGenre ?? null,
      category: item.category ?? null,
      imageUrl: item.imageUrl ?? null,
      summary: item.summary ?? null,
      role,
      ingestedAt,
    });
  };

  if (payload.hero) push(payload.hero, "hero");
  for (const item of payload.verified) push(item, "verified");
  for (const item of payload.stateMedia) push(item, "stateMedia");
  // 같은 기사가 목록에 두 번 있으면 기본 키가 겹쳐 쓰기 전체가 UNIQUE 제약에 걸렸다(2026-12-23 진단)
  const seen = new Set<string>();
  return rows.filter((row) => {
    if (seen.has(row.id)) return false;
    seen.add(row.id);
    return true;
  });
}

/** 스냅샷 upsert 조건 — 들어오는 사본이 같거나 더 늦게 긁은 것일 때만 갈아 끼운다 */
export const SNAPSHOT_NEWER_ONLY = sql`excluded.fetched_at >= ${newsStreamSnapshots.fetchedAt}`;

/** RSS 빌드 결과를 D1에 write-through (스냅샷 + 티어 아이템). */
export async function writeNewsStreamToD1(options: {
  cacheKey: string;
  packages?: string | null;
  lang: string;
  payload: NewsStreamPayload;
}): Promise<boolean> {
  const json = JSON.stringify(options.payload);
  const bytes = new TextEncoder().encode(json).length;
  // 쓴 사본이 언제 긁은 것인지도 남긴다 — 쓰기 ok인데 읽으면 옛 사본인 경우(2026-12-23 10차 점검),
  // 뒤 번역 보정이 옛 사본을 다시 쓴 것인지 가르려면 쓴 판의 fetchedAt이 있어야 한다
  const payloadFetchedAt = options.payload.fetchedAt;
  const note = (result: string) => {
    const at = new Date().toISOString();
    diagnostics.lastWrite = { cacheKey: options.cacheKey, at, result, bytes, payloadFetchedAt };
    (diagnostics.writes ??= {})[options.cacheKey] = { at, result, bytes, payloadFetchedAt };
  };
  let step = "snapshot";
  try {
    const db = await getDb();
    const ingestedAt = new Date().toISOString();
    const { cacheKey, packages, lang, payload } = options;

    await db
      .insert(newsStreamSnapshots)
      .values({
        cacheKey,
        packages: packages ?? null,
        lang,
        payloadJson: json,
        itemCount: payload.stats?.total ?? payload.verified.length + payload.stateMedia.length,
        tier1Count: payload.stats?.tier1 ?? 0,
        tier2Count: payload.stats?.tier2 ?? 0,
        tier3Count: payload.stats?.tier3 ?? 0,
        fetchedAt: payload.fetchedAt || ingestedAt,
        ingestedAt,
      })
      .onConflictDoUpdate({
        target: newsStreamSnapshots.cacheKey,
        set: {
          packages: packages ?? null,
          lang,
          payloadJson: json,
          itemCount: payload.stats?.total ?? payload.verified.length + payload.stateMedia.length,
          tier1Count: payload.stats?.tier1 ?? 0,
          tier2Count: payload.stats?.tier2 ?? 0,
          tier3Count: payload.stats?.tier3 ?? 0,
          fetchedAt: payload.fetchedAt || ingestedAt,
          ingestedAt,
        },
        // 더 늦게 긁은 사본을 앞서 긁은 사본이 덮지 않는다 — 뒤 번역 보정은 옛 사본을 옮겨 다시 쓰는데,
        // 그 사이 새 빌드가 먼저 써 두었으면 새 사본이 옛것으로 돌아갔다(2026-12-23 10차 점검 의심)
        setWhere: SNAPSHOT_NEWER_ONLY,
      });

    // 쓴 직후 같은 키를 다시 읽어 사본이 실제로 바뀌었는지 본다 — 저장 ok인데 다른 인스턴스가 옛 사본을 읽는
    // 경우(2026-12-23 12차 점검)에 쓰기가 막혔는지(더 늦은 사본이 있음)·다른 데이터베이스로 갔는지 가른다
    step = "verify";
    const [stored] = await db
      .select({ fetchedAt: newsStreamSnapshots.fetchedAt })
      .from(newsStreamSnapshots)
      .where(eq(newsStreamSnapshots.cacheKey, cacheKey))
      .limit(1);
    const expected = payload.fetchedAt || ingestedAt;
    const verify = !stored ? "verify:no_row" : stored.fetchedAt === expected ? "" : `verify:stored=${stored.fetchedAt}`;

    step = "items";
    await db.delete(newsStreamItems).where(eq(newsStreamItems.cacheKey, cacheKey));

    const items = flattenItems(cacheKey, payload, ingestedAt);
    const chunk = items.length > 0 ? d1RowsPerInsert(Object.keys(items[0]!).length) : 1;
    for (let i = 0; i < items.length; i += chunk) {
      // 같은 키를 두 인스턴스(크론 데우기·사용자 요청)가 거의 같이 쓰면 지우기와 넣기가 엇갈려
      // UNIQUE 제약에 걸렸다(2026-12-23 04:48Z geo-trader). 같은 빌드의 같은 줄이니 이미 있으면 건너뛴다
      await db.insert(newsStreamItems).values(items.slice(i, i + chunk)).onConflictDoNothing();
    }
    note(verify ? `ok ${verify}` : "ok");
    return true;
  } catch (error) {
    note(`error@${step}:${errorText(error)}`);
    return false;
  }
}

/** 오래된 뉴스 스냅샷·아이템 정리 */
export async function pruneNewsStreamFromD1(retentionHours = 48): Promise<{
  snapshotsDeleted: number;
  itemsDeleted: number;
}> {
  try {
    const db = await getDb();
    const cutoff = new Date(Date.now() - retentionHours * 3600_000).toISOString();
    const snap = await db
      .delete(newsStreamSnapshots)
      .where(lt(newsStreamSnapshots.ingestedAt, cutoff));
    const items = await db
      .delete(newsStreamItems)
      .where(lt(newsStreamItems.ingestedAt, cutoff));
    return {
      snapshotsDeleted: Number((snap as { rowsAffected?: number }).rowsAffected ?? 0),
      itemsDeleted: Number((items as { rowsAffected?: number }).rowsAffected ?? 0),
    };
  } catch {
    return { snapshotsDeleted: 0, itemsDeleted: 0 };
  }
}

/** 티어별 최신 아이템만 빠르게 읽을 때 */
export async function readNewsItemsByTierFromD1(
  trustTier: 1 | 2 | 3,
  limit = 40,
): Promise<NewsStreamItem[]> {
  try {
    const db = await getDb();
    const rows = await db
      .select()
      .from(newsStreamItems)
      .where(and(eq(newsStreamItems.trustTier, trustTier), eq(newsStreamItems.role, "verified")))
      .orderBy(desc(newsStreamItems.ingestedAt))
      .limit(limit);

    // 필터를 고치기 전에 쌓인 행도 지금 기준으로 다시 거른다
    const items = rows.map((row) => ({
      id: row.itemId,
      title: row.title,
      link: row.link,
      source: row.source || "",
      publisher: row.publisher ?? undefined,
      pubDate: row.pubDate || new Date().toISOString(),
      theater: (row.theater || "global") as NewsStreamItem["theater"],
      trustTier: (row.trustTier === 1 || row.trustTier === 2 || row.trustTier === 3
        ? row.trustTier
        : 2) as 1 | 2 | 3,
      feedTopic: (row.feedTopic as NewsStreamItem["feedTopic"]) || undefined,
      econGenre: (row.econGenre as NewsStreamItem["econGenre"]) || undefined,
      category: row.category ?? undefined,
      imageUrl: row.imageUrl && isPlausibleArticleImageUrl(row.imageUrl) ? row.imageUrl : undefined,
      summary: row.summary ?? undefined,
    }));
    return dropRepeatedImages(items);
  } catch {
    return [];
  }
}

/** D1에 뉴스 스냅샷이 하나라도 있는지 */
export async function d1HasNewsSnapshots(): Promise<boolean> {
  try {
    const db = await getDb();
    const row = await db
      .select({ n: sql<number>`count(*)` })
      .from(newsStreamSnapshots)
      .limit(1);
    return Number(row[0]?.n ?? 0) > 0;
  } catch {
    return false;
  }
}
