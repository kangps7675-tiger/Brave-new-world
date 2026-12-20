/**
 * 프로덕션 개발자도구·소스보기 단축키 가드의 판정 규칙.
 *
 * 브라우저 키 이벤트는 레이아웃과 키보드 배열을 타므로 판정만 순수 함수로
 * 떼어 둔다. macOS 에서는 Option 을 누르면 `event.key` 가 특수문자로 바뀌므로
 * 물리 키(`event.code`, 예: KeyI)를 먼저 본다.
 */

export type InspectKeyLike = {
  key?: string;
  code?: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
};

function normalizeKey(event: InspectKeyLike): string {
  const code = event.code || "";
  if (/^Key[A-Z]$/.test(code)) return code.slice(3).toLowerCase();
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  return (event.key || "").toLowerCase();
}

/**
 * 개발자도구·소스보기 단축키인가.
 * F12 · Ctrl+Shift+I/J/C · Cmd+Option+I/J/C · Ctrl+U · Cmd+Option+U
 */
export function isBlockedInspectShortcut(event: InspectKeyLike): boolean {
  if (event.key === "F12" || event.code === "F12") return true;

  const key = normalizeKey(event);
  if (!key) return false;

  if (key === "u") {
    // 소스 보기: Ctrl+U (Windows·Linux), Cmd+Option+U (macOS)
    if (event.ctrlKey && !event.shiftKey && !event.altKey && !event.metaKey) return true;
    if (event.metaKey && event.altKey && !event.ctrlKey && !event.shiftKey) return true;
    return false;
  }

  if (key !== "i" && key !== "j" && key !== "c") return false;

  // 개발자도구: Ctrl+Shift+I/J/C (Windows·Linux), Cmd+Option+I/J/C (macOS)
  if (event.ctrlKey && event.shiftKey && !event.altKey && !event.metaKey) return true;
  if (event.metaKey && event.altKey && !event.ctrlKey && !event.shiftKey) return true;
  return false;
}

export type EditableContextTarget = {
  isContentEditable?: boolean;
  closest?: (selector: string) => unknown;
};

/** 우클릭 메뉴를 그대로 둘 자리 — 입력창 안에서는 복사·붙여넣기를 쓴다 */
export function isEditableContextTarget(
  target: EventTarget | EditableContextTarget | null,
): boolean {
  if (!target || typeof target !== "object") return false;
  const element = target as {
    isContentEditable?: boolean;
    closest?: (selector: string) => unknown;
  };
  if (element.isContentEditable) return true;
  if (typeof element.closest !== "function") return false;
  try {
    return Boolean(
      element.closest('input, textarea, [contenteditable]:not([contenteditable="false"])'),
    );
  } catch {
    return false;
  }
}
