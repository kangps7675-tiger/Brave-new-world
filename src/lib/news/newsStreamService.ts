import { buildNewsStream } from "@/lib/news/pipeline";
import {
  ensureLocalizedNewsPayload,
  translateNewsStreamPayload,
} from "@/lib/news/translateNews";
import {
  NEWS_D1_TTL_MS,
  readNewsStreamFromD1,
  writeNewsStreamToD1,
} from "@/lib/news/d1NewsSnapshots";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { NewsStreamPayload, NewsTheater } from "@/lib/news/types";
import type { ViewPackageId } from "@/lib/viewPackages";

export const NEWS_MEMORY_TTL_MS = 90_000;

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
const inFlightBuilds = new Map<string, Promise<NewsStreamPayload>>();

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

export function newsCacheKey(packages?: ViewPackageId[], lang: LabelLanguage = "ko"): string {
  const pkg = packages?.length ? packages.join(",") : "default";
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

function readMemoryEntry(cacheKey: string): MemoryEntry | null {
  const hit = memoryCache.get(cacheKey);
  if (!hit) return null;
  if (Date.now() - hit.at >= NEWS_MEMORY_TTL_MS) return null;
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
}

export function isNewsStreamBuildInFlight(cacheKey: string): boolean {
  return inFlightBuilds.has(cacheKey);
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
  const key = newsCacheKey(options.packages, options.lang);
  const running = inFlightBuilds.get(key);
  if (running) return running;

  const task = buildAndCacheOnce(key, options).finally(() => {
    if (inFlightBuilds.get(key) === task) inFlightBuilds.delete(key);
  });
  inFlightBuilds.set(key, task);
  return task;
}

async function buildAndCacheOnce(
  key: string,
  options: { packages?: ViewPackageId[]; lang: LabelLanguage },
): Promise<NewsStreamPayload> {
  const payload = await translateNewsStreamPayload(
    await buildNewsStream({ packages: options.packages }),
    options.lang,
  );
  writeNewsMemoryCache(key, payload);
  void writeNewsStreamToD1({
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

export type ResolveNewsStreamResult = {
  payload: NewsStreamPayload;
  source: "memory" | "d1" | "live";
  ageMs?: number;
  /** 지난 사본을 먼저 내려보내고 뒤에서 새로 긁는 중 */
  stale?: boolean;
};

/**
 * 메모리 → D1 → live 순으로 뉴스 페이로드 확보.
 * 캐시가 신선하지 않아도 2시간 안쪽이면 바로 돌려주고, 새 RSS는 뒤에서 긁는다.
 */
export async function resolveNewsStream(options: {
  packages?: ViewPackageId[];
  lang: LabelLanguage;
  preferLive?: boolean;
}): Promise<ResolveNewsStreamResult> {
  const key = newsCacheKey(options.packages, options.lang);

  if (!options.preferLive) {
    const mem = readMemoryEntry(key);
    if (mem) {
      const payload = await ensureLocalizedNewsPayload(mem.payload, options.lang);
      if (payload !== mem.payload) {
        writeNewsMemoryCache(key, payload, mem.stale);
        void writeNewsStreamToD1({
          cacheKey: key,
          packages: options.packages?.join(",") ?? null,
          lang: options.lang,
          payload,
        });
      }
      if (mem.stale) revalidateNewsStream({ packages: options.packages, lang: options.lang });
      return { payload, source: "memory", stale: mem.stale };
    }

    const fromD1 = await readNewsStreamFromD1(key, NEWS_D1_TTL_MS);
    if (fromD1?.payload) {
      const payload = await ensureLocalizedNewsPayload(fromD1.payload, options.lang);
      writeNewsMemoryCache(key, payload, fromD1.stale);
      if (payload !== fromD1.payload) {
        void writeNewsStreamToD1({
          cacheKey: key,
          packages: options.packages?.join(",") ?? null,
          lang: options.lang,
          payload,
        });
      }
      if (fromD1.stale) revalidateNewsStream({ packages: options.packages, lang: options.lang });
      return { payload, source: "d1", ageMs: fromD1.ageMs, stale: fromD1.stale };
    }
  }

  const payload = await buildAndCacheNewsStream({
    packages: options.packages,
    lang: options.lang,
  });
  return { payload, source: "live" };
}
