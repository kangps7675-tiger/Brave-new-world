"use client";

import { useEffect, useState } from "react";
import type { FuturesQuote } from "@/lib/markets/futuresLink";

/**
 * 선물 시세 한 벌 — `/api/stock-tickers`가 이미 주는 WTI·브렌트·VIX·금·달러지수를
 * 읽어 둔다. 이 훅이 새로 만드는 요청은 없고, 붙일 곳이 있을 때만 한 번 받는다.
 *
 * 같은 순간에 패널이 여러 개 떠도 요청은 하나로 모으고, 창을 닫았다 열어도 5분은 그대로 쓴다.
 * 값이 비어 있으면 화면은 선물 줄을 그리지 않는다(0%로 채우지 않는다).
 */

const TTL_MS = 5 * 60_000;

type Cache = { at: number; quotes: Map<string, FuturesQuote> };
let cache: Cache | null = null;
let inflight: Promise<Map<string, FuturesQuote>> | null = null;

type StockTickersResponse = {
  tickers?: Array<{ symbol?: string; price?: number | null; changePercent?: number | null; asOf?: string | null }>;
};

async function fetchQuotes(): Promise<Map<string, FuturesQuote>> {
  const out = new Map<string, FuturesQuote>();
  try {
    const res = await fetch("/api/stock-tickers", { cache: "no-store" });
    if (!res.ok) return out;
    const payload = (await res.json()) as StockTickersResponse;
    for (const row of payload.tickers ?? []) {
      const symbol = row.symbol?.trim();
      if (!symbol) continue;
      out.set(symbol, {
        symbol,
        price: typeof row.price === "number" ? row.price : null,
        changePercent: typeof row.changePercent === "number" ? row.changePercent : null,
        asOf: row.asOf ?? null,
      });
    }
  } catch {
    return new Map();
  }
  return out;
}

export type FuturesQuotes = {
  quotes: Map<string, FuturesQuote>;
  ready: boolean;
};

export function useFuturesQuotes(enabled = true): FuturesQuotes {
  const [quotes, setQuotes] = useState<Map<string, FuturesQuote>>(() => cache?.quotes ?? new Map());
  const [ready, setReady] = useState<boolean>(() => cache != null);

  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;

    const fresh = cache != null && Date.now() - cache.at < TTL_MS;
    if (fresh) {
      setQuotes(cache!.quotes);
      setReady(true);
      return undefined;
    }

    const run = async () => {
      if (!inflight) inflight = fetchQuotes();
      const next = await inflight;
      inflight = null;
      if (next.size > 0) cache = { at: Date.now(), quotes: next };
      if (!alive) return;
      setQuotes(next);
      setReady(true);
    };
    void run();

    return () => {
      alive = false;
    };
  }, [enabled]);

  return { quotes, ready };
}
