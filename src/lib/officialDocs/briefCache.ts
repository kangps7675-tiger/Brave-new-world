/**
 * 공식 문서 브리핑 캐시. Route 파일은 Next.js가 허용하는 export(runtime·dynamic·POST)만 두어야 하므로
 * 캐시는 여기로 분리한다. 같은 문서 + 언어를 12시간 재사용해 중복 과금을 막는다.
 */

import type { DocBrief } from "@/lib/officialDocs/docBrief";

const CACHE_TTL_MS = 12 * 60 * 60_000;
const CACHE_MAX = 300;

export type CachedBrief = { at: number; brief: DocBrief; model: string };

/** Map 삽입 순서를 LRU로 쓴다. */
const briefCache = new Map<string, CachedBrief>();

export function briefCacheKey(lang: "ko" | "en", sourceId: string): string {
  return `${lang}|${sourceId}`;
}

export function getCachedBrief(key: string): CachedBrief | null {
  const row = briefCache.get(key);
  if (!row) return null;
  if (Date.now() - row.at >= CACHE_TTL_MS) {
    briefCache.delete(key);
    return null;
  }
  briefCache.delete(key);
  briefCache.set(key, row);
  return row;
}

export function setCachedBrief(key: string, brief: DocBrief, model: string): void {
  briefCache.set(key, { at: Date.now(), brief, model });
  while (briefCache.size > CACHE_MAX) {
    const oldest = briefCache.keys().next().value;
    if (oldest == null) break;
    briefCache.delete(oldest);
  }
}

/** 테스트가 프로세스 캐시를 비울 때 쓴다. */
export function resetDocBriefCacheForTests(): void {
  briefCache.clear();
}
