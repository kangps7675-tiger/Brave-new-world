/**
 * 여행경보 긴급 배너 「이미 본 건」 기억 — 이 브라우저의 localStorage.
 *
 * 규칙
 *  - 긴급 배너(철수·대피 권고 · Level 4 여행금지)는 같은 건을 두 번 띄우지 않는다.
 *    닫거나 A4 문서를 열면 그 id 를 본 것으로 적는다.
 *  - 배너 후보는 활성·최신 규칙(resolveActiveTravelAdvisories)을 통과한 것만이다 —
 *    해제·하향된 국가의 예전 경보, 만료·오래된 경보는 띄우지 않는다.
 *  - 일반 경보(Level 3 등)는 배너를 띄우지 않는다 — 목록에만 조용히 둔다.
 *  - 「신규 Level 4」란 이 브라우저가 아직 안 본 경보를 말한다(기록은 최근 200건만 남긴다).
 *  - 저장소가 없거나 깨져 있으면 빈 기억으로 시작한다(예외를 던지지 않는다).
 */

import type { TravelAdvisoryItem } from "@/lib/travelAdvisorySignal";
import { isUrgentSeverity, resolveActiveTravelAdvisories } from "@/lib/travelAdvisorySignal";

export const TRAVEL_ADVISORY_SEEN_STORAGE_KEY = "vg-travel-advisory-seen-v1";
export const TRAVEL_ADVISORY_SEEN_MAX = 200;

export type AdvisoryStorageLike = Pick<Storage, "getItem" | "setItem">;

function defaultStorage(): AdvisoryStorageLike | null {
  try {
    return typeof window !== "undefined" && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function readSeenAdvisoryIds(
  storage: AdvisoryStorageLike | null = defaultStorage(),
): string[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(TRAVEL_ADVISORY_SEEN_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((v): v is string => typeof v === "string" && v.length > 0)
      .slice(-TRAVEL_ADVISORY_SEEN_MAX);
  } catch {
    return [];
  }
}

export function markAdvisorySeen(
  id: string,
  storage: AdvisoryStorageLike | null = defaultStorage(),
): string[] {
  const clean = typeof id === "string" ? id.trim() : "";
  const existing = readSeenAdvisoryIds(storage);
  if (!clean) return existing;
  if (existing.includes(clean)) return existing;
  const next = [...existing, clean].slice(-TRAVEL_ADVISORY_SEEN_MAX);
  if (storage) {
    try {
      storage.setItem(TRAVEL_ADVISORY_SEEN_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // 저장 실패 — 이번 화면에서는 부른 쪽이 기억한다
    }
  }
  return next;
}

/**
 * 지금 띄울 긴급 배너 1건. 활성(최신·신선·미만료) 긴급 경보가 없거나 모두 봤으면 null.
 *
 *  - 고르기 전에 공용 규칙으로 거른다(resolveActiveTravelAdvisories):
 *    같은 기관·국가의 최신 기록만 남기고, 만료·오래된 것과 하향·해제된 국가는 내린다.
 *  - 철수·대피 권고가 Level 4 보다 먼저, 같은 급이면 최신 발령 순.
 *  - 한 번에 1건만 돌려준다 — 오래된 경보를 쌓아 두고 차례로 띄우지 않는다.
 */
export function pickUrgentAdvisory(
  items: readonly TravelAdvisoryItem[],
  seenIds: readonly string[],
  now: number = Date.now(),
): TravelAdvisoryItem | null {
  const seen = new Set(seenIds);
  const urgent = resolveActiveTravelAdvisories(items, now).filter(
    (item) => isUrgentSeverity(item.severity) && !seen.has(item.id),
  );
  if (urgent.length === 0) return null;
  const rank = (item: TravelAdvisoryItem): number =>
    item.severity === "evacuation_or_departure" ? 0 : item.severity === "level_4_do_not_travel" ? 1 : 2;
  const sorted = [...urgent].sort(
    (a, b) =>
      rank(a) - rank(b) ||
      (b.publishedAtMs ?? -Infinity) - (a.publishedAtMs ?? -Infinity) ||
      a.id.localeCompare(b.id),
  );
  return sorted[0] ?? null;
}
