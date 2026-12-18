"use client";

import { useEffect, useState } from "react";
import type { StraitTransit } from "@/lib/straitTransit";

type StraitTransitApiPayload = {
  ok?: boolean;
  receivedAt?: string;
  source?: string;
  sourceUrl?: string;
  count?: number;
  latestDate?: string | null;
  latestAgeDays?: number | null;
  windowDays?: number;
  baselineDays?: number;
  thresholds?: { dropPct?: number; severeDropPct?: number };
  straits?: StraitTransit[];
  error?: string;
};

export type StraitTransitClientSnapshot = {
  /** 응답이 ok:true 였는가. false 면 예전과 지금 모두 미확인으로 둔다 */
  ok: boolean;
  /** 요청이 끝났나 (성공·실패 모두 true) */
  loaded: boolean;
  straits: StraitTransit[];
  latestDate: string | null;
  latestAgeDays: number | null;
  windowDays: number;
  baselineDays: number;
  thresholds: { dropPct: number; severeDropPct: number };
  source: string | null;
  sourceUrl: string | null;
};

const EMPTY_SNAPSHOT: StraitTransitClientSnapshot = {
  ok: false,
  loaded: false,
  straits: [],
  latestDate: null,
  latestAgeDays: null,
  windowDays: 7,
  baselineDays: 90,
  thresholds: { dropPct: -20, severeDropPct: -40 },
  source: null,
  sourceUrl: null,
};

function isStrait(value: unknown): value is StraitTransit {
  if (!value || typeof value !== "object") return false;
  const s = value as Partial<StraitTransit>;
  return (
    typeof s.id === "string" &&
    typeof s.lat === "number" &&
    typeof s.lng === "number" &&
    typeof s.status === "string" &&
    s.total != null &&
    s.tanker != null &&
    s.cargo != null
  );
}

/**
 * 해협 통과량 급감 지수 — `/api/layers/strait-transit` 를 마운트 때 한 번 받는다.
 * 상류(PortWatch)는 주 1회 갱신이고 서버가 6시간 캐시하므로 폴링하지 않는다.
 */
export function useStraitTransit(enabled = true): StraitTransitClientSnapshot {
  const [snapshot, setSnapshot] =
    useState<StraitTransitClientSnapshot>(EMPTY_SNAPSHOT);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/layers/strait-transit", {
          cache: "force-cache",
        });
        if (!res.ok) {
          if (!cancelled) setSnapshot((s) => ({ ...s, ok: false, loaded: true }));
          return;
        }
        const payload = (await res.json()) as StraitTransitApiPayload | null;
        if (cancelled) return;
        if (payload?.ok !== true || !Array.isArray(payload.straits)) {
          setSnapshot((s) => ({ ...s, ok: false, loaded: true }));
          return;
        }
        const straits = payload.straits.filter(isStrait);
        setSnapshot({
          ok: true,
          loaded: true,
          straits,
          latestDate: payload.latestDate ?? null,
          latestAgeDays:
            typeof payload.latestAgeDays === "number"
              ? payload.latestAgeDays
              : null,
          windowDays: payload.windowDays ?? 7,
          baselineDays: payload.baselineDays ?? 90,
          thresholds: {
            dropPct: payload.thresholds?.dropPct ?? -20,
            severeDropPct: payload.thresholds?.severeDropPct ?? -40,
          },
          source: payload.source ?? null,
          sourceUrl: payload.sourceUrl ?? null,
        });
      } catch {
        /* 실패 시 빈 목록 — 패널은 미확인으로 표시하고 수치를 지어내지 않는다 */
        if (!cancelled) setSnapshot((s) => ({ ...s, ok: false, loaded: true }));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  return snapshot;
}
