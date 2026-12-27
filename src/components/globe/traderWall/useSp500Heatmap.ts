"use client";

import { useEffect, useRef, useState } from "react";
import { shouldPollTraderWall } from "@/lib/traderWall";
import type { Sp500HeatmapPayload, Sp500MarketState, Sp500QuoteRow } from "@/lib/sp500Quotes";
import { quoteMapFromRows, type Sp500Quote } from "@/lib/sp500Treemap";

/**
 * S&P 500 503종목 시세 폴링 — 3키 월이 보이고 탭이 보일 때만 60초마다 `/api/sp500-heatmap`을 받는다.
 * 서버가 60초 캐시라 더 자주 물어도 새 값이 없다. 값이 같은 종목은 이전 객체를 그대로 둔다(타일 memo가 산다).
 */

export const SP500_POLL_MS = 60_000;

export type Sp500HeatmapState = {
  quotes: ReadonlyMap<string, Sp500Quote>;
  status: "loading" | "ready" | "failed";
  updatedAt: number | null;
  fetchedAt: string | null;
  marketState: Sp500MarketState;
  count: number;
  total: number;
};

const EMPTY: ReadonlyMap<string, Sp500Quote> = new Map();

function sameQuote(a: Sp500Quote, b: Sp500Quote): boolean {
  return a.price === b.price && a.changePercent === b.changePercent && a.marketCap === b.marketCap && a.time === b.time;
}

/** 이전 지도와 새 줄을 합친다 — 바뀐 종목만 새 객체. 하나도 안 바뀌면 이전 지도 */
export function mergeSp500Quotes(
  prev: ReadonlyMap<string, Sp500Quote>,
  rows: readonly Sp500QuoteRow[],
): ReadonlyMap<string, Sp500Quote> {
  const fresh = quoteMapFromRows(rows);
  let changed = fresh.size !== prev.size;
  const out = new Map<string, Sp500Quote>();
  for (const [symbol, quote] of fresh) {
    const before = prev.get(symbol);
    if (before && sameQuote(before, quote)) {
      out.set(symbol, before);
    } else {
      out.set(symbol, quote);
      changed = true;
    }
  }
  return changed ? out : prev;
}

export function useSp500Heatmap(active: boolean, hidden: boolean): Sp500HeatmapState {
  const [state, setState] = useState<Sp500HeatmapState>({
    quotes: EMPTY,
    status: "loading",
    updatedAt: null,
    fetchedAt: null,
    marketState: "UNKNOWN",
    count: 0,
    total: 0,
  });
  const quotesRef = useRef<ReadonlyMap<string, Sp500Quote>>(EMPTY);

  useEffect(() => {
    if (!active || hidden) return undefined;
    let cancelled = false;
    let timer: number | null = null;
    let inflight: AbortController | null = null;
    const visibility = () => (typeof document === "undefined" ? undefined : document.visibilityState);

    const run = async () => {
      if (cancelled || !shouldPollTraderWall(active, hidden, visibility())) return;
      inflight?.abort();
      const ac = new AbortController();
      inflight = ac;
      try {
        const res = await fetch("/api/sp500-heatmap", { signal: ac.signal, headers: { accept: "application/json" } });
        const payload = (await res.json()) as Partial<Sp500HeatmapPayload> | null;
        if (cancelled || ac.signal.aborted) return;
        const rows = Array.isArray(payload?.rows) ? payload.rows : [];
        if (!res.ok || rows.length === 0) throw new Error(payload?.error ?? `HTTP ${res.status}`);
        const next = mergeSp500Quotes(quotesRef.current, rows);
        quotesRef.current = next;
        setState({
          quotes: next,
          status: "ready",
          updatedAt: Date.now(),
          fetchedAt: typeof payload?.fetchedAt === "string" ? payload.fetchedAt : null,
          marketState: payload?.marketState ?? "UNKNOWN",
          count: typeof payload?.count === "number" ? payload.count : rows.length,
          total: typeof payload?.total === "number" ? payload.total : rows.length,
        });
      } catch (error) {
        if (cancelled || (error instanceof Error && error.name === "AbortError")) return;
        setState((prev) => ({ ...prev, status: prev.quotes.size > 0 ? prev.status : "failed" }));
      }
    };

    const stop = () => {
      if (timer !== null) {
        window.clearInterval(timer);
        timer = null;
      }
    };
    const start = () => {
      if (timer === null) timer = window.setInterval(() => void run(), SP500_POLL_MS);
    };
    const onVisibility = () => {
      if (shouldPollTraderWall(active, hidden, visibility())) {
        void run();
        start();
      } else {
        stop();
        inflight?.abort();
      }
    };
    if (shouldPollTraderWall(active, hidden, visibility())) {
      void run();
      start();
    }
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelled = true;
      stop();
      inflight?.abort();
      if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [active, hidden]);

  return state;
}
