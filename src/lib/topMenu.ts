/**
 * 상단 좌측 「메뉴」 드롭다운의 계산·신호 모음.
 *
 * - `menuPanelBox`: 버튼 위치·화면 크기로 드롭다운 창의 자리와 최대 높이를 정한다.
 *   화면 아래로 넘치면 높이를 줄여 안쪽에서 스크롤한다.
 * - 첫 방문 투어처럼 다른 트리에서 「메뉴를 펼쳐라」라고 부탁할 때 쓰는 신호.
 *   컴포넌트 트리가 달라 prop으로 이어 줄 수 없어 window 이벤트를 쓴다.
 */

export const TOP_MENU_OPEN_EVENT = "cv-top-menu-open";
export const TOP_MENU_CLOSE_EVENT = "cv-top-menu-close";

/** 드롭다운 기본 폭 (22rem) — 좁은 화면에서는 화면 폭에 맞춘다 */
export const TOP_MENU_WIDTH_PX = 352;
/** 버튼 아래 여백 */
export const TOP_MENU_GAP_PX = 6;
/** 화면 가장자리 여백 */
export const TOP_MENU_VIEWPORT_PAD_PX = 8;
/** 아무리 좁아도 이 높이는 준다 — 스크롤은 안쪽에서 */
export const TOP_MENU_MIN_HEIGHT_PX = 140;
/** 아직 자리를 재기 전(첫 렌더·숨김 상태)의 높이 */
export const TOP_MENU_HEIGHT_FALLBACK = "60vh";

export type MenuTriggerBox = {
  top: number;
  bottom: number;
  left: number;
};

export type MenuPanelBox = {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
};

export function menuPanelBox(
  trigger: MenuTriggerBox,
  viewport: { width: number; height: number },
): MenuPanelBox {
  const pad = TOP_MENU_VIEWPORT_PAD_PX;
  const width = Math.min(TOP_MENU_WIDTH_PX, Math.max(0, viewport.width - pad * 2));
  // 왼쪽으로 넘치지 않게, 오른쪽으로도 넘치지 않게 민다
  const maxLeft = Math.max(pad, viewport.width - width - pad);
  const left = Math.min(Math.max(pad, trigger.left), maxLeft);
  const top = trigger.bottom + TOP_MENU_GAP_PX;
  const maxHeight = Math.max(
    TOP_MENU_MIN_HEIGHT_PX,
    viewport.height - top - pad,
  );
  return { top, left, width, maxHeight };
}

/** 「메뉴」를 펼쳐 달라 — 첫 방문 투어 등 */
export function requestTopMenuOpen(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(TOP_MENU_OPEN_EVENT));
}

/** 펼쳐진 「메뉴」를 닫아라 */
export function requestTopMenuClose(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(TOP_MENU_CLOSE_EVENT));
}

/** 신호 구독 — 해제 함수를 돌려준다 */
export function subscribeTopMenu(
  onOpen: () => void,
  onClose?: () => void,
): () => void {
  if (typeof window === "undefined") return () => {};
  const open = () => onOpen();
  const close = () => onClose?.();
  window.addEventListener(TOP_MENU_OPEN_EVENT, open);
  if (onClose) window.addEventListener(TOP_MENU_CLOSE_EVENT, close);
  return () => {
    window.removeEventListener(TOP_MENU_OPEN_EVENT, open);
    window.removeEventListener(TOP_MENU_CLOSE_EVENT, close);
  };
}
