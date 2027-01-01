/**
 * 하이라이트 자동 투어 — 지난 24시간 «확인·유력으로 올라간» 실제 승급 기록을 localStorage에 남기고,
 * 그중 좌표가 있는 것만 차례로 비춘다.
 *
 * 세션 기록만 있고 지난 기록이 사라지던 문제를 고친다. 승급이 실제로 일어난 시각이 아니라
 * 이 브라우저가 승급을 처음 감지한 시각(`upgrade.at`)을 쓴다. 좌표가 없거나 깨진 승급은 투어에 넣지 않는다.
 * 기록은 서버로 보내지 않고 이 브라우저에만 둔다.
 */

import type { VerdictUpgrade } from "@/lib/verdictUpgradeBurst";
import { isValidFxPoint } from "./bus";

export type HighlightRecord = {
  id: string;
  title: string;
  lat: number;
  lng: number;
  to: "confirmed" | "likely";
  /** 승급을 감지한 시각 (epoch ms) */
  at: number;
};

export const HIGHLIGHT_WINDOW_MS = 24 * 3_600_000;
export const HIGHLIGHT_MAX = 24;
export const HIGHLIGHT_TOUR_MAX = 8;
export const HIGHLIGHT_TOUR_ZOOM = 4.3;
export const HIGHLIGHT_TOUR_DWELL_MS = 5_200;
export const HIGHLIGHT_TOUR_EASE_MS = 1_400;
export const HIGHLIGHT_STORAGE_KEY = "ccg_globe_hl_v1";
export const HIGHLIGHT_TOUR_KEY = "ccg_globe_hl_tour_v1";

type StorageLike = Pick<Storage, "getItem" | "setItem">;

function defaultStorage(): StorageLike | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is HighlightRecord {
  if (!value || typeof value !== "object") return false;
  const r = value as Partial<HighlightRecord>;
  return (
    typeof r.id === "string" &&
    r.id.length > 0 &&
    typeof r.title === "string" &&
    (r.to === "confirmed" || r.to === "likely") &&
    typeof r.at === "number" &&
    Number.isFinite(r.at) &&
    isValidFxPoint(r.lat, r.lng)
  );
}

/** 저장소에서 읽어 24시간 창 안의 유효한 기록만 최신순으로 돌려준다 */
export function readHighlightRecords(now: number = Date.now(), storage: StorageLike | null = defaultStorage()): HighlightRecord[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(HIGHLIGHT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(isRecord)
      .filter((r) => now - r.at >= 0 && now - r.at <= HIGHLIGHT_WINDOW_MS)
      .sort((a, b) => b.at - a.at)
      .slice(0, HIGHLIGHT_MAX);
  } catch {
    return [];
  }
}

/** 승급 하나를 기록에 더한다. 확인·유력 승급이 아니거나 좌표가 없으면 아무것도 하지 않는다 */
export function appendHighlightRecord(
  upgrade: Pick<VerdictUpgrade, "id" | "title" | "to" | "lat" | "lng" | "at"> | null | undefined,
  records: readonly HighlightRecord[],
  now: number = Date.now(),
  storage: StorageLike | null = defaultStorage(),
): { records: HighlightRecord[]; added: boolean } {
  if (!upgrade) return { records: [...records], added: false };
  if (upgrade.to !== "confirmed" && upgrade.to !== "likely") return { records: [...records], added: false };
  if (!isValidFxPoint(upgrade.lat, upgrade.lng)) return { records: [...records], added: false };
  if (typeof upgrade.id !== "string" || upgrade.id.length === 0) return { records: [...records], added: false };
  const at = Number.isFinite(upgrade.at) ? upgrade.at : now;
  const entry: HighlightRecord = {
    id: upgrade.id,
    title: typeof upgrade.title === "string" ? upgrade.title.slice(0, 200) : "",
    lat: upgrade.lat as number,
    lng: upgrade.lng as number,
    to: upgrade.to,
    at,
  };
  const next = [entry, ...records.filter((r) => !(r.id === entry.id && r.to === entry.to && r.at === entry.at))]
    .filter((r) => now - r.at >= 0 && now - r.at <= HIGHLIGHT_WINDOW_MS)
    .sort((a, b) => b.at - a.at)
    .slice(0, HIGHLIGHT_MAX);
  try {
    storage?.setItem(HIGHLIGHT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* 저장이 막혀도 이번 화면 기록은 남는다 */
  }
  return { records: next, added: true };
}

/** 투어 순서 — 좌표가 있는 24시간 안 기록을 확인 먼저, 같으면 최신순. 최대 8곳 */
export function planHighlightTour(records: readonly HighlightRecord[], now: number = Date.now()): HighlightRecord[] {
  return records
    .filter((r) => isRecord(r) && now - r.at >= 0 && now - r.at <= HIGHLIGHT_WINDOW_MS)
    .sort((a, b) => (a.to === b.to ? b.at - a.at : a.to === "confirmed" ? -1 : 1))
    .slice(0, HIGHLIGHT_TOUR_MAX);
}

/* ── 컴포넌트 밖 저장소 ───────────────────────────────────────────── */

let snapshot: HighlightRecord[] | null = null;
const recordListeners = new Set<() => void>();
let tourEnabled: boolean | null = null;
const tourListeners = new Set<() => void>();

function notify(listeners: Set<() => void>) {
  for (const l of [...listeners]) {
    try {
      l();
    } catch {
      /* 구독자 오류 무시 */
    }
  }
}

export function getHighlightRecords(now: number = Date.now()): HighlightRecord[] {
  if (snapshot == null) snapshot = readHighlightRecords(now);
  return snapshot;
}

/** 저장소에 있던 기록을 다시 읽는다(다른 탭이 남긴 것 포함) */
export function refreshHighlightRecords(now: number = Date.now()): HighlightRecord[] {
  snapshot = readHighlightRecords(now);
  notify(recordListeners);
  return snapshot;
}

export function recordHighlightFromUpgrade(
  upgrade: Pick<VerdictUpgrade, "id" | "title" | "to" | "lat" | "lng" | "at">,
  now: number = Date.now(),
): boolean {
  const base = getHighlightRecords(now);
  const { records, added } = appendHighlightRecord(upgrade, base, now);
  if (!added) return false;
  snapshot = records;
  notify(recordListeners);
  return true;
}

export function subscribeHighlightRecords(listener: () => void): () => void {
  recordListeners.add(listener);
  return () => {
    recordListeners.delete(listener);
  };
}

export function getHighlightTourEnabled(): boolean {
  if (tourEnabled == null) {
    try {
      tourEnabled = defaultStorage()?.getItem(HIGHLIGHT_TOUR_KEY) === "1";
    } catch {
      tourEnabled = false;
    }
  }
  return tourEnabled;
}

export function setHighlightTourEnabled(value: boolean): void {
  tourEnabled = value;
  try {
    defaultStorage()?.setItem(HIGHLIGHT_TOUR_KEY, value ? "1" : "0");
  } catch {
    /* 저장 실패해도 이번 화면은 동작한다 */
  }
  notify(tourListeners);
}

export function subscribeHighlightTour(listener: () => void): () => void {
  tourListeners.add(listener);
  return () => {
    tourListeners.delete(listener);
  };
}

export function resetHighlightsForTest(): void {
  snapshot = null;
  tourEnabled = null;
  recordListeners.clear();
  tourListeners.clear();
}
