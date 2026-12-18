"use client";

import { useEffect, useState } from "react";
import type { CentralBankFeedPayload } from "@/lib/centralBankFeed";

/**
 * 중앙은행 직통 발표 한 벌을 화면에서 한 번만 받는다.
 *
 * 패널을 닫았다 열어도 5분 안에는 서버를 다시 부르지 않는다. 서버도 5분 캐시를 두므로
 * 이 캐시는 화면 왕복만 줄인다. 실패한 응답은 담지 않아 다음에 열 때 다시 묻는다.
 */

const TTL_MS = 5 * 60_000;

let cache: { at: number; payload: CentralBankFeedPayload } | null = null;
let inflight: Promise<CentralBankFeedPayload | null> | null = null;

async function fetchCentralBanks(): Promise<CentralBankFeedPayload | null> {
  try {
    const res = await fetch("/api/central-banks", { cache: "no-store" });
    if (!res.ok) return null;
    const json = (await res.json()) as CentralBankFeedPayload;
    if (!json || typeof json !== "object" || !Array.isArray(json.items)) return null;
    return json;
  } catch {
    return null;
  }
}

export function resetCentralBankFeedCacheForTest(): void {
  cache = null;
  inflight = null;
}

export function useCentralBankFeed(): {
  payload: CentralBankFeedPayload | null;
  loading: boolean;
} {
  const cached = cache && Date.now() - cache.at < TTL_MS ? cache.payload : null;
  const [payload, setPayload] = useState<CentralBankFeedPayload | null>(cached);
  const [loading, setLoading] = useState(cached === null);

  useEffect(() => {
    if (cache && Date.now() - cache.at < TTL_MS) {
      setPayload(cache.payload);
      setLoading(false);
      return undefined;
    }
    let alive = true;
    if (!inflight) {
      inflight = fetchCentralBanks().then((value) => {
        inflight = null;
        if (value && value.ok) cache = { at: Date.now(), payload: value };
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
