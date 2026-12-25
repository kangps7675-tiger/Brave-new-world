"use client";

import { useEffect, useRef } from "react";
import { useMap } from "react-map-gl/maplibre";
import { RING_TOTAL_MS, burstRings, type VerdictUpgrade } from "@/lib/verdictUpgradeBurst";
import { subscribeVerdictUpgrades } from "@/lib/verdictUpgradeStore";

const SOURCE_ID = "verdict-upgrade-src";
const RING_ID = "verdict-upgrade-ring";
/** 속보 핀·불꽃 아이콘 아래, 지명 위에 깐다 */
const ANCHORS = ["liveua-strikes", "flash-neon-hit", "map-labels-text"];
/** 승급 링이 동시에 도는 상한 */
const MAX_ACTIVE = 4;

type Active = { upgrade: VerdictUpgrade; lat: number; lng: number; startedAt: number };

type RingMap = {
  getSource: (id: string) => { setData?: (data: unknown) => void } | undefined;
  getLayer: (id: string) => unknown;
  addSource: (id: string, spec: Record<string, unknown>) => void;
  addLayer: (spec: Record<string, unknown>, beforeId?: string) => void;
};

function colorOf(to: VerdictUpgrade["to"]): string {
  return to === "confirmed" ? "#34d399" : "#f59e0b";
}

function ensureLayer(map: RingMap) {
  if (!map.getSource(SOURCE_ID)) {
    map.addSource(SOURCE_ID, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
  }
  if (map.getLayer(RING_ID)) return;
  const before = ANCHORS.find((id) => map.getLayer(id));
  map.addLayer(
    {
      id: RING_ID,
      type: "circle",
      source: SOURCE_ID,
      paint: {
        "circle-radius": ["get", "r"],
        "circle-color": ["get", "c"],
        "circle-opacity": ["get", "f"],
        "circle-stroke-color": ["get", "c"],
        "circle-stroke-width": ["get", "w"],
        "circle-stroke-opacity": ["get", "a"],
        "circle-pitch-alignment": "viewport",
      },
    },
    before,
  );
}

/**
 * 판정이 올라간 사건의 자리에서 링이 연달아 번져 나간다(확인이면 네 겹, 유력이면 두 겹).
 * 좌표 없는 속보는 그리지 않는다. 지구본 뒤편이면 MapLibre가 가린다. 지도를 죽이지 않도록 전체를 try/catch로 감싼다.
 */
export function VerdictUpgradeRings({ enabled = true }: { enabled?: boolean }) {
  const { current: ref } = useMap();
  const activeRef = useRef<Active[]>([]);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const map = ref?.getMap() as unknown as RingMap | undefined;
    if (!map || !enabled) return;

    const frame = () => {
      rafRef.current = null;
      try {
        const now = Date.now();
        activeRef.current = activeRef.current.filter((a) => now - a.startedAt <= RING_TOTAL_MS[a.upgrade.tier]);
        ensureLayer(map);
        const features = activeRef.current.flatMap((a) =>
          burstRings(now - a.startedAt, a.upgrade.tier).map((ring) => ({
            type: "Feature",
            properties: { ...ring, c: colorOf(a.upgrade.to) },
            geometry: { type: "Point", coordinates: [a.lng, a.lat] },
          })),
        );
        map.getSource(SOURCE_ID)?.setData?.({ type: "FeatureCollection", features });
        if (activeRef.current.length > 0 && !document.hidden) {
          rafRef.current = window.requestAnimationFrame(frame);
        }
      } catch {
        activeRef.current = [];
      }
    };

    const unsubscribe = subscribeVerdictUpgrades((upgrade) => {
      if (upgrade.lat == null || upgrade.lng == null || document.hidden) return;
      if (activeRef.current.length >= MAX_ACTIVE) activeRef.current.shift();
      // 도장이 닿는 순간(200ms)에 맞춰 링을 시작한다
      activeRef.current.push({ upgrade, lat: upgrade.lat, lng: upgrade.lng, startedAt: Date.now() + 200 });
      if (rafRef.current == null) rafRef.current = window.requestAnimationFrame(frame);
    });

    return () => {
      unsubscribe();
      if (rafRef.current != null) window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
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
