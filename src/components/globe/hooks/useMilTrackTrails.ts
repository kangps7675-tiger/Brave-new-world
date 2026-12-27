"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { visibleInterval } from "@/lib/visibleInterval";
import {
  MIL_TRAIL_WINDOW_HOURS,
  type MilAircraftTrack,
  type MilShipTrack,
} from "@/lib/milTrackTrails";

export type MilTrackTrailsPayload = {
  ok: boolean;
  status: string;
  generatedAt: string | null;
  windowHours: number;
  aircraft: MilAircraftTrack[];
  ships: MilShipTrack[];
  counts?: {
    aircraft?: number;
    aircraftPoints?: number;
    ships?: number;
    shipPoints?: number;
  };
  note?: string | null;
};

/**
 * 이력이 바뀌는 주기는 30분 버킷(cron ingest)이다 — 5분이면 충분하고,
 * 서버 엣지 캐시(120초)가 방문자 수와 무관하게 D1 조회를 묶는다.
 */
const TRAILS_POLL_MS = 5 * 60_000;

export type UseMilTrackTrailsResult = {
  data: MilTrackTrailsPayload | null;
  error: string | null;
};

/**
 * 군용기·군함 항적 이력 폴링 — `/api/layers/mil-track-trails` (D1 이력만 읽는다 · 새 유료 API 0원).
 * 레이어가 꺼져 있으면 요청하지 않는다. 실패한 응답은 직전 성공 이력을 지우지 않는다.
 */
export function useMilTrackTrails(enabled: boolean): UseMilTrackTrailsResult {
  const [data, setData] = useState<MilTrackTrailsPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const inflightRef = useRef(false);

  const refresh = useCallback(async () => {
    if (!enabledRef.current || inflightRef.current) return;
    inflightRef.current = true;
    try {
      const res = await fetch(
        `/api/layers/mil-track-trails?hours=${MIL_TRAIL_WINDOW_HOURS}`,
        { cache: "no-store" },
      );
      if (!res.ok) throw new Error(`mil-track-trails 요청 실패: ${res.status}`);
      const payload = (await res.json()) as MilTrackTrailsPayload;
      if (!enabledRef.current) return;
      if (
        payload &&
        payload.ok === true &&
        Array.isArray(payload.aircraft) &&
        Array.isArray(payload.ships)
      ) {
        setData(payload);
        setError((prev) => (prev === null ? prev : null));
      } else {
        // 이력 표 없음·D1 타임아웃 — 직전 성공 이력은 그대로 두고 오류만 알린다
        setError(payload?.note ?? "항적 이력을 읽지 못했습니다.");
      }
    } catch (err) {
      if (enabledRef.current) {
        setError(err instanceof Error ? err.message : "항적 이력 로드 실패");
      }
    } finally {
      inflightRef.current = false;
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    void refresh();
    return visibleInterval(
      () => {
        void refresh();
      },
      TRAILS_POLL_MS,
      { immediateOnResume: false },
    );
  }, [enabled, refresh]);

  return { data, error };
}
