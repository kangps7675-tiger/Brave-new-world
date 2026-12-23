"use client";

/**
 * 별표(지켜보기) 상태를 화면 여러 곳에서 같이 쓰는 훅.
 *
 * 사건 카드·오늘 카드·탭 배지가 각자 화면을 그리므로, 한 곳에서 별표를 누르면
 * 창에 알림을 띄워 다른 곳도 같은 값을 다시 읽게 한다. 별표는 localStorage에만 남는다.
 */

import { useCallback, useEffect, useState } from "react";
import {
  acknowledgeWatch,
  readWatchlist,
  toggleWatch,
  type WatchMap,
  type WatchSnapshot,
} from "@/lib/mobileApp/watchlist";

export const WATCHLIST_EVENT = "straitdesk-mobile-watch-change";

function notify(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(WATCHLIST_EVENT));
}

export function useWatchlist(): {
  watch: WatchMap;
  isWatched: (id: string) => boolean;
  toggle: (id: string, snapshot: WatchSnapshot) => void;
  acknowledge: (id: string, snapshot: WatchSnapshot) => void;
} {
  const [watch, setWatch] = useState<WatchMap>({});

  useEffect(() => {
    setWatch(readWatchlist());
    const sync = () => setWatch(readWatchlist());
    window.addEventListener(WATCHLIST_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(WATCHLIST_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const toggle = useCallback((id: string, snapshot: WatchSnapshot) => {
    const next = toggleWatch(readWatchlist(), id, snapshot);
    setWatch(next);
    notify();
  }, []);

  const acknowledge = useCallback((id: string, snapshot: WatchSnapshot) => {
    const next = acknowledgeWatch(readWatchlist(), id, snapshot);
    setWatch(next);
    notify();
  }, []);

  return {
    watch,
    isWatched: (id: string) => Boolean(watch[id]),
    toggle,
    acknowledge,
  };
}
