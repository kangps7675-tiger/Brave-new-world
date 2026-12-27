/**
 * 터미널 손맛 단축키 — `R`(전 세계 기본 뷰 복귀) · `Space`(사건의 전야 72시간 재생/일시정지).
 *
 * 기존 `1`/`2`/`3`(모드) · `H`(HUD 숨김) · `?`(키보드 안내) · `Ctrl/⌘+K`·`/`(검색)과 겹치지 않는다.
 *  - 입력칸(`input`·`textarea`·`select`·`contenteditable`·`role=textbox`) 안에서는 절대 동작하지 않는다.
 *  - `Ctrl`·`⌘`·`Alt`·`Shift` 조합, 키 반복, IME 조합 중, 이미 처리된(`defaultPrevented`) 키도 뺀다.
 *  - `Space`는 초점이 버튼·링크·스위치 같은 조작 요소에 있을 때는 그 요소의 기본 동작(누르기)에 맡긴다.
 *  - `R`은 사용자가 직접 눌렀을 때만 움직인다 — 자동 복귀·시간 경과 복귀는 없다.
 */

export type GlobeTactileShortcut = "reset-view" | "toggle-replay";

export type GlobeTactileKeyEvent = {
  key?: string;
  code?: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  repeat?: boolean;
  isComposing?: boolean;
  defaultPrevented?: boolean;
};

const EDITABLE_SELECTOR =
  'input, textarea, select, [contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"], [role="textbox"]';

const INTERACTIVE_SELECTOR =
  'button, a[href], summary, input, select, textarea, [role="button"], [role="switch"], [role="checkbox"], [role="menuitem"], [role="option"], [role="tab"], [contenteditable]';

function asElement(node: EventTarget | Element | null | undefined): Element | null {
  if (!node || typeof (node as Element).closest !== "function") return null;
  return node as Element;
}

function matches(node: Element | null, selector: string): boolean {
  if (!node) return false;
  if ((node as HTMLElement).isContentEditable === true && selector === EDITABLE_SELECTOR) return true;
  try {
    return Boolean(node.closest(selector));
  } catch {
    return false;
  }
}

/** 입력 중이라 단축키를 가로채면 안 되는가 */
export function shouldIgnoreGlobeTactileKey(
  target: EventTarget | null,
  activeElement: Element | null = typeof document !== "undefined" ? document.activeElement : null,
): boolean {
  return matches(asElement(target), EDITABLE_SELECTOR) || matches(asElement(activeElement), EDITABLE_SELECTOR);
}

function isOnInteractiveControl(
  target: EventTarget | null,
  activeElement: Element | null,
): boolean {
  return (
    matches(asElement(target), INTERACTIVE_SELECTOR) ||
    matches(asElement(activeElement), INTERACTIVE_SELECTOR)
  );
}

/** keydown 이벤트 하나를 보고 어떤 손맛 단축키인지 판정한다. 아니면 null */
export function globeTactileShortcutFromEvent(
  event: GlobeTactileKeyEvent,
  target: EventTarget | null,
  activeElement: Element | null = typeof document !== "undefined" ? document.activeElement : null,
): GlobeTactileShortcut | null {
  if (event.defaultPrevented || event.isComposing || event.repeat) return null;
  if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return null;
  if (shouldIgnoreGlobeTactileKey(target, activeElement)) return null;

  const key = typeof event.key === "string" ? event.key : "";
  const code = typeof event.code === "string" ? event.code : "";

  if (key.toLowerCase() === "r" || code === "KeyR") return "reset-view";
  if (key === " " || key === "Spacebar" || code === "Space") {
    // 초점이 버튼·링크에 있으면 Space는 그 버튼을 누르는 키다 — 가로채지 않는다
    if (isOnInteractiveControl(target, activeElement)) return null;
    return "toggle-replay";
  }
  return null;
}
