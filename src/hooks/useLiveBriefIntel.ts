"use client";

/**
 * 실시간 논문형 심층 보고서의 원재료(`TraderIntelRaw`)를 사이트 읽기 API에서 받아 온다.
 *
 * 트레이더 인텔리전스 메일(`traderBriefLoad`)과 같은 로더를 쓴다 — 예측시장 급변, 그 급변의 근거(보도·큰손),
 * 해협 통과량·EU 가스 저장고·전력 도매가·연준 순유동성·MOVE·국채 입찰, 1등급 공식 원문.
 * 한 번 받아 5분 동안 기억하고, 열 때마다 다시 부르지 않는다. 실패하면 raw는 null이고 화면은 아카이브를 안내한다.
 */

import { useEffect, useState } from "react";
import { loadTraderIntelRaw } from "@/lib/insight/traderBriefLoad";
import type { TraderIntelRaw } from "@/lib/insight/traderBrief";

const TTL_MS = 5 * 60_000;

export type LiveIntelState = {
  raw: TraderIntelRaw | null;
  now: number;
  state: "loading" | "ready" | "failed";
};

let cache: { at: number; raw: TraderIntelRaw; now: number } | null = null;
let inflight: Promise<{ raw: TraderIntelRaw | null; now: number }> | null = null;

function load(): Promise<{ raw: TraderIntelRaw | null; now: number }> {
  if (cache && Date.now() - cache.at < TTL_MS) return Promise.resolve({ raw: cache.raw, now: cache.now });
  if (inflight) return inflight;
  const now = Date.now();
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const request = loadTraderIntelRaw({
    base: origin,
    now,
    fetchImpl: fetch.bind(window),
    retryDelayMs: 300,
  })
    .then((raw) => {
      const any =
        (raw.polymarket !== null && raw.polymarket !== undefined) ||
        (raw.portwatch !== null && raw.portwatch !== undefined) ||
        (raw.officialRecords !== null && raw.officialRecords !== undefined);
      if (any) cache = { at: Date.now(), raw, now };
      return { raw: any ? raw : null, now };
    })
    .catch(() => ({ raw: null, now }))
    .finally(() => {
      inflight = null;
    });
  inflight = request;
  return request;
}

export function useLiveBriefIntel(enabled = true): LiveIntelState {
  const [value, setValue] = useState<LiveIntelState>(() =>
    cache ? { raw: cache.raw, now: cache.now, state: "ready" } : { raw: null, now: Date.now(), state: "loading" },
  );

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    void load().then(({ raw, now }) => {
      if (!alive) return;
      setValue({ raw, now, state: raw ? "ready" : "failed" });
    });
    return () => {
      alive = false;
    };
  }, [enabled]);

  return value;
}
