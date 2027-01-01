"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePageVisible } from "@/hooks/usePageVisible";
import { useStreamChannel } from "@/hooks/useStreamChannel";
import { getStockTickersChannel } from "@/lib/realtime/stockTickersChannel";
import type { StockTickerItem } from "@/lib/stockTickers";
import {
  TRADER_WALL_HISTORY_TIMEFRAME,
  TRADER_WALL_POLL_MS,
  mergeTickerSnapshot,
  sameHistoryPayload,
  shouldPollTraderWall,
  type WallHistoryPayload,
} from "@/lib/traderWall";

/**
 * 트레이더 월 전용 시세 폴링 훅.
 *
 *  - `/api/stock-tickers`를 30초마다 다시 받아 값이 바뀐 행만 새 객체로 갈아 끼운다
 *    (같은 행은 이전 객체 재사용 → React.memo 자식이 다시 그리지 않는다).
 *  - 차트 이력(`/api/stock-tickers/history?symbol=…&timeframe=1D`)은 지금 보고 있는 묶음의
 *    심볼만 30초마다 받는다. 심볼별로 값이 같은 응답이면 이전 payload 객체를 그대로 쓴다.
 *  - `active`가 꺼지거나(3키 밖으로 이동), `hidden`이거나(다른 창에 가림), 탭이 숨겨지면
 *    즉시 타이머를 멈추고 진행 중 요청을 AbortController로 끊는다. 언마운트 뒤 setState 없음.
 */

export type TraderWallHistoryEntry = {
  status: "loading" | "ready" | "failed";
  payload: WallHistoryPayload | null;
  error?: string | null;
  at: number | null;
};

export type TraderWallQuotesState = {
  tickers: ReadonlyMap<string, StockTickerItem>;
  history: ReadonlyMap<string, TraderWallHistoryEntry>;
  tickerUpdatedAt: number | null;
  historyUpdatedAt: number | null;
  tickersFailed: boolean;
  historyFailed: boolean;
};

const EMPTY_TICKERS: ReadonlyMap<string, StockTickerItem> = new Map();
const EMPTY_HISTORY: ReadonlyMap<string, TraderWallHistoryEntry> = new Map();

function isAbortError(error: unknown): boolean {
  if (typeof DOMException !== "undefined" && error instanceof DOMException) return error.name === "AbortError";
  return error instanceof Error && error.name === "AbortError";
}

function visibilityNow(): DocumentVisibilityState | undefined {
  if (typeof document === "undefined") return undefined;
  return document.visibilityState;
}

export function useTraderWallQuotes(
  active: boolean,
  hidden: boolean,
  symbols: readonly string[],
): TraderWallQuotesState {
  const [tickers, setTickers] = useState<ReadonlyMap<string, StockTickerItem>>(EMPTY_TICKERS);
  const [history, setHistory] = useState<ReadonlyMap<string, TraderWallHistoryEntry>>(EMPTY_HISTORY);
  const [tickerUpdatedAt, setTickerUpdatedAt] = useState<number | null>(null);
  const [historyUpdatedAt, setHistoryUpdatedAt] = useState<number | null>(null);
  const [tickersFailed, setTickersFailed] = useState(false);
  const [historyFailed, setHistoryFailed] = useState(false);

  const tickersRef = useRef<ReadonlyMap<string, StockTickerItem>>(EMPTY_TICKERS);
  const historyRef = useRef<ReadonlyMap<string, TraderWallHistoryEntry>>(EMPTY_HISTORY);
  /** 심볼별 마지막 이력 — 묶음을 바꿨다 돌아와도 30초 안이면 다시 받지 않는다 */
  const historyCacheRef = useRef(new Map<string, { at: number; entry: TraderWallHistoryEntry }>());

  /* ── 티커 스트림 — 중앙 실시간 스트림 버스 구독 ─────────────────
   * 「극도로 동적인 웹」 ③: 이 훅이 직접 30초 setInterval로 /api/stock-tickers를
   * 받던 것을 중앙 버스(`stock-tickers` 채널)로 옮겼다. 같은 채널을 쓰는 다른
   * 화면(물류 자산 티커 등)과 요청이 하나로 합쳐지고, 숨은 탭에서는 버스가 멈추며,
   * 응답이 그대로면 버스가 알리지 않아 이 훅도 다시 그리지 않는다.
   * 값이 바뀐 행만 새 객체로 갈아 끼우는 규칙(mergeTickerSnapshot)은 그대로다.
   */
  const pageVisible = usePageVisible();
  const stockTickersChannel = useMemo(() => getStockTickersChannel(), []);
  const tickerPolling = active && !hidden && pageVisible;
  const tickerStream = useStreamChannel(stockTickersChannel, tickerPolling);

  useEffect(() => {
    if (!tickerPolling) return;
    const rows = Array.isArray(tickerStream.data?.tickers) ? tickerStream.data!.tickers! : [];
    if (rows.length === 0) {
      // 빈 응답은 실패로 본다(직전 값 유지) — 예전 동작 그대로
      if (tickerStream.status !== "idle") setTickersFailed(true);
      return;
    }
    const next = mergeTickerSnapshot(tickersRef.current, rows);
    if (next !== tickersRef.current) {
      tickersRef.current = next;
      setTickers(next);
    }
    setTickerUpdatedAt(tickerStream.changedAt ?? Date.now());
    setTickersFailed(false);
  }, [tickerPolling, tickerStream.data, tickerStream.changedAt, tickerStream.version, tickerStream.status]);

  // 버스가 실패를 알리면 실패 표시 — 같은 오류가 반복되면 버스가 알리지 않으므로 한 번만 바뀐다.
  useEffect(() => {
    if (tickerPolling && tickerStream.status === "error") setTickersFailed(true);
  }, [tickerPolling, tickerStream.status, tickerStream.error]);

  /* ── 이력 폴링 ─────────────────────────────────────────────── */
  useEffect(() => {
    if (!active || hidden || symbols.length === 0) return undefined;
    let cancelled = false;
    let timer: number | null = null;
    let inflight: AbortController | null = null;
    /** 30초 인터벌이 몇 ms 일찍 울려도 같은 사이클에 다시 받지 않게 여유를 둔다 */
    const HISTORY_CACHE_FRESH_MS = TRADER_WALL_POLL_MS - 1_500;

    const replaceEntry = (symbol: string, entry: TraderWallHistoryEntry) => {
      const prevMap = historyRef.current;
      const prev = prevMap.get(symbol);
      if (prev === entry) return;
      const nextMap = new Map(prevMap);
      nextMap.set(symbol, entry);
      historyRef.current = nextMap;
      setHistory(nextMap);
    };

    const run = async () => {
      if (cancelled || !shouldPollTraderWall(active, hidden, visibilityNow())) return;
      inflight?.abort();
      const ac = new AbortController();
      inflight = ac;
      let anyOk = false;
      let anyFailed = false;

      for (const symbol of symbols) {
        if (cancelled || ac.signal.aborted) break;
        const cached = historyCacheRef.current.get(symbol);
        if (cached && Date.now() - cached.at < HISTORY_CACHE_FRESH_MS) {
          if (historyRef.current.get(symbol) !== cached.entry) replaceEntry(symbol, cached.entry);
          if (cached.entry.status === "ready") anyOk = true;
          else if (cached.entry.status === "failed") anyFailed = true;
          continue;
        }
        if (!historyRef.current.has(symbol)) {
          replaceEntry(symbol, { status: "loading", payload: null, at: null });
        }
        try {
          const url = `/api/stock-tickers/history?symbol=${encodeURIComponent(symbol)}&timeframe=${TRADER_WALL_HISTORY_TIMEFRAME}`;
          const res = await fetch(url, {
            signal: ac.signal,
            cache: "no-store",
            headers: { accept: "application/json" },
          });
          const payload = (await res.json()) as Partial<WallHistoryPayload> | null;
          if (cancelled || ac.signal.aborted) break;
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
          const prevEntry = historyRef.current.get(symbol);
          const prevPayload = prevEntry?.payload ?? null;
          const samePayload =
            prevPayload != null && normalized.ok && sameHistoryPayload(prevPayload, normalized);
          const nextEntry: TraderWallHistoryEntry = {
            status: normalized.ok ? "ready" : "failed",
            payload: samePayload ? prevPayload : normalized,
            error: normalized.ok ? null : normalized.error ?? null,
            at: Date.now(),
          };
          if (normalized.ok) anyOk = true;
          else anyFailed = true;
          const changed =
            !prevEntry ||
            prevEntry.status !== nextEntry.status ||
            prevEntry.payload !== nextEntry.payload;
          const kept: TraderWallHistoryEntry = changed
            ? nextEntry
            : { ...prevEntry, status: nextEntry.status, error: nextEntry.error, at: nextEntry.at };
          historyCacheRef.current.set(symbol, { at: kept.at ?? Date.now(), entry: kept });
          if (changed) replaceEntry(symbol, kept);
        } catch (error) {
          if (cancelled || isAbortError(error)) break;
          anyFailed = true;
          const prevEntry = historyRef.current.get(symbol);
          if (!prevEntry || prevEntry.status !== "ready") {
            const failedEntry: TraderWallHistoryEntry = {
              status: "failed",
              payload: prevEntry?.payload ?? null,
              error: "fetch failed",
              at: Date.now(),
            };
            historyCacheRef.current.set(symbol, { at: Date.now(), entry: failedEntry });
            replaceEntry(symbol, failedEntry);
          }
        }
      }

      if (cancelled) return;
      setHistoryFailed(anyFailed && !anyOk);
      if (anyOk || anyFailed) setHistoryUpdatedAt(Date.now());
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

  return {
    tickers,
    history,
    tickerUpdatedAt,
    historyUpdatedAt,
    tickersFailed,
    historyFailed,
  };
}
