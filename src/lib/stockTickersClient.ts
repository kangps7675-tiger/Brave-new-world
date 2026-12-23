/**
 * `/api/stock-tickers`를 화면에서 한 번만 받아 함께 쓰는 작은 캐시.
 * 속보 배너의 자산 칩과 속보 시점 시세 창이 같은 응답을 나눠 쓴다.
 */

import type { StockTickerItem } from "@/lib/stockTickers";

type StockTickersPayload = {
  tickers?: StockTickerItem[];
  receivedAt?: string;
};

export type StockTickersSnapshot = {
  tickers: StockTickerItem[];
  /** 응답을 만든 시각(epoch ms) — 차트 시간축 끝을 맞추는 데 쓴다. 모르면 null */
  receivedAt: number | null;
};

const TTL_MS = 60_000;

let cache: { at: number; snapshot: StockTickersSnapshot } | null = null;
let inflight: Promise<StockTickersSnapshot> | null = null;

export async function loadStockTickers(now: number = Date.now()): Promise<StockTickersSnapshot> {
  if (cache && now - cache.at < TTL_MS) return cache.snapshot;
  if (inflight) return inflight;
  inflight = fetch("/api/stock-tickers", { cache: "no-store" })
    .then(async (res) => {
      if (!res.ok) throw new Error(`stock-tickers ${res.status}`);
      const data = (await res.json()) as StockTickersPayload;
      const items = Array.isArray(data.tickers) ? data.tickers : [];
      const receivedAtMs = data.receivedAt ? Date.parse(data.receivedAt) : NaN;
      const snapshot: StockTickersSnapshot = {
        tickers: items,
        receivedAt: Number.isFinite(receivedAtMs) ? receivedAtMs : null,
      };
      if (items.length > 0) cache = { at: Date.now(), snapshot };
      return snapshot;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

/** 테스트 전용 */
export function resetStockTickersClientCache(): void {
  cache = null;
  inflight = null;
}
