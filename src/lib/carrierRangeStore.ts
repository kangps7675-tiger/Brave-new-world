"use client";

import { useSyncExternalStore } from "react";
import type { CarrierRangeOverlay } from "@/lib/carrierOsint";

/**
 * 지도 위에 표시하는 작전반경 / 사거리 오버레이 — 단일 활성.
 *
 * 보고서 창의 [작전반경 / 사거리 보기] 토글이 이 값을 바꾸고,
 * `MapGlobeView`의 GeoJSON Source와 지도 칩(`CarrierRangeChip`)이 읽는다.
 * 기본값은 꺼짐(null)이다.
 */

let active: CarrierRangeOverlay | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

export function getCarrierRangeOverlay(): CarrierRangeOverlay | null {
  return active;
}

export function subscribeCarrierRangeOverlay(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 같은 함선이면 끄고, 다른 함선이면 그 함선으로 바꾼다(가독성을 위해 한 번에 하나만). */
export function toggleCarrierRangeOverlay(next: CarrierRangeOverlay): void {
  active = active && active.carrierId === next.carrierId ? null : next;
  emit();
}

export function clearCarrierRangeOverlay(): void {
  if (active === null) return;
  active = null;
  emit();
}

export function useCarrierRangeOverlay(): CarrierRangeOverlay | null {
  return useSyncExternalStore(subscribeCarrierRangeOverlay, getCarrierRangeOverlay, () => null);
}

/** 테스트 전용 */
export function __resetCarrierRangeOverlayForTests(): void {
  active = null;
  listeners.clear();
}
