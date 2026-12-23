import { buildNewsStream } from "@/lib/news/pipeline";
import {
  ensureLocalizedNewsPayload,
  localizeCachedPayload,
  needsLocalization,
  translateNewsStreamPayload,
} from "@/lib/news/translateNews";
import {
  NEWS_D1_STALE_TTL_MS,
  NEWS_D1_TTL_MS,
  readNewsStreamFromD1,
  noteNewsBuild,
  writeNewsStreamToD1,
} from "@/lib/news/d1NewsSnapshots";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { NewsStreamPayload, NewsTheater } from "@/lib/news/types";
import { isEconomyNewsMode, usesDefaultNewsBuild } from "@/lib/news/feedCatalog";
import { mergeDefenseHandoff, mergeEconomyHandoff, sinkLowImpactCorporate } from "@/lib/news/boardHandoff";
import type { ViewPackageId } from "@/lib/viewPackages";
import { keepAliveAfterResponse } from "@/lib/server/afterResponse";
import { recordNewsVerdicts } from "@/lib/verdictAccuracyStore";
import { carryKoreanTranslations } from "@/lib/news/translationCarry";

export const NEWS_MEMORY_TTL_MS = 90_000;

/**
 * 진행 중 빌드를 믿는 최대 시간. 라우트 maxDuration(120초)보다 길게 걸린 빌드는
 * 얼었거나 끊긴 것으로 보고 새로 시작한다. 얼어 있는 약속 하나가 같은 인스턴스의
 * 모든 요청을 「모으는 중」에 묶어 두던 자리(2026-12-12).
 */
export const NEWS_BUILD_STALE_MS = 150_000;

/**
 * D1 읽기에 주는 시간. 이 안에 못 받으면 기다리지 않고 다음 길로 넘어간다.
 *
 * 예전 값 700ms는 첫 응답 예산(1초) 안에 들어가도록 잡은 것이었다. 운영에서는 사본 한 줄(번역 포함
 * 수백 KB)을 읽는 데 그보다 오래 걸려, 메모리 사본(90초)이 없는 요청은 D1에 사본이 있어도 거의 다
 * 「모으는 중」으로 빈 화면을 받았다(2026-12-23: 배포 직후 12분, 그 뒤에도 몇 분마다 빈 응답).
 * 빈 화면보다 몇 초 늦은 사본이 낫다. 이 시간은 첫 응답 예산과 따로 센다.
 */
export const NEWS_CACHED_READ_BUDGET_MS = 4_000;

/**
 * 새로 긁을 때 응답에 쓸 수 있는 시간. 넘으면 「모으는 중」으로 먼저 내려보내고
 * 빌드는 뒤에서 계속 돈다 — 20~60초짜리 RSS·번역을 첫 화면이 기다리지 않는다.
 */
export const NEWS_FIRST_RESPONSE_BUDGET_MS = 1_000;

export const VALID_NEWS_PACKAGES = new Set<ViewPackageId>([
  "breaking",
  "maritime",
  "conflict-watch",
  "geo-trader",
  "frontline-live",
  "custom",
]);

type MemoryEntry = { at: number; payload: NewsStreamPayload; stale: boolean };

const memoryCache = new Map<string, MemoryEntry>();

/** 같은 cacheKey로 이미 도는 빌드. 새 요청이 들어와도 이 약속을 함께 기다린다. */
const inFlightBuilds = new Map<string, { task: Promise<NewsStreamPayload>; startedAt: number }>();

/** 캐시 사본의 번역을 뒤에서 채우는 작업 — 같은 키로 하나만 돈다. */
const localizationRepairs = new Map<string, Promise<void>>();

export function parsePackagesParam(raw: string | null): ViewPackageId[] | undefined {
  if (!raw) return undefined;
  const parsed = raw
    .split(",")
    .map((part) => part.trim())
    .filter((part): part is ViewPackageId => VALID_NEWS_PACKAGES.has(part as ViewPackageId));
  return parsed.length > 0 ? parsed : undefined;
}

export function parseLangParam(raw: string | null): LabelLanguage {
  return raw === "en" ? "en" : "ko";
}

/** 기본 판과 같은 빌드를 내는 묶음(분쟁 감시·전선 등)은 패키지 없음으로 접는다 — 한 사본을 함께 쓴다 */
export function canonicalNewsPackages(packages?: ViewPackageId[]): ViewPackageId[] | undefined {
  return usesDefaultNewsBuild(packages) ? undefined : packages;
}

export function newsCacheKey(packages?: ViewPackageId[], lang: LabelLanguage = "ko"): string {
  const canonical = canonicalNewsPackages(packages);
  const pkg = canonical?.length ? canonical.join(",") : "default";
  return `${pkg}:${lang}`;
}

export function emptyNewsPayload(message: string): NewsStreamPayload {
  return {
    fetchedAt: new Date().toISOString(),
    hero: null,
    flashHeroes: [],
    verified: [],
    stateMedia: [],
    stats: {
      total: 0,
      tier1: 0,
      tier2: 0,
      tier3: 0,
      economy: 0,
      theaters: {} as Record<NewsTheater, number>,
    },
    error: message,
  };
}

/**
 * 첫 응답 예산을 다 쓰고도 새 사본이 안 나왔을 때 내려보내는 빈 페이로드.
 * `pending`이 붙으므로 화면은 「소식 없음」이 아니라 뼈대를 세운다.
 * 빌드는 백그라운드에 남아 있으니 다음 요청은 그 결과를 받는다.
 */
export function warmingNewsPayload(): NewsStreamPayload {
  const payload = emptyNewsPayload("속보를 모으는 중입니다");
  delete payload.error;
  return { ...payload, pending: true };
}

/**
 * ms 안에 끝나지 않으면 null. 약속 자체는 취소하지 않는다 —
 * 새 빌드는 그대로 이어져 다음 요청이 결과를 받는다.
 */
async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  if (!(ms > 0)) return null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function readMemoryEntry(cacheKey: string): MemoryEntry | null {
  const hit = memoryCache.get(cacheKey);
  if (!hit) return null;
  if (Date.now() - hit.at >= NEWS_MEMORY_TTL_MS) return null;
  return hit;
}

/**
 * 90초가 지난 메모리 사본. D1도 못 읽었을 때 빈 화면 대신 내려보낸다(뒤에서 새로 긁는다).
 * D1 지난 사본과 같은 한도(2시간)까지만 쓴다.
 */
function readExpiredMemoryEntry(cacheKey: string): MemoryEntry | null {
  const hit = memoryCache.get(cacheKey);
  if (!hit) return null;
  if (Date.now() - hit.at >= NEWS_D1_STALE_TTL_MS) return null;
  return hit;
}

export function readNewsMemoryCache(cacheKey: string): NewsStreamPayload | null {
  return readMemoryEntry(cacheKey)?.payload ?? null;
}

/** stale은 「지난 사본을 먼저 보여 주고 새로 긁는 중」이라는 표시다. */
export function writeNewsMemoryCache(
  cacheKey: string,
  payload: NewsStreamPayload,
  stale = false,
) {
  memoryCache.set(cacheKey, { at: Date.now(), payload, stale });
}

/** 테스트용 — 모듈에 쌓인 캐시와 진행 중 빌드 표시를 비운다. */
export function resetNewsStreamCacheForTest() {
  memoryCache.clear();
  inFlightBuilds.clear();
  localizationRepairs.clear();
}

export function isNewsStreamBuildInFlight(cacheKey: string): boolean {
  return inFlightBuilds.has(cacheKey);
}

/** 테스트용 — 메모리 사본의 저장 시각을 과거로 돌린다. */
export function ageNewsMemoryCacheForTest(cacheKey: string, ageMs: number) {
  const entry = memoryCache.get(cacheKey);
  if (entry) entry.at = Date.now() - ageMs;
}

/** 테스트용 — 진행 중 빌드의 시작 시각을 과거로 돌려 얼어붙은 빌드를 흉내 낸다. */
export function ageNewsStreamBuildForTest(cacheKey: string, ageMs: number) {
  const entry = inFlightBuilds.get(cacheKey);
  if (entry) entry.startedAt = Date.now() - ageMs;
}

/** D1 쓰기는 응답 뒤에도 끝까지 가게 붙잡아 둔다. */
function persistToD1(options: Parameters<typeof writeNewsStreamToD1>[0]) {
  void keepAliveAfterResponse(writeNewsStreamToD1(options));
}

export function isLocalizationRepairInFlight(cacheKey: string): boolean {
  return localizationRepairs.has(cacheKey);
}

/**
 * RSS 빌드 → 번역 → 메모리 + D1 write-through.
 * 같은 cacheKey로 이미 돌고 있으면 그 빌드를 함께 기다린다 — 사용자가 몰려도
 * RSS를 두 번 긁지 않는다.
 */
export function buildAndCacheNewsStream(options: {
  packages?: ViewPackageId[];
  lang: LabelLanguage;
}): Promise<NewsStreamPayload> {
  options = { ...options, packages: canonicalNewsPackages(options.packages) };
  const key = newsCacheKey(options.packages, options.lang);
  const running = inFlightBuilds.get(key);
  if (running && Date.now() - running.startedAt < NEWS_BUILD_STALE_MS) return running.task;

  noteNewsBuild(key, "start");
  const task: Promise<NewsStreamPayload> = buildAndCacheOnce(key, options)
    .then(
      (payload) => {
        noteNewsBuild(key, "ok");
        return payload;
      },
      (error: unknown) => {
        noteNewsBuild(key, "error", error);
        throw error;
      },
    )
    .finally(() => {
      if (inFlightBuilds.get(key)?.task === task) inFlightBuilds.delete(key);
    });
  inFlightBuilds.set(key, { task, startedAt: Date.now() });
  // 첫 응답이 「모으는 중」으로 먼저 나가도 RSS·번역·D1 저장은 끝까지 간다
  return keepAliveAfterResponse(task);
}

/** 같은 키의 지난 사본 — 메모리, 없으면 D1 */
async function previousSnapshot(key: string): Promise<NewsStreamPayload | null> {
  const fromMemory = readNewsMemoryCache(key);
  if (fromMemory) return fromMemory;
  try {
    return (await readNewsStreamFromD1(key))?.payload ?? null;
  } catch {
    return null;
  }
}

/** 다른 판 사본에 실린 넘김 목록 — 메모리, 없으면 D1 */
async function boardHandoff(key: string): Promise<NewsStreamPayload["handoff"]> {
  return (await previousSnapshot(key))?.handoff;
}

async function buildAndCacheOnce(
  key: string,
  options: { packages?: ViewPackageId[]; lang: LabelLanguage },
): Promise<NewsStreamPayload> {
  const built = await buildNewsStream({ packages: options.packages });
  // 트레이더 판은 같은 언어 기본 판이 넘긴 경제 기사를 받아 섞는다(`boardHandoff.ts`) — 메모리, 없으면 D1 사본
  const base = isEconomyNewsMode(options.packages ?? [])
    ? sinkLowImpactCorporate(mergeEconomyHandoff(built, (await boardHandoff(newsCacheKey(undefined, options.lang)))?.economy))
    : usesDefaultNewsBuild(options.packages)
      ? mergeDefenseHandoff(built, (await boardHandoff(newsCacheKey(["geo-trader"], options.lang)))?.defense)
      : built;
  // 사건 배지 판정 스냅샷 기록·사후 채점 — 응답을 막지 않는 best-effort.
  // 저장소가 실패를 삼키고, D1이 없으면 조용히 ok:false로 돌아간다. 번역 전 원문 제목이라야
  // 배지 계산(pipeline.ts)과 같은 newsClusterKey가 나온다.
  void keepAliveAfterResponse(recordNewsVerdicts(base));
  // 한국어 판은 앞 사본(같은 키와 다른 판)의 번역을 먼저 이어 쓴다 — 하루 상한·무료 공급자 실패로 번역이 사라지지 않게
  const carried =
    options.lang === "ko"
      ? carryKoreanTranslations(base, [
          await previousSnapshot(key),
          await previousSnapshot(
            isEconomyNewsMode(options.packages ?? []) ? newsCacheKey(undefined, "ko") : newsCacheKey(["geo-trader"], "ko"),
          ),
        ])
      : base;
  const payload = await translateNewsStreamPayload(carried, options.lang);
  writeNewsMemoryCache(key, payload);
  // D1 쓰기를 빌드 안에서 기다린다. 예전엔 빌드가 끝난 뒤 따로 「응답 뒤 작업」으로 걸었는데, 빌드가
  // 20~40초 걸리면 그 작업이 응답 뒤 시간 한도(약 30초)에 잘려 D1 사본이 2026-12-22 19:25Z 뒤로
  // 한 번도 안 바뀌었다(2026-12-23 진단: 빌드 시작만 있고 쓰기 기록이 없음). 한 약속 안에서 이어 가면
  // 크론 데우기(`/api/news-stream/warm`)가 쓰기까지 기다리고, 사용자 요청의 뒤 빌드도 잘리기 전에 쓴다.
  await writeNewsStreamToD1({
    cacheKey: key,
    packages: options.packages?.join(",") ?? null,
    lang: options.lang,
    payload,
  });
  return payload;
}

/**
 * 지난 사본을 내려보낸 뒤 뒤에서 캐시를 새로 긁는다.
 * 응답을 붙잡지 않고, 같은 키의 빌드는 in-flight 잠금으로 하나만 돈다.
 */
export function revalidateNewsStream(options: {
  packages?: ViewPackageId[];
  lang: LabelLanguage;
}) {
  void buildAndCacheNewsStream(options).catch(() => {
    // 백그라운드 갱신 실패는 응답에 영향을 주지 않는다. 다음 요청이 다시 시도한다.
  });
}

/**
 * 캐시 사본의 제목이 아직 요청 언어가 아니면 뒤에서 다시 옮긴다.
 * 응답은 지금 사본으로 나가고, 번역이 끝나면 메모리·D1을 갈아 끼운다.
 * (예전에는 이 번역을 응답 앞에서 기다려 lang=ko 요청이 10초 가까이 묶였다)
 */
function repairLocalizationInBackground(options: {
  key: string;
  packages?: ViewPackageId[];
  lang: LabelLanguage;
  /** 캐시에 있던 그대로의 사본 — 화면에 내보낸 정리본이 아니라 */
  payload: NewsStreamPayload;
}) {
  const { key, packages, lang, payload } = options;
  if (!needsLocalization(payload, lang)) return;
  if (localizationRepairs.has(key)) return;
  const task = ensureLocalizedNewsPayload(payload, lang)
    .then((localized) => {
      if (localized === payload) return;
      writeNewsMemoryCache(key, localized);
      persistToD1({
        cacheKey: key,
        packages: packages?.join(",") ?? null,
        lang,
        payload: localized,
      });
    })
    .catch(() => {
      // 다음 요청이 다시 시도한다
    })
    .finally(() => {
      if (localizationRepairs.get(key) === task) localizationRepairs.delete(key);
    });
  localizationRepairs.set(key, task);
  void keepAliveAfterResponse(task);
}

export type ResolveNewsStreamResult = {
  payload: NewsStreamPayload;
  source: "memory" | "d1" | "live" | "warming";
  ageMs?: number;
  /** 지난 사본을 먼저 내려보내고 뒤에서 새로 긁는 중 */
  stale?: boolean;
  /** D1을 읽었으면 그 결과와 걸린 시간 — 운영에서 빈 응답의 원인을 가르는 진단값 */
  d1?: { outcome: "hit" | "miss" | "timeout"; ms: number };
};

/**
 * 메모리 → D1 → live 순으로 뉴스 페이로드 확보.
 *
 * 첫 화면이 RSS를 기다려 10초씩 비어 있던 자리(2026-12-12). 캐시가 있으면 번역도
 * 기다리지 않고 바로 내려보내고, 캐시가 모자라면 첫 응답 예산(기본 1초)만 쓰고
 * 「모으는 중」(pending)으로 돌려준다. 새 빌드는 뒤에서 계속 돌아 다음 요청이 받는다.
 * 서버 번역은 캐시 사본에 빠진 제목을 뒤에서 채우는 방식으로만 돈다.
 */
export async function resolveNewsStream(options: {
  packages?: ViewPackageId[];
  lang: LabelLanguage;
  preferLive?: boolean;
  /** 첫 응답에 쓸 수 있는 시간(ms). 0 이하면 예산 없이 끝까지 기다린다. */
  budgetMs?: number;
  /** D1 읽기에 쓸 수 있는 시간(ms). 첫 응답 예산과 따로 센다. */
  d1BudgetMs?: number;
}): Promise<ResolveNewsStreamResult> {
  options = { ...options, packages: canonicalNewsPackages(options.packages) };
  const startedAt = Date.now();
  const budgetMs = options.preferLive
    ? 0
    : (options.budgetMs ?? NEWS_FIRST_RESPONSE_BUDGET_MS);
  const remaining = () => (budgetMs > 0 ? budgetMs - (Date.now() - startedAt) : Infinity);
  const key = newsCacheKey(options.packages, options.lang);

  if (!options.preferLive) {
    const mem = readMemoryEntry(key);
    if (mem) {
      const payload = localizeCachedPayload(mem.payload, options.lang);
      if (payload !== mem.payload) {
        writeNewsMemoryCache(key, payload, mem.stale);
        persistToD1({
          cacheKey: key,
          packages: options.packages?.join(",") ?? null,
          lang: options.lang,
          payload,
        });
      }
      repairLocalizationInBackground({
        key,
        packages: options.packages,
        lang: options.lang,
        // 정리본이 아니라 원래 사본을 넘긴다 — 영문 화면에서 빠진 기사도 뒤에서 번역해 되살린다
        payload: mem.payload,
      });
      if (mem.stale) revalidateNewsStream({ packages: options.packages, lang: options.lang });
      return { payload, source: "memory", stale: mem.stale };
    }

    const d1StartedAt = Date.now();
    const d1Read = readNewsStreamFromD1(key, NEWS_D1_TTL_MS);
    let d1Settled = false;
    void d1Read.then(
      () => (d1Settled = true),
      () => (d1Settled = true),
    );
    const fromD1 = await withTimeout(d1Read, options.d1BudgetMs ?? NEWS_CACHED_READ_BUDGET_MS);
    const d1 = {
      outcome: fromD1?.payload ? ("hit" as const) : d1Settled ? ("miss" as const) : ("timeout" as const),
      ms: Date.now() - d1StartedAt,
    };
    if (!fromD1) {
      // 예산 안에 못 받은 D1 사본도 버리지 않는다. 늦게 와도 메모리에 올려 두면
      // 몇 초 뒤 화면이 다시 물을 때 바로 받는다(차가운 인스턴스의 첫 D1 HTTP 왕복)
      void keepAliveAfterResponse(
        d1Read.then((late) => {
          if (!late?.payload || readMemoryEntry(key)) return;
          writeNewsMemoryCache(key, localizeCachedPayload(late.payload, options.lang), late.stale);
        }),
      );
    }
    if (fromD1?.payload) {
      const payload = localizeCachedPayload(fromD1.payload, options.lang);
      writeNewsMemoryCache(key, payload, fromD1.stale);
      if (payload !== fromD1.payload) {
        persistToD1({
          cacheKey: key,
          packages: options.packages?.join(",") ?? null,
          lang: options.lang,
          payload,
        });
      }
      repairLocalizationInBackground({
        key,
        packages: options.packages,
        lang: options.lang,
        payload: fromD1.payload,
      });
      if (fromD1.stale) revalidateNewsStream({ packages: options.packages, lang: options.lang });
      return { payload, source: "d1", ageMs: fromD1.ageMs, stale: fromD1.stale, d1 };
    }

    // D1도 못 읽었으면 90초 지난 메모리 사본이라도 내려보내고 뒤에서 새로 긁는다
    const expired = readExpiredMemoryEntry(key);
    if (expired) {
      revalidateNewsStream({ packages: options.packages, lang: options.lang });
      return {
        payload: localizeCachedPayload(expired.payload, options.lang),
        source: "memory",
        ageMs: Date.now() - expired.at,
        stale: true,
        d1,
      };
    }

    const build = buildAndCacheNewsStream({ packages: options.packages, lang: options.lang });
    const built = await withTimeout(build, remaining());
    if (!built) return { payload: warmingNewsPayload(), source: "warming", d1 };
    return { payload: built, source: "live", d1 };
  }

  /** 캐시가 없거나 비었나 — 새로 긁되 첫 응답 예산을 넘기지 않는다 */
  const build = buildAndCacheNewsStream({
    packages: options.packages,
    lang: options.lang,
  });
  if (budgetMs <= 0) {
    return { payload: await build, source: "live" };
  }
  const built = await withTimeout(build, remaining());
  if (!built) return { payload: warmingNewsPayload(), source: "warming" };
  return { payload: built, source: "live" };
}
