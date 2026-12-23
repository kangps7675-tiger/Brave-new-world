/**
 * 폴링 응답을 내용으로 비교해 같은 값이면 state를 그대로 둔다.
 *
 * 서버는 같은 내용이어도 `fetchedAt` 같은 시각 필드를 매번 새로 붙여 내려준다.
 * 그대로 setState하면 참조가 바뀌어 대시보드·지구본·GeoJSON이 통째로 다시 돈다.
 * 비교용 헬퍼를 모아 두고 폴링 훅들이 같은 규칙을 쓰게 한다.
 */

import type { LiveuamapFeedPayload } from "@/lib/liveuamap/types";
import type { NewsStreamPayload } from "@/lib/news/types";

/** 빈 목록은 이 상수를 같이 쓴다 — 내용이 없을 때도 새 배열 참조를 만들지 않는다 */
export const EMPTY: never[] = Object.freeze([]) as unknown as never[];

export type StackItemLike = { at: number };

/** 키 순서와 상관없이 같은 내용이면 같은 문자열이 나온다 */
export function stableStringify(value: unknown): string {
  const seen = new WeakSet<object>();
  const walk = (v: unknown): string => {
    if (v === null || v === undefined) return "null";
    const t = typeof v;
    if (t === "number") return Number.isFinite(v as number) ? JSON.stringify(v) : "null";
    if (t === "string" || t === "bigint") return JSON.stringify(String(v));
    if (t === "boolean") return v ? "true" : "false";
    if (t === "function" || t === "symbol") return "null";
    if (Array.isArray(v)) {
      if (seen.has(v)) return "null";
      seen.add(v);
      const out = `[${v.map((item) => walk(item)).join(",")}]`;
      seen.delete(v);
      return out;
    }
    if (t === "object") {
      const obj = v as Record<string, unknown>;
      if (seen.has(obj)) return "null";
      seen.add(obj);
      const keys = Object.keys(obj)
        .filter((key) => obj[key] !== undefined)
        .sort();
      const out = `{${keys.map((key) => `${JSON.stringify(key)}:${walk(obj[key])}`).join(",")}}`;
      seen.delete(obj);
      return out;
    }
    return "null";
  };
  return walk(value);
}

export function sameContent(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  return stableStringify(a) === stableStringify(b);
}

export function omitTopLevelKeys(
  value: Record<string, unknown>,
  keys: readonly string[],
): Record<string, unknown> {
  const omit = new Set(keys);
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    if (!omit.has(key)) out[key] = item;
  }
  return out;
}

export function sameContentIgnoringKeys(a: unknown, b: unknown, keys: readonly string[]): boolean {
  if (Object.is(a, b)) return true;
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object") {
    return sameContent(a, b);
  }
  if (Array.isArray(a) || Array.isArray(b)) return sameContent(a, b);
  return sameContent(
    omitTopLevelKeys(a as Record<string, unknown>, keys),
    omitTopLevelKeys(b as Record<string, unknown>, keys),
  );
}

export function emptyArray<T>(): T[] {
  return EMPTY as unknown as T[];
}

/** 응답이 비었으면 매번 새 [] 대신 공용 EMPTY를 돌려준다 */
export function reuseEmpty<T>(next: readonly T[] | null | undefined): T[] {
  return next && next.length > 0 ? (next as T[]) : emptyArray<T>();
}

export function dedupeContent<T>(prev: T, next: T): T {
  return sameContent(prev, next) ? prev : next;
}

/**
 * LiveUA 피드 — `fetchedAt`·`budget`처럼 매번 달라지는 껍데기는 빼고
 * 화면에 쓰이는 events·status·source·error·fallback만 비교한다.
 */
export function sameLiveuaFeedContent(
  prev: LiveuamapFeedPayload | null,
  next: LiveuamapFeedPayload | null,
): boolean {
  if (prev === next) return true;
  if (!prev || !next) return false;
  return (
    prev.status === next.status &&
    prev.source === next.source &&
    prev.error === next.error &&
    sameContent(prev.events ?? [], next.events ?? []) &&
    sameContent(prev.fallback ?? null, next.fallback ?? null)
  );
}

/**
 * news-stream — `fetchedAt`만 빼고 비교한다.
 * 「모으는 중」(pending) 응답은 내용이 같아도 일부러 새 값으로 돌려줘
 * 짧은 재시도 타이머가 다음 번에도 다시 걸리게 한다.
 */
export function sameNewsStreamPayload(
  prev: NewsStreamPayload | null,
  next: NewsStreamPayload | null,
): boolean {
  if (prev === next) return true;
  if (!prev || !next) return false;
  if (prev.pending || next.pending) return false;
  return sameContentIgnoringKeys(
    prev as unknown as Record<string, unknown>,
    next as unknown as Record<string, unknown>,
    ["fetchedAt"],
  );
}

/** 수신함 「새 속보」 기준 시각 — 30분 창을 넘기는 가장 이른 시각(ms). 없으면 null */
export function nextFreshExpiry(
  items: readonly StackItemLike[],
  nowMs: number,
  windowMs: number,
): number | null {
  let next: number | null = null;
  for (const item of items) {
    const expiry = item.at + windowMs;
    if (expiry <= nowMs) continue;
    if (next == null || expiry < next) next = expiry;
  }
  return next;
}
