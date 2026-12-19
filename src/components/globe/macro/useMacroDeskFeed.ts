"use client";

import { useEffect, useState } from "react";
import type { MacroDeskPayload } from "@/lib/macroDeskSignals";

/**
 * 기관 매크로 데스크 응답 하나를 화면에서 한 번만 받는다.
 *
 * 패널을 닫았다 열어도 10분 안에는 서버를 다시 부르지 않는다. 서버는 30분 캐시하고
 * 원천(FRED·Yahoo·Treasury·NY Fed)은 하루 한 번 안팎으로 갱신되므로 이 캐시는
 * 화면 왕복만 줄인다. 받지 못한 응답은 담지 않아 다음에 열 때 다시 묻는다.
 */

const TTL_MS = 10 * 60_000;

let cache: { at: number; payload: MacroDeskPayload } | null = null;
let inflight: Promise<MacroDeskPayload | null> | null = null;

async function fetchMacroDesk(): Promise<MacroDeskPayload | null> {
  try {
    const res = await fetch("/api/macro-desk", { cache: "no-store" });
    if (!res.ok) return null;
    const json = (await res.json()) as MacroDeskPayload;
    if (!json || typeof json !== "object" || !Array.isArray(json.indicators)) return null;
    return json;
  } catch {
    return null;
  }
}

export function resetMacroDeskFeedCacheForTest(): void {
  cache = null;
  inflight = null;
}

export function useMacroDeskFeed(
  /** false면 아직 부르지 않는다 — 접힌 줄·첫 화면 뒤로 미룰 때 */
  enabled: boolean = true,
): { payload: MacroDeskPayload | null; loading: boolean } {
  const cached = cache && Date.now() - cache.at < TTL_MS ? cache.payload : null;
  const [payload, setPayload] = useState<MacroDeskPayload | null>(cached);
  const [loading, setLoading] = useState(cached === null);

  useEffect(() => {
    if (!enabled) return undefined;
    if (cache && Date.now() - cache.at < TTL_MS) {
      setPayload(cache.payload);
      setLoading(false);
      return undefined;
    }
    let alive = true;
    if (!inflight) {
      inflight = fetchMacroDesk().then((value) => {
        inflight = null;
        if (value) cache = { at: Date.now(), payload: value };
        return value;
      });
    }
    void inflight.then((value) => {
      if (!alive) return;
      setPayload(value);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [enabled]);

  return { payload, loading };
}
