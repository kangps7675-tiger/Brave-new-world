import { useSyncExternalStore } from "react";

/**
 * 첫 방문 투어(`FirstVisitTour`)가 화면에 떠 있는 동안 true.
 *
 * 투어 말풍선은 지구본 위쪽 가운데(z 600)에 서는데, 같은 자리를 쓰는 자동 알림이 그 위에 덮였다
 * (2026-12-30 실서버 확인: 속보 배너 `FlashAlertOverlay` z 1000이 투어 본문과 「다음」·「투어 스킵」을 가림).
 * 투어가 열려 있는 동안만 그 알림들의 **그리기**를 잠시 멈추고, 투어가 끝나거나 스킵되면 원래대로 돌아온다.
 * 알림의 상태·소비·기록은 건드리지 않는다 — 받은 속보는 그대로 속보 창 목록에 남는다.
 *
 * `landingCurtainState`와 같은 모양의 작은 외부 저장소다 — React·DOM을 모르는 곳에서도 읽는다.
 */
let active = false;
const listeners = new Set<() => void>();

export function setFirstVisitTourActive(next: boolean): void {
  if (active === next) return;
  active = next;
  listeners.forEach((listener) => listener());
}

export function isFirstVisitTourActive(): boolean {
  return active;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useFirstVisitTourActive(): boolean {
  return useSyncExternalStore(subscribe, isFirstVisitTourActive, () => false);
}

/** 테스트 전용 — 모듈 상태를 처음으로 되돌린다 */
export function resetFirstVisitTourActive(): void {
  active = false;
  listeners.clear();
}
