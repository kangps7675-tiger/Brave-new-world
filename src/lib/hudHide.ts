/**
 * HUD(화면 UI) 숨기기 — 상태 규칙과 `H` 단축키 가드.
 *
 * 숨김 자체는 `document.body`의 `data-hud-hidden` 속성으로 켠다.
 * `globals.css`가 그 속성이 있는 동안 모든 요소를 `visibility: hidden`으로 감추고,
 * `data-hud-keep`가 붙은 지구본 캔버스와 복귀 단추만 다시 보이게 한다.
 * 패널을 언마운트하지 않으므로 열어 둔 창·레이어 상태는 그대로 남는다.
 */

/** body에 붙는 숨김 상태 속성 이름 */
export const HUD_HIDDEN_BODY_ATTR = "data-hud-hidden";

/** 숨김 중에도 보이게 남길 요소에 붙이는 속성 이름 */
export const HUD_KEEP_ATTR = "data-hud-keep";

/** HUD 숨김 상태를 뒤집는다 */
export function toggleHudHidden(hidden: boolean): boolean {
  return !hidden;
}

/** 단축키 판정에 필요한 키보드 이벤트 조각 */
export type HudHideKeyEvent = {
  key?: string;
  code?: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  repeat?: boolean;
  isComposing?: boolean;
  defaultPrevented?: boolean;
};

/** `H`(또는 `h`) 키 자체인지 — 수정키 조합·키 반복·IME 조합·이미 처리된 키는 뺀다 */
export function isHudHideKey(event: HudHideKeyEvent): boolean {
  if (event.defaultPrevented || event.isComposing || event.repeat) return false;
  if (event.ctrlKey || event.metaKey || event.altKey) return false;
  const key = typeof event.key === "string" ? event.key.toLowerCase() : "";
  return key === "h" || event.code === "KeyH";
}

function asElement(node: EventTarget | Element | null | undefined): Element | null {
  if (!node || typeof (node as Element).closest !== "function") return null;
  return node as Element;
}

function isEditableElement(node: Element | null): boolean {
  if (!node) return false;
  if ((node as HTMLElement).isContentEditable === true) return true;
  return Boolean(
    node.closest(
      'input, textarea, select, [contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"], [role="textbox"]',
    ),
  );
}

/** 입력창·텍스트 영역·contentEditable 안이면 단축키를 쓰지 않는다 */
export function shouldIgnoreHudHideKey(
  target: EventTarget | null,
  activeElement: Element | null = typeof document !== "undefined" ? document.activeElement : null,
): boolean {
  return isEditableElement(asElement(target)) || isEditableElement(asElement(activeElement));
}

/** keydown 이벤트 하나를 보고 HUD 숨김을 뒤집어야 하는지 판정한다 */
export function shouldToggleHudHideOnKeyDown(
  event: HudHideKeyEvent,
  target: EventTarget | null,
  activeElement: Element | null = typeof document !== "undefined" ? document.activeElement : null,
): boolean {
  if (!isHudHideKey(event)) return false;
  return !shouldIgnoreHudHideKey(target, activeElement);
}

type BodyLike = Pick<Element, "setAttribute" | "removeAttribute">;

/** body의 숨김 상태 속성을 켜거나 끈다 */
export function syncHudHiddenAttribute(
  hidden: boolean,
  body: BodyLike | null = typeof document !== "undefined" ? document.body : null,
): void {
  if (!body) return;
  if (hidden) body.setAttribute(HUD_HIDDEN_BODY_ATTR, "true");
  else body.removeAttribute(HUD_HIDDEN_BODY_ATTR);
}
