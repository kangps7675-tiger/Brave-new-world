"use client";

/**
 * GDELT 30일 보도 추세 — 웹 사이드바와 모바일 심층 보고서가 한 번 받아 함께 쓴다.
 *
 * 같은 전선을 여러 번 열어도 30분 안에는 다시 부르지 않는다(모듈 수준 캐시).
 * 실패해도 화면을 막지 않는다. 값이 없으면 그래프를 그리지 않고 "추세 자료 없음"이라고 적는다.
 */

import { useEffect, useState } from "react";
import type { TrendTarget } from "@/lib/deepReport/webExtras";
import type { TrendPayload } from "@/lib/conflictTrends";

const TREND_TTL_MS = 30 * 60_000;
const trendCache = new Map<string, { at: number; payload: TrendPayload | null }>();

export function useTrendPayload(target: TrendTarget | null, enabled: boolean): TrendPayload | null {
  const key = target ? `${target.scope}:30` : "";
  const [payload, setPayload] = useState<TrendPayload | null>(() => trendCache.get(key)?.payload ?? null);

  useEffect(() => {
    if (!enabled || !target) return;
    const hit = trendCache.get(key);
    if (hit && Date.now() - hit.at < TREND_TTL_MS) {
      setPayload(hit.payload);
      return;
    }
    let alive = true;
    const controller = new AbortController();
    fetch(`/api/conflict-trends?scope=${target.scope}&days=30`, { signal: controller.signal })
      .then((res) => (res.ok ? (res.json() as Promise<TrendPayload>) : null))
      .then((json) => {
        const value = json && Array.isArray(json.series) ? json : null;
        trendCache.set(key, { at: Date.now(), payload: value });
        if (alive) setPayload(value);
      })
      .catch(() => {
        if (!alive) return;
        trendCache.set(key, { at: Date.now(), payload: null });
        setPayload(null);
      });
    return () => {
      alive = false;
      controller.abort();
    };
  }, [enabled, key, target]);

  return payload;
}
