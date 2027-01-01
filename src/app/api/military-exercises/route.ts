import { desc, eq, gte } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { militaryExercises, officialDocFeed } from "@/db/schema";
import { apiStubResponse } from "@/lib/apiStub";
import { rowToMilitaryExercise, inferActorsFromText, type MilitaryExercise } from "@/lib/militaryExercises";
import { CURATED_EXERCISES } from "@/data/exerciseBriefs";
import {
  EXERCISE_NEWS_QUERIES,
  exerciseCategoryFromActors,
  exerciseFeedUrl,
  isExerciseArticle,
  type ExerciseArticleCandidate,
} from "@/lib/exerciseReports";
import { deriveWatchedExercises } from "@/lib/exerciseWatch";
import { dropEndedExercises } from "@/lib/exerciseEnded";
import { parseRssXml } from "@/lib/news/rssParser";
import { safeArticleUrl } from "@/lib/missileTrack";
import { enrichExercisePhotos } from "@/lib/exercisePhoto";
import { fetchArticleOgImage } from "@/lib/news/enrichArticleImage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** 뉴스 피드 11개를 처음 받을 때 몇 초 걸린다 — 인스턴스당 3분 캐시로 이후 요청은 즉시 끝난다. */
export const maxDuration = 60;

const LIMIT = 120;
/** RSS 11개를 매 요청마다 받지 않도록 같은 인스턴스에서 3분 재사용 (시작값, 예전 10분) */
const CANDIDATE_TTL_MS = 3 * 60_000;
/**
 * 피드 fetch의 Next 데이터 캐시. 예전 300초가 인스턴스 캐시 뒤에 한 겹 더 쌓여
 * 새 기사가 최악 15분 늦게 보였다. 인스턴스 캐시(3분)보다 짧게 둬서 한 겹만 남긴다.
 */
const FEED_REVALIDATE_S = 60;
/** 엣지 캐시: 새 훈련이 이 시간 안에 화면 폴링에 걸리게 짧게 둔다 */
const CDN_CACHE_CONTROL = "public, s-maxage=30, stale-while-revalidate=60";
const CANDIDATE_WINDOW_DAYS = 14;

/** 공식 문서 피드의 훈련 관련 제목 — 발행처가 정부·군이라 검증 없이도 공식 발표로 본다. */
async function collectOfficialDocCandidates(): Promise<ExerciseArticleCandidate[]> {
  try {
    const db = await getDb();
    const since = new Date(Date.now() - CANDIDATE_WINDOW_DAYS * 86_400_000).toISOString();
    const rows = await db
      .select({
        id: officialDocFeed.id,
        issuerId: officialDocFeed.issuerId,
        title: officialDocFeed.title,
        titleKo: officialDocFeed.titleKo,
        summary: officialDocFeed.summary,
        summaryKo: officialDocFeed.summaryKo,
        url: officialDocFeed.url,
        publishedAt: officialDocFeed.publishedAt,
      })
      .from(officialDocFeed)
      .where(gte(officialDocFeed.publishedAt, since))
      .orderBy(desc(officialDocFeed.publishedAt))
      .limit(300);

    const out: ExerciseArticleCandidate[] = [];
    for (const row of rows) {
      const title = (row.titleKo || row.title || "").trim();
      const summary = (row.summaryKo || row.summary || "").trim();
      if (!title || !row.publishedAt) continue;
      const text = `${title} ${summary}`;
      if (!isExerciseArticle(title, summary)) continue;
      const actors = inferActorsFromText(text);
      out.push({
        title,
        link: row.url,
        pubDate: row.publishedAt,
        publisher: `${row.issuerId} 정부 발표`,
        summary: summary.slice(0, 400),
        official: true,
        actors,
        category: exerciseCategoryFromActors(actors),
        queriedCategories: [],
        status: "needs-review",
      });
    }
    return out;
  } catch {
    return [];
  }
}

/**
 * 군사 훈련 경보 스냅샷 = D1 실황(NAVAREA 파생) + 수동 검증한 사건(exerciseBriefs.ts)
 * + 뉴스·공식 발표에서 검증된 사건(exerciseWatch.ts) 병합.
 * D1 읽기 실패·미마이그레이션 시에도 검증된 사건은 항상 내려간다.
 */
async function loadD1Exercises(activeOnly: boolean): Promise<MilitaryExercise[]> {
  try {
    const db = await getDb();
    const rows = activeOnly
      ? await db
          .select()
          .from(militaryExercises)
          .where(eq(militaryExercises.active, 1))
          .orderBy(desc(militaryExercises.announcedAt))
          .limit(LIMIT)
      : await db
          .select()
          .from(militaryExercises)
          .orderBy(desc(militaryExercises.announcedAt))
          .limit(LIMIT);
    return rows.map(rowToMilitaryExercise);
  } catch {
    return [];
  }
}

async function collectExerciseCandidates(): Promise<{
  candidates: ExerciseArticleCandidate[];
  failedFeeds: number;
}> {
  const results = await Promise.allSettled(
    EXERCISE_NEWS_QUERIES.map(async (entry) => {
      const response = await fetch(exerciseFeedUrl(entry), {
        signal: AbortSignal.timeout(8000),
        next: { revalidate: FEED_REVALIDATE_S },
      });
      if (!response.ok) throw new Error("feed unavailable");
      const xml = await response.text();
      if (!/<rss\b|<feed\b/i.test(xml)) throw new Error("invalid feed");
      return { category: entry.category, items: parseRssXml(xml) };
    }),
  );

  const byUrl = new Map<string, ExerciseArticleCandidate>();
  const now = Date.now();
  const failedFeeds = results.filter((r) => r.status === "rejected").length;

  for (const result of results) {
    if (result.status !== "fulfilled") continue;
    const { category, items } = result.value;
    for (const item of items) {
      const link = safeArticleUrl(item.link);
      const text = `${item.title} ${item.summary ?? ""}`;
      const date = Date.parse(item.pubDate);
      if (!link || !isExerciseArticle(item.title, item.summary ?? "") || !Number.isFinite(date)) continue;
      if (date > now + 3600_000 || date < now - CANDIDATE_WINDOW_DAYS * 86_400_000) continue;
      const existing = byUrl.get(link);
      if (existing) {
        if (category && !existing.queriedCategories.includes(category)) {
          existing.queriedCategories.push(category);
        }
        continue;
      }
      const actors = inferActorsFromText(text);
      byUrl.set(link, {
        title: item.title,
        link,
        pubDate: item.pubDate,
        publisher: item.publisher,
        summary: item.summary ?? undefined,
        actors,
        category: exerciseCategoryFromActors(actors),
        queriedCategories: category ? [category] : [],
        status: "needs-review",
      });
    }
  }

  const candidates = [...byUrl.values()]
    .sort((a, b) => Date.parse(b.pubDate) - Date.parse(a.pubDate))
    .slice(0, 40);
  return { candidates, failedFeeds };
}

type CandidateCache = {
  at: number;
  candidates: ExerciseArticleCandidate[];
  failedFeeds: number;
};

let candidateCache: CandidateCache | null = null;

async function collectExerciseFeed(): Promise<CandidateCache> {
  if (candidateCache && Date.now() - candidateCache.at < CANDIDATE_TTL_MS) {
    return candidateCache;
  }
  const [news, officialDocs] = await Promise.all([
    collectExerciseCandidates(),
    collectOfficialDocCandidates(),
  ]);
  candidateCache = {
    at: Date.now(),
    candidates: [...news.candidates, ...officialDocs],
    failedFeeds: news.failedFeeds,
  };
  return candidateCache;
}

export async function GET(request: Request) {
  const stub = apiStubResponse("military-exercises", request);
  if (stub) return stub;

  const url = new URL(request.url);
  const activeOnly = url.searchParams.get("all") !== "1";
  const includeCandidates = url.searchParams.get("candidates") === "1";

  const [d1Exercises, feed] = await Promise.all([loadD1Exercises(activeOnly), collectExerciseFeed()]);
  const curated = activeOnly ? CURATED_EXERCISES.filter((ex) => ex.active) : CURATED_EXERCISES;
  const derived = deriveWatchedExercises(feed.candidates, { existing: curated });
  // 브리프 창에 쓸 출처 기사 대표 사진 — 앞 8건만, 인스턴스 안에서 6시간 기억(fetchArticleOgImage)
  const watched = await enrichExercisePhotos(derived, (url) => fetchArticleOgImage(url, { timeoutMs: 2_000 }));

  const seen = new Set<string>();
  const merged: MilitaryExercise[] = [];
  for (const ex of [...curated, ...watched, ...d1Exercises]) {
    if (seen.has(ex.id)) continue;
    seen.add(ex.id);
    merged.push(ex);
  }
  // 지구본에 올리는 목록(기본)은 끝나는 날이 지난 훈련을 뺀다. 지난 기록이 필요하면 ?all=1
  const exercises = activeOnly ? dropEndedExercises(merged, Date.now()) : merged;

  const cacheHeaders = {
    "Cache-Control": feed.failedFeeds ? "no-store" : CDN_CACHE_CONTROL,
  };

  if (!includeCandidates) {
    return NextResponse.json(
      {
        exercises,
        watchedCount: watched.length,
        fetchedAt: new Date().toISOString(),
      },
      { headers: cacheHeaders },
    );
  }

  return NextResponse.json(
    {
      exercises,
      watchedCount: watched.length,
      candidates: feed.candidates,
      failedFeeds: feed.failedFeeds,
      fetchedAt: new Date().toISOString(),
    },
    { headers: cacheHeaders },
  );
}
