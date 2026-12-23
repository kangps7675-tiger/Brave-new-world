"use client";

import { useEffect, useState } from "react";
import type { CftcCotPayload } from "@/lib/cftcCot";
import type { DollarLiquidityPayload } from "@/lib/dollarLiquidity";
import type { TreasuryAuctionsPayload } from "@/lib/treasuryAuctions";

/**
 * 달러 유동성·COT·미 국채 입찰 세 응답을 화면에서 한 번만 받는다.
 *
 * 패널을 닫았다 열어도 10분 안에는 서버를 다시 부르지 않는다. 서버는 유동성·국채 입찰을 30분,
 * COT를 6시간 캐시하므로 이 캐시는 화면 왕복만 줄인다. 셋 다 실패한 응답은 담지 않아
 * 다음에 열 때 다시 묻는다. 하나만 받으면 받은 것만 싣는다.
 */

const TTL_MS = 10 * 60_000;

type FeedState = {
  liquidity: DollarLiquidityPayload | null;
  cot: CftcCotPayload | null;
  auctions: TreasuryAuctionsPayload | null;
};

let cache: { at: number; state: FeedState } | null = null;
let inflight: Promise<FeedState> | null = null;

async function fetchJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return null;
    const json = (await res.json()) as T;
    if (!json || typeof json !== "object") return null;
    return json;
  } catch {
    return null;
  }
}

function fetchAll(): Promise<FeedState> {
  return Promise.all([
    fetchJson<DollarLiquidityPayload>("/api/dollar-liquidity"),
    fetchJson<CftcCotPayload>("/api/cftc-cot"),
    fetchJson<TreasuryAuctionsPayload>("/api/treasury-auctions"),
  ]).then(([liquidity, cot, auctions]) => {
    const state: FeedState = {
      liquidity: liquidity && Array.isArray(liquidity.sources) ? liquidity : null,
      cot: cot && Array.isArray(cot.markets) ? cot : null,
      auctions: auctions && Array.isArray(auctions.auctions) ? auctions : null,
    };
    if (state.liquidity || state.cot || state.auctions) cache = { at: Date.now(), state };
    return state;
  });
}

export function resetLiquidityCotFeedCacheForTest(): void {
  cache = null;
  inflight = null;
}

export function useLiquidityCotFeed(
  /** false면 아직 부르지 않는다 — 접힌 줄·첫 화면 뒤로 미룰 때 */
  enabled: boolean = true,
): FeedState & { loading: boolean } {
  const cached = cache && Date.now() - cache.at < TTL_MS ? cache.state : null;
  const [state, setState] = useState<FeedState>(cached ?? { liquidity: null, cot: null, auctions: null });
  const [loading, setLoading] = useState(cached === null);

  useEffect(() => {
    if (!enabled) return undefined;
    if (cache && Date.now() - cache.at < TTL_MS) {
      setState(cache.state);
      setLoading(false);
      return undefined;
    }
    let alive = true;
    if (!inflight) {
      inflight = fetchAll().finally(() => {
        inflight = null;
      });
    }
    void inflight.then((value) => {
      if (!alive) return;
      setState(value);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [enabled]);

  return { ...state, loading };
}
