/**
 * 창(모달·양피지·레이어 패널)을 닫은 클릭이 지도 클릭으로 새는 것을 막는 잠금.
 *
 * 사용자 보고: "닫으니 왜 지도로 갑자기 줌인되냐"(2026-12-13).
 * 지도는 `useMapInteractionHandlers.handleGlobeClick`에서 320ms 안의 두 번 클릭을
 * 더블클릭으로 보고 `flyTo(coords, 0.12)` — 지면까지 내려가는 초근접 줌인을 한다.
 * 닫기(✕)·백드롭은 창이 사라지는 순간 click 대상이 아래 지도 컨테이너로 바뀌어,
 * 방금 누른 닫기 클릭이 지도 클릭으로 배달된다. 그래서 '닫기'와 '바로 뒤 지도 클릭'이
 * 더블클릭으로 세어졌다.
 *
 * 닫기는 닫기만 해야 한다. 포인터가 눌린 순간(target은 아직 살아 있다)에 닫기 조작임을
 * 기록해 두고, 그 직후(기본 450ms) 도착한 지도 클릭은 카메라를 건드리지 않는다.
 *
 * 순수 모듈 — DOM 판정은 덕타이핑으로 처리해 vitest에서 그대로 테스트한다.
 */

/** 닫기 조작 직후 지도 클릭을 무시하는 시간 — 닫기 애니메이션·재렌더를 덮는다 */
export const UI_DISMISS_QUIET_MS = 450;

/** 명시적으로 닫기 조작임을 표시하는 요소 */
export const UI_DISMISS_SELECTOR = "[data-ui-dismiss], .maplibregl-popup-close-button";

/**
 * 모달·양피지로 화면을 덮는 오버레이.
 * 여기 안을 누른 클릭은 오버레이가 사라진 뒤 지도 클릭으로 배달될 수 있다 — 그때도 세지 않는다.
 */
export const UI_OVERLAY_SELECTOR =
  '[role="dialog"], [aria-modal="true"], [data-ui-overlay], .welcome-letter-stage';

const DISMISS_LABEL_PATTERN = /(닫기|닫는다|close|dismiss)/i;
const DISMISS_GLYPH_PATTERN = /^[✕×✖x]$/i;

type ClosestLike = {
  closest: (selector: string) => unknown;
  tagName?: unknown;
  getAttribute?: (name: string) => string | null;
  textContent?: string | null;
};

let lastDismissAt = 0;

function readLabel(el: ClosestLike): string {
  const parts: string[] = [];
  if (typeof el.getAttribute === "function") {
    try {
      const aria = el.getAttribute("aria-label");
      const title = el.getAttribute("title");
      if (aria) parts.push(aria);
      if (title) parts.push(title);
    } catch {
      /* DOM이 아닌 대상 — 아래 textContent만 본다 */
    }
  }
  if (typeof el.textContent === "string") parts.push(el.textContent);
  return parts.join(" ").trim();
}

/**
 * 클릭 대상이 '닫기' 조작인가.
 * - `[data-ui-dismiss]`·팝업 닫기 버튼 안
 * - 버튼/링크의 이름(aria-label·title·텍스트)이 닫기·close·dismiss
 * - 이름이 ✕·× 같은 글자 하나
 */
export function isUiDismissControl(target: unknown): boolean {
  if (target == null || typeof target !== "object") return false;
  const el = target as Partial<ClosestLike>;
  if (typeof el.closest !== "function") return false;
  try {
    if (el.closest(UI_DISMISS_SELECTOR)) return true;
  } catch {
    return false;
  }

  const tag = typeof el.tagName === "string" ? el.tagName.toUpperCase() : "";
  const role =
    typeof el.getAttribute === "function"
      ? (() => {
          try {
            return el.getAttribute?.("role") ?? "";
          } catch {
            return "";
          }
        })()
      : "";
  if (tag !== "BUTTON" && tag !== "A" && role !== "button" && tag !== "SPAN") return false;

  const label = readLabel(el as ClosestLike);
  if (!label) return false;
  if (DISMISS_GLYPH_PATTERN.test(label)) return true;
  return DISMISS_LABEL_PATTERN.test(label);
}

/**
 * 모달·양피지 오버레이 안을 누른 클릭인가.
 * 다이얼로그 CTA(확인·이어서)나 백드롭도 결국 오버레이를 닫으므로, 닫기 버튼과 같이 본다.
 */
export function isInsideDialogOverlay(target: unknown): boolean {
  if (target == null || typeof target !== "object") return false;
  const el = target as Partial<ClosestLike>;
  if (typeof el.closest !== "function") return false;
  try {
    return Boolean(el.closest(UI_OVERLAY_SELECTOR));
  } catch {
    return false;
  }
}

/** 닫기 조작을 기록한다 (클릭이 지도로 새기 전, 포인터가 눌린 순간에 부른다) */
export function markUiDismissed(now: number = Date.now()): void {
  lastDismissAt = now;
}

export function uiDismissedAt(): number {
  return lastDismissAt;
}

export function resetUiDismissGuard(): void {
  lastDismissAt = 0;
}

/** 방금(기본 450ms 안) 창을 닫았는가 — 이때 도착한 지도 클릭은 무시한다 */
export function isUiDismissQuiet(
  now: number = Date.now(),
  windowMs: number = UI_DISMISS_QUIET_MS,
): boolean {
  if (lastDismissAt === 0) return false;
  const dt = now - lastDismissAt;
  return dt >= 0 && dt < windowMs;
}
