/**
 * 공식 문서 브리핑 캐시. Route 파일은 Next.js가 허용하는 export(runtime·dynamic·POST)만 두어야 하므로
 * 캐시는 여기로 분리한다.
 *
 * 교차 신호(RSS·텔레그램·GDELT·싱크탱크·팩트시트)는 시간이 지나면 달라진다. 12시간을 그대로 두면
 * 아침에 만든 브리핑이 저녁에도 "최근 24시간 0건"이라고 말하게 되므로, 2시간 칸으로 나눠 같은 칸 안에서만
 * 재사용한다. 중복 과금은 막고 신선도는 2시간 안으로 묶는 선이다.
 */

import type { DocBrief } from "@/lib/officialDocs/docBrief";

const CACHE_TTL_MS = 2 * 60 * 60_000;
const CACHE_MAX = 300;

export type CachedBrief = { at: number; brief: DocBrief; model: string };

/** Map 삽입 순서를 LRU로 쓴다. */
const briefCache = new Map<string, CachedBrief>();

/**
 * 문서·언어·2시간 칸으로 키를 만든다.
 * 칸이 바뀌면 예전 칸의 캐시는 쓰이지 않고 TTL이 지나며 정리된다.
 */
export function briefCacheKey(lang: "ko" | "en", sourceId: string, at: number = Date.now()): string {
  const bucket = Math.floor(at / CACHE_TTL_MS);
  return `${lang}|${sourceId}|${bucket}`;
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
