/**
 * A4 자동 팝업이 화면에 떠 있는 동안 신속속보 양피지(`BreakingFlashParchment`)가
 * 겹쳐 열리지 않게 하는 공유 표지 한 칸.
 *
 * A4 자동 팝업 훅과 신속속보 컨트롤러가 서로 다른 자리(컴포넌트 안)에서 돌기 때문에
 * 모듈 하나를 사이에 둔다. `useSyncExternalStore`로 읽으면 A4가 열리고 닫힐 때
 * 신속속보 컨트롤러가 다시 판단한다.
 */
let open = false;
const listeners = new Set<() => void>();

export function setA4AutoPopupOpen(next: boolean): void {
  if (open === next) return;
  open = next;
  for (const listener of [...listeners]) listener();
}

export function isA4AutoPopupOpen(): boolean {
  return open;
}

export function subscribeA4AutoPopupOpen(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** SSR 스냅샷 — 서버 렌더에서는 언제나 닫힘 */
export const a4AutoPopupGateServerSnapshot = (): boolean => false;

/** 테스트 전용 */
export function resetA4AutoPopupGateForTests(): void {
  open = false;
  listeners.clear();
}
