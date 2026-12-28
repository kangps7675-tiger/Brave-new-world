"use client";

import { useEffect, useRef, useState } from "react";
import type { TraderWallHistoryEntry } from "@/components/globe/traderWall/useTraderWallQuotes";
import {
  TRADER_MARKET_HISTORY_FAIL_TTL_MS,
  TRADER_MARKET_HISTORY_INITIAL_BATCH,
  TRADER_MARKET_HISTORY_PER_TICK,
  TRADER_MARKET_HISTORY_TTL_MS,
  TRADER_WALL_HISTORY_TIMEFRAME,
  TRADER_WALL_POLL_MS,
  pickTraderMarketHistoryDue,
  sameHistoryPayload,
  shouldPollTraderWall,
  type TraderMarketHistoryCacheRow,
  type WallHistoryPayload,
} from "@/lib/traderWall";

/**
 * 3키 트레이딩 월 히어로 아래 「선물 · 옵션 · 중국주식」 호가창 타일의 **15분 봉(OHLC)** 이력.
 *
 * 히어로 차트 월(`TraderWallCharts`)과 같은 `/api/stock-tickers/history?symbol=…&timeframe=1D`를
 * 같은 15분 봉 모양으로 그리기 위해 쓰는 작은 훅이다(새 API·유료 호출 0건).
 *
 *  - 응답의 시가·고가·저가·종가가 있으면 실제 봉, 없으면 타일이 「종가 막대」로 구분 표시한다(지어내지 않음).
 *  - 이 라우트는 IP당 60건/분 제한이 있고 히어로가 이미 24~28건/분을 쓴다. 그래서 한 번에 몰아 받지 않고
 *    `pickTraderMarketHistoryDue`로 첫 틱 14건 · 그 뒤 30초 틱마다 8건만 나눠 받는다(합쳐도 60건/분 아래).
 *  - 서버 캐시(1D 이력 3분)가 신선하면 다시 받지 않고, 실패한 심볼은 1분 뒤에 다시 본다.
 *  - `active`가 꺼지거나(3키 밖), `hidden`이거나, 탭이 숨겨지면 즉시 멈추고 AbortController로 끊는다.
 *  - 모듈 캐시는 3키를 나갔다 바로 돌아올 때도 같은 이력을 다시 쓰게 한다(재요청 0건).
 */

type CacheEntry = { at: number; entry: TraderWallHistoryEntry };

const cache = new Map<string, CacheEntry>();

/** 테스트 전용 */
export function __resetTraderMarketHistoryCacheForTests(): void {
  cache.clear();
}

function visibilityNow(): DocumentVisibilityState | undefined {
  if (typeof document === "undefined") return undefined;
  return document.visibilityState;
}

function isAbortError(error: unknown): boolean {
  if (typeof DOMException !== "undefined" && error instanceof DOMException) return error.name === "AbortError";
  return error instanceof Error && error.name === "AbortError";
}

async function fetchEntry(symbol: string, signal: AbortSignal): Promise<TraderWallHistoryEntry> {
  try {
    const url = `/api/stock-tickers/history?symbol=${encodeURIComponent(symbol)}&timeframe=${TRADER_WALL_HISTORY_TIMEFRAME}`;
    const res = await fetch(url, {
      signal,
      cache: "no-store",
      headers: { accept: "application/json" },
    });
    const payload = (await res.json()) as Partial<WallHistoryPayload> | null;
    const ok =
      res.ok &&
      payload != null &&
      payload.ok === true &&
      Array.isArray(payload.points) &&
      payload.points.length >= 2;
    const normalized: WallHistoryPayload = {
      ok,
      symbol: typeof payload?.symbol === "string" ? payload.symbol : symbol,
      timeframe: typeof payload?.timeframe === "string" ? payload.timeframe : TRADER_WALL_HISTORY_TIMEFRAME,
      granularity: typeof payload?.granularity === "string" ? payload.granularity : "",
      points: ok && Array.isArray(payload?.points) ? payload.points : [],
      from: typeof payload?.from === "number" ? payload.from : null,
      to: typeof payload?.to === "number" ? payload.to : null,
      source: typeof payload?.source === "string" ? payload.source : undefined,
      error: ok ? undefined : payload?.error ?? (res.ok ? "no_bars" : `HTTP ${res.status}`),
    };
    return {
      status: ok ? "ready" : "failed",
      payload: normalized,
      error: ok ? null : normalized.error ?? null,
      at: Date.now(),
    };
  } catch (error) {
    if (isAbortError(error)) throw error;
    return { status: "failed", payload: null, error: "fetch failed", at: Date.now() };
  }
}

const EMPTY: ReadonlyMap<string, TraderWallHistoryEntry> = new Map();

export function useTraderMarketHistory(
  active: boolean,
  hidden: boolean,
  symbols: readonly string[],
): ReadonlyMap<string, TraderWallHistoryEntry> {
  const [history, setHistory] = useState<ReadonlyMap<string, TraderWallHistoryEntry>>(() => {
    if (cache.size === 0) return EMPTY;
    const initial = new Map<string, TraderWallHistoryEntry>();
    for (const [symbol, row] of cache) initial.set(symbol, row.entry);
    return initial;
  });
  const historyRef = useRef(history);
  historyRef.current = history;

  useEffect(() => {
    if (!active || hidden || symbols.length === 0) return undefined;
    let cancelled = false;
    let timer: number | null = null;
    let inflight: AbortController | null = null;
    let firstRun = true;

    const publish = (symbol: string, entry: TraderWallHistoryEntry) => {
      const prev = historyRef.current;
      if (prev.get(symbol) === entry) return;
      const next = new Map(prev);
      next.set(symbol, entry);
      historyRef.current = next;
      setHistory(next);
    };

    const run = async () => {
      if (cancelled || !shouldPollTraderWall(active, hidden, visibilityNow())) return;
      const now = Date.now();
      const budget = firstRun ? TRADER_MARKET_HISTORY_INITIAL_BATCH : TRADER_MARKET_HISTORY_PER_TICK;
      firstRun = false;
      const snapshot = new Map<string, TraderMarketHistoryCacheRow>();
      for (const [symbol, row] of cache) snapshot.set(symbol, { at: row.at, status: row.entry.status });
      const due = pickTraderMarketHistoryDue(snapshot, symbols, now, budget);
      if (due.length === 0) return;

      inflight?.abort();
      const ac = new AbortController();
      inflight = ac;
      for (const symbol of due) {
        if (cancelled || ac.signal.aborted) break;
        try {
          const entry = await fetchEntry(symbol, ac.signal);
          if (cancelled || ac.signal.aborted) break;
          const prevEntry = cache.get(symbol)?.entry ?? null;
          const prevPayload = prevEntry?.payload ?? null;
          const samePayload =
            prevPayload != null && entry.status === "ready" && prevPayload.ok && entry.payload != null && entry.payload.ok &&
            sameHistoryPayload(prevPayload, entry.payload);
          const kept: TraderWallHistoryEntry = samePayload
            ? { ...prevEntry!, status: entry.status, error: entry.error, at: entry.at }
            : entry;
          cache.set(symbol, { at: Date.now(), entry: kept });
          publish(symbol, kept);
        } catch (error) {
          if (isAbortError(error) || cancelled) break;
        }
      }
    };

    const stopTimer = () => {
      if (timer !== null) {
        window.clearInterval(timer);
        timer = null;
      }
    };
    const startTimer = () => {
      if (timer === null) timer = window.setInterval(() => void run(), TRADER_WALL_POLL_MS);
    };
    const onVisibility = () => {
      if (shouldPollTraderWall(active, hidden, visibilityNow())) {
        void run();
        startTimer();
      } else {
        stopTimer();
        inflight?.abort();
      }
    };

    if (shouldPollTraderWall(active, hidden, visibilityNow())) {
      void run();
      startTimer();
    }
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelled = true;
      stopTimer();
      inflight?.abort();
      if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [active, hidden, symbols]);

  return history;
}

/** 테스트·문서용 — 지금 캐시에 있는 심볼 수(TTL 상수는 traderWall.ts) */
export const TRADER_MARKET_HISTORY_CACHE_TTL_MS = TRADER_MARKET_HISTORY_TTL_MS;
export const TRADER_MARKET_HISTORY_CACHE_FAIL_TTL_MS = TRADER_MARKET_HISTORY_FAIL_TTL_MS;
