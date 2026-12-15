/**
 * 도시의 지리적 경계 — 행정구역이 아니라 시가지가 실제로 이어진 모양.
 *
 * 바탕지도 타일(OpenFreeMap, OpenMapTiles 구조)의 `landuse` 면 가운데 주거·상업·소매·산업 지역만 골라
 * 아주 흐린 면으로 깐다. 새로 받는 파일이 없고 보이는 범위의 타일만 읽는다.
 *
 * 선이 아니라 면으로 그리는 이유: 면의 선은 타일 가장자리에서 잘린 자리마다 줄이 생겨 도시 위에
 * 네모 격자가 비친다. 흐린 면은 가장자리가 곧 윤곽이 되고 이음매가 보이지 않는다.
 *
 * 줌 6.5부터 서서히 나타나 첫 지구본 화면에는 보이지 않는다. 속보 핀을 가리지 않고, 낮은 줌에서
 * 도시 면이 한꺼번에 그려져 느려지는 일도 없다.
 */

export const CITY_FOOTPRINT_SOURCE_ID = "basemap-city-footprint";
export const CITY_FOOTPRINT_LAYER_ID = "basemap-city-footprint-fill";

/** 시가지로 치는 landuse 분류 */
export const CITY_FOOTPRINT_CLASSES = ["residential", "commercial", "retail", "industrial"] as const;

export const CITY_FOOTPRINT_MIN_ZOOM = 6.5;

export type CityFootprintBasemap = "intel" | "terrain";

/** 어두운 바탕에는 푸른 흰빛, 밝은 지형 바탕에는 짙은 남색으로 — 둘 다 윤곽만 읽히는 정도 */
export function cityFootprintPaint(mode: CityFootprintBasemap): Record<string, unknown> {
  const dark = mode === "intel";
  return {
    "fill-color": dark ? "#9fb7d4" : "#3a4a63",
    "fill-opacity": [
      "interpolate",
      ["linear"],
      ["zoom"],
      CITY_FOOTPRINT_MIN_ZOOM,
      0,
      8.5,
      dark ? 0.1 : 0.12,
      12,
      dark ? 0.06 : 0.08,
    ],
    "fill-antialias": true,
  };
}

export function cityFootprintLayer(mode: CityFootprintBasemap): Record<string, unknown> {
  return {
    id: CITY_FOOTPRINT_LAYER_ID,
    type: "fill",
    "source-layer": "landuse",
    minzoom: CITY_FOOTPRINT_MIN_ZOOM,
    filter: ["in", ["get", "class"], ["literal", [...CITY_FOOTPRINT_CLASSES]]],
    paint: cityFootprintPaint(mode),
  };
}
