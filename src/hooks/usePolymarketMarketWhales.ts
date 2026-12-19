"use client";

import { useEffect, useState } from "react";
import { CATALYST_WHALE_MIN_USD } from "@/lib/marketCatalysts";
import type { PolymarketWhalesPayload } from "@/lib/polymarket/types";

/**
 * Polymarket 마켓 하나의 큰손 체결 — 호가창 펼침 안의 «실시간 고래 체결 테이프»와
 * 차트 촉발 마커가 같이 쓴다. `/api/polymarket/whales`를 기본 $50K 이상으로 부른다.
 *
 * 실패는 «체결 없음»과 구분한다: status가 failed이고 payload가 null이다.
 */

export type MarketWhalesState = {
  status: "idle" | "loading" | "ready" | "failed";
  payload: PolymarketWhalesPayload | null;
  minUsd: number;
};

const CONDITION_RE = /^0x[0-9a-fA-F]{16,80}$/;

export function usePolymarketMarketWhales(
  conditionId: string | null | undefined,
  { enabled = true, minUsd = CATALYST_WHALE_MIN_USD, limit = 10 }: { enabled?: boolean; minUsd?: number; limit?: number } = {},
): MarketWhalesState {
  const valid = typeof conditionId === "string" && CONDITION_RE.test(conditionId);
  const [state, setState] = useState<MarketWhalesState>(() => ({
    status: valid && enabled ? "loading" : "idle",
    payload: null,
    minUsd,
  }));

  useEffect(() => {
    if (!enabled || !valid || !conditionId) {
      setState({ status: "idle", payload: null, minUsd });
      return undefined;
    }
    let alive = true;
    setState({ status: "loading", payload: null, minUsd });
    const params = new URLSearchParams({
      conditionId,
      min: String(minUsd),
      limit: String(limit),
    });
    void fetch(`/api/polymarket/whales?${params.toString()}`, { cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<unknown>) : null))
      .then((json) => {
        if (!alive) return;
        const rec = json && typeof json === "object" ? (json as Partial<PolymarketWhalesPayload>) : null;
        if (rec && rec.ok === true && Array.isArray(rec.trades)) {
          setState({ status: "ready", payload: rec as PolymarketWhalesPayload, minUsd });
        } else {
          setState({ status: "failed", payload: null, minUsd });
        }
      })
      .catch(() => {
        if (alive) setState({ status: "failed", payload: null, minUsd });
      });
    return () => {
      alive = false;
    };
  }, [valid, enabled, conditionId, minUsd, limit]);

  return state;
}
