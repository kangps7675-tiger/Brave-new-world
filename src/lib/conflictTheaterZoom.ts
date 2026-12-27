/**
 * 확대하면 전장 필터 밖의 속보 핀도 보인다 (2026-12-26, 필성 지시).
 * 첫 화면은 네 전장(우크라이나·중동·대만·한반도)만 켜 두지만, 지구본을 확대해 지역 단위로
 * 들어오면 그 바깥 전장의 핀도 같이 보여 준다. 화면 안 핀만 그리므로(selectConflictEventMarkers)
 * 지구 전체를 보는 단계에서는 늘어나지 않는다.
 */
import type { GlobeLodTier } from "@/lib/globeLod";

/** 이 단계부터 전장 필터를 풀어 모든 전장의 핀을 보여 준다 */
export const ALL_THEATERS_FROM_TIER: readonly GlobeLodTier[] = ["regional", "near", "village"];

/**
 * 전장 전체 집합은 목록(`all`)마다 한 번만 만들어 돌려준다. 호출할 때마다 새 Set을 만들면
 * 이 값을 입력으로 받는 쪽이 같은 내용인데도 달라졌다고 보고 다시 계산한다.
 */
const allSetCache = new WeakMap<readonly unknown[], ReadonlySet<unknown>>();

export function theatersForZoom<T>(
  enabled: ReadonlySet<T>,
  all: readonly T[],
  tier: GlobeLodTier,
): ReadonlySet<T> {
  if (!ALL_THEATERS_FROM_TIER.includes(tier)) return enabled;
  let cached = allSetCache.get(all);
  if (!cached) {
    cached = new Set<unknown>(all);
    allSetCache.set(all, cached);
  }
  return cached as ReadonlySet<T>;
}
