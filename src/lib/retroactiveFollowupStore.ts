/**
 * 원인 미상 선행신호 대기열의 브라우저 저장소 — localStorage에 남겨 새로고침 뒤에도 이어진다.
 *
 * 판정은 전부 `retroactiveFollowup.ts`의 순수 함수가 한다. 여기서는 그 결과를 들고
 * 화면(`useSyncExternalStore`)에 알리고 localStorage에 쓰는 일만 한다.
 * 로그인·서버 저장소 없이 브라우저 하나에서 돌고, 창을 닫아 둔 동안의 재알림은
 * 같은 대기열을 cron Worker가 읽어 웹 푸시로 보낸다(`retroactiveFollowupPush`).
 */

import {
  enqueueRetroSignal,
  parseRetroQueueJson,
  pruneRetroQueue,
  scanRetroFollowups,
  type RetroFollowupEntry,
  type RetroFollowupMatch,
  type RetroNewsItem,
} from "./retroactiveFollowup";

export const RETRO_FOLLOWUP_STORAGE_KEY = "vg_retroactive_followup_v1";
export const EMPTY_RETRO_ENTRIES: readonly RetroFollowupEntry[] = Object.freeze([]);

let queue: RetroFollowupEntry[] = [];
let hydrated = false;
const listeners = new Set<() => void>();

function storage(): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

function emit(): void {
  for (const listener of listeners) listener();
}

function persist(): void {
  try {
    storage()?.setItem(RETRO_FOLLOWUP_STORAGE_KEY, JSON.stringify(queue));
  } catch {
    // 저장 공간이 막혀 있으면(사생활 보호 모드 등) 이번 세션에서만 산다
  }
}

/** 저장된 대기열을 한 번만 읽는다. 이후 호출은 그대로 둔다 */
export function hydrateRetroFollowup(now: number = Date.now()): void {
  if (hydrated) return;
  hydrated = true;
  const raw = storage()?.getItem(RETRO_FOLLOWUP_STORAGE_KEY) ?? null;
  const parsed = parseRetroQueueJson(raw, now);
  if (parsed.length > 0) {
    queue = parsed;
    emit();
  }
}

export function subscribeRetroFollowup(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getRetroFollowupEntries(): readonly RetroFollowupEntry[] {
  return queue;
}

/**
 * 새 선행 신호를 대기열에 넣는다.
 * 같은 id가 이미 있으면(대기 중이거나 이미 발동) 아무것도 하지 않고 false.
 */
export function trackRetroSignal(entry: RetroFollowupEntry, now: number = Date.now()): boolean {
  hydrateRetroFollowup(now);
  if (queue.some((existing) => existing.id === entry.id)) return false;
  const next = enqueueRetroSignal(queue, entry, now);
  if (next === queue) return false;
  queue = next;
  persist();
  emit();
  return true;
}

/**
 * 새로 들어온 속보를 대기 중인 신호들과 맞춰 본다.
 * 맞은 신호는 그 자리에서 `fired`로 바뀌고 다시는 발동하지 않는다. 발동 목록을 돌려준다.
 */
export function noteRetroNews(
  newsItems: readonly RetroNewsItem[],
  now: number = Date.now(),
): RetroFollowupMatch[] {
  hydrateRetroFollowup(now);
  if (queue.length === 0 || newsItems.length === 0) return [];
  const result = scanRetroFollowups(queue, newsItems, now);
  if (result.fired.length === 0) return [];
  queue = result.queue;
  persist();
  emit();
  return result.fired;
}

/** 화면의 대기열을 비운다 — 시험 전용 */
export function resetRetroFollowupStoreForTest(now: number = Date.now()): void {
  queue = [];
  hydrated = true;
  try {
    storage()?.removeItem(RETRO_FOLLOWUP_STORAGE_KEY);
  } catch {
    // ignore
  }
  void now;
  emit();
}

/** 잠든 항목을 지금 시각 기준으로 정리한다(앱이 오래 떠 있을 때) */
export function pruneRetroFollowupStore(now: number = Date.now()): void {
  const next = pruneRetroQueue(queue, now);
  if (next.length === queue.length) return;
  queue = next;
  persist();
  emit();
}
