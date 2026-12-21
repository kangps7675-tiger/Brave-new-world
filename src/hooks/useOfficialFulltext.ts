"use client";

import { useEffect, useState } from "react";

/**
 * A4 공식 원문 창이 원문 HTML 페이지의 전문을 `/api/official-docs/fulltext`에서 한 번 받아 둔다.
 * 같은 원문 주소는 모듈 캐시로 재사용하고, 동시에 열린 창은 진행 중인 약속 하나를 나눠 쓴다.
 * 서버가 호스트 화이트리스트·타임아웃·대용량을 막고, 실패하면 화면은 기존 발췌를 그대로 보여 준다.
 */
export type OfficialFulltextStatus = "idle" | "loading" | "ready" | "unavailable";

export type OfficialFulltextState = {
  status: OfficialFulltextStatus;
  text: string;
  truncated: boolean;
  chars: number;
};

export const OFFICIAL_FULLTEXT_EMPTY: OfficialFulltextState = { status: "idle", text: "", truncated: false, chars: 0 };

const READY_TTL_MS = 30 * 60_000;
const FAILURE_TTL_MS = 60_000;

/** 이보다 긴 발췌가 이미 있으면 전문을 다시 받지 않는다(이미 전문에 가까운 기록) */
export const FULLTEXT_SKIP_EXCERPT_CHARS = 2_000;

type CacheEntry = { at: number; state: OfficialFulltextState };
const cache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<OfficialFulltextState>>();

/** 모달이 전문을 요청해도 되는 주소인지 — PDF와 http(s)가 아닌 주소는 건너뛴다. 호스트 검사는 서버가 한다 */
export function officialFulltextClientUrl(raw: string | null | undefined): string | null {
  const value = (raw ?? "").trim();
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (/\.pdf$/i.test(url.pathname)) return null;
    return url.toString();
  } catch {
    return null;
  }
}

function freshEntry(url: string): OfficialFulltextState | null {
  const hit = cache.get(url);
  if (!hit) return null;
  const ttl = hit.state.status === "ready" ? READY_TTL_MS : FAILURE_TTL_MS;
  if (Date.now() - hit.at >= ttl) {
    cache.delete(url);
    return null;
  }
  return hit.state;
}

function load(url: string): Promise<OfficialFulltextState> {
  const hit = freshEntry(url);
  if (hit) return Promise.resolve(hit);
  const running = inflight.get(url);
  if (running) return running;

  const promise = fetch(`/api/official-docs/fulltext?url=${encodeURIComponent(url)}`, { cache: "no-store" })
    .then(async (res) => {
      const json = (await res.json().catch(() => null)) as
        | { ok?: boolean; text?: unknown; truncated?: unknown; chars?: unknown }
        | null;
      if (res.ok && json?.ok === true && typeof json.text === "string" && json.text.trim()) {
        const state: OfficialFulltextState = {
          status: "ready",
          text: json.text,
          truncated: json.truncated === true,
          chars: typeof json.chars === "number" ? json.chars : json.text.length,
        };
        cache.set(url, { at: Date.now(), state });
        return state;
      }
      const state: OfficialFulltextState = { ...OFFICIAL_FULLTEXT_EMPTY, status: "unavailable" };
      cache.set(url, { at: Date.now(), state });
      return state;
    })
    .catch(() => {
      const state: OfficialFulltextState = { ...OFFICIAL_FULLTEXT_EMPTY, status: "unavailable" };
      cache.set(url, { at: Date.now(), state });
      return state;
    })
    .finally(() => {
      inflight.delete(url);
    });
  inflight.set(url, promise);
  return promise;
}

export function useOfficialFulltext(
  url: string | null | undefined,
  opts: { enabled: boolean; excerptChars?: number },
): OfficialFulltextState {
  const target =
    opts.enabled && (opts.excerptChars ?? 0) < FULLTEXT_SKIP_EXCERPT_CHARS ? officialFulltextClientUrl(url) : null;

  const [state, setState] = useState<OfficialFulltextState>(() => {
    if (!target) return OFFICIAL_FULLTEXT_EMPTY;
    return freshEntry(target) ?? { ...OFFICIAL_FULLTEXT_EMPTY, status: "loading" };
  });

  useEffect(() => {
    if (!target) {
      setState(OFFICIAL_FULLTEXT_EMPTY);
      return undefined;
    }
    const hit = freshEntry(target);
    if (hit) {
      setState(hit);
      return undefined;
    }
    let alive = true;
    setState({ ...OFFICIAL_FULLTEXT_EMPTY, status: "loading" });
    void load(target).then((next) => {
      if (alive) setState(next);
    });
    return () => {
      alive = false;
    };
  }, [target]);

  return state;
}

/** 테스트 전용 */
export function __resetOfficialFulltextClientCacheForTests(): void {
  cache.clear();
  inflight.clear();
}
