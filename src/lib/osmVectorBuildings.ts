/**
 * 실제 OSM 건물 외곽선 3D (`3d-buildings`, OpenFreeMap planet building) 설정.
 *
 * 2026-12-20 강필성 지시: "줌 12 이상 확대 시 실제 건물 외곽선이 3D 로 올라오게".
 * 기존 레이어(인텔 줌 13 · 지형 줌 14)를 인텔·지형 모두 줌 12로 내리고,
 * 높이 속성에 `levels × 3m` 폴백을 더한다(render_height → height → levels → 10m).
 * Ultra-Lite에서는 레이어 visibility를 none으로 두어 끈다(MapGlobeView 쪽 처리).
 *
 * 2026-12-20 저사양 최적화:
 * - `liteMode`(ultraLite 또는 약한 기기)에서는 시작 줌을 14로 올려 한 화면의 건물
 *   삼각분할(earcut) 물량을 줄이고, `fill-extrusion-vertical-gradient`를 꺼 GPU 부하를 낮춘다.
 *   고성능 환경은 기존 줌 12·수직 그라데이션을 그대로 유지한다.
 * - 인텔 Dark · 지형 Liberty 스타일 모두 이미 `openmaptiles`(planet, `building`
 *   source-layer) 벡터 소스를 갖고 있다. 있으면 그 소스를 재사용하고, 없을 때만
 *   폴백 `<Source id="openfreemap-buildings">`를 단다.
 */

import { OPENFREEMAP_PLANET_URL } from "@/lib/basemapMode";

export const VECTOR_BUILDINGS_MIN_ZOOM = 12;
/** 저사양(liteMode) — 줌 12 대비 한 화면 건물 수가 약 1/16이라 삼각분할 물량이 크게 줄어든다 */
export const VECTOR_BUILDINGS_LITE_MIN_ZOOM = 14;
/** 높이를 0에서 실제 값까지 부드럽게 올리는 구간(줌 단위) */
export const VECTOR_BUILDINGS_RISE_ZOOM = 1;

/** 3D 건물이 읽는 벡터 타일 source-layer */
export const VECTOR_BUILDINGS_SOURCE_LAYER = "building";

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

/** 인텔·지형 모두 같은 줌에서 올라온다(기존에는 인텔이 1줌 일찍). 저사양은 줌 14부터. */
export function vectorBuildingsMinZoomForMode(
  mode: "intel" | "terrain",
  liteMode = false,
): number {
  void mode; // 인텔·지형 공통 — 시그니처는 호출부 호환용
  return liteMode ? VECTOR_BUILDINGS_LITE_MIN_ZOOM : VECTOR_BUILDINGS_MIN_ZOOM;
}

/** 저사양에서는 수직 그라데이션을 꺼 저사양 GPU의 프래그먼트 연산을 줄인다. */
export function vectorBuildingVerticalGradient(liteMode: boolean): boolean {
  return !liteMode;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object"
    ? (value as Record<string, unknown>)
    : null;
}

function isOpenFreeMapPlanetVectorSource(source: unknown): boolean {
  const rec = asRecord(source);
  if (!rec || rec.type !== "vector") return false;
  if (typeof rec.url === "string" && rec.url.startsWith(OPENFREEMAP_PLANET_URL)) {
    return true;
  }
  return (
    Array.isArray(rec.tiles) &&
    rec.tiles.some(
      (tile) => typeof tile === "string" && tile.startsWith(OPENFREEMAP_PLANET_URL),
    )
  );
}

/**
 * 이미 로드된 스타일 안에서 3D 건물 레이어가 재사용할 수 있는 OpenFreeMap planet
 * 벡터 소스 id를 찾는다. 찾지 못하면 null.
 *
 * 재사용 조건:
 * 1. 소스가 벡터(vector)이고 url 또는 tiles가 OpenFreeMap planet을 가리킨다.
 * 2. 스타일 레이어 중 그 소스를 `building` source-layer로 쓰는 레이어가 있다.
 * 3. 우리가 따로 마운트하는 폴백 소스(`openfreemap-buildings`)가 아니다.
 */
export function findReusableOpenFreeMapBuildingSourceId(
  style: { sources?: unknown; layers?: unknown } | null | undefined,
  ownSourceId: string = "openfreemap-buildings",
): string | null {
  const sources = asRecord(style?.sources);
  if (!sources) return null;
  const layers = Array.isArray(style?.layers) ? style.layers : [];

  const buildingSourceIds = new Set<string>();
  for (const layer of layers) {
    const rec = asRecord(layer);
    if (!rec) continue;
    const source = rec.source;
    if (
      typeof source === "string" &&
      source !== ownSourceId &&
      rec["source-layer"] === VECTOR_BUILDINGS_SOURCE_LAYER
    ) {
      buildingSourceIds.add(source);
    }
  }

  for (const id of buildingSourceIds) {
    if (isOpenFreeMapPlanetVectorSource(sources[id])) return id;
  }
  return null;
}
