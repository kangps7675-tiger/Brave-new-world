"use client";

import { useEffect, useState } from "react";
import type { KalshiHistoryInterval, KalshiHistoryPayload, KalshiHistoryPoint } from "@/lib/kalshi/types";

/**
 * Kalshi 마켓 하나의 실제 체결 종가 시계열 — 스파크라인용.
 *
 * 같은 티커를 여러 줄이 함께 봐도 요청은 한 번만 나가게 모듈 캐시로 묶는다.
 * 서버 응답의 점이 2개 미만이면 상태는 실패로 두고, 화면은 가짜 선 대신
 * 「차트 대기」로 남긴다. 응답을 못 받은 것은 캐시하지 않아 다음 마운트에 다시 본다.
 */

const TICKER_RE = /^[A-Z0-9][A-Z0-9._-]{0,119}$/i;
const CLIENT_TTL_MS = 5 * 60_000;

type ClientEntry = {
  points: KalshiHistoryPoint[];
  fetchedAt: string | null;
  at: number;
};

const cache = new Map<string, ClientEntry>();
const inflight = new Map<string, Promise<ClientEntry | null>>();

export type KalshiHistoryState = {
  status: "loading" | "ready" | "failed";
  /** 실제 체결 종가 점 (시간 오름차순). 2점 미만이면 status는 failed */
  points: KalshiHistoryPoint[];
  fetchedAt: string | null;
};

function keyOf(ticker: string, interval: KalshiHistoryInterval): string {
  return `${ticker}:${interval}`;
}

function readEntry(payload: unknown): ClientEntry | null {
  const rec = payload && typeof payload === "object" ? (payload as Partial<KalshiHistoryPayload>) : null;
  if (!rec) return null;
  const rawPoints = Array.isArray(rec.points) ? rec.points : [];
  const points: KalshiHistoryPoint[] = [];
  for (const raw of rawPoints) {
    if (!raw || typeof raw !== "object") continue;
    const row = raw as { t?: unknown; p?: unknown };
    if (
      typeof row.t === "number" &&
      Number.isFinite(row.t) &&
      typeof row.p === "number" &&
      Number.isFinite(row.p) &&
      row.p >= 0 &&
      row.p <= 1
    ) {
      points.push({ t: row.t, p: row.p });
    }
  }
  return {
    points,
    fetchedAt: typeof rec.fetchedAt === "string" ? rec.fetchedAt : null,
    at: Date.now(),
  };
}

export function loadKalshiHistoryClient(
  ticker: string,
  interval: KalshiHistoryInterval = "1m",
  seriesTicker?: string | null,
): Promise<ClientEntry | null> {
  const key = keyOf(ticker, interval);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CLIENT_TTL_MS) return Promise.resolve(hit);
  const pending = inflight.get(key);
  if (pending) return pending;

  const params = new URLSearchParams({ ticker, interval });
  if (seriesTicker) params.set("series", seriesTicker);
  const task = fetch(`/api/kalshi/history?${params.toString()}`, { cache: "no-store" })
    .then((res) => (res.ok ? res.json() : null))
    .then((json: unknown) => {
      if (json == null) return null;
      const entry = readEntry(json);
      if (entry) cache.set(key, entry);
      return entry;
    })
    .catch(() => null)
    .finally(() => {
      inflight.delete(key);
    });
  inflight.set(key, task);
  return task;
}

function stateOfEntry(entry: ClientEntry | null | undefined): KalshiHistoryState {
  if (!entry || entry.points.length < 2) return { status: "failed", points: [], fetchedAt: entry?.fetchedAt ?? null };
  return { status: "ready", points: entry.points, fetchedAt: entry.fetchedAt };
}

export function useKalshiHistory(
  ticker: string | null | undefined,
  interval: KalshiHistoryInterval = "1m",
  seriesTicker?: string | null,
): KalshiHistoryState {
  const valid = typeof ticker === "string" && TICKER_RE.test(ticker);
  const [state, setState] = useState<KalshiHistoryState>(() => {
    if (!valid || !ticker) return { status: "failed", points: [], fetchedAt: null };
    const hit = cache.get(keyOf(ticker, interval));
    if (hit && Date.now() - hit.at < CLIENT_TTL_MS) return stateOfEntry(hit);
    return { status: "loading", points: [], fetchedAt: null };
  });

  useEffect(() => {
    if (!valid || !ticker) {
      setState({ status: "failed", points: [], fetchedAt: null });
      return undefined;
    }
    const key = keyOf(ticker, interval);
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < CLIENT_TTL_MS) {
      setState(stateOfEntry(hit));
      return undefined;
    }
    let alive = true;
    setState((prev) => (prev.status === "ready" ? prev : { status: "loading", points: [], fetchedAt: null }));
    void loadKalshiHistoryClient(ticker, interval, seriesTicker).then((entry) => {
      if (!alive) return;
      setState(stateOfEntry(entry));
    });
    return () => {
      alive = false;
    };
  }, [valid, ticker, interval, seriesTicker]);

  return state;
}

/** 테스트 전용 */
export function __resetKalshiHistoryClientForTests(): void {
  cache.clear();
  inflight.clear();
}
