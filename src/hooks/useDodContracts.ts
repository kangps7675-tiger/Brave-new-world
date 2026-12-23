"use client";

import { useEffect, useState } from "react";
import type { DodContractsFeedPayload } from "@/lib/dodContracts";

/**
 * `/api/dod-contracts`(war.gov 일일 공고 + USAspending.gov 조달 계약 + SAM.gov 상태)를 한 번 받아
 * 모듈 안에 5분 캐시한다. 국방부 탭의 「최근 DoD 조달 계약」 줄이 쓴다.
 * 실패하면 빈 목록을 지어내지 않고 상태만 unavailable로 둔다(다음 60초 뒤 다시 시도).
 */
const TTL_MS = 5 * 60_000;
const FAIL_TTL_MS = 60_000;

let cache: { at: number; payload: DodContractsFeedPayload } | null = null;
let failedAt = 0;
let inflight: Promise<DodContractsFeedPayload | null> | null = null;

export type DodContractsLoadStatus = "loading" | "ok" | "unavailable";

function load(): Promise<DodContractsFeedPayload | null> {
  if (cache && Date.now() - cache.at < TTL_MS) return Promise.resolve(cache.payload);
  if (Date.now() - failedAt < FAIL_TTL_MS) return Promise.resolve(null);
  inflight ??= fetch("/api/dod-contracts", { cache: "no-store" })
    .then((res) => (res.ok ? (res.json() as Promise<DodContractsFeedPayload>) : null))
    .then((json) => {
      if (!json || typeof json !== "object" || !Array.isArray(json.items)) {
        failedAt = Date.now();
        return null;
      }
      cache = { at: Date.now(), payload: json };
      return json;
    })
    .catch(() => {
      failedAt = Date.now();
      return null;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

export function resetDodContractsCacheForTest(): void {
  cache = null;
  failedAt = 0;
  inflight = null;
}

export function useDodContracts(enabled = true): {
  payload: DodContractsFeedPayload | null;
  status: DodContractsLoadStatus;
} {
  const [state, setState] = useState<{
    payload: DodContractsFeedPayload | null;
    status: DodContractsLoadStatus;
  }>(() => (cache ? { payload: cache.payload, status: "ok" } : { payload: null, status: "loading" }));
  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    void load().then((payload) => {
      if (!alive) return;
      setState({ payload, status: payload ? "ok" : "unavailable" });
    });
    return () => {
      alive = false;
    };
  }, [enabled]);
  return state;
}
