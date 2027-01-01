/**
 * 지구본 연출 저장소 — 컴포넌트 밖에 둬서 프레임·도착마다 대시보드가 다시 그려지지 않게 한다.
 *
 * 대시보드는 새 속보가 들어올 때 `emitGlobeFx`만 부르고(쓰기 전용), 지도 안의 `GlobeFxLayer`가
 * 구독해 그린다. 카운터 표시줄은 `useGlobeFxStats`로 1초에 한 번만 숫자를 읽는다.
 * 구독자가 없을 때 들어온 사건도 기억해 두고, 화면이 뜬 뒤 옛 사건이 터지지 않도록 창 밖은 버린다.
 */

import { useSyncExternalStore } from "react";
import { FX_FRESH_MS, pruneFxEvents, recentCount, type FxEvent } from "@/lib/globeFx/model";

type EventListener = (event: FxEvent) => void;

let events: FxEvent[] = [];
const eventListeners = new Set<EventListener>();
const seen = new Set<string>();

export type GlobeFxStats = {
  /** 이 화면을 연 뒤 들어온 속보 수(좌표 있는 것만) */
  total: number;
  /** 이 화면을 연 뒤 판정이 「확인」으로 올라간 수 */
  confirmedUp: number;
  /** 최근 10분 건수(스냅샷 시점) */
  recent: number;
  /** 마지막으로 속보를 받은 시각(없으면 0) */
  lastAt: number;
};

const INITIAL_STATS: GlobeFxStats = { total: 0, confirmedUp: 0, recent: 0, lastAt: 0 };
let stats: GlobeFxStats = INITIAL_STATS;
const statsListeners = new Set<() => void>();

function notifyStats() {
  for (const l of [...statsListeners]) {
    try {
      l();
    } catch {
      /* 듣는 쪽 오류가 다른 쪽을 막지 않는다 */
    }
  }
}

function setStats(next: GlobeFxStats) {
  if (next.total === stats.total && next.confirmedUp === stats.confirmedUp && next.recent === stats.recent && next.lastAt === stats.lastAt) return;
  stats = next;
  notifyStats();
}

export function isValidFxPoint(lat: unknown, lng: unknown): lat is number {
  return (
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180 &&
    !(lat === 0 && lng === 0)
  );
}

/** 새 속보가 들어온 자리를 알린다. 같은 id는 한 번만 받는다. 좌표가 없거나 깨졌으면 버린다 */
export function emitGlobeFx(event: FxEvent, now: number = Date.now()): boolean {
  if (!isValidFxPoint(event.lat, event.lng) || seen.has(event.id)) return false;
  seen.add(event.id);
  if (seen.size > 400) {
    const first = seen.values().next().value;
    if (first !== undefined) seen.delete(first);
  }
  events = pruneFxEvents([...events, event], now);
  for (const l of [...eventListeners]) {
    try {
      l(event);
    } catch {
      /* 한 구독자의 오류가 다른 구독자의 연출을 막지 않는다 */
    }
  }
  setStats({ ...stats, total: stats.total + 1, recent: recentCount(events, now), lastAt: now });
  return true;
}

/** 판정이 「확인」으로 올라간 것을 센다(도장 연출이 쓰는 승급 저장소와 같은 사건) */
export function noteConfirmedUpgrade(now: number = Date.now()) {
  setStats({ ...stats, confirmedUp: stats.confirmedUp + 1, recent: recentCount(events, now) });
}

export function getFxEvents(): readonly FxEvent[] {
  return events;
}

export function subscribeGlobeFx(listener: EventListener): () => void {
  eventListeners.add(listener);
  return () => {
    eventListeners.delete(listener);
  };
}

export function getGlobeFxStats(): GlobeFxStats {
  return stats;
}

export function subscribeGlobeFxStats(listener: () => void): () => void {
  statsListeners.add(listener);
  return () => {
    statsListeners.delete(listener);
  };
}

/** 시간이 흘러 줄어든 「최근 10분」 수를 다시 센다. 표시줄이 5초마다 부른다 */
export function refreshGlobeFxRecent(now: number = Date.now()) {
  events = events.filter((e) => now - e.at <= FX_FRESH_MS);
  setStats({ ...stats, recent: recentCount(events, now) });
}

export function useGlobeFxStats(): GlobeFxStats {
  return useSyncExternalStore(subscribeGlobeFxStats, getGlobeFxStats, () => INITIAL_STATS);
}

/** 테스트용 */
export function resetGlobeFxForTest() {
  events = [];
  seen.clear();
  eventListeners.clear();
  statsListeners.clear();
  stats = INITIAL_STATS;
}
