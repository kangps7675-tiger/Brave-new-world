import { useSyncExternalStore } from "react";

/**
 * 속보 읽음 표시 — 한 번 연 속보는 카드가 옅어지고, 속보 창 머리에 「안 읽음 N」이 뜬다.
 * 저장은 이 브라우저의 localStorage뿐이고 서버로 보내지 않는다.
 */

export const FLASH_READ_STORAGE_KEY = "vg_flash_read_v1";
/** 오래된 것부터 버린다. 속보 창이 100건까지만 보이므로 그보다 넉넉히 둔다 */
export const FLASH_READ_MAX = 500;

export function parseFlashRead(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const value = JSON.parse(raw) as { version?: number; ids?: unknown } | null;
    if (!value || value.version !== 1 || !Array.isArray(value.ids)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const id of value.ids) {
      if (typeof id !== "string" || !id || id.length > 200 || seen.has(id)) continue;
      seen.add(id);
      out.push(id);
      if (out.length >= FLASH_READ_MAX) break;
    }
    return out;
  } catch {
    return [];
  }
}

/** 읽음 목록 끝에 id를 더한다. 이미 있으면 같은 배열을 돌려준다 */
export function addFlashRead(ids: readonly string[], id: string): readonly string[] {
  if (!id || ids.includes(id)) return ids;
  const next = [...ids, id];
  return next.length > FLASH_READ_MAX ? next.slice(next.length - FLASH_READ_MAX) : next;
}

export function countUnread(allIds: readonly string[], read: ReadonlySet<string>): number {
  let n = 0;
  for (const id of allIds) if (!read.has(id)) n += 1;
  return n;
}

/* ── 브라우저 저장소 ── */

const EMPTY: readonly string[] = [];
const listeners = new Set<() => void>();
let cached: readonly string[] | null = null;
let cachedSet: ReadonlySet<string> | null = null;

function load(): readonly string[] {
  if (cached) return cached;
  if (typeof window === "undefined") return EMPTY;
  try {
    cached = parseFlashRead(window.localStorage.getItem(FLASH_READ_STORAGE_KEY));
  } catch {
    cached = EMPTY;
  }
  return cached;
}

export function getFlashReadSet(): ReadonlySet<string> {
  const ids = load();
  if (!cachedSet || cachedSet.size !== ids.length) cachedSet = new Set(ids);
  return cachedSet;
}

export function markFlashRead(id: string): void {
  const current = load();
  const next = addFlashRead(current, id);
  if (next === current) return;
  cached = next;
  cachedSet = null;
  try {
    window.localStorage.setItem(FLASH_READ_STORAGE_KEY, JSON.stringify({ version: 1, ids: next }));
  } catch {
    /* 저장이 막혀도 이 탭에서는 계속 쓴다 */
  }
  for (const listener of [...listeners]) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key !== FLASH_READ_STORAGE_KEY) return;
    cached = null;
    cachedSet = null;
    listener();
  };
  if (typeof window !== "undefined") window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined") window.removeEventListener("storage", onStorage);
  };
}

const SERVER_SET: ReadonlySet<string> = new Set();

export function useFlashReadSet(): ReadonlySet<string> {
  return useSyncExternalStore(subscribe, getFlashReadSet, () => SERVER_SET);
}

/** 테스트용 */
export function resetFlashReadForTest(): void {
  cached = null;
  cachedSet = null;
  listeners.clear();
}
