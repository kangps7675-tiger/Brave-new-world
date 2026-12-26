/**
 * 마지막으로 고른 「모드 선택」 기억과 `?mode=` 주소 파라미터 — 순수 계산 + 안전한 저장.
 *
 * 규칙(2026-12-26, 필성 지시):
 *  - URL 쿼리 `?mode=trader`(또는 `observe`, `tactical`)가 있으면 localStorage보다 우선한다.
 *  - 쿼리가 없으면 localStorage에 저장된 마지막 선택 모드를 복원한다.
 *  - 첫 방문(쿼리 없음 · 저장값 없음)이면 기존 기본값 `observe`.
 *  - 모드를 고르면 localStorage에 저장하고 주소의 `mode` 파라미터도 맞춘다(관측이면 지운다).
 *    그래서 트레이더 상황판을 보고 있는 주소를 그대로 북마크하면 `?mode=trader`로 다시 열린다.
 *
 * localStorage 접근은 try/catch로 감싼다(사파리 프라이빗 모드·용량 초과·SSR에서도 터지지 않게).
 */

import { GLOBE_MODE_IDS, type GlobeModeId } from "@/lib/globeModes";

export const GLOBE_MODE_STORAGE_KEY = "cv-globe-mode-v1";
export const GLOBE_MODE_QUERY_KEY = "mode";

type StorageLike = Pick<Storage, "getItem" | "setItem">;

export type InitialGlobeModeSource = "query" | "storage" | "default";

export type InitialGlobeMode = {
  mode: GlobeModeId;
  source: InitialGlobeModeSource;
};

/** 문자열 하나를 모드 id로 — 모르는 값이면 null */
export function parseGlobeModeId(value: string | null | undefined): GlobeModeId | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase();
  if (!normalized) return null;
  return (GLOBE_MODE_IDS as readonly string[]).includes(normalized)
    ? (normalized as GlobeModeId)
    : null;
}

/** 주소 쿼리 문자열(`?mode=trader`)에서 모드를 꺼낸다. 없거나 모르는 값이면 null */
export function globeModeFromSearch(search: string | null | undefined): GlobeModeId | null {
  if (!search) return null;
  try {
    const raw = new URLSearchParams(search).get(GLOBE_MODE_QUERY_KEY);
    return parseGlobeModeId(raw);
  } catch {
    return null;
  }
}

function defaultStorage(): StorageLike | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

/** 저장된 마지막 선택 모드. 없거나 모르는 값이면 null */
export function readStoredGlobeMode(storage?: StorageLike | null): GlobeModeId | null {
  const target = storage === undefined ? defaultStorage() : storage;
  if (!target) return null;
  try {
    return parseGlobeModeId(target.getItem(GLOBE_MODE_STORAGE_KEY));
  } catch {
    return null;
  }
}

/** 마지막 선택 모드를 저장한다. 저장할 수 없으면 false */
export function writeStoredGlobeMode(mode: GlobeModeId, storage?: StorageLike | null): boolean {
  const target = storage === undefined ? defaultStorage() : storage;
  if (!target) return false;
  try {
    target.setItem(GLOBE_MODE_STORAGE_KEY, mode);
    return true;
  } catch {
    return false;
  }
}

/**
 * 첫 화면에 복원할 모드 — 쿼리 > 저장값 > 기본값(observe) 순서.
 * 저장소를 못 읽어도 기본값 observe로 떨어진다.
 */
export function resolveInitialGlobeMode(
  search: string | null | undefined,
  storage?: StorageLike | null,
): InitialGlobeMode {
  const fromQuery = globeModeFromSearch(search);
  if (fromQuery) return { mode: fromQuery, source: "query" };
  const stored = readStoredGlobeMode(storage);
  if (stored) return { mode: stored, source: "storage" };
  return { mode: "observe", source: "default" };
}

/**
 * 주소 문자열에 모드 쿼리를 맞춘 새 경로. 관측이면 `mode` 파라미터를 지운다.
 * 다른 쿼리·해시는 그대로 둔다. URL이 아니면 null.
 */
export function urlWithGlobeMode(href: string, mode: GlobeModeId): string | null {
  try {
    const url = new URL(href);
    if (mode === "observe") url.searchParams.delete(GLOBE_MODE_QUERY_KEY);
    else url.searchParams.set(GLOBE_MODE_QUERY_KEY, mode);
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}

/** 지금 주소의 `mode` 파라미터를 모드에 맞춘다(기록은 남기지 않는다). 바뀌었으면 true */
export function syncGlobeModeUrl(mode: GlobeModeId): boolean {
  if (typeof window === "undefined") return false;
  try {
    const before = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    const next = urlWithGlobeMode(window.location.href, mode);
    if (!next || next === before) return false;
    window.history.replaceState(null, "", next);
    return true;
  } catch {
    return false;
  }
}

/** 모드를 골랐을 때 한 번에 — 저장하고 주소도 맞춘다 */
export function rememberGlobeMode(mode: GlobeModeId): void {
  writeStoredGlobeMode(mode);
  syncGlobeModeUrl(mode);
}
