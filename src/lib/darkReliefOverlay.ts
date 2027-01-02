/**
 * «다크 릴리프» 표현 — 발사·표적 지도가 켜져 있는 동안만 바탕 지도에 얹는 절제된 어두운 기복 표현.
 *
 *  - 새 유료 API·새 타일 소스를 만들지 않는다. 이미 스타일에 올라가 있는 DEM 소스
 *    (`BASEMAP_SOURCE_IDS.terrain`)를 hillshade로 한 겹 얹고, 이미 있는 바다 면·국경 선·라벨
 *    레이어의 페인트 값만 바꾼다(지형 모드·인텔 모드 같은 코드).
 *  - 켤 때 건드린 레이어의 이전 값을 저장해 두고, 끌 때 그대로 되돌린다 — 바탕 스타일을 망가뜨리지 않는다.
 *  - 스타일 교체(setStyle)·컨텍스트 복구 뒤에는 레이어가 사라지므로 호출부가 `style.load`마다 다시 부른다.
 *  - 판단(무엇을 바꿀지)은 `planDarkRelief` 순수 함수로 분리해 테스트한다.
 */

import {
  BASEMAP_SOURCE_IDS,
  PLACE_LABEL_HIDE_LAYER_IDS,
  isOwnMapLayerId,
  type BasemapMapLike,
} from "@/lib/basemapMode";

export const DARK_RELIEF_HILLSHADE_LAYER_ID = "strike-dark-relief-hillshade";
/** 국경·해안이 어두운 바탕 위에서 또렷하게 읽히도록 — 얇고 절제된 회백색 */
export const DARK_RELIEF_BOUNDARY_COLOR = "rgba(208, 218, 230, 0.55)";
export const DARK_RELIEF_BOUNDARY_WIDTH = [
  "interpolate",
  ["linear"],
  ["zoom"],
  0,
  0.3,
  4,
  0.55,
  8,
  0.85,
  12,
  1.2,
] as const;
/** 육지보다 한 단계 더 깊은 바다 — 낮은 명도차만 남겨 육지 기복이 떠오르게 한다 */
export const DARK_RELIEF_WATER_COLOR = "rgb(4, 7, 12)";
export const DARK_RELIEF_BACKGROUND_COLOR = "#0a0f16";
export const DARK_RELIEF_MINOR_LABELS = PLACE_LABEL_HIDE_LAYER_IDS;

export type DarkReliefHillshadePaint = {
  "hillshade-exaggeration": unknown;
  "hillshade-shadow-color": string;
  "hillshade-highlight-color": string;
  "hillshade-accent-color": string;
  "hillshade-illumination-direction": number;
  "hillshade-illumination-anchor": "map" | "viewport";
};

/** 기복은 은은하게, 그림자는 깊게, 하이라이트는 중성 회색으로 — 지명·마커를 이기지 않는 세기 */
export function darkReliefHillshadePaint(): DarkReliefHillshadePaint {
  return {
    "hillshade-exaggeration": ["interpolate", ["linear"], ["zoom"], 0, 0.18, 3, 0.28, 6, 0.45, 10, 0.55, 14, 0.45],
    "hillshade-shadow-color": "rgba(0, 0, 0, 0.82)",
    "hillshade-highlight-color": "rgba(170, 182, 196, 0.38)",
    "hillshade-accent-color": "rgba(8, 12, 18, 0.5)",
    "hillshade-illumination-direction": 335,
    "hillshade-illumination-anchor": "viewport",
  };
}

export type DarkReliefStyleLayer = {
  id: string;
  type?: string;
  "source-layer"?: string;
};

export type DarkReliefEdit = { layerId: string; prop: string; value: unknown };

export type DarkReliefPlan = {
  paintEdits: DarkReliefEdit[];
  layoutEdits: DarkReliefEdit[];
  hillshade: {
    id: string;
    source: string;
    beforeLayerId?: string;
    paint: DarkReliefHillshadePaint;
  } | null;
};

function isBoundaryLine(layer: DarkReliefStyleLayer): boolean {
  const id = layer.id.toLowerCase();
  const sourceLayer = (layer["source-layer"] ?? "").toLowerCase();
  if (id.includes("disputed")) return false;
  return (
    id.startsWith("boundary_") ||
    id.includes("admin_boundary") ||
    id.includes("boundary-land") ||
    sourceLayer === "boundary"
  );
}

function isWaterFill(layer: DarkReliefStyleLayer): boolean {
  if (layer.type !== "fill") return false;
  const id = layer.id.toLowerCase();
  const sourceLayer = (layer["source-layer"] ?? "").toLowerCase();
  return id === "water" || id.startsWith("water_") || sourceLayer === "water" || id.includes("ocean");
}

/**
 * 스타일 레이어 목록 → 다크 릴리프 계획(순수 함수).
 *  - 바탕(background)·바다(fill) 색을 어둡게 정리
 *  - 국경·행정 경계(line)는 얇고 또렷하게
 *  - 소도시·마을 라벨(symbol)은 숨겨 표적 마커·핵심 지명만 남긴다
 *  - DEM 소스가 있으면 hillshade 한 겹(바다 면 아래·라벨 아래)
 */
export function planDarkRelief(
  style: { layers?: DarkReliefStyleLayer[] } | undefined | null,
  opts: { hasTerrainSource: boolean },
): DarkReliefPlan {
  const layers = Array.isArray(style?.layers) ? style!.layers! : [];
  const paintEdits: DarkReliefEdit[] = [];
  const layoutEdits: DarkReliefEdit[] = [];
  let waterBeforeId: string | undefined;
  let firstSymbolId: string | undefined;

  for (const layer of layers) {
    if (!layer?.id || isOwnMapLayerId(layer.id)) continue;
    if (layer.id === DARK_RELIEF_HILLSHADE_LAYER_ID) continue;
    const type = layer.type;
    if (type === "background") {
      paintEdits.push({
        layerId: layer.id,
        prop: "background-color",
        value: DARK_RELIEF_BACKGROUND_COLOR,
      });
      continue;
    }
    if (isWaterFill(layer)) {
      if (!waterBeforeId) waterBeforeId = layer.id;
      paintEdits.push({ layerId: layer.id, prop: "fill-color", value: DARK_RELIEF_WATER_COLOR });
      continue;
    }
    if (type === "line" && isBoundaryLine(layer)) {
      paintEdits.push({ layerId: layer.id, prop: "line-color", value: DARK_RELIEF_BOUNDARY_COLOR });
      paintEdits.push({
        layerId: layer.id,
        prop: "line-width",
        value: DARK_RELIEF_BOUNDARY_WIDTH,
      });
      continue;
    }
    if (type === "symbol") {
      if (!firstSymbolId) firstSymbolId = layer.id;
      if ((DARK_RELIEF_MINOR_LABELS as readonly string[]).includes(layer.id)) {
        layoutEdits.push({ layerId: layer.id, prop: "visibility", value: "none" });
      }
    }
  }

  const hillshade =
    opts.hasTerrainSource && layers.length > 0
      ? {
        id: DARK_RELIEF_HILLSHADE_LAYER_ID,
          source: BASEMAP_SOURCE_IDS.terrain,
          beforeLayerId: waterBeforeId ?? firstSymbolId,
          paint: darkReliefHillshadePaint(),
        }
      : null;

  return { paintEdits, layoutEdits, hillshade };
}

type EditableMap = BasemapMapLike & {
  getPaintProperty?: (layerId: string, name: string) => unknown;
};

type SavedDarkRelief = {
  paint: { layerId: string; prop: string; prev: unknown }[];
  layout: { layerId: string; prop: string; prev: unknown }[];
  hillshadeAdded: boolean;
};

const savedByMap = new WeakMap<object, SavedDarkRelief>();

function readStyleLayers(map: BasemapMapLike): DarkReliefStyleLayer[] | null {
  try {
    const style = map.getStyle() as { layers?: DarkReliefStyleLayer[] } | undefined;
    if (!style || !Array.isArray(style.layers) || style.layers.length === 0) return null;
    return style.layers;
  } catch {
    return null;
  }
}

function hasLayer(map: BasemapMapLike, id: string): boolean {
  try {
    return Boolean(map.getLayer(id));
  } catch {
    return false;
  }
}

/** 스타일이 통째로 바뀐 뒤 — 이전 스타일의 저장값은 새 스타일에 되돌리면 안 되므로 버리기만 한다 */
export function invalidateDarkReliefState(map: BasemapMapLike): void {
  savedByMap.delete(map as object);
}

/**
 * 다크 릴리프 켜기/끄기. 켜져 있는데 같은 스타일이면 아무 일도 하지 않는다(멱등).
 * 성공적으로 적용됐으면 true.
 */
export function applyStrikeDarkRelief(
  map: BasemapMapLike,
  on: boolean,
  opts?: { ultraLite?: boolean },
): boolean {
  if (!on) {
    restoreStrikeDarkRelief(map);
    return false;
  }
  const layers = readStyleLayers(map);
  if (!layers) return false;
  const editMap = map as EditableMap;
  const existing = savedByMap.get(map as object);
  if (existing && existing.hillshadeAdded && !hasLayer(map, DARK_RELIEF_HILLSHADE_LAYER_ID)) {
    // 스타일이 통째로 바뀌었다 — 이전 스타일의 저장값은 되돌리면 안 되므로 버리고 새로 저장한다
    savedByMap.delete(map as object);
  }
  const prior = savedByMap.get(map as object);

  let hasTerrainSource = false;
  try {
    hasTerrainSource = Boolean(map.getSource(BASEMAP_SOURCE_IDS.terrain));
  } catch {
    hasTerrainSource = false;
  }
  // 초경량 모드에서는 DEM 타일을 받지 않는다 — 페인트·라벨 정리만 한다
  if (opts?.ultraLite) hasTerrainSource = false;
  const plan = planDarkRelief({ layers }, { hasTerrainSource });
  const record: SavedDarkRelief = prior ?? { paint: [], layout: [], hillshadeAdded: false };

  // 이미 저장된 값이 있으면 «이전 값»을 다시 캡처하지 않고 현재 페인트만 다시 맞춘다 —
  // 다른 효과(대기·바다 색)가 덮어쓴 뒤에도 같은 효과를 다시 입히면 우리 값이 유지된다.
  for (const edit of plan.paintEdits) {
    if (!hasLayer(map, edit.layerId) || typeof map.setPaintProperty !== "function") continue;
    try {
      if (!prior) {
        const prev =
          typeof editMap.getPaintProperty === "function"
            ? editMap.getPaintProperty(edit.layerId, edit.prop)
            : undefined;
        record.paint.push({ layerId: edit.layerId, prop: edit.prop, prev });
      }
      map.setPaintProperty(edit.layerId, edit.prop, edit.value);
    } catch {
      /* 스타일 교체 중이면 다음 style.load에서 다시 */
    }
  }
  for (const edit of plan.layoutEdits) {
    if (!hasLayer(map, edit.layerId)) continue;
    try {
      if (!prior) {
        const prev = map.getLayoutProperty?.(edit.layerId, edit.prop);
        record.layout.push({ layerId: edit.layerId, prop: edit.prop, prev });
      }
      map.setLayoutProperty(edit.layerId, edit.prop, edit.value);
    } catch {
      /* layout unsupported */
    }
  }
  if (plan.hillshade && typeof map.addLayer === "function") {
    try {
      if (!hasLayer(map, plan.hillshade.id)) {
        map.addLayer(
          {
            id: plan.hillshade.id,
            type: "hillshade",
            source: plan.hillshade.source,
            paint: plan.hillshade.paint,
          },
          plan.hillshade.beforeLayerId,
        );
        record.hillshadeAdded = true;
      }
    } catch {
      /* hillshade unsupported — 나머지 표현은 그대로 */
    }
  }
  savedByMap.set(map as object, record);
  return true;
}

/** 다크 릴리프 끄기 — 건드렸던 레이어의 이전 페인트/레이아웃 값을 그대로 되돌린다 */
export function restoreStrikeDarkRelief(map: BasemapMapLike): void {
  const record = savedByMap.get(map as object);
  if (hasLayer(map, DARK_RELIEF_HILLSHADE_LAYER_ID)) {
    try {
      map.removeLayer?.(DARK_RELIEF_HILLSHADE_LAYER_ID);
    } catch {
      /* 스타일 교체 중 */
    }
  }
  if (!record) return;
  for (const item of record.paint) {
    if (item.prev === undefined) continue;
    if (!hasLayer(map, item.layerId)) continue;
    try {
      map.setPaintProperty?.(item.layerId, item.prop, item.prev);
    } catch {
      /* paint unsupported */
    }
  }
  for (const item of record.layout) {
    if (!hasLayer(map, item.layerId)) continue;
    // visibility는 명시값이 없으면 기본값이 visible이다
    const value = item.prev === undefined && item.prop === "visibility" ? "visible" : item.prev;
    if (value === undefined) continue;
    try {
      map.setLayoutProperty(item.layerId, item.prop, value);
    } catch {
      /* layout unsupported */
    }
  }
  savedByMap.delete(map as object);
}
