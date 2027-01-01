/**
 * Nav 베이스맵 모드 (둘 다 MapLibre 벡터 파이프라인 — WebGL 단일 컨텍스트)
 *
 * 하단 레이어 바의 「인텔 | 지형」 토글이 이 축을 바꾼다. 열점(NASA FIRMS)·속보 핀·항모·뉴스 마커·
 * 야경·구름·체크박스 6개 오버레이는 두 모드 모두에서 똑같이 올라간다 — 바탕만 다르다.
 * - intel(인텔): OpenFreeMap Dark + DEM(1.35) + 다크 fog/우주색.
 *   위성 지형색(Blue Marble·Esri World Imagery) 없이 시커먼 다크 벡터 지구본(MapLibre 기본 다크 톤)
 *   위에 야경·구름만 얹는다. 낮/밤 명암은 night-side-shade가 밤 쪽을 눌러서 만든다.
 *   바탕지도 도로망 레이어는 숨긴다 — 밤 길 불빛은 앱의 night-* 레이어가 그린다.
 *   3D 건물(OpenFreeMap extrusion)은 줌 12부터 켠다(저사양은 줌 14). 스타일에 이미 있는
 *   `openmaptiles` planet 벡터 소스를 재사용하고, 없을 때만 아래 폴백 소스를 단다.
 * - terrain(지형): OpenFreeMap Liberty + DEM(1.4) + 고줌 3D 건물.
 *   저줌은 NASA Blue Marble, 줌 3.5부터 Esri World Imagery가 위로 올라와 줌 8.5부터 위성 지형색이
 *   드러나고, 토지/수역 fill은 비워진다. 국경·라벨은 벡터로 남는다(도로망 레이어는 숨김).
 *   줌 ≥ 14에서 Cesium OSM Buildings (3D Tiles, deck.gl Tile3DLayer)가 형태·높이·창문 패턴을 그린다.
 *   세슘 뷰어는 쓰지 않음 — MapLibre WebGL 컨텍스트를 공유한다.
 * - 투영은 MapLibre 적응형 `globe`다 — 줌 11 아래는 3D 구(vertical-perspective), 줌 11~12에 mercator로
 *   넘어가 주택 수준 20줌까지 그린다. 3D DEM terrain은 vertical-perspective에서 깨지므로(6.17 미지원)
 *   `vertical-perspective`를 직접 쓰지 않는다(`BASEMAP_GLOBE_PROJECTION`).
 *
 * 모드 선택은 하단 「인텔 | 지형」 토글이 정하고 PerfPrefs(`basemapMode`)에 저장된다.
 * 상단 viewerMode(지정학·역사·지경학·항적)가 바꿔도 사용자가 고른 베이스맵을 되돌리지 않는다.
 */

import { nightShadeWeight } from "@/lib/solarTerminator";

export type BasemapMode = "intel" | "terrain";

/** Fog payload — maplibre-gl 버전별 FogSpecification export 유무와 무관하게 사용 */
export type BasemapFogSpec = {
  color?: string;
  "high-color"?: string;
  "horizon-blend"?: number;
  "space-color"?: string;
  "star-intensity"?: number;
};

/**
 * 대기(대기권 후광) — MapLibre v5부터 fog 대신 쓴다.
 * maplibre-gl 6.17에는 `setFog`가 없어(내부에서 sky로 대체) 예전 setFog 호출은 조용히 무시됐다.
 * `atmosphere-blend`가 지구본 테두리의 후광 세기, `horizon-color`가 그 색이다.
 */
export type BasemapSkySpec = {
  "sky-color"?: string;
  "horizon-color"?: string;
  "fog-color"?: string;
  "fog-ground-blend"?: number;
  "horizon-fog-blend"?: number;
  "sky-horizon-blend"?: number;
  "atmosphere-blend"?: number;
};

export const DEFAULT_BASEMAP_MODE: BasemapMode = "intel";

/**
 * 인텔 — OpenFreeMap Dark (벡터). 지형 모드와 동일한 OpenFreeMap 인프라 사용.
 * 예전 Carto Dark Matter(`basemaps.cartocdn.com`)는 벡터 타일 TileJSON이
 * 빈 `{}`를 반환해(무료 티어 장애로 추정) 실사용·배포 환경 모두에서 화면이
 * 검게 죽는 문제가 있어 더 안정적인 소스로 교체.
 */
export const INTEL_VECTOR_STYLE_URL = "https://tiles.openfreemap.org/styles/dark";

/**
 * 지형(벡터) — MapLibre 생태계 공개 스타일 (OpenFreeMap Liberty).
 * MapLibre GL 공식 예제·문서에서 사용하는 키 불필요 OSM 벡터 타일 스타일.
 * @see https://openfreemap.org/ · https://maplibre.org/maplibre-gl-js/docs/examples/display-buildings-in-3d/
 */
export const TERRAIN_VECTOR_STYLE_URL =
  "https://tiles.openfreemap.org/styles/liberty";

/** @deprecated use TERRAIN_VECTOR_STYLE_URL */
export const PHOTO_VECTOR_STYLE_URL = TERRAIN_VECTOR_STYLE_URL;

export const TERRAIN_VECTOR_ATTRIBUTION =
  "© OpenFreeMap · © OpenMapTiles · © OpenStreetMap contributors";

/** @deprecated use TERRAIN_VECTOR_ATTRIBUTION */
export const PHOTO_VECTOR_ATTRIBUTION = TERRAIN_VECTOR_ATTRIBUTION;

/** AWS Terrarium DEM (키 불필요) */
export const AWS_TERRARIUM_TILES =
  "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";

export const AWS_TERRARIUM_ATTRIBUTION = "Elevation © AWS Terrain Tiles (Terrarium)";

/** OpenFreeMap planet — building extrusion (스타일과 동일 타일셋) */
export const OPENFREEMAP_PLANET_URL = "https://tiles.openfreemap.org/planet";

export const OPENFREEMAP_ATTRIBUTION = "© OpenFreeMap · © OpenStreetMap contributors";

export const BASEMAP_SOURCE_IDS = {
  terrain: "terrain-dem",
  /** 스타일에 OpenFreeMap planet 벡터 소스가 없을 때만 쓰는 3D 건물 폴백 소스 id */
  buildings: "openfreemap-buildings",
} as const;

export const BASEMAP_LAYER_IDS = {
  buildings: "3d-buildings",
} as const;

/** 우리 오버레이 — 스타일 베이스와 구분 (필요 시) */
const OWN_LAYER_ID_RE =
  /^(map-|firms-|ukraine-|island-|axis-|basemap-|terrain-|3d-buildings|air-raid-)/;

export function isOwnMapLayerId(layerId: string): boolean {
  return OWN_LAYER_ID_RE.test(layerId);
}

/** localStorage 레거시 `"photo"` → `"terrain"` */
export function parseBasemapMode(value: unknown): BasemapMode {
  if (value === "terrain" || value === "photo") return "terrain";
  return "intel";
}


/** 모드별 MapLibre style.json URL */
export function styleUrlForBasemapMode(mode: BasemapMode): string {
  return mode === "terrain" ? TERRAIN_VECTOR_STYLE_URL : INTEL_VECTOR_STYLE_URL;
}

export type TerrainExaggeration = {
  intel: number;
  terrain: number;
};

export const TERRAIN_EXAGGERATION: TerrainExaggeration = {
  /** 지정학·지경학 인텔 — 산악 기복이 읽히도록 (구 0.6) */
  intel: 1.35,
  terrain: 1.4,
};

export const BUILDINGS_MIN_ZOOM = 14;

/** MapLibre fog — 인텔은 워룸 우주 후광, 지형은 밝은 대기(지구 밖 우주는 유지). */
export function fogForBasemapMode(mode: BasemapMode): BasemapFogSpec {
  if (mode === "terrain") {
    // 2026-12-31 ISS 톤 — 뿌연 회남색(198,218,238) 대기 대신 칠흑 우주(space-color)와 지평선의 얇은 일렉트릭 블루
    return {
      color: "rgb(92, 158, 255)",
      "high-color": "rgb(24, 56, 128)",
      "horizon-blend": 0.02,
      "space-color": "rgb(2, 4, 9)",
      "star-intensity": 0.1,
    };
  }
  return {
    // 2026-12-27 시안 통일 — 깊은 무채색 다크(바다 #070b10~#0b1118, 푸른 기운 제거)
    color: "rgb(8, 13, 20)",
    "high-color": "rgb(16, 30, 42)",
    "horizon-blend": 0.012,
    "space-color": "rgb(3, 5, 8)",
    "star-intensity": 0.22,
  };
}

/** 캔버스 클리어·페이지 바탕(우주) — 지구본 바깥 검정 */
export const BASEMAP_SPACE_BACKGROUND = "#0b0c10";

/**
 * 인텔 육지 바탕 — 지구본 안쪽 background 레이어.
 * 2027-01-01 매트 옵시디언 통일: 바다 `#05070A` · 육지 `#0E131A` (globals.css `--ccg-ocean` · `--ccg-land`).
 * 색을 빼고 명도차만 남겨 지도 위 크림슨·사이안 발광선과 콜아웃이 앞으로 나오게 한다.
 */
export const BASEMAP_INTEL_LAND = "#0e131a";

/**
 * 국경선 — 2026-12-27 시안 통일: 얇고 절제된 회색 선.
 * 2027-01-01 매트 옵시디언 — 흰색 8%대의 가는 선으로 낮춰 지도 잡음을 줄인다.
 * 위성 지형(지형 모드)에서는 사진 위에서도 읽히도록 조금 더 밝게 쓴다.
 */
export const INTEL_BOUNDARY_COLOR = "rgba(206, 214, 226, 0.14)";
export const INTEL_BOUNDARY_WIDTH_EXPR = [
  "interpolate",
  ["linear"],
  ["zoom"],
  0,
  0.25,
  4,
  0.45,
  8,
  0.7,
  12,
  1.0,
] as const;
/** 위성 지형(지형 모드) 국경선 — 위성 사진 위에서도 읽히는 밝은 선. 어두운 기본색은 사진에 묻힌다 */
export const TERRAIN_BOUNDARY_COLOR = "rgba(238, 242, 250, 0.7)";
export const TERRAIN_BOUNDARY_WIDTH_EXPR = [
  "interpolate",
  ["linear"],
  ["zoom"],
  0,
  0.5,
  4,
  0.9,
  8,
  1.3,
  12,
  1.8,
] as const;

/**
 * 1차 행정구역(주·성) 라벨·경계 — 기본 화면에서는 숨기고 충분히 줌인했을 때만.
 * OpenFreeMap Dark 의 `place_state` 는 minzoom 이 없어 지구본 전역에서 한글 도·주 이름이
 * 화면을 덮었다(2026-12-27 시안: 라벨·노이즈 제로).
 */
export const ADMIN_STATE_LABEL_MIN_ZOOM = 7;
export const ADMIN_STATE_BOUNDARY_MIN_ZOOM = 6;
export const ADMIN_STATE_LABEL_LAYER_IDS = ["place_state", "place_state_1", "place_state_2", "label_state", "label_state_1"] as const;
export const ADMIN_STATE_BOUNDARY_LAYER_IDS = ["boundary_state", "boundary_3", "boundary_4"] as const;

function applySatelliteBoundaryContrast(map: BasemapMapLike): void {
  try {
    for (const layer of map.getStyle()?.layers ?? []) {
      if (isOwnMapLayerId(layer.id) || layer.type !== "line") continue;
      const id = layer.id.toLowerCase();
      const sourceLayer = (layer["source-layer"] ?? "").toLowerCase();
      if (!(id.startsWith("boundary_") || id.includes("admin_boundary") || sourceLayer === "boundary")) continue;
      // 분쟁선은 점선 색을 그대로 둔다
      if (id.includes("disputed")) continue;
      map.setPaintProperty?.(layer.id, "line-color", TERRAIN_BOUNDARY_COLOR);
      map.setPaintProperty?.(layer.id, "line-width", TERRAIN_BOUNDARY_WIDTH_EXPR);
    }
  } catch {
    /* paint unsupported */
  }
}

/**
 * 인텔 바다 — 2027-01-01 매트 옵시디언 `#05070A`(rgb 5, 7, 10).
 * 육지(`#0E131A`)보다 어둡게 두어 해안선이 은은하게 살아나고, 위에 얹히는
 * 지도 라벨·경로선·발광선은 그대로 읽힌다.
 */
export const INTEL_OCEAN_FILL = "rgb(5, 7, 10)";
/** 인텔 내수(강·운하) — 바다보다 한 단계 밝은 무채색 회벽 */
export const INTEL_WATERWAY_COLOR = "rgb(12, 17, 25)";

/**
 * 지형 해양 — 2026-12-31 ISS 톤: Liberty 기본 연하늘색(rgb(158,189,255))을 깊은 네이비로.
 * 위성 사진(Blue Marble·Esri) 위에 10~20% 비치는 해수 fill이 연하늘색이면 ISS 사진의 깊은 바다가
 * 뿌옇게 뜬다. 심해에 가까운 남색으로 낮춰 해안 가까이만 밝게 남긴다.
 */
export const TERRAIN_OCEAN_FILL = "rgb(16, 40, 82)";

/**
 * 지형(terrain) 바탕 아래깔개 — OpenFreeMap Liberty 기본 background `#f8f4f0`(크림·거의 흰색) 대신
 * 쓰는 어두운 해수 베이스. 위성·DEM 타일이 아직 안 온 구간이 하얗게 번쩍이는 것을 막고,
 * Esri 사진(불투명도 0.94~0.95) 밑으로 5~6% 비치던 크림빛도 없앤다.
 */
export const BASEMAP_TERRAIN_BASE = "#04090f";

/**
 * 이 줌 미만에서 globe+DEM 은 수역 fill을 삼키고(지명만 남음)
 * 메인 스레드를 수 초씩 멈춘다. 지구본 전체~대륙이 한눈에 드는 저줌에서는 DEM 메쉬 굽기를
 * 건너뛰고(setTerrain(null)), 산맥·고도가 실제로 눈에 들어오는 확대 구간(줌 6.5)부터 입체로 켠다.
 */
export const TERRAIN_MIN_ZOOM = 6.5;

/** MapLibre Map — 구조적 타이핑으로 버전 차이 흡수 */
export type BasemapMapLike = {
  getStyle: () => {
    layers?: { id: string; type?: string; "source-layer"?: string }[];
  } | undefined;
  setLayoutProperty: (layerId: string, name: string, value: unknown) => void;
  getLayoutProperty?: (layerId: string, name: string) => unknown;
  setPaintProperty?: (layerId: string, name: string, value: unknown) => void;
  getLayer: (id: string) => unknown;
  setFog: (fog: BasemapFogSpec | null) => void;
  setSky?: (sky: BasemapSkySpec) => boolean | void;
  setTerrain: (terrain: { source: string; exaggeration?: number } | null) => void;
  getTerrain?: () => { source?: string; exaggeration?: number } | null;
  getSource: (id: string) => unknown;
  getZoom?: () => number;
  setProjection?: (projection: { type: string }) => void;
  getProjection?: () => { type?: string } | undefined;
  addSource?: (id: string, source: Record<string, unknown>) => void;
  removeSource?: (id: string) => void;
  addLayer?: (layer: Record<string, unknown>, beforeId?: string) => void;
  removeLayer?: (id: string) => void;
  setLayerZoomRange?: (layerId: string, minzoom: number, maxzoom: number) => void;
  getCenter?: () => { lat: number; lng: number } | undefined;
};

/**
 * Style / setProjection에 넣는 3D 지구본 투영 — MapLibre 적응형 `globe` 프리셋.
 *
 * 줌 11 아래는 `vertical-perspective`(3D 구)로, 줌 11~12에서 매끄럽게 mercator로 넘어가
 * 줌 22까지 평면으로 그린다. 구의 곡률은 줌 11(화면 폭 1440px 기준 약 1.5px) 아래에서만 보인다.
 *
 * `vertical-perspective`를 직접 쓰지 않는 이유: MapLibre GL 6.17은 vertical-perspective 위의
 * 3D terrain(DEM)을 지원하지 않는다(`vertical_perspective_transform.ts` — 'terrain is not fully
 * supported on vertical perspective projection'). 일반 모드가 줌 6.5 이상에서 setTerrain을 켜면
 * 타일이 거대한 쐐기·검은 면으로 찢어져 확대·회전 중 화면이 깨진다. 적응형 `globe`는 같은 구
 * 렌더링을 쓰면서도 terrain이 정상 동작한다(실측).
 */
export const BASEMAP_GLOBE_PROJECTION = {
  type: "globe",
} as const;

/**
 * OpenFreeMap style.json에는 projection이 없다.
 * setStyle 커밋 직전에 주입해 Mercator 기본값을 덮는다.
 */
export function injectGlobeProjection<T extends Record<string, unknown>>(
  style: T,
): T & { projection: typeof BASEMAP_GLOBE_PROJECTION } {
  return {
    ...style,
    projection: BASEMAP_GLOBE_PROJECTION,
  };
}

/**
 * OpenFreeMap Dark 스타일의 place_town / place_city / place_city_large 는
 * sprite 에 없는 `circle-11` 을 icon-image 로 부른다(실제 sprite 키는 `circle_11`).
 * 그대로 두면 지도마다 `Image "circle-11" could not be loaded` 경고가 나고
 * 도시 점 아이콘이 빠진다 — 스타일을 MapLibre 에 넘기기 전에 이름만 맞춰 준다.
 */
export const LEGACY_SPRITE_ICON_ALIASES: Readonly<Record<string, string>> = {
  "circle-11": "circle_11",
};

export function patchLegacySpriteIconExpression<T>(expression: T): T {
  if (typeof expression === "string") {
    const alias = (LEGACY_SPRITE_ICON_ALIASES as Record<string, string>)[expression];
    return (alias ?? expression) as T;
  }
  if (!Array.isArray(expression)) return expression;
  let changed = false;
  const next = expression.map((part) => {
    const patched = patchLegacySpriteIconExpression(part);
    if (patched !== part) changed = true;
    return patched;
  });
  return (changed ? next : expression) as T;
}

export function patchLegacySpriteIconsInStyle<T extends Record<string, unknown>>(style: T): T {
  const layers = style.layers;
  if (!Array.isArray(layers) || layers.length === 0) return style;
  let changed = false;
  const nextLayers = layers.map((layer) => {
    if (!layer || typeof layer !== "object") return layer;
    const layout = (layer as { layout?: Record<string, unknown> }).layout;
    if (!layout || typeof layout !== "object" || !("icon-image" in layout)) return layer;
    const previous = layout["icon-image"];
    const patched = patchLegacySpriteIconExpression(previous);
    if (patched === previous) return layer;
    changed = true;
    return {
      ...(layer as Record<string, unknown>),
      layout: { ...layout, "icon-image": patched },
    };
  });
  return (changed ? { ...style, layers: nextLayers } : style) as T;
}

/**
 * 초기 스타일 로드(react-map-gl Map transformStyle)와 setStyle 전환에 공통으로 쓰는
 * style.json 변환 — 지구본 투영 주입 + 없는 sprite 아이콘 이름 보정.
 */
export function transformBasemapStyle<T>(
  _previous: unknown,
  next: T,
): T & { projection: typeof BASEMAP_GLOBE_PROJECTION } {
  const base =
    next && typeof next === "object"
      ? patchLegacySpriteIconsInStyle(next as Record<string, unknown>)
      : (next as Record<string, unknown>);
  return injectGlobeProjection(base) as unknown as T & {
    projection: typeof BASEMAP_GLOBE_PROJECTION;
  };
}

/** 이미 로드된 스타일에도 같은 보정을 건다(초기 변환을 놓친 경우의 안전망) */
export function applyBasemapIconAliases(map: BasemapMapLike): boolean {
  let style: unknown;
  try {
    style = map.getStyle();
  } catch {
    return false;
  }
  const layers = (
    style as
      | { layers?: Array<{ id?: string; type?: string; layout?: Record<string, unknown> }> }
      | undefined
  )?.layers;
  if (!Array.isArray(layers)) return false;
  let changed = false;
  for (const layer of layers) {
    if (!layer?.id || layer.type !== "symbol") continue;
    const previous = layer.layout?.["icon-image"];
    if (previous === undefined) continue;
    const patched = patchLegacySpriteIconExpression(previous);
    if (patched === previous) continue;
    try {
      map.setLayoutProperty(layer.id, "icon-image", patched);
      changed = true;
    } catch {
      /* 스타일 교체 중이면 다음 기회에 */
    }
  }
  return changed;
}

/**
 * 도시 스케일 3D Tiles(OSM Buildings)가 켜진 맵.
 * deck.gl Tile3DLayer는 mercator MapView와 맞춰야 건물이 좌표에 앉는다.
 * 고줌에서는 구면과 평면이 사실상 같고, 줌아웃 시 이 집합에서 빼면 지구본으로 돌아온다.
 */
const cityBuildingsMercatorMaps = new WeakSet<object>();

export function setCityBuildingsMercator(map: BasemapMapLike, on: boolean): void {
  if (on) cityBuildingsMercatorMaps.add(map);
  else cityBuildingsMercatorMaps.delete(map);
  if (on) {
    try {
      map.setProjection?.({ type: "mercator" });
    } catch {
      /* projection unsupported */
    }
    return;
  }
  applyBasemapGlobeProjection(map);
}

/**
 * 스타일 교체 후 Mercator 리셋 방지 — 3D 지구본 투영(적응형 `globe`).
 *
 * MapLibre v6의 `globe`는 줌 11~12에 mercator로 넘어가는 적응형 프리셋이다. 이 프리셋이
 * 3D DEM terrain을 지원하는 지구본 투영이라(vertical-perspective는 terrain에서 타일이 찢어진다)
 * `globe`를 우선 적용하고, 지구본을 모르는 빌드만 `vertical-perspective`로 폴백한다.
 *
 * OSM 3D 건물(deck.gl Tile3DLayer)이 켜져 있으면 mercator를 유지한다.
 */
export function applyBasemapGlobeProjection(map: BasemapMapLike): void {
  if (!map.setProjection) return;
  if (cityBuildingsMercatorMaps.has(map)) {
    // 이미 mercator면 다시 부르지 않는다 — styledata·idle마다 불릴 수 있다
    if (readProjectionType(map) === "mercator") return;
    try {
      map.setProjection({ type: "mercator" });
    } catch {
      /* ignore */
    }
    return;
  }

  // 이미 적응형 globe면 다시 부르지 않는다 — styledata·idle마다 불릴 수 있다
  if (readProjectionType(map) === "globe") return;

  const apply = (type: "globe" | "vertical-perspective") => {
    map.setProjection?.({ type });
  };

  try {
    apply("globe");
    const type = readProjectionType(map);
    if (type === "globe" || type === "vertical-perspective") return;
    apply("vertical-perspective");
  } catch {
    try {
      apply("vertical-perspective");
    } catch {
      /* projection unsupported */
    }
  }
}

function readProjectionType(map: BasemapMapLike): string | undefined {
  try {
    const raw = map.getProjection?.()?.type as unknown;
    if (typeof raw === "string") return raw;
    // 일부 빌드는 expression / ProjectionDefinition 객체를 돌려준다
    if (raw && typeof raw === "object" && "name" in raw) {
      const name = (raw as { name?: unknown }).name;
      if (typeof name === "string") return name;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

/** 현재 투영이 납작한 mercator인지 (워치독용) */
export function isMercatorProjection(map: BasemapMapLike): boolean {
  const type = readProjectionType(map);
  return !type || type === "mercator";
}

export function applyBasemapFog(map: BasemapMapLike, mode: BasemapMode): void {
  try {
    map.setFog(fogForBasemapMode(mode));
  } catch {
    /* fog unsupported (v5+는 setSky를 쓴다) */
  }
}

/**
 * 대기 후광 — 인텔은 지구본 테두리 쪽만 옅게 빛나고 바깥 우주는 검정으로 남긴다.
 * sky-color를 어둡게 두는 게 핵심: 밝히면 구 바깥까지 회색으로 떠서 입체감이 죽는다.
 */
export function skyForBasemapMode(mode: BasemapMode): BasemapSkySpec {
  // (인텔) 2026-12-27 시안 — 깊은 무채색 다크 + 은은한 대기 테두리 글로우
  if (mode === "terrain") {
    // 2026-12-31 ISS 톤 — 칠흑에 가까운 우주 + 지평선에 붙은 얇고 선명한 일렉트릭 블루 대기 띠.
    // 예전에는 sky-color·horizon-color·fog-color가 모두 밝은 회남색(198,218,238)에 sky-horizon-blend 0.65라
    // 지구본 둘레가 뿌옇게 떠올랐다. 이제 하늘은 우주색으로 꺼 두고, 띠는 지평선 바로 위(블렌드 0.10~0.22)에만 올린다.
    // 2026-12-31 후속(확대·기울임) — 기울이면 지평선이 화면에 드러나므로 fog-ground-blend를 0.12 → 0.18로 조금만 올려
    // 지면과 하늘 경계가 칼로 자른 듯 끊기지 않고 대기 산란으로 이어지게 한다. horizon-fog-blend 0.06 → 0.10도
    // 같은 이유다. 우주는 여전히 칠흑(2,4,9)이고 띠는 지평선 가까이에만 남는다.
    return {
      "sky-color": "rgb(2, 4, 9)",
      "horizon-color": "rgb(92, 158, 255)",
      "fog-color": "rgb(28, 62, 140)",
      "fog-ground-blend": 0.18,
      "horizon-fog-blend": 0.1,
      "sky-horizon-blend": 0.22,
      "atmosphere-blend": 0.5,
    };
  }
  return {
    "sky-color": "rgb(3, 6, 10)",
    "horizon-color": "rgb(38, 68, 84)",
    "fog-color": "rgb(8, 13, 20)",
    "fog-ground-blend": 0.55,
    "horizon-fog-blend": 0.85,
    "sky-horizon-blend": 0.45,
    "atmosphere-blend": 0.82,
  };
}

type Rgb = readonly [number, number, number];

/** 낮 쪽을 볼 때 테두리 후광 — 2026-12-27 시안: 흰 하늘색이 아니라 은은한 청회색 글로우 */
const SKY_DAY_HORIZON_RGB: Rgb = [66, 110, 126];
const SKY_DAY_FOG_RGB: Rgb = [18, 34, 44];
/** 낮밤 경계를 볼 때 후광에 섞이는 노을색 */
const SKY_TWILIGHT_RGB: Rgb = [238, 126, 70];
/** 노을이 가장 진한 태양 고도(sin, 약 −1.7°)와 한쪽 폭. 고도 +3.4° 위와 −6.9° 아래에서는 0 */
const SKY_TWILIGHT_CENTER_SIN = -0.03;
const SKY_TWILIGHT_WIDTH_SIN = 0.09;
/** 노을이 후광 색을 덮는 최대 비율 */
const SKY_TWILIGHT_MAX_MIX = 0.6;
/** 낮 쪽 후광의 세기(atmosphere-blend) */
const SKY_DAY_ATMOSPHERE_BLEND = 1;

function parseRgb(css: string | undefined, fallback: Rgb): Rgb {
  const m = css?.match(/(\d+)\D+(\d+)\D+(\d+)/);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : fallback;
}

function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
  const k = Math.min(1, Math.max(0, t));
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k),
  ];
}

const rgbCss = (c: Rgb) => `rgb(${c[0]}, ${c[1]}, ${c[2]})`;

/**
 * 해를 따르는 대기. 지도 중심에서 본 태양 고도(sin)로 인텔의 후광 색과 세기를 돌린다.
 * 낮 쪽을 보면 테두리가 엷은 하늘색으로 밝아지고, 밤 쪽을 보면 예전 어두운 후광이며,
 * 낮밤 경계 가까이에서는 노을색이 섞인다. 지형 모드와 sin이 잘못 들어온 경우는 그대로다.
 *
 * MapLibre의 후광은 테두리 전체가 한 색이다. 그래서 중심 한 점의 태양 고도로 근사한 것이고,
 * 한쪽만 밝고 한쪽만 노을인 테두리는 그리지 못한다.
 * sky-color(우주색)는 건드리지 않는다. 밝히면 구 바깥까지 회색으로 떠서 입체감이 죽는다.
 */
export function skyForSun(mode: BasemapMode, sinElevation: number): BasemapSkySpec {
  const night = skyForBasemapMode(mode);
  if (mode === "terrain" || !Number.isFinite(sinElevation)) return night;

  const weight = nightShadeWeight(sinElevation); // 0 = 낮, 1 = 밤
  const day = 1 - weight;
  const twilight =
    Math.max(0, 1 - Math.abs(sinElevation - SKY_TWILIGHT_CENTER_SIN) / SKY_TWILIGHT_WIDTH_SIN) *
    SKY_TWILIGHT_MAX_MIX;

  const nightHorizon = parseRgb(night["horizon-color"], [38, 68, 84]);
  const nightFog = parseRgb(night["fog-color"], [8, 13, 20]);
  const horizon = mixRgb(mixRgb(nightHorizon, SKY_DAY_HORIZON_RGB, day), SKY_TWILIGHT_RGB, twilight);
  const fog = mixRgb(mixRgb(nightFog, SKY_DAY_FOG_RGB, day), SKY_TWILIGHT_RGB, twilight * 0.4);
  const nightBlend = night["atmosphere-blend"] ?? 0.9;

  return {
    ...night,
    "horizon-color": rgbCss(horizon),
    "fog-color": rgbCss(fog),
    "atmosphere-blend": Math.round((nightBlend + (SKY_DAY_ATMOSPHERE_BLEND - nightBlend) * day) * 100) / 100,
  };
}

/** 하늘이 우주(검정)에서 낮 하늘(파랑)로 넘어가는 줌 구간 — 화면으로 못 본 시작값 */
export const SKY_BLUE_ZOOM_FROM = 3.2;
export const SKY_BLUE_ZOOM_TO = 8.5;
/** 우주색. 줌 3.2 아래, 곧 지구 전체가 보일 때의 하늘 */
const SKY_SPACE_RGB: Rgb = [3, 6, 10];
/** 낮 쪽을 가까이서 볼 때 머리 위 하늘 */
const SKY_DAY_ZENITH_RGB: Rgb = [46, 104, 198];
/** 밤 쪽을 가까이서 볼 때 하늘. 검정보다 한 단계 푸르다 */
const SKY_NIGHT_NAVY_RGB: Rgb = [8, 14, 34];
/** 해 뜨고 지는 쪽을 가까이서 볼 때 하늘 */
const SKY_TWILIGHT_ZENITH_RGB: Rgb = [58, 52, 120];
/** 낮 쪽을 가까이서 볼 때 지평선 쪽 하늘(위보다 옅다) */
const SKY_DAY_HORIZON_NEAR_RGB: Rgb = [156, 200, 238];

/**
 * 줌 → 0(우주)~1(낮 하늘 쪽) 비율. 1/24 단계로 끊어 줌을 돌리는 동안 `setSky`가 매 프레임 불리지 않게 한다.
 */
export function skyBlueZoomT(zoom: number): number {
  if (!Number.isFinite(zoom)) return 0;
  const t = Math.min(1, Math.max(0, (zoom - SKY_BLUE_ZOOM_FROM) / (SKY_BLUE_ZOOM_TO - SKY_BLUE_ZOOM_FROM)));
  const smooth = t * t * (3 - 2 * t);
  return Math.round(smooth * 24) / 24;
}

/**
 * 해와 줌을 같이 따르는 하늘. 지구 전체를 볼 때는 `skyForSun`과 같은 우주색이고, 줌인할수록 낮 쪽은
 * 파란 하늘, 밤 쪽은 짙은 남색, 노을 쪽은 남보라로 넘어간다. 인텔 모드에서만 바뀐다.
 */
export function skyForView(
  mode: BasemapMode,
  sinElevation: number,
  zoom: number | undefined,
): BasemapSkySpec {
  const base = skyForSun(mode, sinElevation);
  if (mode === "terrain" || zoom === undefined || !Number.isFinite(sinElevation)) return base;
  const z = skyBlueZoomT(zoom);
  if (z <= 0) return base;

  const day = 1 - nightShadeWeight(sinElevation);
  const twilight = Math.max(0, 1 - Math.abs(sinElevation - SKY_TWILIGHT_CENTER_SIN) / SKY_TWILIGHT_WIDTH_SIN);
  const night = mixRgb(SKY_NIGHT_NAVY_RGB, SKY_DAY_ZENITH_RGB, day);
  const target = mixRgb(night, SKY_TWILIGHT_ZENITH_RGB, twilight * 0.6);
  const sky = mixRgb(SKY_SPACE_RGB, target, z);

  const baseHorizon = parseRgb(base["horizon-color"], [38, 68, 84]);
  const horizon = mixRgb(baseHorizon, SKY_DAY_HORIZON_NEAR_RGB, z * day * 0.85);
  const baseBlend = base["sky-horizon-blend"] ?? 0.45;
  return {
    ...base,
    "sky-color": rgbCss(sky),
    "horizon-color": rgbCss(horizon),
    "sky-horizon-blend": Math.round((baseBlend + (0.75 - baseBlend) * z) * 100) / 100,
  };
}

/**
 * 1차 행정구역(주·성) 라벨·경계를 충분히 줌인했을 때만 보이게 한다.
 * 기본 지구본 화면(줌 ~2)에서는 `사하 공화국`·`티베트 자치구` 같은 한글 도·주 라벨이
 * 전면을 덮지 않도록 레이어 최소 줌을 올린다. 줌 7 이상으로 들어가면 그대로 보인다.
 */
export function applyBasemapAdminLabelZoom(map: BasemapMapLike): void {
  if (typeof map.setLayerZoomRange !== "function") return;
  try {
    for (const layerId of ADMIN_STATE_LABEL_LAYER_IDS) {
      if (!map.getLayer(layerId)) continue;
      map.setLayerZoomRange(layerId, ADMIN_STATE_LABEL_MIN_ZOOM, 24);
    }
    for (const layerId of ADMIN_STATE_BOUNDARY_LAYER_IDS) {
      if (!map.getLayer(layerId)) continue;
      map.setLayerZoomRange(layerId, ADMIN_STATE_BOUNDARY_MIN_ZOOM, 24);
    }
  } catch {
    /* zoom range unsupported */
  }
}

/**
 * setSky 적용. v5 이전 빌드(setSky 없음)면 false — 호출부가 fog로 폴백한다.
 * `sinElevation`을 주면 지도 중심의 태양 고도에 맞춘 후광(`skyForSun`)을 쓴다.
 */
export function applyBasemapSky(
  map: BasemapMapLike,
  mode: BasemapMode,
  sinElevation?: number,
  zoom?: number,
): boolean {
  if (typeof map.setSky !== "function") return false;
  try {
    const sky =
      typeof sinElevation === "number"
        ? typeof zoom === "number"
          ? skyForView(mode, sinElevation, zoom)
          : skyForSun(mode, sinElevation)
        : skyForBasemapMode(mode);
    return map.setSky(sky) !== false;
  } catch {
    return false;
  }
}

/**
 * 지금 지도에 올라간 스타일이 이 모드의 베이스맵 스타일인지 판별한다.
 *
 * 모드를 바꿀 때 react-map-gl은 먼저 `map.setStyle(다른 스타일 URL)`을 부르지만,
 * 새 스타일 JSON은 비동기로 오기 때문에 그 사이 지도에는 **이전 모드의 스타일**이 살아 있다.
 * 그 틈에 새 모드의 색(지형의 밝은 해양 `rgb(158,189,255)`)을 이전 스타일에 칠하면
 * 어두운 지구본의 바다가 하얗게 번쩍인다. 그래서 스타일이 바뀐 모드와 맞을 때만 칠한다.
 * OpenFreeMap Liberty(지형)에는 `natural_earth`·`label_*` 레이어가 있고 Dark(인텔)에는 없다.
 */
export function basemapStyleMatchesMode(map: BasemapMapLike, mode: BasemapMode): boolean {
  let layers: { id: string }[] | undefined;
  try {
    layers = map.getStyle()?.layers;
  } catch {
    return false;
  }
  if (!Array.isArray(layers) || layers.length === 0) return false;
  const terrainStyle = layers.some(
    (layer) => layer.id === "natural_earth" || layer.id.startsWith("label_"),
  );
  return mode === "terrain" ? terrainStyle : !terrainStyle;
}

/**
 * 바탕(background) 색 — 지도에 타일이 깔리지 않은 구간에 보이는 맨 아래 색.
 * - 인텔: OpenMapTiles 육지(background)를 딥 슬레이트(#161b23)로.
 * - 지형: Liberty 기본 크림(#f8f4f0)은 거의 흰색이라 타일 로딩 틈마다 하얗게 튄다.
 *   어두운 해수 베이스(BASEMAP_TERRAIN_BASE)로 깔아 번쩍임을 없앤다.
 */
export function applyBasemapSpaceBackground(
  map: BasemapMapLike,
  mode: BasemapMode = "intel",
): void {
  const color = mode === "terrain" ? BASEMAP_TERRAIN_BASE : BASEMAP_INTEL_LAND;
  try {
    const layers = map.getStyle()?.layers ?? [];
    for (const layer of layers) {
      if (layer.type !== "background") continue;
      map.setPaintProperty?.(layer.id, "background-color", color);
    }
    if (map.getLayer("background")) {
      map.setPaintProperty?.("background", "background-color", color);
    }
  } catch {
    /* paint unsupported */
  }
}

export function readMapZoom(map: BasemapMapLike): number | undefined {
  try {
    const z = map.getZoom?.();
    return typeof z === "number" && Number.isFinite(z) ? z : undefined;
  } catch {
    return undefined;
  }
}

export function shouldEnableBasemapTerrain(opts: {
  mode: BasemapMode;
  zoom?: number;
  ultraLite?: boolean;
}): boolean {
  // 초경량 모드는 지형 모드여도 DEM 메쉬를 굽지 않는다 — 저사양에서 3D 고도가 가장 무겁다
  if (opts.ultraLite) return false;
  const zoom = opts.zoom;
  if (zoom == null || !Number.isFinite(zoom) || zoom < TERRAIN_MIN_ZOOM) return false;
  return true;
}

/**
 * 지형: Liberty water fill → 밝은 해양. 흰 Natural Earth 래스터는 위성 타일 로딩 틈에 하얗게 튀므로
 * applyBasemapSatelliteImagery가 지형 모드에서 숨긴다.
 */
export function applyBasemapOceanColors(
  map: BasemapMapLike,
  mode: BasemapMode,
  oceanCss: string = TERRAIN_OCEAN_FILL,
): void {
  if (mode !== "terrain") {
    applyIntelOceanColors(map);
    return;
  }
  try {
    const layers = map.getStyle()?.layers ?? [];
    for (const layer of layers) {
      if (isOwnMapLayerId(layer.id)) continue;
      const id = layer.id.toLowerCase();
      const sourceLayer = (layer["source-layer"] ?? "").toLowerCase();
      const isWaterFill =
        layer.type === "fill" &&
        (id === "water" ||
          id.startsWith("water_") ||
          sourceLayer === "water" ||
          id.includes("ocean"));
      if (isWaterFill) {
        // 색만 덮는다. opacity는 지형 모드에서 위성 페이드(applyBasemapSatelliteImagery)가 담당.
        map.setPaintProperty?.(layer.id, "fill-color", oceanCss);
        continue;
      }
      if (
        layer.type === "line" &&
        (id.startsWith("waterway") || sourceLayer === "waterway")
      ) {
        map.setPaintProperty?.(layer.id, "line-color", oceanCss);
      }
    }
  } catch {
    /* paint unsupported */
  }
}

/**
 * 인텔 바다 — 칠흑(rgb 27,27,29)을 딥 네이비로 바꿔 육지 바탕과의 명암을 만든다.
 * 위성·지형 모드가 쓰는 밝은 Liberty water와 달리 어두운 톤을 유지한다.
 */
function applyIntelOceanColors(map: BasemapMapLike): void {
  try {
    for (const layer of map.getStyle()?.layers ?? []) {
      if (isOwnMapLayerId(layer.id)) continue;
      // 국경선 — 얇고 절제된 회색 실선(분쟁선 점선 색은 그대로 둔다)
      if (layer.type === "line") {
        const id0 = layer.id.toLowerCase();
        if (
          !id0.includes("disputed") &&
          (id0.startsWith("boundary_country") || id0.startsWith("boundary_2") || id0 === "boundary_2")
        ) {
          map.setPaintProperty?.(layer.id, "line-color", INTEL_BOUNDARY_COLOR);
          map.setPaintProperty?.(layer.id, "line-width", INTEL_BOUNDARY_WIDTH_EXPR);
        }
      }
      const id = layer.id.toLowerCase();
      const sourceLayer = (layer["source-layer"] ?? "").toLowerCase();
      const isWaterFill =
        layer.type === "fill" &&
        (id === "water" ||
          id.startsWith("water_") ||
          sourceLayer === "water" ||
          id.includes("ocean"));
      if (isWaterFill) {
        map.setPaintProperty?.(layer.id, "fill-color", INTEL_OCEAN_FILL);
        continue;
      }
      if (
        layer.type === "line" &&
        (id.startsWith("waterway") || sourceLayer === "waterway")
      ) {
        map.setPaintProperty?.(layer.id, "line-color", INTEL_WATERWAY_COLOR);
      }
    }
  } catch {
    /* paint unsupported */
  }
}

/**
 * 지형(terrain) 산맥·고도 음영 — 같은 DEM(terrarium)을 hillshade로 얹는다.
 * 위성 지형 바탕(Blue Marble·Esri) 위에서 산맥 입체감을 살린다.
 * 인텔(intel) 다크 벡터는 지형색·지형 음영 없이 깔끔하게 두려고 이 레이어를 쓰지 않는다.
 *
 * water fill 바로 아래에 넣어 바다에는 깔리지 않게 한다(육지에만 음영).
 */
export const BASEMAP_HILLSHADE_LAYER_ID = "basemap-hillshade";

const HILLSHADE_EXAGGERATION_BY_ZOOM = [
  "interpolate",
  ["linear"],
  ["zoom"],
  0,
  0.32,
  2.4,
  0.42,
  4,
  0.56,
  5,
  0.64,
  7,
  0.74,
  10,
  0.85,
  // 2026-12-31 후속 — 줌 14 이상은 DEM이 이미 세밀해 과장 0.85를 그대로 두면 기복이 과하게 튄다.
  // 14에서 0.72, 18에서 0.62로 낮춰 위성 사진 위에 은은한 사광 음영만 남긴다.
  14,
  0.72,
  18,
  0.62,
] as const;

/** 초경량 모드 — 저줌 보강을 빼고 예전 곡선을 그대로 쓴다 */
const HILLSHADE_EXAGGERATION_ULTRA_LITE_BY_ZOOM = [
  "interpolate",
  ["linear"],
  ["zoom"],
  2.4,
  0.25,
  4,
  0.4,
  7,
  0.68,
  10,
  0.85,
] as const;

/** 태양 방위각을 못 읽었을 때(초기 부트 등) 쓰는 기본 빛 방향 — 북서쪽 */
export const HILLSHADE_FALLBACK_ILLUMINATION_DEG = 335;

// 2026-12-31 후속 — 고줌 위성 위에서 그림자가 검게 눌리지 않게 0.90 → 0.82, 하이라이트는 푸른 금속빛
// (148,178,214)/0.42 대신 해 질 무렵 사광에 가까운 중성~옅은 금빛(180,188,198)/0.36, accent도 0.55 → 0.46으로 낮춘다.
export const BASEMAP_HILLSHADE_SHADOW = "rgba(0, 0, 0, 0.82)";
export const BASEMAP_HILLSHADE_HIGHLIGHT = "rgba(180, 188, 198, 0.36)";
export const BASEMAP_HILLSHADE_ACCENT = "rgba(6, 12, 22, 0.46)";

/** water fill 앞에 끼워 넣을 레이어 id — 없으면 첫 symbol 레이어, 그것도 없으면 맨 위 */
function hillshadeBeforeId(map: BasemapMapLike): string | undefined {
  const layers = map.getStyle()?.layers ?? [];
  for (const layer of layers) {
    const id = layer.id.toLowerCase();
    const sourceLayer = (layer["source-layer"] ?? "").toLowerCase();
    if (layer.type === "fill" && (id === "water" || sourceLayer === "water")) {
      return layer.id;
    }
  }
  for (const layer of layers) {
    if (layer.type === "symbol") return layer.id;
  }
  return undefined;
}

export type BasemapHillshadeOptions = {
  /**
   * 지도 중심에서 본 태양의 방위각(도, 북 기준 시계 방향).
   * 주면 빛 방향을 태양과 맞추고(지도 기준 고정), 없으면 북서쪽 고정 빛을 쓴다.
   */
  sunAzimuthDeg?: number;
  /** 초경량 모드 — 저줌 과장 보강을 끄고 가벼운 곡선을 쓴다 */
  ultraLite?: boolean;
};

/** 마지막으로 칠한 산맥 음영 상태 — 같은 빛 방향과 과장이면 다시 setPaint하지 않는다 */
const appliedHillshadeState = new WeakMap<object, { lightKey: string; exaggeration: unknown }>();

/** 도(度)를 0 이상 360 미만으로 접는다 */
function normBearingDeg(deg: number): number {
  const wrapped = deg % 360;
  return wrapped < 0 ? wrapped + 360 : wrapped;
}

export function applyBasemapHillshade(
  map: BasemapMapLike,
  mode: BasemapMode,
  opts?: BasemapHillshadeOptions,
): void {
  const remove = () => {
    try {
      if (map.getLayer(BASEMAP_HILLSHADE_LAYER_ID)) {
        map.removeLayer?.(BASEMAP_HILLSHADE_LAYER_ID);
      }
    } catch {
      /* style 교체 중 */
    }
    appliedHillshadeState.delete(map as object);
  };

  if (mode !== "terrain") {
    remove();
    return;
  }
  if (!map.getSource(BASEMAP_SOURCE_IDS.terrain)) return;

  const exaggeration = opts?.ultraLite
    ? HILLSHADE_EXAGGERATION_ULTRA_LITE_BY_ZOOM
    : HILLSHADE_EXAGGERATION_BY_ZOOM;
  const hasSun =
    typeof opts?.sunAzimuthDeg === "number" && Number.isFinite(opts.sunAzimuthDeg);
  // 1도 단위로 맞춰 잦은 재적용에서도 같은 값이면 건너뛴다
  const direction = hasSun
    ? Math.round(normBearingDeg(opts!.sunAzimuthDeg!)) % 360
    : HILLSHADE_FALLBACK_ILLUMINATION_DEG;
  const anchor: "map" | "viewport" = hasSun ? "map" : "viewport";
  const lightKey = `${direction}:${anchor}`;

  const paint = {
    "hillshade-exaggeration": exaggeration,
    "hillshade-shadow-color": BASEMAP_HILLSHADE_SHADOW,
    "hillshade-highlight-color": BASEMAP_HILLSHADE_HIGHLIGHT,
    "hillshade-accent-color": BASEMAP_HILLSHADE_ACCENT,
    "hillshade-illumination-direction": direction,
    "hillshade-illumination-anchor": anchor,
  } as unknown as Record<string, unknown>;

  try {
    if (map.getLayer(BASEMAP_HILLSHADE_LAYER_ID)) {
      const applied = appliedHillshadeState.get(map as object);
      if (applied?.exaggeration !== exaggeration) {
        map.setPaintProperty?.(
          BASEMAP_HILLSHADE_LAYER_ID,
          "hillshade-exaggeration",
          exaggeration,
        );
      }
      if (applied?.lightKey !== lightKey) {
        map.setPaintProperty?.(
          BASEMAP_HILLSHADE_LAYER_ID,
          "hillshade-illumination-direction",
          direction,
        );
        map.setPaintProperty?.(
          BASEMAP_HILLSHADE_LAYER_ID,
          "hillshade-illumination-anchor",
          anchor,
        );
      }
      if (applied?.exaggeration !== exaggeration || applied?.lightKey !== lightKey) {
        appliedHillshadeState.set(map as object, { lightKey, exaggeration });
      }
      return;
    }
    const beforeId = hillshadeBeforeId(map);
    map.addLayer?.(
      {
        id: BASEMAP_HILLSHADE_LAYER_ID,
        type: "hillshade",
        source: BASEMAP_SOURCE_IDS.terrain,
        paint,
      },
      beforeId,
    );
    appliedHillshadeState.set(map as object, { lightKey, exaggeration });
  } catch {
    /* hillshade unsupported — 나머지 지도는 그대로 동작 */
  }
}

/** getTerrain을 못 쓰는 지도용 — 마지막으로 적용한 지형 설정 키 */
const lastTerrainKey = new WeakMap<object, string>();

/** 현재 지형 설정. getTerrain이 없으면 undefined(알 수 없음), 꺼져 있으면 null */
function currentTerrain(map: BasemapMapLike): { source?: string; exaggeration?: number } | null | undefined {
  if (typeof map.getTerrain !== "function") return undefined;
  try {
    return map.getTerrain();
  } catch {
    return undefined;
  }
}

export function applyBasemapTerrain(
  map: BasemapMapLike,
  mode: BasemapMode,
  opts?: { ultraLite?: boolean; zoom?: number },
): void {
  const zoom = opts?.zoom ?? readMapZoom(map);
  const current = currentTerrain(map);
  // MapLibre 6.17의 vertical-perspective는 3D terrain을 지원하지 않는다 — 켜면 타일이 거대한
  // 쐐기·검은 면으로 찢어진다('terrain is not fully supported on vertical perspective projection').
  // 기본 투영은 terrain을 지원하는 적응형 globe이고, 여기서는 폴백 빌드만 막는다.
  const terrainUnsupportedProjection = readProjectionType(map) === "vertical-perspective";
  if (
    terrainUnsupportedProjection ||
    !shouldEnableBasemapTerrain({
      mode,
      zoom,
      ultraLite: opts?.ultraLite,
    })
  ) {
    // MapLibre setTerrain은 호출마다 Terrain/렌더텍스처를 버리고 새로 만든다 — 이미 꺼져 있으면 건너뛴다
    if (current === null) return;
    if (current === undefined && lastTerrainKey.get(map as object) === "off") return;
    try {
      map.setTerrain(null);
      lastTerrainKey.set(map as object, "off");
    } catch {
      /* terrain unsupported */
    }
    return;
  }

  if (!map.getSource(BASEMAP_SOURCE_IDS.terrain)) return;

  // 인텔: 1.35 / 지형: 1.4 — 둘 다 기복이 읽히게
  const exaggeration = opts?.ultraLite
    ? Math.min(0.55, TERRAIN_EXAGGERATION.intel)
    : TERRAIN_EXAGGERATION[mode];
  const key = `${BASEMAP_SOURCE_IDS.terrain}:${exaggeration}`;
  if (
    current &&
    current.source === BASEMAP_SOURCE_IDS.terrain &&
    current.exaggeration === exaggeration
  ) {
    lastTerrainKey.set(map as object, key);
    return;
  }
  if (current === undefined && lastTerrainKey.get(map as object) === key) return;
  try {
    map.setTerrain({
      source: BASEMAP_SOURCE_IDS.terrain,
      exaggeration,
    });
    lastTerrainKey.set(map as object, key);
  } catch {
    /* terrain unsupported */
  }
}

/**
 * 지형(OpenFreeMap Liberty) 정착지명 — 스타일 기본값(~10–14px)이 작아
 * 줌 구간별로 한 단계 키운다. town/village도 점진 LOD에 맞춰 스케일.
 */
const TERRAIN_PLACE_LABEL_TEXT_SIZE: Record<string, unknown> = {
  label_city: ["interpolate", ["linear"], ["zoom"], 4, 14, 7, 17, 11, 22],
  label_city_capital: ["interpolate", ["linear"], ["zoom"], 4, 15, 7, 18, 11, 24],
  label_town: ["interpolate", ["linear"], ["zoom"], 8, 12, 11, 15, 14, 18],
  label_village: ["interpolate", ["linear"], ["zoom"], 10, 11, 13, 14, 15, 16],
};

/**
 * OpenFreeMap 중소·마을급 정착지 라벨 (체크박스 OFF 시 숨김, ON 시 스타일 minzoom LOD).
 * Liberty(지형): town/village/other · Dark(인텔): town/village/suburb
 */
export const PLACE_LABEL_HIDE_LAYER_IDS = [
  "label_other",
  "label_village",
  "label_town",
  "place_other",
  "place_suburb",
  "place_village",
  "place_town",
] as const;

/** 1선(수도·거대도시) + 2선(city). 국가·주 라벨은 건드리지 않는다. */
export const PLACE_LABEL_KEEP_LAYER_IDS = [
  "label_city",
  "label_city_capital",
  "place_city",
  "place_city_large",
] as const;

/**
 * OpenFreeMap / OpenMapTiles 현대 행정 국경 라인 (역사 모드에서 숨김).
 * 스타일 버전에 따라 id가 갈라져 있어 후보를 넓게 잡는다.
 */
export const ADMIN_BOUNDARY_LAYER_IDS = [
  "boundary_country",
  "boundary_country_z0-4",
  "boundary_country_z5-",
  "boundary_2",
  "boundary_2_z0-4",
  "boundary_2_z5-",
  "boundary_state",
  "boundary_3",
  "boundary_4",
  "boundary_disputed",
  "boundary_country_disputed",
] as const;

/**
 * 현대 국가·주(州) 이름 라벨 (역사 모드에서 숨김).
 * OpenFreeMap Liberty는 label_* · Dark/OMT는 place_* 계열.
 */
export const MODERN_COUNTRY_LABEL_LAYER_IDS = [
  "label_country",
  "label_country_1",
  "label_country_2",
  "label_country_3",
  "label_state",
  "label_state_1",
  "label_state_2",
  "place_country",
  "place_country_major",
  "place_country_other",
  "place_state",
  "place_state_1",
] as const;

/**
 * 현대 행정 국경 표시 여부.
 * 지도 스타일의 행정 경계 레이어를 켜거나 끈다.
 */
export function applyBasemapAdminBoundaries(
  map: BasemapMapLike,
  options?: { visible?: boolean },
): void {
  const visible = options?.visible !== false;
  try {
    for (const layerId of ADMIN_BOUNDARY_LAYER_IDS) {
      if (!map.getLayer(layerId)) continue;
      map.setLayoutProperty(layerId, "visibility", visible ? "visible" : "none");
    }
    // Fallback: any style layer whose id starts with boundary_
    const style = map.getStyle?.();
    const layers = style?.layers;
    if (Array.isArray(layers)) {
      for (const layer of layers) {
        const id = typeof layer?.id === "string" ? layer.id : "";
        if (!id) continue;
        const isBoundary =
          id.startsWith("boundary_") ||
          id.startsWith("admin_") ||
          id.includes("admin_boundary") ||
          id.includes("boundary-land") ||
          id.includes("disputed_boundary");
        if (!isBoundary) continue;
        if ((ADMIN_BOUNDARY_LAYER_IDS as readonly string[]).includes(id)) continue;
        if (!map.getLayer(id)) continue;
        map.setLayoutProperty(id, "visibility", visible ? "visible" : "none");
      }
    }
  } catch {
    /* layout unsupported */
  }
}

/**
 * 현대 국가·주 라벨 표시 여부.
 * 역사 모드에서는 숨겨 당시 polity 이름(호버)만 읽히게 한다.
 */
export function applyBasemapModernCountryLabels(
  map: BasemapMapLike,
  options?: { visible?: boolean },
): void {
  const visible = options?.visible !== false;
  try {
    for (const layerId of MODERN_COUNTRY_LABEL_LAYER_IDS) {
      if (!map.getLayer(layerId)) continue;
      map.setLayoutProperty(layerId, "visibility", visible ? "visible" : "none");
    }
    const style = map.getStyle?.();
    const layers = style?.layers;
    if (!Array.isArray(layers)) return;
    for (const layer of layers) {
      const id = typeof layer?.id === "string" ? layer.id : "";
      if (!id) continue;
      if ((MODERN_COUNTRY_LABEL_LAYER_IDS as readonly string[]).includes(id)) continue;
      const isModernCountryLabel =
        id.startsWith("label_country") ||
        id.startsWith("label_state") ||
        id.startsWith("place_country") ||
        id.startsWith("place_state") ||
        id === "country_label" ||
        id === "state_label";
      if (!isModernCountryLabel) continue;
      if (!map.getLayer(id)) continue;
      map.setLayoutProperty(id, "visibility", visible ? "visible" : "none");
    }
  } catch {
    /* layout unsupported */
  }
}

/**
 * 벡터 베이스맵 정착지 라벨.
 * - showCityLabels=false: city/town/village 전부 숨김
 * - showCityLabels=true: city + town/village 모두 표시 — OpenFreeMap 스타일 minzoom이
 *   줌아웃(국가·대도시) → 확대(중소·마을) 점진 LOD를 담당
 * 국가·주 라벨은 건드리지 않는다 (MODERN_COUNTRY_LABEL_LAYER_IDS).
 */
export function applyBasemapCityLabelRank(
  map: BasemapMapLike,
  options?: { showCityLabels?: boolean },
): void {
  const showCityLabels = options?.showCityLabels === true;
  try {
    for (const layerId of PLACE_LABEL_HIDE_LAYER_IDS) {
      if (!map.getLayer(layerId)) continue;
      map.setLayoutProperty(layerId, "visibility", showCityLabels ? "visible" : "none");
    }
    for (const layerId of PLACE_LABEL_KEEP_LAYER_IDS) {
      if (!map.getLayer(layerId)) continue;
      map.setLayoutProperty(layerId, "visibility", showCityLabels ? "visible" : "none");
    }
  } catch {
    /* layout unsupported */
  }
}

export function applyBasemapPlaceLabelScale(
  map: BasemapMapLike,
  mode: BasemapMode,
  options?: { showCityLabels?: boolean },
): void {
  applyBasemapCityLabelRank(map, options);
  // 주·성(1차 행정구역) 라벨은 기본 화면에서 숨기고 충분히 줌인했을 때만 (2026-12-27 시안)
  applyBasemapAdminLabelZoom(map);
  if (mode !== "terrain" || options?.showCityLabels !== true) return;
  try {
    for (const [layerId, textSize] of Object.entries(TERRAIN_PLACE_LABEL_TEXT_SIZE)) {
      if (!map.getLayer(layerId)) continue;
      map.setLayoutProperty(layerId, "text-size", textSize);
      map.setPaintProperty?.(layerId, "text-halo-width", 1.6);
    }
  } catch {
    /* layout/paint unsupported */
  }
}

/**
 * OpenFreeMap 바탕지도의 도로망이 쓰는 source-layer.
 * OpenMapTiles(planet)에서 도로 선·철도·도로명·고속도로 방패 표지가 이 두 곳에 담긴다
 * (`highway_*`·`road_*`·`bridge_*`·`tunnel_*`·`highway-name-*`·`road_shield_*`).
 */
export const BASEMAP_ROAD_SOURCE_LAYERS = ["transportation", "transportation_name"] as const;

/** 앱이 직접 올리는 야간 불빛·도시 레이어 접두어 — 같은 transportation source-layer를 쓴다 */
const NIGHT_LAYER_ID_PREFIX = "night-";

/**
 * 바탕지도의 기본 도로망을 숨긴다(기본값: 숨김).
 *
 * OpenFreeMap Dark/Liberty는 벡터 바탕지도에 도로 레이어를 갖고 있어서, 위성 사진 위에
 * 그대로 얹혀 낮 지구본에도 도로 거미줄이 보였다(2026-12-19 지시 "낮에 도로망이 표시돼 있던데
 * 그거 안 보이게"). 밤 쪽 길·가로등 불빛은 앱이 따로 올리는 `night-road-glow-*`·`night-roads-*`·
 * `night-lamps-*` 레이어가 그리고, 낮에는 그 레이어들의 불투명도가 밤의 정도(0)로 꺼지므로
 * 이 바탕지도 도로 레이어에 기대는 곳이 없다. 그래서 낮·밤 관계없이 기본으로 숨긴다.
 * 앱 레이어(`night-*`, `isOwnMapLayerId`)는 같은 source-layer를 써도 건드리지 않는다.
 * `visible: true`를 주면 다시 보인다. 반환값은 visibility를 바꿀 레이어 수.
 */
export function applyBasemapRoadVisibility(
  map: BasemapMapLike,
  options?: { visible?: boolean },
): number {
  const visible = options?.visible === true;
  let changed = 0;
  try {
    for (const layer of map.getStyle()?.layers ?? []) {
      const id = layer.id;
      if (isOwnMapLayerId(id) || id.startsWith(NIGHT_LAYER_ID_PREFIX)) continue;
      const sourceLayer = (layer["source-layer"] ?? "").toLowerCase();
      if (!(BASEMAP_ROAD_SOURCE_LAYERS as readonly string[]).includes(sourceLayer)) continue;
      if (!map.getLayer(id)) continue;
      map.setLayoutProperty(id, "visibility", visible ? "visible" : "none");
      changed += 1;
    }
  } catch {
    /* layout unsupported */
  }
  return changed;
}

/**
 * 위성 사진 (MapLibre raster under vector) — 지형(terrain) 모드의 위성 지형 바탕.
 * 인텔(intel) 모드는 위성 사진을 쓰지 않는다 — 시커먼 다크 벡터 지구본만 남긴다.
 *
 * Esri World Imagery(키 불필요). 전 지구 공통 보장 maxzoom≈19 — 그 이상은
 * overzoom으로 마지막 실측 타일을 확대해 채운다. 오지·해양은 원본 촬영
 * 해상도 한계로 더 선명해지지 않는다.
 */
export const SATELLITE_IMAGERY_SOURCE_ID = "satellite-imagery";
export const SATELLITE_IMAGERY_LAYER_ID = "satellite-imagery-layer";
export const SATELLITE_IMAGERY_TILES = [
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
];
export const SATELLITE_IMAGERY_ATTRIBUTION =
  "Esri, Maxar, Earthstar Geographics, GIS User Community";
/** 이 줌까지는 서버가 실측 타일을 보장 — 그 이상은 overzoom으로 확대 표시 */
export const SATELLITE_IMAGERY_MAX_NATIVE_ZOOM = 19;

/**
 * 저줌 바탕 — NASA Blue Marble(음영 기복 + 해저 지형, GIBS).
 *
 * Esri 위성 사진은 지역마다 촬영 시기와 색이 달라 지구 전체를 한눈에 보면 이음새와 색 얼룩이 생긴다.
 * Blue Marble은 한 장의 일관된 합성이라 땅 색이 고르고 바다가 수심에 따라 짙어진다.
 * 타일 해상도가 줌 8(약 600m/px)에서 끝나므로 줌 3.5부터 Esri가 그 위로 올라오고 줌 8.5에서 이쪽이 사라진다.
 *
 * 주소는 GIBS WMTS 설명서(GoogleMapsCompatible_Level8, JPEG, 시간 차원 없음)에서 확인했다.
 * NASA 자료라 퍼블릭 도메인이고 키가 필요 없다.
 */
export const BLUE_MARBLE_SOURCE_ID = "basemap-blue-marble";
export const BLUE_MARBLE_LAYER_ID = "basemap-blue-marble-layer";
export const BLUE_MARBLE_TILES = [
  "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpeg",
];
export const BLUE_MARBLE_ATTRIBUTION = "Blue Marble © NASA Earth Observatory · GIBS";
export const BLUE_MARBLE_MAX_NATIVE_ZOOM = 8;
/** 이 줌 위에서는 레이어를 아예 그리지 않아 타일을 더 받지 않는다 — 불투명도가 0이 되는 8.5에서 끈다 */
export const BLUE_MARBLE_LAYER_MAX_ZOOM = 8.5;
/**
 * 줌 7.5까지 꽉 차고 8.5에서 0. Esri가 0.9 안팎으로 올라온 뒤에 빠져야
 * 두 사진이 겹치는 구간에서 바탕(검정)이 비쳐 순간적으로 어두워지지 않는다.
 */
export const BLUE_MARBLE_RASTER_OPACITY_EXPR = [
  "interpolate",
  ["linear"],
  ["zoom"],
  0,
  1,
  7.5,
  1,
  8.5,
  0,
] as const;

/**
 * 지형(terrain) 위성 지형 바탕 — 줌 0~3.5는 Blue Marble이 맡고, Esri 사진은 줌 3.5부터 받는다.
 * 레이어가 보이면 투명도가 0이어도 타일을 받으므로, 쓰지 않는 줌에서는 아예 막는다.
 * 초경량 모드에서도 지형이면 같은 3.5를 써서 저줌 Blue Marble 색감을 유지한다.
 */
export const TERRAIN_SATELLITE_LAYER_MIN_ZOOM = 3.5;

/**
 * Esri 사진은 Blue Marble 위로 줌 3.5~8.5에서 올라온다.
 * 줌 3.5 아래는 레이어 자체가 꺼져 있고(타일을 받지 않는다), 5.5에서 0.5, 7에서 0.85,
 * 8.5부터 Blue Marble이 사라지며 0.94~0.95로 선다.
 * 1로 올리지 않는 이유: 마커·전선·라벨이 위에서 읽혀야 한다.
 * 낮/밤 명암은 이 위에 덮이는 night-side-shade가 밤 쪽을 눌러서 만든다.
 */
export const TERRAIN_SATELLITE_RASTER_OPACITY_EXPR = [
  "interpolate",
  ["linear"],
  ["zoom"],
  3.5,
  0,
  5.5,
  0.5,
  7,
  0.85,
  8.5,
  0.94,
  12,
  0.95,
] as const;

/**
 * 채도 기준값(줌 5 이하) — 2026-12-31 ISS 톤: 0.08 → -0.06.
 * 2026-12-31 후속: 확대(줌 5~14+)에서는 줌이 오를수록 채도를 조금 더 빼서(-0.06 → -0.15) 고줌 위성 사진의
 * 과한 채도(도시 지붕·사막·강의 형광빛)를 억제한다. 값은 `TERRAIN_SATELLITE_RASTER_SATURATION_EXPR`의 기준 정지점이다.
 */
export const TERRAIN_SATELLITE_RASTER_SATURATION = -0.06;
/** 밝기 상한 기준값(줌 5 이하) — ISS 사진의 깊은 바다를 위해 대낮 지형을 한 단계 눌러 둔다 (1 → 0.88) */
export const TERRAIN_SATELLITE_RASTER_BRIGHTNESS_MAX = 0.88;
/** 대비 기준값(줌 5 이하) — 흐릿한 회색이 되지 않게 조금 세운다 (0.12 → 0.22, ISS 사진의 자연스러운 명암 대비) */
export const TERRAIN_SATELLITE_RASTER_CONTRAST = 0.22;

/**
 * 확대 시 망원 렌즈 톤 — 줌 5~14+ 구간별 색보정.
 * 저줌(≤5)은 2026-12-31 ISS 톤 값을 그대로 두고, 확대할수록:
 *  - 채도는 -0.06 → -0.15로 줄여 과한 색을 억제
 *  - 밝기 상한은 0.88 → 0.92로 조금 올려 그림자를 묻지 않고 디테일을 살린다(1로 풀지 않아 대낮처럼 뜨지 않는다)
 *  - 대비는 0.22 → 0.30으로 올려 해안선·지형 경계를 또렷하게 한다
 * 모두 MapLibre zoom `interpolate` 페인트 식이라 타일·텍스처·래스터 추가 없이 GPU 페인트 값만 바뀐다.
 */
export const TERRAIN_SATELLITE_RASTER_SATURATION_EXPR = [
  "interpolate",
  ["linear"],
  ["zoom"],
  5,
  TERRAIN_SATELLITE_RASTER_SATURATION,
  9,
  -0.1,
  14,
  -0.15,
  18,
  -0.16,
] as const;
export const TERRAIN_SATELLITE_RASTER_BRIGHTNESS_MAX_EXPR = [
  "interpolate",
  ["linear"],
  ["zoom"],
  5,
  TERRAIN_SATELLITE_RASTER_BRIGHTNESS_MAX,
  9,
  0.9,
  14,
  0.92,
  18,
  0.92,
] as const;
export const TERRAIN_SATELLITE_RASTER_CONTRAST_EXPR = [
  "interpolate",
  ["linear"],
  ["zoom"],
  5,
  TERRAIN_SATELLITE_RASTER_CONTRAST,
  9,
  0.26,
  14,
  0.3,
  18,
  0.3,
] as const;

/**
 * 위성 래스터 페인트 — 지형(terrain) 모드의 위성 지형 바탕.
 * 줌 구간별 ISS 망원 렌즈 톤(채도·밝기·대비)을 쓰고, 밤은 음영 레이어가 누른다. 인텔(intel) 모드는 이 페인트를 쓰지 않는다.
 */
export function satelliteImageryPaint(): Record<string, unknown> {
  return {
    "raster-fade-duration": 0,
    "raster-opacity": TERRAIN_SATELLITE_RASTER_OPACITY_EXPR,
    "raster-saturation": TERRAIN_SATELLITE_RASTER_SATURATION_EXPR,
    "raster-brightness-max": TERRAIN_SATELLITE_RASTER_BRIGHTNESS_MAX_EXPR,
    "raster-contrast": TERRAIN_SATELLITE_RASTER_CONTRAST_EXPR,
    "raster-resampling": "linear",
  };
}

/**
 * 지형 위성 바탕 — 바다·도로·경계·라벨은 벡터 그대로 두고 육지 피복·바다 면만 비운다.
 * 피복은 어두운 색이라 조금만 덮여도 낮 위성이 흐려진다. 저줌에서도 피복·바다를
 * 아주 옅게(0.10~0.20) 둬 아래의 Blue Marble·위성 지형이 대낮 색으로 올라오게 하고,
 * 7에서 걷히기 시작해 8.5부터는 위성 사진만 남긴다.
 */
export const TERRAIN_SATELLITE_FADE_ID_RE =
  /^(landcover|landuse|park|sand|grass|wood|forest|wetland|residential|industrial|cemetery|pitch|school|hospital|aeroway-area|aeroway_area)/i;
/** 저줌에서는 위성이 비치게 아주 옅게, 7에서 걷히고, 8.5부터 위성만 */
export const TERRAIN_SATELLITE_FILL_FADE_OPACITY_EXPR = [
  "interpolate",
  ["linear"],
  ["zoom"],
  0,
  0.1,
  3,
  0.12,
  5,
  0.15,
  5.5,
  0.2,
  7,
  0.1,
  8.5,
  0,
] as const;

/**
 * 위성을 넣을 자리 — background 바로 위(바다 fill 아래).
 * 이 자리라면 바다·도로·국경·라벨은 벡터로 위에 남고, 육지 피복 fill만
 * 줌에 따라 걷히면서 지형색이 드러난다.
 *
 * 산맥 음영이 이미 올라와 있으면 그 아래로 넣는다 — 음영이 위성 위에서
 * 빛과 그늘을 만들고, 그 위에 전선·라벨이 얹힌다.
 */
function satelliteBeforeId(map: BasemapMapLike): string | undefined {
  const layers = map.getStyle()?.layers ?? [];
  if (layers.some((layer) => layer.id === BASEMAP_HILLSHADE_LAYER_ID)) {
    return BASEMAP_HILLSHADE_LAYER_ID;
  }
  for (const layer of layers) {
    const id = layer.id.toLowerCase();
    const sourceLayer = (layer["source-layer"] ?? "").toLowerCase();
    if (layer.type === "fill" && (id === "water" || sourceLayer === "water")) {
      return layer.id;
    }
  }
  const backgroundIndex = layers.findIndex((layer) => layer.type === "background");
  if (backgroundIndex >= 0 && layers[backgroundIndex + 1]) return layers[backgroundIndex + 1]!.id;
  return undefined;
}

export type BasemapSatelliteOptions = {
  /** 호출부 호환용 — 초경량 모드에서도 지형이면 저줌 Blue Marble은 끄지 않는다 */
  ultraLite?: boolean;
};

/**
 * 위성·Blue Marble 래스터 레이어를 지우지 않고 visibility만 바꾼다.
 * removeLayer로 지우면 소스와 MapLibre 타일·텍스처 캐시가 통째로 버려져
 * 지형으로 돌아올 때 같은 타일을 처음부터 다시 받아 굽는다.
 * 이미 같은 상태면 setLayoutProperty를 부르지 않는다(불필요한 레이아웃 재계산 방지).
 */
function setSatelliteLayerVisibility(
  map: BasemapMapLike,
  layerId: string,
  visible: boolean,
): void {
  if (!map.getLayer(layerId)) return;
  const next = visible ? "visible" : "none";
  let current: unknown;
  try {
    current = map.getLayoutProperty?.(layerId, "visibility");
  } catch {
    current = undefined;
  }
  // 레이어를 만들 때 visibility를 적지 않으면 기본값은 visible이다
  if ((current ?? "visible") === next) return;
  try {
    map.setLayoutProperty(layerId, "visibility", next);
  } catch {
    /* layout unsupported */
  }
}

/**
 * OpenFreeMap Liberty의 `natural_earth` 래스터(ne2sr)는 거의 흰색이다. 지형 모드에서는
 * 위성 타일이 오기 전에 하얀 화면으로 번쩍이고, Blue Marble이 이미 저줌을 덮으므로
 * 아예 숨긴다 — 타일 요청·디코드도 한 소스만큼 줄어든다.
 */
function setNaturalEarthRastersVisible(map: BasemapMapLike, visible: boolean): void {
  for (const layer of map.getStyle()?.layers ?? []) {
    if (layer.type !== "raster" || !/natural_earth/i.test(layer.id)) continue;
    setSatelliteLayerVisibility(map, layer.id, visible);
  }
}

/**
 * 저줌 Blue Marble을 Esri 사진 바로 아래에 깐다. 지형(terrain) 모드면 초경량·저사양에서도
 * 켜 두어 저줌 육지·바다 색감을 유지한다. 꺼야 하면 레이어를 지우지 않고 숨김만 한다.
 */
function applyBlueMarbleBase(map: BasemapMapLike, enabled: boolean): void {
  if (!enabled) {
    setSatelliteLayerVisibility(map, BLUE_MARBLE_LAYER_ID, false);
    return;
  }
  if (!map.getSource(BLUE_MARBLE_SOURCE_ID)) {
    map.addSource?.(BLUE_MARBLE_SOURCE_ID, {
      type: "raster",
      tiles: BLUE_MARBLE_TILES,
      tileSize: 256,
      minzoom: 0,
      maxzoom: BLUE_MARBLE_MAX_NATIVE_ZOOM,
      attribution: BLUE_MARBLE_ATTRIBUTION,
    });
  }
  if (map.getLayer(BLUE_MARBLE_LAYER_ID)) {
    setSatelliteLayerVisibility(map, BLUE_MARBLE_LAYER_ID, true);
    map.setPaintProperty?.(BLUE_MARBLE_LAYER_ID, "raster-opacity", BLUE_MARBLE_RASTER_OPACITY_EXPR);
    return;
  }
  map.addLayer?.(
    {
      id: BLUE_MARBLE_LAYER_ID,
      type: "raster",
      source: BLUE_MARBLE_SOURCE_ID,
      minzoom: 0,
      maxzoom: BLUE_MARBLE_LAYER_MAX_ZOOM,
      paint: {
        "raster-fade-duration": 0,
        "raster-opacity": BLUE_MARBLE_RASTER_OPACITY_EXPR,
        // 저줌 Blue Marble에도 위성 래스터와 같은 줌 구간별 ISS 톤(채도·밝기·대비)을 걸어 줌 전환 때 색이 튀지 않는다
        "raster-saturation": TERRAIN_SATELLITE_RASTER_SATURATION_EXPR,
        "raster-brightness-max": TERRAIN_SATELLITE_RASTER_BRIGHTNESS_MAX_EXPR,
        "raster-contrast": TERRAIN_SATELLITE_RASTER_CONTRAST_EXPR,
        "raster-resampling": "linear",
      },
    },
    map.getLayer(SATELLITE_IMAGERY_LAYER_ID) ? SATELLITE_IMAGERY_LAYER_ID : satelliteBeforeId(map),
  );
}

/** 마지막으로 적용한 위성 바탕. 같은 조합이면 레이어 수십 개의 paint를 다시 건드리지 않는다 */
const appliedSatelliteSignature = new WeakMap<object, string>();

/**
 * 위성 지형 바탕 — 지형(terrain) 모드 전용.
 *
 * - terrain: 저줌 Blue Marble(음영 기복+수심) + 줌 3.5부터 Esri World Imagery. 육지 피복·바다 면을
 *   비워 위성이 대낮 지형색으로 드러나고, 국경선은 밝게, 바탕지도 도로망은 숨긴다.
 *   야경·구름·국경·라벨·열점·속보 핀·항모는 그대로 위에 남는다.
 * - intel: 위성 지형을 쓰지 않는다. 시커먼 다크 벡터 지구본(MapLibre 기본 다크 톤) 위에
 *   야경·구름과 오버레이만 올라간다. 남아 있는 위성 레이어는 지우지 않고 visibility none으로
 *   숨겨 둔다 — 지형으로 돌아올 때 같은 소스·레이어의 타일/텍스처 캐시를 그대로 다시 쓴다.
 */
export function applyBasemapSatelliteImagery(
  map: BasemapMapLike,
  mode: BasemapMode,
  opts?: BasemapSatelliteOptions,
): void {
  void opts;
  if (mode !== "terrain") {
    // removeLayer 대신 숨김 — 레이어를 지우면 소스 타일 캐시가 버려져 지형 복귀 때 다시 받는다.
    // 마지막 지형 서명은 지우지 않는다. 레이어가 살아 있으면 지형 복귀 시 visibility만 되살린다.
    setSatelliteLayerVisibility(map, SATELLITE_IMAGERY_LAYER_ID, false);
    setSatelliteLayerVisibility(map, BLUE_MARBLE_LAYER_ID, false);
    setNaturalEarthRastersVisible(map, true);
    return;
  }

  const signature = "terrain|satellite";
  const warm =
    appliedSatelliteSignature.get(map as object) === signature &&
    Boolean(map.getLayer(SATELLITE_IMAGERY_LAYER_ID)) &&
    Boolean(map.getLayer(BLUE_MARBLE_LAYER_ID));
  if (warm) {
    // 숨겨 뒀던 레이어면 보이기만 되살린다 — paint·소스·타일은 손대지 않는다
    setSatelliteLayerVisibility(map, SATELLITE_IMAGERY_LAYER_ID, true);
    setSatelliteLayerVisibility(map, BLUE_MARBLE_LAYER_ID, true);
    setNaturalEarthRastersVisible(map, false);
    return;
  }
  try {
    if (!map.getSource(SATELLITE_IMAGERY_SOURCE_ID)) {
      map.addSource?.(SATELLITE_IMAGERY_SOURCE_ID, {
        type: "raster",
        tiles: SATELLITE_IMAGERY_TILES,
        tileSize: 256,
        maxzoom: SATELLITE_IMAGERY_MAX_NATIVE_ZOOM,
        attribution: SATELLITE_IMAGERY_ATTRIBUTION,
      });
    }
    const paint = satelliteImageryPaint();
    if (!map.getLayer(SATELLITE_IMAGERY_LAYER_ID)) {
      map.addLayer?.(
        {
          id: SATELLITE_IMAGERY_LAYER_ID,
          type: "raster",
          source: SATELLITE_IMAGERY_SOURCE_ID,
          minzoom: TERRAIN_SATELLITE_LAYER_MIN_ZOOM,
          paint,
        },
        satelliteBeforeId(map),
      );
    } else {
      setSatelliteLayerVisibility(map, SATELLITE_IMAGERY_LAYER_ID, true);
      map.setLayerZoomRange?.(SATELLITE_IMAGERY_LAYER_ID, TERRAIN_SATELLITE_LAYER_MIN_ZOOM, 24);
      map.setPaintProperty?.(SATELLITE_IMAGERY_LAYER_ID, "raster-opacity", paint["raster-opacity"]);
      // 톤이 남지 않게 나머지 래스터 속성도 매번 맞춘다
      map.setPaintProperty?.(
        SATELLITE_IMAGERY_LAYER_ID,
        "raster-saturation",
        paint["raster-saturation"] ?? 0,
      );
      map.setPaintProperty?.(
        SATELLITE_IMAGERY_LAYER_ID,
        "raster-brightness-max",
        paint["raster-brightness-max"] ?? 1,
      );
      map.setPaintProperty?.(
        SATELLITE_IMAGERY_LAYER_ID,
        "raster-contrast",
        paint["raster-contrast"] ?? 0,
      );
    }

    applyBlueMarbleBase(map, true);

    applySatelliteBoundaryContrast(map);
    const layers = map.getStyle()?.layers ?? [];
    for (const layer of layers) {
      if (isOwnMapLayerId(layer.id) || layer.id === SATELLITE_IMAGERY_LAYER_ID) continue;
      if (layer.type === "raster" && /natural_earth/i.test(layer.id)) {
        // 흰 Natural Earth 래스터 — 위성 타일이 오기 전 하얀 화면이 되므로 아예 숨긴다
        setSatelliteLayerVisibility(map, layer.id, false);
        continue;
      }
      if (layer.type !== "fill") continue;
      const lowerId = layer.id.toLowerCase();
      const sourceLayer = (layer["source-layer"] ?? "").toLowerCase();
      const isWaterFill =
        lowerId === "water" ||
        lowerId.startsWith("water_") ||
        sourceLayer === "water" ||
        lowerId.includes("ocean");
      if (
        isWaterFill ||
        TERRAIN_SATELLITE_FADE_ID_RE.test(layer.id) ||
        TERRAIN_SATELLITE_FADE_ID_RE.test(sourceLayer)
      ) {
        map.setPaintProperty?.(layer.id, "fill-opacity", TERRAIN_SATELLITE_FILL_FADE_OPACITY_EXPR);
      }
    }
    // 바탕지도 벡터 도로망은 숨긴다 — 낮 지구본에 도로 거미줄이 남지 않게(밤 길 불빛은 앱 레이어가 그린다)
    applyBasemapRoadVisibility(map);
    appliedSatelliteSignature.set(map as object, signature);
  } catch {
    /* 소스/레이어 조작 실패 시 벡터 지형만 유지 (사진 없이도 지도는 정상 동작) */
  }
}
