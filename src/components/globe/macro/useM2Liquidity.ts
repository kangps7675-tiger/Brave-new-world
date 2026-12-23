"use client";

import { useEffect, useState } from "react";
import type { M2LiquidityPayload } from "@/lib/m2Liquidity";

/**
 * M2 유동성 한 벌 — `/api/m2-liquidity`를 한 번만 받아 둔다.
 *
 * M2SL은 월 1회 갱신이라 화면에서는 30분 안에 다시 서버를 부르지 않는다.
 * 받은 값이 ok일 때만 담아 두고, 실패한 응답은 다음에 다시 묻는다.
 */

const TTL_MS = 30 * 60_000;

let cache: { at: number; payload: M2LiquidityPayload } | null = null;
let inflight: Promise<M2LiquidityPayload | null> | null = null;

async function fetchPayload(): Promise<M2LiquidityPayload | null> {
  try {
    const res = await fetch("/api/m2-liquidity", { cache: "no-store" });
    if (!res.ok) return null;
    const json = (await res.json()) as M2LiquidityPayload;
    if (!json || typeof json !== "object" || json.seriesId !== "M2SL") return null;
    if (json.ok) cache = { at: Date.now(), payload: json };
    return json;
  } catch {
    return null;
  }
}

export function resetM2LiquidityFeedCacheForTest(): void {
  cache = null;
  inflight = null;
}

export function useM2Liquidity(
  /** false면 아직 부르지 않는다 — 접힌 줄·첫 화면 뒤로 미룰 때 */
  enabled: boolean = true,
): { payload: M2LiquidityPayload | null; loading: boolean } {
  const cached = cache && Date.now() - cache.at < TTL_MS ? cache.payload : null;
  const [payload, setPayload] = useState<M2LiquidityPayload | null>(cached);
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
      inflight = fetchPayload().finally(() => {
        inflight = null;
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
