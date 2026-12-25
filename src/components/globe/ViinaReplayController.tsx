"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useMap } from "react-map-gl/maplibre";
import {
  VIINA_DOT_CALLOUT_LAYER_ID,
  VIINA_DOT_LAYER_ID,
  VIINA_DOT_PAINT,
  VIINA_DOT_SOURCE_ID,
  VIINA_REPLAY_RING_LAYER_ID,
} from "@/lib/viinaEventDots";
import {
  REPLAY_DAY_MS,
  replayCalloutPaint,
  replayDayIndexAt,
  replayDotPaint,
  replayRingPaint,
  replayTotalMs,
} from "@/lib/viinaReplay";
import {
  getViinaReplayServerState,
  getViinaReplayState,
  stopViinaReplay,
  subscribeViinaReplay,
  updateViinaReplayProgress,
} from "@/lib/viinaReplayStore";

type PaintMap = {
  getLayer: (id: string) => unknown;
  setPaintProperty: (layer: string, prop: string, value: unknown) => void;
  addLayer: (spec: Record<string, unknown>, beforeId?: string) => void;
  removeLayer: (id: string) => void;
  getSource: (id: string) => unknown;
};

/** 프레임마다 식을 다시 칠하는 간격(ms). 점이 1,500개라 30fps 안쪽으로 묶는다(시작값) */
const FRAME_GAP_MS = 33;

function applyAll(map: PaintMap, paint: Record<string, unknown>, layer: string) {
  for (const [k, v] of Object.entries(paint)) map.setPaintProperty(layer, k, v);
}

function restore(map: PaintMap) {
  try {
    if (map.getLayer(VIINA_DOT_LAYER_ID)) applyAll(map, { ...VIINA_DOT_PAINT }, VIINA_DOT_LAYER_ID);
    if (map.getLayer(VIINA_DOT_CALLOUT_LAYER_ID)) map.setPaintProperty(VIINA_DOT_CALLOUT_LAYER_ID, "text-opacity", 1);
    if (map.getLayer(VIINA_REPLAY_RING_LAYER_ID)) map.removeLayer(VIINA_REPLAY_RING_LAYER_ID);
  } catch {
    /* 스타일 교체 중 */
  }
}

function ensureRing(map: PaintMap) {
  if (map.getLayer(VIINA_REPLAY_RING_LAYER_ID) || !map.getSource(VIINA_DOT_SOURCE_ID)) return;
  map.addLayer(
    {
      id: VIINA_REPLAY_RING_LAYER_ID,
      type: "circle",
      source: VIINA_DOT_SOURCE_ID,
      filter: ["==", ["get", "ring"], 1],
      paint: {
        "circle-radius": 0,
        "circle-color": "#ff2a2a",
        "circle-opacity": 0,
        "circle-stroke-color": "#ff6a5a",
        "circle-stroke-width": 1.6,
        "circle-stroke-opacity": 0,
        "circle-pitch-alignment": "viewport",
      },
    },
    map.getLayer(VIINA_DOT_CALLOUT_LAYER_ID) ? VIINA_DOT_CALLOUT_LAYER_ID : undefined,
  );
}

/**
 * VIINA 사건 점 재생 — 상태가 running이면 프레임마다 점 레이어의 페인트 식에 지금 시각을 넣어,
 * 오래된 날의 점부터 터지게 한다. 점 자료는 그대로 두고 칠하는 식만 바꾼다.
 * 끝나면 평소 페인트로 되돌린다. 오류가 나도 지도를 죽이지 않는다.
 */
export function ViinaReplayController({ enabled = true }: { enabled?: boolean }) {
  const { current: ref } = useMap();
  const running = useSyncExternalStore(
    subscribeViinaReplay,
    () => getViinaReplayState().running,
    () => getViinaReplayServerState().running,
  );

  useEffect(() => {
    const map = ref?.getMap() as unknown as PaintMap | undefined;
    if (!map || !enabled || !running) return undefined;
    const reduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
    const { startedAt, windowDays } = getViinaReplayState();
    const total = replayTotalMs(windowDays);
    let raf: number | null = null;
    let last = -FRAME_GAP_MS;
    let lastDay: number | null = -1;
    let paused = false;
    let pausedAt = 0;
    let offset = 0;

    const frame = () => {
      raf = null;
      try {
        if (document.hidden) {
          // 숨은 탭에서는 시계를 멈추고 돌아오면 이어 간다
          if (!paused) {
            paused = true;
            pausedAt = performance.now();
          }
          raf = window.requestAnimationFrame(frame);
          return;
        }
        if (paused) {
          offset += performance.now() - pausedAt;
          paused = false;
        }
        const t = performance.now() - startedAt - offset;
        if (t >= total) {
          restore(map);
          stopViinaReplay();
          return;
        }
        if (t - last >= FRAME_GAP_MS) {
          last = t;
          ensureRing(map);
          if (map.getLayer(VIINA_DOT_LAYER_ID)) applyAll(map, replayDotPaint(t, { reduced }), VIINA_DOT_LAYER_ID);
          if (map.getLayer(VIINA_DOT_CALLOUT_LAYER_ID)) {
            map.setPaintProperty(VIINA_DOT_CALLOUT_LAYER_ID, "text-opacity", replayCalloutPaint(t)["text-opacity"]);
          }
          if (!reduced && map.getLayer(VIINA_REPLAY_RING_LAYER_ID)) applyAll(map, replayRingPaint(t), VIINA_REPLAY_RING_LAYER_ID);
          const day = replayDayIndexAt(t, windowDays);
          if (day !== lastDay) {
            lastDay = day;
            updateViinaReplayProgress(day, 0);
          }
        }
        raf = window.requestAnimationFrame(frame);
      } catch {
        restore(map);
        stopViinaReplay();
      }
    };
    raf = window.requestAnimationFrame(frame);

    return () => {
      if (raf != null) window.cancelAnimationFrame(raf);
      restore(map);
    };
  }, [ref, enabled, running]);

  return null;
}

export const VIINA_REPLAY_DAY_MS = REPLAY_DAY_MS;
