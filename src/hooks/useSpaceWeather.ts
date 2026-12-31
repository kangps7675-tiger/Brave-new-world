"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { stableStringify } from "@/lib/pollingDedupe";
import { visibleInterval } from "@/lib/visibleInterval";
import {
  classifyGpsJamContext,
  spaceWeatherUnavailable,
  type GpsJamContext,
  type GScale,
  type GScaleText,
  type SpaceWeatherSnapshot,
} from "@/lib/spaceWeather";

/** NOAA 3시간 K 지수 · 서버 15분 캐시 — 클라이언트는 15분마다 다시 묻는다 */
const FETCH_MS = 15 * 60 * 1000;

function snapshotFromPayload(payload: unknown, status: number): SpaceWeatherSnapshot | null {
  if (!payload || typeof payload !== "object") return null;
  const obj = payload as Record<string, unknown>;
  if (obj.available === true) {
    const kp = typeof obj.kp === "number" ? obj.kp : Number(obj.kp);
    if (!Number.isFinite(kp)) return null;
    const gScale = Number(obj.gScale);
    return {
      available: true,
      kp,
      gScale: (gScale >= 0 && gScale <= 5 ? Math.floor(gScale) : 0) as GScale,
      gLabel: typeof obj.gLabel === "string" ? (obj.gLabel as `G${GScale}`) : "G0",
      gText: (typeof obj.gText === "string" ? obj.gText : "none") as GScaleText,
      observedAt: typeof obj.observedAt === "string" ? obj.observedAt : "",
      aRunning: typeof obj.aRunning === "number" ? obj.aRunning : null,
      stationCount: typeof obj.stationCount === "number" ? obj.stationCount : null,
      stale: obj.stale === true,
      attribution: typeof obj.attribution === "string" ? obj.attribution : "",
      sourceUrl: typeof obj.sourceUrl === "string" ? obj.sourceUrl : "",
      fetchedAt: typeof obj.fetchedAt === "string" ? obj.fetchedAt : new Date().toISOString(),
    };
  }
  if (obj.available === false) {
    return {
      available: false,
      reason:
        typeof obj.reason === "string" && obj.reason ? obj.reason : `HTTP ${status}`,
      attribution: typeof obj.attribution === "string" ? obj.attribution : "",
      sourceUrl: typeof obj.sourceUrl === "string" ? obj.sourceUrl : "",
      fetchedAt: typeof obj.fetchedAt === "string" ? obj.fetchedAt : new Date().toISOString(),
    };
  }
  return null;
}

function snapshotKey(snapshot: SpaceWeatherSnapshot): string {
  return snapshot.available
    ? stableStringify({
        available: true,
        kp: snapshot.kp,
        gScale: snapshot.gScale,
        observedAt: snapshot.observedAt,
        stale: snapshot.stale,
      })
    : stableStringify({ available: false, reason: snapshot.reason });
}

/**
 * GPS 재밍 레이어가 켜졌을 때만 NOAA 행성 K 지수를 읽어 오탐 판별 문구로 바꾼다.
 * 응답이 없거나 실패하면 null(로딩) 대신 "NOAA 미수신" 문맥을 돌려준다.
 */
export function useSpaceWeatherContext(enabled: boolean): GpsJamContext | null {
  const [snapshot, setSnapshot] = useState<SpaceWeatherSnapshot | null>(null);
  /** 내용이 같은 응답이면 state를 덮지 않는다 */
  const lastKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const load = async () => {
      if (typeof document !== "undefined" && document.hidden) return;
      let next: SpaceWeatherSnapshot;
      try {
        const res = await fetch("/api/space-weather", { cache: "default" });
        let payload: unknown = null;
        try {
          payload = await res.json();
        } catch {
          payload = null;
        }
        const parsed = snapshotFromPayload(payload, res.status);
        next = parsed ?? spaceWeatherUnavailable(`HTTP ${res.status}`);
      } catch {
        next = spaceWeatherUnavailable("network error");
      }
      if (cancelled) return;
      const key = snapshotKey(next);
      if (key === lastKeyRef.current) return;
      lastKeyRef.current = key;
      setSnapshot(next);
    };
    void load();
    const stop = visibleInterval(() => void load(), FETCH_MS);
    return () => {
      cancelled = true;
      stop();
    };
  }, [enabled]);

  return useMemo(
    () => (enabled && snapshot ? classifyGpsJamContext(snapshot) : null),
    [enabled, snapshot],
  );
}
