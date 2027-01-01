"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { fetchClientJson } from "@/lib/clientJsonCache";
import { shouldPollTraderWall, type WallHistoryPayload, type WallHistoryPoint } from "@/lib/traderWall";

/**
 * 기업 속보 줄의 「발표 이후 변동」이 쓰는 종목별 15분 봉.
 *
 * 월은 핵심 자산 봉만 들고 있어서, 줄에 오른 기사의 대표 종목만 따로 받는다(새 API·유료 호출 0건 — 기존
 * `/api/stock-tickers/history`, S&P 500 503종목 허용 목록). 받는 종목은 호출부가 15분~6시간 사이 기사로 좁혀 넘기고,
 * 같은 주소는 `fetchClientJson`이 2분 동안 합쳐서 월의 다른 조각과 겹쳐 나가지 않는다. 3분 서버 캐시보다 짧게 잡았다.
 * 월이 안 보이거나 탭이 숨겨지면 멈추고 다시 보이면 이어 간다.
 */

export const CORPORATE_REACTION_REFRESH_MS = 120_000;

type Bars = ReadonlyMap<string, readonly WallHistoryPoint[]>;

const EMPTY: Bars = new Map();

function samePoints(a: readonly WallHistoryPoint[] | undefined, b: readonly WallHistoryPoint[]): boolean {
  if (!a || a.length !== b.length) return false;
  const last = a.length - 1;
  return last < 0 || (a[last]!.t === b[last]!.t && a[last]!.c === b[last]!.c);
}

export function useCorporateReactionBars(symbols: readonly string[], active: boolean, hidden: boolean): Bars {
  const [bars, setBars] = useState<Bars>(EMPTY);
  const key = useMemo(() => symbols.join(","), [symbols]);
  const barsRef = useRef<Bars>(EMPTY);
  barsRef.current = bars;

  useEffect(() => {
    if (!key) return undefined;
    const list = key.split(",");
    let cancelled = false;
    const visible = () =>
      shouldPollTraderWall(active, hidden, typeof document === "undefined" ? undefined : document.visibilityState);
    const run = async () => {
      if (cancelled || !visible()) return;
      const results = await Promise.all(
        list.map(async (symbol) => {
          const url = `/api/stock-tickers/history?symbol=${encodeURIComponent(symbol)}&timeframe=1D`;
          const payload = await fetchClientJson<Partial<WallHistoryPayload>>(url, { ttlMs: CORPORATE_REACTION_REFRESH_MS - 5_000 });
          const points = payload?.ok === true && Array.isArray(payload.points) ? payload.points : null;
          return [symbol, points] as const;
        }),
      );
      if (cancelled) return;
      const next = new Map(barsRef.current);
      let changed = false;
      for (const [symbol, points] of results) {
        if (!points || points.length < 2) continue;
        if (samePoints(next.get(symbol), points)) continue;
        next.set(symbol, points);
        changed = true;
      }
      if (changed) setBars(next);
    };
    void run();
    const timer = window.setInterval(() => void run(), CORPORATE_REACTION_REFRESH_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [key, active, hidden]);

  return bars;
}
