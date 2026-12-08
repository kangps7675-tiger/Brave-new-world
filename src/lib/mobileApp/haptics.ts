/**
 * 손맛 — 버튼을 눌렀을 때 짧게 울리는 진동.
 *
 * 진동을 지원하지 않는 기기(아이폰 사파리 등)에서는 조용히 넘어간다.
 * 화면 움직임을 줄여 달라고 한 사람에게는 진동도 함께 줄인다.
 */

export type HapticPattern = "tap" | "pick" | "watch" | "front";

const PATTERNS: Record<HapticPattern, number | number[]> = {
  /** 가벼운 한 번 — 탭 전환 */
  tap: 8,
  /** 예측·투표 — 조금 또렷하게 */
  pick: 14,
  /** 별표 — 두 번 톡톡 */
  watch: [10, 30, 10],
  /** 전선 칩 — 지도가 움직인다는 신호 */
  front: 12,
};

/** 화면 움직임 줄이기를 골랐는가 (진동도 같이 줄인다) */
function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

/** 짧은 진동 한 번. 지원하지 않거나 막혀 있으면 아무 일도 하지 않는다 */
export function haptic(pattern: HapticPattern = "tap"): void {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
  if (prefersReducedMotion()) return;
  try {
    navigator.vibrate(PATTERNS[pattern]);
  } catch {
    // 브라우저가 막아도 화면은 그대로 둔다
  }
}
