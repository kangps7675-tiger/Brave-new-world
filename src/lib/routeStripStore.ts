"use client";

import { useSyncExternalStore } from "react";

/**
 * 화면 하단 항로 위험도 스트립의 열림 상태.
 * 스트립이 열리면 하단 뉴스 시트가 아래로 물러나고, 닫으면 제자리로 돌아온다.
 */

let open = false;
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

export function setRouteStripOpen(next: boolean): void {
  if (open === next) return;
  open = next;
  emit();
}

export function getRouteStripOpen(): boolean {
  return open;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useRouteStripOpen(): boolean {
  return useSyncExternalStore(subscribe, getRouteStripOpen, () => false);
}
