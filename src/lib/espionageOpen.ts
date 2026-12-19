"use client";

/**
 * 「첩보전」 창을 여는 작은 사건 — 상황실 동향 카드에서 연결된 첩보전 사건을 바로 연다.
 * DashboardTopChrome이 이 이벤트를 듣고 EspionageModal을 연다.
 */

export const ESPIONAGE_OPEN_EVENT = "cv:espionage-open";

export type EspionageOpenTarget = { cardId?: string | null; agencyId?: string | null } | null;

export function openEspionage(target: EspionageOpenTarget): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<EspionageOpenTarget>(ESPIONAGE_OPEN_EVENT, { detail: target }));
}
