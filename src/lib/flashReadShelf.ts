import { useSyncExternalStore } from "react";
import type { StackItem } from "@/lib/incidentStack/build";

/**
 * 읽은 속보 선반 — 우측 속보창에서 연 카드는 아래로 내려가 하단 서랍의 「속보」 탭에 쌓인다.
 * 저장은 이 브라우저의 localStorage뿐이고 서버로 보내지 않는다.
 * 카드 원본(StackItem)은 이 탭이 열려 있는 동안만 메모리에 두어 사건 파일을 다시 열 때 쓴다.
 * 새로고침 뒤에는 제목·출처·시각·원문 주소만 남는다.
 */

export const FLASH_SHELF_STORAGE_KEY = "vg_flash_shelf_v1";
/** 오래된 것부터 버린다 */
export const FLASH_SHELF_MAX = 200;

export type FlashShelfEntry = {
  id: string;
  title: string;
  titleEn?: string;
  source: string;
  /** epoch ms — 기사·속보가 올라온 시각 */
  at: number;
  url?: string;
  /** epoch ms — 우측에서 연 시각 */
  readAt: number;
};

const EMPTY: readonly FlashShelfEntry[] = [];

function cleanEntry(raw: unknown): FlashShelfEntry | null {
  if (!raw || typeof raw !== "object") return null;
  const v = raw as Record<string, unknown>;
  if (typeof v.id !== "string" || !v.id || v.id.length > 200) return null;
  if (typeof v.title !== "string" || !v.title.trim()) return null;
  if (typeof v.source !== "string") return null;
  if (typeof v.at !== "number" || !Number.isFinite(v.at)) return null;
  if (typeof v.readAt !== "number" || !Number.isFinite(v.readAt)) return null;
  return {
    id: v.id,
    title: v.title.slice(0, 300),
    titleEn: typeof v.titleEn === "string" ? v.titleEn.slice(0, 300) : undefined,
    source: v.source.slice(0, 80),
    at: v.at,
    url: typeof v.url === "string" && /^https?:\/\//i.test(v.url) ? v.url.slice(0, 600) : undefined,
    readAt: v.readAt,
  };
}

/** 저장된 글을 읽는다. 깨진 줄·중복은 버리고 최근에 읽은 순으로 돌려준다 */
export function parseFlashShelf(raw: string | null | undefined): readonly FlashShelfEntry[] {
  if (!raw) return EMPTY;
  try {
    const value = JSON.parse(raw) as { version?: number; entries?: unknown } | null;
    if (!value || value.version !== 1 || !Array.isArray(value.entries)) return EMPTY;
    const seen = new Set<string>();
    const out: FlashShelfEntry[] = [];
    for (const e of value.entries) {
      const entry = cleanEntry(e);
      if (!entry || seen.has(entry.id)) continue;
      seen.add(entry.id);
      out.push(entry);
    }
    out.sort((a, b) => b.readAt - a.readAt);
    return out.slice(0, FLASH_SHELF_MAX);
  } catch {
    return EMPTY;
  }
}

/** 선반 맨 앞에 더한다. 이미 있으면 같은 배열을 돌려주고 읽은 시각도 바꾸지 않는다 */
export function addFlashShelfEntry(
  entries: readonly FlashShelfEntry[],
  entry: FlashShelfEntry,
): readonly FlashShelfEntry[] {
  if (!entry.id || entries.some((e) => e.id === entry.id)) return entries;
  const next = [entry, ...entries];
  return next.length > FLASH_SHELF_MAX ? next.slice(0, FLASH_SHELF_MAX) : next;
}

export function flashShelfEntryFromStackItem(item: StackItem, readAt: number): FlashShelfEntry {
  const url = typeof item.url === "string" && /^https?:\/\//i.test(item.url) ? item.url : undefined;
  return {
    id: item.id,
    title: item.title,
    titleEn: item.titleEn,
    source: (item.sourceLabel || item.source || "").toString(),
    at: item.at,
    url,
    readAt,
  };
}

/* ── 브라우저 저장소 ── */

const listeners = new Set<() => void>();
let cached: readonly FlashShelfEntry[] | null = null;
/** 이 탭에서 연 카드 원본 — 새로고침하면 비워진다 */
const stackById = new Map<string, StackItem>();

function load(): readonly FlashShelfEntry[] {
  if (cached) return cached;
  if (typeof window === "undefined") return EMPTY;
  try {
    cached = parseFlashShelf(window.localStorage.getItem(FLASH_SHELF_STORAGE_KEY));
  } catch {
    cached = EMPTY;
  }
  return cached;
}

export function getFlashShelf(): readonly FlashShelfEntry[] {
  return load();
}

export function getFlashShelfStackItem(id: string): StackItem | undefined {
  return stackById.get(id);
}

/** 우측 창에서 카드를 열었을 때 부른다 */
export function pushFlashShelf(item: StackItem, now: number = Date.now()): void {
  stackById.set(item.id, item);
  if (stackById.size > FLASH_SHELF_MAX * 2) {
    const first = stackById.keys().next().value;
    if (first !== undefined) stackById.delete(first);
  }
  const current = load();
  const next = addFlashShelfEntry(current, flashShelfEntryFromStackItem(item, now));
  if (next === current) return;
  cached = next;
  try {
    window.localStorage.setItem(FLASH_SHELF_STORAGE_KEY, JSON.stringify({ version: 1, entries: next }));
  } catch {
    /* 저장이 막혀도 이 탭에서는 계속 쓴다 */
  }
  for (const listener of [...listeners]) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key !== FLASH_SHELF_STORAGE_KEY) return;
    cached = null;
    listener();
  };
  if (typeof window !== "undefined") window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined") window.removeEventListener("storage", onStorage);
  };
}

export function useFlashShelf(): readonly FlashShelfEntry[] {
  return useSyncExternalStore(subscribe, getFlashShelf, () => EMPTY);
}

/** 테스트용 */
export function resetFlashShelfForTest(): void {
  cached = null;
  stackById.clear();
  listeners.clear();
}
