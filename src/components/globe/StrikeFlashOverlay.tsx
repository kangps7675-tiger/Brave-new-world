"use client";

import { useEffect, useRef } from "react";
import { useMap } from "react-map-gl/maplibre";
import {
  STRIKE_FLASH_MS,
  pickStrikeFlashes,
  strikeFlashAlpha,
  strikeFlashRadiusPx,
  type StrikeFlashCandidate,
} from "@/lib/strikeFlash";

const SOURCE_ID = "strike-flash-src";
const GLOW_ID = "strike-flash-glow";
const CORE_ID = "strike-flash-core";
/** 불꽃 아이콘·속보 핀보다 아래에 깔아 그 위를 가리지 않는다 */
const ANCHORS = ["liveua-strikes", "flash-neon-hit", "map-labels-text"];

type Active = { id: string; lat: number; lng: number; startedAt: number };

type FlashMap = {
  getSource: (id: string) => { setData?: (data: unknown) => void } | undefined;
  getLayer: (id: string) => unknown;
  addSource: (id: string, spec: Record<string, unknown>) => void;
  addLayer: (spec: Record<string, unknown>, beforeId?: string) => void;
};

function ensureLayers(map: FlashMap): boolean {
  if (!map.getSource(SOURCE_ID)) {
    map.addSource(SOURCE_ID, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
  }
  const before = ANCHORS.find((id) => map.getLayer(id));
  if (!map.getLayer(GLOW_ID)) {
    map.addLayer(
      {
        id: GLOW_ID,
        type: "circle",
        source: SOURCE_ID,
        paint: {
          "circle-radius": ["get", "r"],
          "circle-color": "#ff8a3d",
          "circle-opacity": ["*", ["get", "a"], 0.32],
          "circle-blur": 1,
          "circle-pitch-alignment": "viewport",
        },
      },
      before,
    );
  }
  if (!map.getLayer(CORE_ID)) {
    map.addLayer(
      {
        id: CORE_ID,
        type: "circle",
        source: SOURCE_ID,
        paint: {
          "circle-radius": ["*", ["get", "r"], 0.38],
          "circle-color": "#ffd9a0",
          "circle-opacity": ["*", ["get", "a"], 0.5],
          "circle-blur": 1,
          "circle-pitch-alignment": "viewport",
        },
      },
      before,
    );
  }
  return true;
}

/**
 * 밤 쪽에서 확인된 공습이 방금 올라왔을 때, 그 자리에 은은한 불빛이 1.8초 번졌다 꺼진다.
 * 지구본 뒤편이면 MapLibre가 알아서 가린다. 소리는 없다. 지도를 죽이지 않도록 전체를 try/catch로 감싼다.
 */
export function StrikeFlashOverlay({
  strikes,
  enabled = true,
}: {
  strikes: readonly StrikeFlashCandidate[];
  /** false면 섬광을 만들지 않는다. 컴포넌트를 붙였다 떼지 않고 이 값만 바꾼다 */
  enabled?: boolean;
}) {
  const { current: ref } = useMap();
  const doneRef = useRef<Set<string>>(new Set());
  const activeRef = useRef<Active[]>([]);
  const rafRef = useRef<number | null>(null);
  const strikesRef = useRef(strikes);
  strikesRef.current = strikes;

  useEffect(() => {
    const map = ref?.getMap() as unknown as FlashMap | undefined;
    if (!map || !enabled) return;

    const frame = () => {
      rafRef.current = null;
      try {
        const now = Date.now();
        activeRef.current = activeRef.current.filter((a) => now - a.startedAt < STRIKE_FLASH_MS);
        if (ensureLayers(map)) {
          map.getSource(SOURCE_ID)?.setData?.({
            type: "FeatureCollection",
            features: activeRef.current.map((a) => ({
              type: "Feature",
              properties: {
                a: strikeFlashAlpha(now - a.startedAt),
                r: strikeFlashRadiusPx(now - a.startedAt),
              },
              geometry: { type: "Point", coordinates: [a.lng, a.lat] },
            })),
          });
        }
        if (activeRef.current.length > 0 && !document.hidden) {
          rafRef.current = window.requestAnimationFrame(frame);
        }
      } catch {
        activeRef.current = [];
      }
    };

    const check = () => {
      try {
        if (document.hidden) return;
        const now = Date.now();
        const room = 3 - activeRef.current.length;
        const picked = pickStrikeFlashes(strikesRef.current, now, doneRef.current, room);
        if (picked.length === 0) return;
        for (const f of picked) activeRef.current.push({ id: f.id, lat: f.lat, lng: f.lng, startedAt: now });
        if (rafRef.current == null) rafRef.current = window.requestAnimationFrame(frame);
      } catch {
        /* 번쩍임이 안 떠도 지도는 그대로 */
      }
    };

    check();
    const timer = window.setInterval(check, 4000);
    return () => {
      window.clearInterval(timer);
      if (rafRef.current != null) window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      // 끄는 순간 남아 있던 불꽃을 지운다. 레이어는 남겨 두어 다시 켤 때 새로 만들지 않는다
      activeRef.current = [];
      try {
        map.getSource(SOURCE_ID)?.setData?.({ type: "FeatureCollection", features: [] });
      } catch {
        /* 스타일 교체 중 */
      }
    };
  }, [ref, enabled]);

  return null;
}
