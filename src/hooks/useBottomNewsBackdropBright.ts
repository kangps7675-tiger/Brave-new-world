"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { BasemapTone } from "@/lib/basemapTone";
import type { MapGlobeMethods } from "@/lib/mapGlobeRef";
import {
  isBottomBackdropBright,
  sampleBottomBackdropPoints,
  type BackdropPoint,
} from "@/lib/news/bottomBackdrop";
import { visibleInterval } from "@/lib/visibleInterval";

/** 밤 경계 타일(`nightSunKey`)이 2분에 한 번 갈아 끼워지는 것과 같은 주기 */
export const BOTTOM_BACKDROP_REFRESH_MS = 120_000;

export type BottomBackdropProbe = {
  /** 지도 중심 — 카메라가 멈출 때마다 갱신되는 값 */
  center: BackdropPoint;
  /** 지도 중심 고도 */
  altitude: number;
  /** 지도 하단 좌표를 읽을 MapLibre 접근자 (GlobeDashboard의 globeRef) */
  globeRef?: RefObject<MapGlobeMethods | null>;
};

function readBackdropPoints(probe: BottomBackdropProbe): BackdropPoint[] {
  const methods = probe.globeRef?.current ?? null;
  if (!methods || typeof window === "undefined") return [probe.center];
  try {
    const canvas = methods.renderer()?.domElement ?? null;
    const width = canvas?.clientWidth || window.innerWidth;
    const height = canvas?.clientHeight || window.innerHeight;
    const map = methods.getMapLibreMap?.() ?? null;
    return sampleBottomBackdropPoints({
      width,
      height,
      toGlobeCoords: (x, y) => methods.toGlobeCoords(x, y),
      project: map
        ? (point) => {
            const p = map.project([point.lng, point.lat]);
            return p ? { x: p.x, y: p.y } : null;
          }
        : undefined,
      fallback: probe.center,
    });
  } catch {
    return [probe.center];
  }
}

/**
 * 하단 뉴스·속보 창 뒤가 밝은 지형인가 — 지형(밝은 위성·벡터) 모드의 낮 쪽일 때만 참.
 * 인텔(다크 벡터) 모드에서는 좌표를 읽지도 않고 바로 false 다.
 */
export function useBottomNewsBackdropBright(
  tone: BasemapTone,
  probe?: BottomBackdropProbe | null,
): boolean {
  const [bright, setBright] = useState(false);
  const latestRef = useRef<{ tone: BasemapTone; probe?: BottomBackdropProbe | null }>({
    tone,
    probe,
  });
  latestRef.current = { tone, probe };

  const recompute = useCallback(() => {
    const { tone: nextTone, probe: nextProbe } = latestRef.current;
    if (nextTone !== "light" || !nextProbe) {
      setBright((prev) => (prev ? false : prev));
      return;
    }
    const points = readBackdropPoints(nextProbe);
    const next = isBottomBackdropBright({
      basemapMode: "terrain",
      points,
      atMs: Date.now(),
    });
    setBright((prev) => (prev === next ? prev : next));
  }, []);

  // 카메라가 멈출 때마다(중심·고도) 또는 베이스맵 모드가 바뀔 때 다시 판정
  useEffect(() => {
    recompute();
  }, [recompute, tone, probe?.center.lat, probe?.center.lng, probe?.altitude]);

  // 해가 움직여 낮/밤이 뒤집히거나 탭으로 돌아올 때 다시 판정
  useEffect(() => {
    return visibleInterval(recompute, BOTTOM_BACKDROP_REFRESH_MS, {
      immediateOnResume: true,
      resumeJitterMs: 0,
    });
  }, [recompute]);

  return bright;
}
