import type { LampFeaturedNews } from "@/lib/news/periodicBriefing";

/**
 * 등불 사진 뉴스 결과를 인스턴스 메모리에 잠깐 둔다.
 *
 * 등불은 기사 페이지마다 og:image를 받아 사진 있는 기사를 고르므로 한 번 고르는 데
 * 상류 요청이 수십 건 든다. 엣지 캐시가 지역마다 따로 비는 사이에도 같은 인스턴스가
 * 다시 고르지 않게, 고른 결과를 5분 기억한다.
 */
export const LAMP_MEMO_TTL_MS = 5 * 60_000;
const LAMP_MEMO_MAX = 12;

export type LampMemoEntry = {
  featuredNews: LampFeaturedNews[];
  source: string;
};

const memo = new Map<string, { at: number; entry: LampMemoEntry }>();

export function readLampMemo(key: string, now: number = Date.now()): LampMemoEntry | null {
  const hit = memo.get(key);
  if (!hit) return null;
  if (now - hit.at > LAMP_MEMO_TTL_MS) {
    memo.delete(key);
    return null;
  }
  return hit.entry;
}

export function writeLampMemo(key: string, entry: LampMemoEntry, now: number = Date.now()): void {
  if (entry.featuredNews.length === 0) return;
  memo.delete(key);
  memo.set(key, { at: now, entry });
  while (memo.size > LAMP_MEMO_MAX) {
    const oldest = memo.keys().next().value;
    if (oldest === undefined) break;
    memo.delete(oldest);
  }
}

/** 테스트용 */
export function __resetLampMemoForTests(): void {
  memo.clear();
}
