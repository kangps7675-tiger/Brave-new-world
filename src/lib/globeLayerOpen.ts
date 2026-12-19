"use client";

import type { LayerPrefs } from "@/lib/layerPrefs";
import type { CrinkLayerKey } from "@/data/crinkWatch";

/**
 * 지구본 레이어를 위에서 바로 켜 달라는 사건 — 상황실의 전쟁 징후·군사 움직임 항목이
 * 훈련구역·항모·정찰기·AIS·NAVAREA 같은 기존 레이어로 바로 연결된다.
 * GlobeDashboard가 이 이벤트를 듣고 patchLayerPrefsSoft로 켠다.
 */

export const GLOBE_LAYER_OPEN_EVENT = "cv:globe-layer-open";

export type GlobeLayerOpenDetail = {
  keys: readonly CrinkLayerKey[];
  flyTo?: { lat: number; lng: number; altitude?: number } | null;
};

export function requestGlobeLayers(detail: GlobeLayerOpenDetail): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<GlobeLayerOpenDetail>(GLOBE_LAYER_OPEN_EVENT, { detail }));
}

export function globeLayerPatch(keys: readonly CrinkLayerKey[]): Partial<LayerPrefs> {
  const patch: Partial<LayerPrefs> = {};
  for (const key of keys) patch[key] = true;
  return patch;
}
