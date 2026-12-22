/**
 * 한글 IME 조합 중 키 입력 가드.
 *
 * 한글 입력기는 글자를 조합하는 동안 keydown을 keyCode 229(isComposing=true, key="Process")로 보낸다.
 * 그 순간 Enter·ArrowUp·ArrowDown·Escape를 가로채면 조합 확정 대신 액션이 실행되거나 팔레트가 닫힌다.
 * React 합성 이벤트와 네이티브 KeyboardEvent 양쪽에서 모두 같은 규칙으로 판정한다.
 */

export type ImeKeyEventLike = {
  key?: string;
  isComposing?: boolean;
  keyCode?: number;
  nativeEvent?: { key?: string; isComposing?: boolean; keyCode?: number };
};

function isComposingShard(event: { key?: string; isComposing?: boolean; keyCode?: number } | undefined): boolean {
  if (!event) return false;
  return event.isComposing === true || event.keyCode === 229 || event.key === "Process";
}

/** 한글 조합 중인 키 입력인가 — isComposing · keyCode 229 · key "Process" 어느 쪽이든 막는다 */
export function isImeComposingKey(event: ImeKeyEventLike): boolean {
  return isComposingShard(event) || isComposingShard(event.nativeEvent);
}
