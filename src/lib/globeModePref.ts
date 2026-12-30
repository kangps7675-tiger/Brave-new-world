/**
 * 마지막으로 고른 「모드 선택」 기억과 `?mode=` 주소 파라미터 — 순수 계산 + 안전한 저장.
 *
 * 규칙(2026-12-26, 필성 지시):
 *  - URL 쿼리 `?mode=trader`(또는 `observe`, `tactical`)가 있으면 그 모드로 연다(누가 보낸 링크).
 *  - 쿼리가 없으면 첫 방문이든 재방문이든 무조건 1번 시장(트레이딩 창)으로 연다(2026-12-30 필성 지시).
 *    저장된 마지막 모드는 첫 화면을 고르는 데 쓰지 않는다(전술창 재방문 정착 같은 다른 곳은 그대로 읽는다).
 *  - 모드를 고르면 localStorage에 저장하고 주소의 `mode` 파라미터는 지운다 — 새로고침해도 1번으로 열린다.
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

/** 첫 화면 기본 모드 — 1번 시장(트레이딩 창). 2026-12-30 필성 지시 「첫화면 무조건 1번 트레이딩 창으로」 */
export const FIRST_SCREEN_GLOBE_MODE: GlobeModeId = "trader";

/**
 * 첫 화면에 열 모드 — 주소 `?mode=`(누가 보낸 링크)만 따르고, 없으면 무조건 1번 시장.
 * 저장된 마지막 모드와 기기 판정은 보지 않는다(2026-12-30 필성 지시).
 * `storage` 인자는 옛 호출부 호환용이고 쓰지 않는다.
 */
export function resolveInitialGlobeMode(
  search: string | null | undefined,
  _storage?: StorageLike | null,
): InitialGlobeMode {
  const fromQuery = globeModeFromSearch(search);
  if (fromQuery) return { mode: fromQuery, source: "query" };
  return { mode: FIRST_SCREEN_GLOBE_MODE, source: "default" };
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

/** 지금 주소에서 `mode` 파라미터를 지운다(기록은 남기지 않는다). 바뀌었으면 true */
export function clearGlobeModeUrl(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has(GLOBE_MODE_QUERY_KEY)) return false;
    url.searchParams.delete(GLOBE_MODE_QUERY_KEY);
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
    return true;
  } catch {
    return false;
  }
}

/**
 * 모드를 골랐을 때 한 번에 — 저장하고 주소의 `mode`는 지운다.
 * 첫 화면은 무조건 1번 시장이라, 주소에 모드를 남기면 새로고침 때 그 모드로 열려 버린다(2026-12-30).
 */
export function rememberGlobeMode(mode: GlobeModeId): void {
  writeStoredGlobeMode(mode);
  clearGlobeModeUrl();
}
