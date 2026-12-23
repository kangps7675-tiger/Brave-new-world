"use client";

import { useEffect, useState } from "react";
import type { MacroSignalsPayload } from "@/lib/macro/types";

/**
 * 매크로 신호 한 벌(금리 경로·금리차·원자재 시세)을 화면에서 한 번만 받는다.
 *
 * 패널을 닫았다 열어도 5분 안에는 서버를 다시 부르지 않는다. 세 갈래는 서버에서 이미 각자
 * 캐시(폴리마켓 10분·FRED 3시간·시세 12분)를 두므로, 이 캐시는 화면 왕복만 줄인다.
 */

const TTL_MS = 5 * 60_000;

let cache: { at: number; payload: MacroSignalsPayload } | null = null;
let inflight: Promise<MacroSignalsPayload | null> | null = null;

async function fetchSignals(): Promise<MacroSignalsPayload | null> {
  try {
    const res = await fetch("/api/macro-signals", { cache: "no-store" });
    if (!res.ok) return null;
    const json = (await res.json()) as MacroSignalsPayload;
    if (!json || typeof json !== "object" || !json.ratePath || !json.spread) return null;
    return json;
  } catch {
    return null;
  }
}

export function resetMacroSignalsCacheForTest(): void {
  cache = null;
  inflight = null;
}

export function useMacroSignals(): {
  payload: MacroSignalsPayload | null;
  loading: boolean;
} {
  const cached = cache && Date.now() - cache.at < TTL_MS ? cache.payload : null;
  const [payload, setPayload] = useState<MacroSignalsPayload | null>(cached);
  const [loading, setLoading] = useState(cached === null);

  useEffect(() => {
    if (cache && Date.now() - cache.at < TTL_MS) {
      setPayload(cache.payload);
      setLoading(false);
      return undefined;
    }
    let alive = true;
    if (!inflight) {
      inflight = fetchSignals().then((value) => {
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
  }, []);

  return { payload, loading };
}
