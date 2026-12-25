"use client";

import { useEffect, useState } from "react";
import type { ChokepointAisObservation } from "@/lib/chokepointStressForUi";
import type { ChokeTransitStress } from "@/lib/portWatch";
import { fetchClientJson } from "@/lib/clientJsonCache";

type PortWatchApiPayload = {
  byChokeId?: Record<string, ChokepointAisObservation>;
  transits?: Record<string, ChokeTransitStress>;
  latestDate?: string | null;
  source?: string;
  error?: string;
};

export type PortWatchClientSnapshot = {
  byChokeId: Record<string, ChokepointAisObservation>;
  transits: Record<string, ChokeTransitStress>;
  /** 응답에 든 가장 최근 관측일 */
  latestDate: string | null;
  source: string | null;
  /** 요청이 끝났나 (성공·실패 모두 true) */
  loaded: boolean;
};

/**
 * IMF PortWatch B급 관측 (초크 id → aisObservation + today/baseline stress).
 * CDN/서버가 6–12h 캐시 — 클라이언트는 마운트 시 1회만 요청.
 */
export function usePortWatchObservations(): PortWatchClientSnapshot {
  const [snapshot, setSnapshot] = useState<PortWatchClientSnapshot>({
    byChokeId: {},
    transits: {},
    latestDate: null,
    source: null,
    loaded: false,
  });

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      // IMF PortWatch는 6~12시간 갱신 — 다른 훅(선행신호·조건 감시자)과 10분 동안 같은 응답을 나눠 쓴다
      const payload = await fetchClientJson<PortWatchApiPayload>("/api/portwatch", { ttlMs: 10 * 60_000 });
      if (cancelled) return;
      if (!payload) {
        /* 실패 시 빈 맵 — computeChokepointStress가 관측 부족 처리 */
        setSnapshot((s) => ({ ...s, loaded: true }));
        return;
      }
      setSnapshot({
        byChokeId: payload.byChokeId ?? {},
        transits: payload.transits ?? {},
        latestDate: payload.latestDate ?? null,
        source: payload.source ?? null,
        loaded: true,
      });
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return snapshot;
}
