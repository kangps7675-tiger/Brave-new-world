import { useSyncExternalStore } from "react";

/**
 * 지도 위 마우스 위치와 그 자리의 위경도.
 *
 * 마우스를 움직이면 초당 60~120번 바뀐다. 이 값을 대시보드(`GlobeDashboard`)의 상태로 두면 한 번 움직일 때마다
 * 8천 줄짜리 본문과 훅 75개가 통째로 다시 돌아서 지구본을 돌리고 줌할 때 끊겼다(2026-12-17).
 * 그래서 컴포넌트 밖 저장소에 두고, 이 값을 읽는 작은 컴포넌트(`HoverCardLayer`)만 구독한다.
 * 대시보드는 쓰기만 하고 읽지 않는다.
 */

export type HoverPointer = { x: number; y: number };
export type HoverGlobeCoords = { lat: number; lng: number };

let pointer: HoverPointer | null = null;
let coords: HoverGlobeCoords | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const fn of listeners) fn();
}

export function subscribeHoverStore(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** 마우스 위치(지도 영역 안 px). 정수로 맞춰 같은 칸이면 알리지 않는다 */
export function setHoverPointer(next: HoverPointer | null): void {
  if (next === null) {
    if (pointer === null) return;
    pointer = null;
    emit();
    return;
  }
  const x = Math.round(next.x);
  const y = Math.round(next.y);
  if (pointer && pointer.x === x && pointer.y === y) return;
  pointer = { x, y };
  emit();
}

/** 마우스 아래 위경도. 소수 둘째 자리(약 1km)까지만 비교한다 */
export function setHoverGlobeCoords(next: HoverGlobeCoords | null): void {
  if (next === null) {
    if (coords === null) return;
    coords = null;
    emit();
    return;
  }
  if (coords && Math.abs(coords.lat - next.lat) < 0.01 && Math.abs(coords.lng - next.lng) < 0.01) return;
  coords = { lat: next.lat, lng: next.lng };
  emit();
}

/** 지금 마우스 자리의 위경도(구독 없이 한 번 읽기) */
export function getHoverGlobeCoords(): HoverGlobeCoords | null {
  return coords;
}

export function useHoverPointer(): HoverPointer | null {
  return useSyncExternalStore(subscribeHoverStore, () => pointer, () => null);
}

export function useHoverGlobeCoords(): HoverGlobeCoords | null {
  return useSyncExternalStore(subscribeHoverStore, () => coords, () => null);
}

/** 시험용: 값과 구독을 비운다 */
export function __resetHoverPointerStoreForTests(): void {
  pointer = null;
  coords = null;
  listeners.clear();
}
