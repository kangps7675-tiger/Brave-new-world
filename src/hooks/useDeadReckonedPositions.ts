"use client";

import { useEffect, useRef, type RefObject } from "react";
import type { MapRef } from "react-map-gl/maplibre";
import { useGpuMotionGate } from "@/hooks/useGpuMotionGate";
import { visibleInterval } from "@/lib/visibleInterval";
import {
  AIRCRAFT_DR_PRESET,
  VESSEL_DR_PRESET,
  buildDrMotionFeatures,
  deadReckonPosition,
  aircraftFixFromAdsb,
  vesselFixFromAis,
  DR_MAX_MOTION_TRACKS,
  type AdsbFixLike,
  type AisFixLike,
  type DeadReckoningKind,
  type DeadReckonedPosition,
  type DrMovedTrack,
  type DeadReckonInput,
} from "@/lib/realtime/deadReckoning";

/** 보간 주기 — 1초에 한 번. 프레임마다 돌리지 않는다 */
export const DEAD_RECKON_INTERVAL_MS = 1000;

/** 항적 트레일·속도 벡터를 담는 독립 소스/레이어 — GlobeFx(`globe-fx-*`)와 겹치지 않는 별도 이름 */
export const DR_MOTION_SOURCE_ID = "palantir-dr-motion-source";
export const DR_TRAIL_LAYER_ID = "palantir-dr-trails";
export const DR_VECTOR_LAYER_ID = "palantir-dr-vectors";

export const DR_ACTIVE_ATTR = "data-palantir-dr-active";
export const DR_COUNT_ATTR = "data-palantir-dr-extrapolated";
export const DR_NOTE_ATTR = "data-palantir-dr-note";
export const DR_NOTE_TEXT =
  "표시 위치는 마지막 실제 수신 좌표에서 침로·속도로 외삽한 추정 위치입니다(최대 10분).";

/** AIS·ADS-B symbol 레이어 아래에 깔 앵커 */
const DR_ANCHORS = ["ais-heading-incident-ring", "ais-heading-symbols", "aircraft-symbols", "map-labels-text"];

const EMPTY_FC: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

export type DeadReckoningLayerSource = {
  /** MapLibre GeoJSON source id — React <Source>가 만든 것을 그대로 쓴다 */
  sourceId: string;
  /** 마지막으로 받은 FeatureCollection (수신 좌표 기준) */
  data: GeoJSON.FeatureCollection;
  /** feature.properties.index → 원본 레코드 (AisVessel · MilitaryAircraft 등) */
  tracks: readonly unknown[];
  kind: DeadReckoningKind;
};

export type UseDeadReckonedPositionsOptions = {
  mapRef: RefObject<MapRef | null>;
  mapLoaded: boolean;
  layers: readonly DeadReckoningLayerSource[];
  /** 보간 주기(ms) — 기본 1초 */
  intervalMs?: number;
};

type SourceLike = { setData?: (data: unknown) => void };

type DrMapLike = {
  getSource: (id: string) => unknown;
  getLayer: (id: string) => unknown;
  addSource: (id: string, spec: Record<string, unknown>) => void;
  addLayer: (spec: Record<string, unknown>, beforeId?: string) => void;
  getContainer?: () => HTMLElement;
};

function asSource(map: DrMapLike, id: string): SourceLike | null {
  const src = map.getSource(id) as SourceLike | null | undefined;
  return src && typeof src.setData === "function" ? src : null;
}

function ensureMotionLayers(map: DrMapLike): SourceLike | null {
  try {
    if (!map.getSource(DR_MOTION_SOURCE_ID)) {
      map.addSource(DR_MOTION_SOURCE_ID, { type: "geojson", data: EMPTY_FC });
    }
    if (!map.getLayer(DR_TRAIL_LAYER_ID) || !map.getLayer(DR_VECTOR_LAYER_ID)) {
      const before = DR_ANCHORS.find((id) => map.getLayer(id));
      if (!map.getLayer(DR_TRAIL_LAYER_ID)) {
        map.addLayer(
          {
            id: DR_TRAIL_LAYER_ID,
            type: "line",
            source: DR_MOTION_SOURCE_ID,
            filter: ["==", ["get", "kind"], "trail"],
            layout: { "line-cap": "round", "line-join": "round" },
            paint: {
              "line-color": ["get", "color"],
              "line-width": ["interpolate", ["linear"], ["zoom"], 1, 0.6, 4, 1.2, 8, 2.2],
              "line-opacity": ["get", "opacity"],
            },
          },
          before,
        );
      }
      if (!map.getLayer(DR_VECTOR_LAYER_ID)) {
        map.addLayer(
          {
            id: DR_VECTOR_LAYER_ID,
            type: "line",
            source: DR_MOTION_SOURCE_ID,
            filter: ["==", ["get", "kind"], "vector"],
            layout: { "line-cap": "round", "line-join": "round" },
            paint: {
              "line-color": ["get", "color"],
              "line-width": ["interpolate", ["linear"], ["zoom"], 1, 0.5, 4, 1.0, 8, 1.8],
              "line-dasharray": [0.8, 1.4],
              "line-opacity": ["get", "opacity"],
            },
          },
          before,
        );
      }
    }
    return asSource(map, DR_MOTION_SOURCE_ID);
  } catch {
    return null;
  }
}

function fixInputForItem(
  kind: DeadReckoningKind,
  item: unknown,
  nowMs: number,
): DeadReckonInput | null {
  if (!item || typeof item !== "object") return null;
  const rec = item as Record<string, unknown>;
  const lat = Number(rec.lat);
  const lng = Number(rec.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return kind === "aircraft"
    ? aircraftFixFromAdsb(rec as AdsbFixLike, nowMs)
    : vesselFixFromAis(rec as AisFixLike);
}

function trackIdForItem(kind: DeadReckoningKind, item: unknown, index: number): string {
  if (item && typeof item === "object") {
    const rec = item as Record<string, unknown>;
    const raw = kind === "aircraft" ? (rec.hex ?? rec.id) : (rec.mmsi ?? rec.id);
    if (typeof raw === "string" && raw.length > 0) return raw;
  }
  return `${kind === "aircraft" ? "a" : "v"}-${index}`;
}

function clearContainerAttrs(map: DrMapLike): void {
  try {
    const el = map.getContainer?.();
    if (!el) return;
    el.removeAttribute(DR_ACTIVE_ATTR);
    el.removeAttribute(DR_COUNT_ATTR);
    el.removeAttribute(DR_NOTE_ATTR);
  } catch {
    /* 컨테이너가 이미 치워졌을 때 */
  }
}

function setContainerAttrs(map: DrMapLike, extrapolatedCount: number): void {
  try {
    const el = map.getContainer?.();
    if (!el) return;
    el.setAttribute(DR_ACTIVE_ATTR, extrapolatedCount > 0 ? "1" : "0");
    el.setAttribute(DR_COUNT_ATTR, String(extrapolatedCount));
    el.setAttribute(DR_NOTE_ATTR, DR_NOTE_TEXT);
  } catch {
    /* 속성 하나 때문에 지도가 멈추면 안 된다 */
  }
}

/** 비활성·숨은 탭·모션 줄이기·초경량: 소스를 마지막 수신 좌표로 되돌리고 외삽 표시를 지운다 */
function restoreBaseData(mapRef: RefObject<MapRef | null>, layers: readonly DeadReckoningLayerSource[]): void {
  try {
    const map = mapRef.current?.getMap() as unknown as DrMapLike | undefined;
    if (!map) return;
    for (const layer of layers) {
      if (!layer.data?.features?.length) continue;
      asSource(map, layer.sourceId)?.setData?.(layer.data);
    }
    asSource(map, DR_MOTION_SOURCE_ID)?.setData?.(EMPTY_FC);
    clearContainerAttrs(map);
  } catch {
    /* 스타일 교체 중일 수 있다 — 다음 틱/마운트가 다시 잡는다 */
  }
}

/**
 * 선박·항공기 Dead-Reckoning 1초 보간 훅.
 *
 *  · MapLibre `<Source>` 3개(AIS heading · AIS aspect · 항공기 symbol)의 좌표만
 *    경량으로 다시 써서 마커가 매끄럽게 미끄러지게 한다. React state 갱신 0회.
 *  · 꼬리선·속도 벡터는 별도 독립 소스(`palantir-dr-motion-source`)에 GPU 배치 line 레이어 둘로 그린다.
 *  · `ultraLite` · `prefers-reduced-motion` · 숨은 탭(`document.hidden`)에서는 자동 정지
 *    (`useGpuMotionGate` + `visibleInterval`)하고, 정지 시 수신 좌표로 되돌린다.
 *  · 보간한 마커 feature에는 `isExtrapolated: true` · `extrapolatedSec` · `reportedLat/Lng`를 붙이고,
 *    지도 컨테이너에도 `data-palantir-dr-active` · `data-palantir-dr-extrapolated` · `data-palantir-dr-note`를 남긴다.
 */
export function useDeadReckonedPositions({
  mapRef,
  mapLoaded,
  layers,
  intervalMs = DEAD_RECKON_INTERVAL_MS,
}: UseDeadReckonedPositionsOptions): void {
  const gate = useGpuMotionGate();
  const latestLayersRef = useRef(layers);
  latestLayersRef.current = layers;

  const active = mapLoaded && gate.animationsEnabled;

  useEffect(() => {
    if (!active) {
      restoreBaseData(mapRef, latestLayersRef.current);
      return undefined;
    }

    const tick = () => {
      try {
        if (typeof document !== "undefined" && document.hidden) return;
        const map = mapRef.current?.getMap() as unknown as DrMapLike | undefined;
        if (!map) return;
        const nowMs = Date.now();
        const currentLayers = latestLayersRef.current;
        const vesselCache = new Map<number, DeadReckonedPosition>();
        const aircraftCache = new Map<number, DeadReckonedPosition>();
        const seenTracks = new Set<string>();
        const movedTracks: DrMovedTrack[] = [];
        let extrapolatedCount = 0;

        for (const layer of currentLayers) {
          const base = layer.data;
          if (!base || !Array.isArray(base.features) || base.features.length === 0) continue;
          const source = asSource(map, layer.sourceId);
          if (!source) continue;
          const preset = layer.kind === "aircraft" ? AIRCRAFT_DR_PRESET : VESSEL_DR_PRESET;
          const cache = layer.kind === "aircraft" ? aircraftCache : vesselCache;
          const nextFeatures = new Array<GeoJSON.Feature>(base.features.length);

          for (let i = 0; i < base.features.length; i++) {
            const feature = base.features[i]!;
            const props = feature.properties as Record<string, unknown> | null | undefined;
            const index = Number(props?.index);
            const item = Number.isFinite(index) ? layer.tracks[index] : undefined;
            if (item === undefined) {
              nextFeatures[i] = feature;
              continue;
            }
            let dr = cache.get(index);
            if (dr === undefined) {
              const input = fixInputForItem(layer.kind, item, nowMs);
              dr = input
                ? deadReckonPosition(input, { nowMs, preset })
                : {
                    lat: Number((item as { lat?: unknown }).lat),
                    lng: Number((item as { lng?: unknown }).lng),
                    reportedLat: Number((item as { lat?: unknown }).lat),
                    reportedLng: Number((item as { lng?: unknown }).lng),
                    isExtrapolated: false,
                    elapsedMs: 0,
                    appliedMs: 0,
                    speedKnots: null,
                    speedClamped: false,
                    courseDeg: null,
                    distanceKm: 0,
                    reason: "invalid-position",
                  };
              cache.set(index, dr);
            }
            if (!dr.isExtrapolated) {
              nextFeatures[i] = feature;
              continue;
            }
            nextFeatures[i] = {
              ...feature,
              geometry: { type: "Point", coordinates: [dr.lng, dr.lat] },
              properties: {
                ...props,
                isExtrapolated: true,
                extrapolatedSec: Math.round(dr.appliedMs / 1000),
                reportedLat: dr.reportedLat,
                reportedLng: dr.reportedLng,
              },
            };
            const trackKey = `${layer.kind}:${index}`;
            if (!seenTracks.has(trackKey)) {
              seenTracks.add(trackKey);
              extrapolatedCount += 1;
              if (movedTracks.length < DR_MAX_MOTION_TRACKS) {
                movedTracks.push({ id: trackIdForItem(layer.kind, item, index), kind: layer.kind, position: dr });
              }
            }
          }

          try {
            source.setData?.({ type: "FeatureCollection", features: nextFeatures });
          } catch {
            /* 소스가 잠시 사라졌을 수 있다 — 다음 틱에 다시 */
          }
        }

        const motionSource = ensureMotionLayers(map);
        motionSource?.setData?.(buildDrMotionFeatures(movedTracks));
        setContainerAttrs(map, extrapolatedCount);
      } catch {
        /* 지도·스타일 전환 중 오류로 루프가 죽지 않게 */
      }
    };

    tick();
    const stop = visibleInterval(tick, intervalMs, { immediateOnResume: true, resumeJitterMs: 80 });
    return () => {
      stop();
    };
  }, [active, intervalMs, mapLoaded, mapRef]);
}

/** 테스트·디버그용 상수 재-export */
export { EMPTY_FC as EMPTY_DR_FEATURE_COLLECTION };
