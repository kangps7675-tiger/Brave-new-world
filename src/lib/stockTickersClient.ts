/**
 * `/api/stock-tickers`를 화면에서 한 번만 받아 함께 쓰는 작은 캐시.
 * 속보 배너의 자산 칩과 속보 시점 시세 창이 같은 응답을 나눠 쓴다.
 */

import type { StockTickerItem } from "@/lib/stockTickers";
import { fetchClientJson } from "@/lib/clientJsonCache";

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
  // 다른 훅(교차 센서·사전 준비 조건)과 같은 주소 — 공유 캐시가 진행 중 요청과 60초 TTL을 맡는다
  inflight = fetchClientJson<StockTickersPayload>("/api/stock-tickers", { ttlMs: TTL_MS })
    .then((data) => {
      if (!data) throw new Error("stock-tickers unavailable");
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
