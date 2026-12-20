/**
 * 실제 OSM 건물 외곽선 3D (`3d-buildings`, OpenFreeMap planet building) 설정.
 *
 * 2026-12-20 강필성 지시: "줌 12 이상 확대 시 실제 건물 외곽선이 3D 로 올라오게".
 * 기존 레이어(인텔 줌 13 · 지형 줌 14)를 인텔·지형 모두 줌 12로 내리고,
 * 높이 속성에 `levels × 3m` 폴백을 더한다(render_height → height → levels → 10m).
 * Ultra-Lite에서는 레이어 visibility를 none으로 두어 끈다(MapGlobeView 쪽 처리).
 */

export const VECTOR_BUILDINGS_MIN_ZOOM = 12;
/** 높이를 0에서 실제 값까지 부드럽게 올리는 구간(줌 단위) */
export const VECTOR_BUILDINGS_RISE_ZOOM = 1;

export function vectorBuildingHeightExpression(minZoom: number = VECTOR_BUILDINGS_MIN_ZOOM): unknown[] {
  return [
    "interpolate",
    ["linear"],
    ["zoom"],
    minZoom,
    0,
    minZoom + VECTOR_BUILDINGS_RISE_ZOOM,
    [
      "coalesce",
      ["get", "render_height"],
      ["get", "height"],
      ["case", ["has", "levels"], ["*", ["to-number", ["get", "levels"]], 3], 10],
    ],
  ];
}

export function vectorBuildingBaseExpression(): unknown[] {
  return ["coalesce", ["get", "render_min_height"], ["get", "min_height"], 0];
}

/** 인텔·지형 모두 같은 줌에서 올라온다(기존에는 인텔이 1줌 일찍). */
export function vectorBuildingsMinZoomForMode(mode: "intel" | "terrain"): number {
  void mode; // 인텔·지형 공통 — 시그니처는 호출부 호환용
  return VECTOR_BUILDINGS_MIN_ZOOM;
}
