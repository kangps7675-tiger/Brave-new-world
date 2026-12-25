/**
 * 확대하면 전장 필터 밖의 속보 핀도 보인다 (2026-12-26, 필성 지시).
 * 첫 화면은 네 전장(우크라이나·중동·대만·한반도)만 켜 두지만, 지구본을 확대해 지역 단위로
 * 들어오면 그 바깥 전장의 핀도 같이 보여 준다. 화면 안 핀만 그리므로(selectConflictEventMarkers)
 * 지구 전체를 보는 단계에서는 늘어나지 않는다.
 */
import type { GlobeLodTier } from "@/lib/globeLod";

/** 이 단계부터 전장 필터를 풀어 모든 전장의 핀을 보여 준다 */
export const ALL_THEATERS_FROM_TIER: readonly GlobeLodTier[] = ["regional", "near", "village"];

export function theatersForZoom<T>(
  enabled: ReadonlySet<T>,
  all: readonly T[],
  tier: GlobeLodTier,
): ReadonlySet<T> {
  return ALL_THEATERS_FROM_TIER.includes(tier) ? new Set(all) : enabled;
}
