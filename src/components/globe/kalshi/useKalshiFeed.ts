"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { KalshiMarket, KalshiPayload, KalshiSpreadMatch } from "@/lib/kalshi/types";
import { visibleInterval } from "@/lib/visibleInterval";

/**
 * Kalshi 목록과 Polymarket 짝 한 벌.
 *
 * Polymarket 목록(`usePolymarketMarketsFeed`)과 따로 받는다. Kalshi가 늦거나 실패해도
 * Polymarket 목록·실시간 값은 그대로 뜨고, 그때는 짝 배지만 빠진다.
 *
 * 10분 캐시가 서버에 있고 응답에도 CDN 캐시가 걸리므로, 팝오버를 열 때 한 번 받고
 * 열려 있는 동안 5분마다 다시 본다. Kalshi 요청 한도가 넉넉지 않아 더 자주 볼 이유도 없다.
 */

const REFRESH_MS = 5 * 60_000;

export type KalshiFeed = {
  payload: KalshiPayload | null;
  markets: KalshiMarket[];
  matches: KalshiSpreadMatch[];
  loading: boolean;
  error: string | null;
  /** Polymarket 마켓 id로 짝 찾기 */
  matchForPolymarket: (polymarketId: string) => KalshiSpreadMatch | null;
};

export function useKalshiFeed({ active, limit = 20 }: { active: boolean; limit?: number }): KalshiFeed {
  const [payload, setPayload] = useState<KalshiPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const lastPull = useRef(0);

  const pull = useCallback(async () => {
    lastPull.current = Date.now();
    try {
      const res = await fetch(`/api/kalshi?limit=${limit}`);
      const json = (await res.json()) as KalshiPayload;
      setPayload(json);
      setError(json.ok ? null : (json.error ?? "kalshi_unavailable"));
    } catch {
      setError("network");
    } finally {
      setLoading(false);
    }
  }, [limit]);

  // 팝오버를 열 때 처음 받는다 — 닫혀 있는 동안 Kalshi에 요청하지 않는다.
  // 다시 열었을 때 60초 안에 받은 값이 있으면 그대로 쓰고, 아니면 새로 받는다.
  useEffect(() => {
    if (!active) return undefined;
    if (Date.now() - lastPull.current > 60_000) void pull();
    return visibleInterval(() => void pull(), REFRESH_MS);
  }, [pull, active]);

  const byPolymarketId = useMemo(() => {
    const map = new Map<string, KalshiSpreadMatch>();
    for (const match of payload?.matches ?? []) map.set(match.polymarketId, match);
    return map;
  }, [payload]);

  const markets = useMemo(() => payload?.markets ?? [], [payload]);

  const matchForPolymarket = useCallback((polymarketId: string) => byPolymarketId.get(polymarketId) ?? null, [byPolymarketId]);

  return {
    payload,
    markets,
    matches: payload?.matches ?? [],
    loading,
    error,
    matchForPolymarket,
  };
}
