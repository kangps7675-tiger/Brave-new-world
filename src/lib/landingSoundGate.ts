/**
 * 랜딩(언어 게이트·소개 막)이 화면을 덮고 있는 동안 본 지구본 소리를 막는 문.
 *
 * 배경 영상의 자체 오디오는 이 문과 상관없이 랜딩 컴포넌트가 따로 제어한다.
 * 여기서 막는 것은 본 터미널의 소리다 — 배경 앰비언트, 속보 모스, 전술 비프,
 * 폴리마켓 틱, 군용 비상경보까지 모두 이 문을 지난다.
 *
 * 여러 컴포넌트가 겹쳐 열릴 수 있으므로 불리언 하나가 아니라 보유자 집합을 센다.
 * 마지막 보유자가 놓아야 문이 열린다.
 */

import { useSyncExternalStore } from "react";

const holders = new Set<symbol>();
const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((listener) => listener());
}

/**
 * 랜딩이 떠 있는 동안 소리를 잠근다. 돌려받은 함수를 정리 시점에 부르면 풀린다.
 * 같은 함수를 두 번 불러도 안전하다.
 */
export function holdLandingSound(): () => void {
  const token = Symbol("landing-sound");
  holders.add(token);
  notify();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    holders.delete(token);
    notify();
  };
}

/** 지금 랜딩이 지구본 소리를 막고 있는가 */
export function isLandingSoundSuspended(): boolean {
  return holders.size > 0;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 리액티브 버전 — Effect에서 다시 재생·정지를 판단할 때 쓴다 */
export function useLandingSoundSuspended(): boolean {
  return useSyncExternalStore(subscribe, isLandingSoundSuspended, () => false);
}

/** 테스트 전용 — 보유자를 모두 비운다 */
export function resetLandingSoundGateForTests(): void {
  holders.clear();
  notify();
}
