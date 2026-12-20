"use client";

/**
 * 「내 포지션 워치리스트」 핀 상태를 화면 여러 곳에서 같이 쓰는 훅.
 *
 * 스트립(맨 위), 시장 격자 칸, 화약고 줄, 예측시장 줄이 각자 화면을 그리므로
 * 한 곳에서 핀을 누르면 모두 같은 값을 다시 읽게 한다. 시장 격자 한 판에 핀 버튼이
 * 수십 개 붙으므로 버튼마다 리스너를 달지 않고 한 저장소 스냅숏을 `useSyncExternalStore`로
 * 나눠 쓴다. 핀 목록은 이 기기의 localStorage에만 남는다(서버 계정 없음).
 */

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import {
  TRADER_WATCHLIST_KEY,
  isTraderWatchPinned,
  isTraderWatchlistFull,
  parseTraderWatchlist,
  toggleTraderWatchPin,
  writeTraderWatchlist,
  type TraderPinKind,
  type TraderWatchPin,
} from "@/lib/traderWatchlist";

export const TRADER_WATCHLIST_EVENT = "straitdesk-trader-watchlist-change";

const EMPTY: TraderWatchPin[] = [];

let cachedRaw: string | null | undefined = undefined;
let cachedPins: TraderWatchPin[] = EMPTY;
const listeners = new Set<() => void>();
let windowBound = false;

function readRaw(): string | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage.getItem(TRADER_WATCHLIST_KEY);
  } catch {
    return null;
  }
}

function getSnapshot(): TraderWatchPin[] {
  if (typeof window === "undefined") return EMPTY;
  const raw = readRaw();
  if (raw === cachedRaw) return cachedPins;
  cachedRaw = raw;
  const parsed = parseTraderWatchlist(raw);
  cachedPins = parsed.length === 0 ? EMPTY : parsed;
  return cachedPins;
}

function emit(): void {
  for (const listener of listeners) listener();
}

function onStorageChange(): void {
  cachedRaw = undefined;
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (!windowBound && typeof window !== "undefined") {
    windowBound = true;
    window.addEventListener(TRADER_WATCHLIST_EVENT, onStorageChange);
    window.addEventListener("storage", onStorageChange);
  }
  return () => {
    listeners.delete(listener);
  };
}

export function useTraderWatchlist(): {
  pins: TraderWatchPin[];
  /** 첫 마운트 뒤 저장소에서 읽었는지 — SSR과 첫 하이드레이션 프레임은 false다 */
  loaded: boolean;
  isPinned: (kind: TraderPinKind, id: string) => boolean;
  togglePin: (kind: TraderPinKind, id: string, label?: string) => void;
  full: boolean;
} {
  const pins = useSyncExternalStore(subscribe, getSnapshot, () => EMPTY);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setLoaded(true);
  }, []);

  const togglePin = useCallback((kind: TraderPinKind, id: string, label?: string) => {
    const current = getSnapshot();
    const next = toggleTraderWatchPin(current, { kind, id, label });
    if (next === current) return;
    writeTraderWatchlist(next);
    cachedRaw = undefined;
    emit();
  }, []);

  const isPinned = useCallback(
    (kind: TraderPinKind, id: string) => isTraderWatchPinned(pins, kind, id),
    [pins],
  );

  return {
    pins,
    loaded,
    isPinned,
    togglePin,
    full: isTraderWatchlistFull(pins),
  };
}
