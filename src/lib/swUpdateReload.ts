/**
 * 새 서비스워커가 활성화됐을 때 «지금 새로 열어도 되는가» — 순수 판단.
 *
 * 2026-12-26 실서버 점검: `모드 선택 ▸ → 1 관측`을 누른 순간 페이지가 새로 열리며
 * 54% 로딩이 다시 떴다. 그런데 모드 프리셋 코드에는 페이지를 옮기는 줄이 없다 —
 * 마침 그 시각 배포로 새 서비스워커가 활성화돼 `controllerchange` 리로드가 걸렸고,
 * 클릭과 겹쳐 보인 것이다. 같은 현상은 전술·거시 모드 클릭 때도 날 수 있다.
 *
 * 그래서 서비스워커 갱신 리로드는 사용자가 화면을 보고 있는 동안에는 미루고,
 * 탭이 뒤로 가거나 최소화돼 `visibilityState`가 hidden이 된 뒤에 한 번만 새로 연다.
 * (다음 방문은 어차피 새 배포로 열리고, 오래된 탭은 청크 재시도 리로드가 따로 받는다.)
 */

export type SwReloadVisibility = "visible" | "hidden";

/** 지금 새로 열어도 되는가 — 화면에 보이는 중이면 사용자 조작을 끊지 않는다 */
export function shouldApplySwReloadNow(visibility: SwReloadVisibility): boolean {
  return visibility !== "visible";
}
