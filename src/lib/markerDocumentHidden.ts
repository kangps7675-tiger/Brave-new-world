/**
 * 지도 마커 장식 애니메이션의 탭 숨김 정지 — 모든 마커 스타일 시트가 이 html 속성을 함께 본다.
 *
 * 탭이 숨은 동안(document.hidden)에는 보이지도 않으므로 배터리·메인스레드 일만 줄인다.
 * 각 마커 스타일은 `html[data-marker-doc-hidden="true"] ... { animation-play-state: paused; }`
 * 규칙으로 반응한다.
 */
export const MARKER_DOC_HIDDEN_ATTR = "data-marker-doc-hidden";

let bound = false;

/** html 속성을 탭 가시성에 맞춘다 — 테스트에서 루트를 넘겨 DOM 없이 검증한다 */
export function syncMarkerDocumentHidden(
  hidden: boolean = typeof document !== "undefined" ? document.hidden : false,
  root: Pick<HTMLElement, "setAttribute" | "removeAttribute"> | null =
    typeof document !== "undefined" ? document.documentElement : null,
): void {
  if (!root) return;
  if (hidden) root.setAttribute(MARKER_DOC_HIDDEN_ATTR, "true");
  else root.removeAttribute(MARKER_DOC_HIDDEN_ATTR);
}

/** 문서에 visibilitychange 리스너를 한 번만 건다 */
export function bindMarkerDocumentHidden(): void {
  if (bound || typeof document === "undefined") return;
  bound = true;
  syncMarkerDocumentHidden();
  document.addEventListener("visibilitychange", () => syncMarkerDocumentHidden());
}
