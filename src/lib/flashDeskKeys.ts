/**
 * 속보 창 키보드 이동 — j/k로 카드 위아래, Enter로 열기(눌린 단추의 기본 동작), s로 별표.
 * 입력 중이거나 Ctrl/⌘/Alt를 누른 키, 한글 조합 중 키, 키 반복은 건드리지 않는다.
 */

export type FlashDeskKeyAction = "next" | "prev" | "star" | null;

export type FlashDeskKeyEvent = {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  repeat?: boolean;
  isComposing?: boolean;
};

export function flashDeskKeyAction(event: FlashDeskKeyEvent): FlashDeskKeyAction {
  if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return null;
  if (event.isComposing) return null;
  const key = event.key.toLowerCase();
  if (key === "j") return event.repeat ? null : "next";
  if (key === "k") return event.repeat ? null : "prev";
  if (key === "s") return event.repeat ? null : "star";
  return null;
}

/** 카드 개수와 지금 위치(-1은 아직 없음)에서 다음 위치. 끝에서는 멈춘다 */
export function nextCardIndex(action: "next" | "prev", current: number, count: number): number {
  if (count <= 0) return -1;
  if (action === "next") return current < 0 ? 0 : Math.min(current + 1, count - 1);
  return current < 0 ? 0 : Math.max(current - 1, 0);
}
