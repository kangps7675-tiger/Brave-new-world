import { describe, expect, it, vi } from "vitest";
import {
  BLUE_MARBLE_LAYER_ID,
  BLUE_MARBLE_LAYER_MAX_ZOOM,
  BLUE_MARBLE_RASTER_OPACITY_EXPR,
  BLUE_MARBLE_SOURCE_ID,
  BLUE_MARBLE_TILES,
  BASEMAP_HILLSHADE_ACCENT,
  BASEMAP_HILLSHADE_HIGHLIGHT,
  BASEMAP_HILLSHADE_LAYER_ID,
  BASEMAP_HILLSHADE_SHADOW,
  HILLSHADE_FALLBACK_ILLUMINATION_DEG,
  TERRAIN_SATELLITE_FADE_ID_RE,
  TERRAIN_SATELLITE_FILL_FADE_OPACITY_EXPR,
  TERRAIN_SATELLITE_LAYER_MIN_ZOOM,
  TERRAIN_SATELLITE_RASTER_BRIGHTNESS_MAX,
  TERRAIN_SATELLITE_RASTER_BRIGHTNESS_MAX_EXPR,
  TERRAIN_SATELLITE_RASTER_CONTRAST,
  TERRAIN_SATELLITE_RASTER_CONTRAST_EXPR,
  TERRAIN_SATELLITE_RASTER_OPACITY_EXPR,
  TERRAIN_SATELLITE_RASTER_SATURATION,
  TERRAIN_SATELLITE_RASTER_SATURATION_EXPR,
  TERRAIN_BOUNDARY_COLOR,
  TERRAIN_BOUNDARY_WIDTH_EXPR,
  SATELLITE_IMAGERY_LAYER_ID,
  applyBasemapHillshade,
  applyBasemapSatelliteImagery,
  satelliteImageryPaint,
  type BasemapMapLike,
} from "@/lib/basemapMode";

type LayerDef = { id: string; type?: string; "source-layer"?: string };

function makeMap(layers: LayerDef[]) {
  const paints = new Map<string, Record<string, unknown>>();
  const layouts = new Map<string, Record<string, unknown>>();
  const added: {
    id: string;
    type?: string;
    beforeId?: string;
    paint?: Record<string, unknown>;
    minzoom?: number;
  }[] = [];
  const zoomRanges: { id: string; minzoom: number; maxzoom: number }[] = [];
  const sources = new Set<string>();
  const removedLayers: string[] = [];
  const map: BasemapMapLike = {
    getStyle: () => ({ layers }),
    getLayer: (id) => layers.find((l) => l.id === id),
    setLayoutProperty: vi.fn((id: string, name: string, value: unknown) => {
      const cur = layouts.get(id) ?? {};
      cur[name] = value;
      layouts.set(id, cur);
    }),
    getLayoutProperty: (id: string, name: string) => layouts.get(id)?.[name],
    setPaintProperty: (id, name, value) => {
      const cur = paints.get(id) ?? {};
      cur[name] = value;
      paints.set(id, cur);
    },
    setLayerZoomRange: (id, minzoom, maxzoom) => {
      zoomRanges.push({ id, minzoom, maxzoom });
    },
    removeLayer: (id) => {
      removedLayers.push(id);
      const idx = layers.findIndex((l) => l.id === id);
      if (idx >= 0) layers.splice(idx, 1);
    },
    setFog: vi.fn(),
    setSky: vi.fn(),
    setTerrain: vi.fn(),
    getSource: (id) => (sources.has(id) ? {} : undefined),
    addSource: (id) => {
      sources.add(id);
    },
    addLayer: (layer, beforeId) => {
      added.push({
        id: String(layer.id),
        type: layer.type as string,
        beforeId,
        paint: layer.paint as Record<string, unknown>,
        minzoom: layer.minzoom as number | undefined,
      });
    },
  };
  return { map, paints, layouts, added, zoomRanges, removedLayers };
}

/** 테스트용 최소 표현식 계산기 — zoom interpolate / coalesce / get만 다룬다 */
function evalAtZoom(expr: unknown, zoom: number, props: Record<string, unknown> = {}): unknown {
  if (typeof expr !== "object" || expr === null) return expr;
  const node = expr as unknown[];
  const op = node[0];
  const args = node.slice(1);
  if (op === "zoom") return zoom;
  if (op === "get") return props[String(args[0])];
  if (op === "coalesce") {
    for (const arg of args) {
      const value = evalAtZoom(arg, zoom, props);
      if (value !== null && value !== undefined) return value;
    }
    return null;
  }
  if (op === "interpolate") {
    const stops = args.slice(1);
    const input = Number(evalAtZoom(stops[0], zoom, props));
    const points: { at: number; value: unknown }[] = [];
    for (let i = 1; i < stops.length; i += 2) {
      points.push({ at: Number(evalAtZoom(stops[i], zoom, props)), value: stops[i + 1] });
    }
    if (!points.length) return null;
    if (input <= points[0]!.at) return evalAtZoom(points[0]!.value, zoom, props);
    for (let i = 1; i < points.length; i += 1) {
      const prev = points[i - 1]!;
      const next = points[i]!;
      if (input <= next.at) {
        const t = (input - prev.at) / (next.at - prev.at);
        const a = Number(evalAtZoom(prev.value, zoom, props));
        const b = Number(evalAtZoom(next.value, zoom, props));
        return a + (b - a) * t;
      }
    }
    return evalAtZoom(points[points.length - 1]!.value, zoom, props);
  }
  return null;
}

/** OpenFreeMap Liberty(지형) style.json 실제 레이어 순서를 줄인 것 */
const LIBERTY_LAYERS: LayerDef[] = [
  { id: "background", type: "background" },
  { id: "natural_earth", type: "raster" },
  { id: "park", type: "fill", "source-layer": "park" },
  { id: "landuse_residential", type: "fill", "source-layer": "landuse" },
  { id: "landcover_wood", type: "fill", "source-layer": "landcover" },
  { id: "waterway_river", type: "line", "source-layer": "waterway" },
  { id: "water", type: "fill", "source-layer": "water" },
  { id: "landcover_sand", type: "fill", "source-layer": "landcover" },
  { id: "road_motorway", type: "line", "source-layer": "transportation" },
  { id: "boundary_2", type: "line", "source-layer": "boundary" },
  { id: "label_city", type: "symbol", "source-layer": "place" },
];

/** OpenFreeMap Dark(인텔) style.json 실제 레이어 순서를 줄인 것 */
const DARK_LAYERS: LayerDef[] = [
  { id: "background", type: "background" },
  { id: "water", type: "fill", "source-layer": "water" },
  { id: "landcover_ice_shelf", type: "fill", "source-layer": "landcover" },
  { id: "landuse_residential", type: "fill", "source-layer": "landuse" },
  { id: "landcover_wood", type: "fill", "source-layer": "landcover" },
  { id: "landuse_park", type: "fill", "source-layer": "landuse" },
  { id: "waterway", type: "line", "source-layer": "waterway" },
  { id: "highway_major_inner", type: "line", "source-layer": "transportation" },
  { id: "boundary_country_z5-", type: "line", "source-layer": "boundary" },
  { id: "place_city", type: "symbol", "source-layer": "place" },
];

describe("지형(terrain) 위성 — 위성 지형 바탕", () => {
  it("Esri 사진은 Blue Marble 위로 3.5~8.5에서 올라오고, 마커가 읽히도록 1은 아니다", () => {
    expect(evalAtZoom(TERRAIN_SATELLITE_RASTER_OPACITY_EXPR, 3.5)).toBe(0);
    expect(evalAtZoom(TERRAIN_SATELLITE_RASTER_OPACITY_EXPR, 5.5)).toBeCloseTo(0.5, 5);
    expect(evalAtZoom(TERRAIN_SATELLITE_RASTER_OPACITY_EXPR, 7)).toBeCloseTo(0.85, 5);
    expect(evalAtZoom(TERRAIN_SATELLITE_RASTER_OPACITY_EXPR, 8.5)).toBeCloseTo(0.94, 5);
    expect(evalAtZoom(TERRAIN_SATELLITE_RASTER_OPACITY_EXPR, 12)).toBeCloseTo(0.95, 5);
    expect(evalAtZoom(TERRAIN_SATELLITE_RASTER_OPACITY_EXPR, 18)).toBeCloseTo(0.95, 5);
    expect(Number(evalAtZoom(TERRAIN_SATELLITE_RASTER_OPACITY_EXPR, 18))).toBeLessThan(1);
  });

  it("줌 5~14+ ISS 망원 렌즈 톤 — 확대할수록 채도를 줄이고 대비를 올리며 밝기는 1 아래로 누른다", () => {
    const paint = satelliteImageryPaint();
    expect(paint["raster-saturation"]).toBe(TERRAIN_SATELLITE_RASTER_SATURATION_EXPR);
    expect(paint["raster-brightness-max"]).toBe(TERRAIN_SATELLITE_RASTER_BRIGHTNESS_MAX_EXPR);
    expect(paint["raster-contrast"]).toBe(TERRAIN_SATELLITE_RASTER_CONTRAST_EXPR);
    // 저줌(≤5)은 2026-12-31 ISS 톤
    expect(Number(evalAtZoom(TERRAIN_SATELLITE_RASTER_SATURATION_EXPR, 5))).toBeCloseTo(
      TERRAIN_SATELLITE_RASTER_SATURATION,
      5,
    );
    expect(Number(evalAtZoom(TERRAIN_SATELLITE_RASTER_BRIGHTNESS_MAX_EXPR, 5))).toBeCloseTo(
      TERRAIN_SATELLITE_RASTER_BRIGHTNESS_MAX,
      5,
    );
    expect(Number(evalAtZoom(TERRAIN_SATELLITE_RASTER_CONTRAST_EXPR, 5))).toBeCloseTo(
      TERRAIN_SATELLITE_RASTER_CONTRAST,
      5,
    );
    // 고줌으로 갈수록 채도는 더 줄고(-0.06 → -0.16) 대비는 올라 해안선·지형이 또렷하다(0.22 → 0.30)
    expect(Number(evalAtZoom(TERRAIN_SATELLITE_RASTER_SATURATION_EXPR, 14))).toBeCloseTo(-0.15, 5);
    expect(Number(evalAtZoom(TERRAIN_SATELLITE_RASTER_SATURATION_EXPR, 18))).toBeCloseTo(-0.16, 5);
    expect(Number(evalAtZoom(TERRAIN_SATELLITE_RASTER_CONTRAST_EXPR, 14))).toBeCloseTo(0.3, 5);
    expect(Number(evalAtZoom(TERRAIN_SATELLITE_RASTER_BRIGHTNESS_MAX_EXPR, 14))).toBeCloseTo(0.92, 5);
    // 밝기 상한을 1로 풀지 않아 마커·라벨이 뜨지 않고, 채도는 어느 줌에서도 과하지 않다
    for (const zoom of [5, 8.5, 10, 14, 18]) {
      const sat = Number(evalAtZoom(TERRAIN_SATELLITE_RASTER_SATURATION_EXPR, zoom));
      const bright = Number(evalAtZoom(TERRAIN_SATELLITE_RASTER_BRIGHTNESS_MAX_EXPR, zoom));
      expect(sat).toBeGreaterThan(-0.2);
      expect(sat).toBeLessThanOrEqual(TERRAIN_SATELLITE_RASTER_SATURATION);
      expect(bright).toBeGreaterThanOrEqual(TERRAIN_SATELLITE_RASTER_BRIGHTNESS_MAX);
      expect(bright).toBeLessThan(1);
    }
    // 줌이 오를수록 채도는 내려가고 대비는 올라간다
    expect(Number(evalAtZoom(TERRAIN_SATELLITE_RASTER_SATURATION_EXPR, 14))).toBeLessThan(
      Number(evalAtZoom(TERRAIN_SATELLITE_RASTER_SATURATION_EXPR, 5)),
    );
    expect(Number(evalAtZoom(TERRAIN_SATELLITE_RASTER_CONTRAST_EXPR, 14))).toBeGreaterThan(
      Number(evalAtZoom(TERRAIN_SATELLITE_RASTER_CONTRAST_EXPR, 5)),
    );
  });

  it("지형 모드는 위성 레이어를 올리고 background 바로 위(바다 fill 아래)에 넣는다", () => {
    const { map, added } = makeMap(LIBERTY_LAYERS);
    applyBasemapSatelliteImagery(map, "terrain");
    const satellite = added.find((layer) => layer.id === SATELLITE_IMAGERY_LAYER_ID);
    expect(satellite).toBeDefined();
    expect(satellite!.beforeId).toBe("water");
    expect(satellite!.paint?.["raster-saturation"]).toBe(TERRAIN_SATELLITE_RASTER_SATURATION_EXPR);
    expect(satellite!.minzoom).toBe(TERRAIN_SATELLITE_LAYER_MIN_ZOOM);
    expect(TERRAIN_SATELLITE_LAYER_MIN_ZOOM).toBe(3.5);
  });

  it("초경량 모드에서도 지형이면 Blue Marble과 저줌 위성 페이드를 그대로 켠다", () => {
    const { map, added, paints } = makeMap(LIBERTY_LAYERS);
    applyBasemapSatelliteImagery(map, "terrain", { ultraLite: true });
    const satellite = added.find((layer) => layer.id === SATELLITE_IMAGERY_LAYER_ID);
    const blue = added.find((layer) => layer.id === BLUE_MARBLE_LAYER_ID);
    expect(satellite!.minzoom).toBe(TERRAIN_SATELLITE_LAYER_MIN_ZOOM);
    expect(blue).toBeDefined();
    expect(blue!.minzoom).toBe(0);
    expect(blue!.paint?.["raster-opacity"]).toBe(BLUE_MARBLE_RASTER_OPACITY_EXPR);
    // 바다·육지 피복도 저줌에서 비워 아래 Blue Marble 색감이 그대로 비친다
    expect(paints.get("water")?.["fill-opacity"]).toBe(TERRAIN_SATELLITE_FILL_FADE_OPACITY_EXPR);
    expect(paints.get("landcover_wood")?.["fill-opacity"]).toBe(
      TERRAIN_SATELLITE_FILL_FADE_OPACITY_EXPR,
    );
  });

  it("인텔(다크)은 위성 지형을 올리지 않는다", () => {
    const { map, added } = makeMap(DARK_LAYERS);
    applyBasemapSatelliteImagery(map, "intel");
    expect(added).toHaveLength(0);
  });

  it("인텔로 바꾸면 위성·Blue Marble 레이어를 지우지 않고 visibility none으로 숨긴다 (캐시 유지)", () => {
    const layers: LayerDef[] = [
      ...LIBERTY_LAYERS,
      { id: SATELLITE_IMAGERY_LAYER_ID, type: "raster" },
      { id: BLUE_MARBLE_LAYER_ID, type: "raster" },
    ];
    const { map, removedLayers, added, layouts } = makeMap(layers);
    applyBasemapSatelliteImagery(map, "intel");
    expect(removedLayers).toHaveLength(0);
    expect(added).toHaveLength(0);
    expect(layouts.get(SATELLITE_IMAGERY_LAYER_ID)?.["visibility"]).toBe("none");
    expect(layouts.get(BLUE_MARBLE_LAYER_ID)?.["visibility"]).toBe("none");
    // 레이어와 소스는 그대로 남아 있어 타일/텍스처 캐시를 다시 쓴다
    expect(map.getLayer(SATELLITE_IMAGERY_LAYER_ID)).toBeDefined();
    expect(map.getLayer(BLUE_MARBLE_LAYER_ID)).toBeDefined();
  });

  it("숨긴 뒤 지형으로 돌아오면 다시 받지 않고 visibility만 visible로 되살린다", () => {
    const layers: LayerDef[] = [...LIBERTY_LAYERS];
    const { map, added, layouts } = makeMap(layers);
    const originalAddLayer = map.addLayer!;
    map.addLayer = (layer, beforeId) => {
      originalAddLayer(layer, beforeId);
      layers.push({ id: String(layer.id), type: layer.type as string });
    };
    applyBasemapSatelliteImagery(map, "terrain");
    const addedOnFirstTerrain = added.length;
    expect(layouts.get(SATELLITE_IMAGERY_LAYER_ID)?.["visibility"]).toBeUndefined();

    applyBasemapSatelliteImagery(map, "intel");
    expect(layouts.get(SATELLITE_IMAGERY_LAYER_ID)?.["visibility"]).toBe("none");
    expect(layouts.get(BLUE_MARBLE_LAYER_ID)?.["visibility"]).toBe("none");

    const setPaint = vi.fn(map.setPaintProperty);
    map.setPaintProperty = setPaint;
    applyBasemapSatelliteImagery(map, "terrain");
    // 레이어를 새로 올리거나 paint를 다시 칠하지 않고 보이기만 되살린다
    expect(added).toHaveLength(addedOnFirstTerrain);
    expect(setPaint).not.toHaveBeenCalled();
    expect(layouts.get(SATELLITE_IMAGERY_LAYER_ID)?.["visibility"]).toBe("visible");
    expect(layouts.get(BLUE_MARBLE_LAYER_ID)?.["visibility"]).toBe("visible");
  });

  it("이미 숨긴 레이어를 또 숨기거나 보이는 레이어를 또 보이게 하지 않는다", () => {
    const layers: LayerDef[] = [
      ...LIBERTY_LAYERS,
      { id: SATELLITE_IMAGERY_LAYER_ID, type: "raster" },
      { id: BLUE_MARBLE_LAYER_ID, type: "raster" },
    ];
    const { map } = makeMap(layers);
    applyBasemapSatelliteImagery(map, "intel");
    const setLayout = map.setLayoutProperty as unknown as ReturnType<typeof vi.fn>;
    setLayout.mockClear();
    applyBasemapSatelliteImagery(map, "intel");
    expect(setLayout).not.toHaveBeenCalled();
  });

  it("산맥 음영이 이미 있으면 그 아래로 넣어 음영이 위성 위에서 빛을 만든다", () => {
    const withHillshade: LayerDef[] = [
      { id: "background", type: "background" },
      { id: BASEMAP_HILLSHADE_LAYER_ID, type: "hillshade" },
      { id: "water", type: "fill", "source-layer": "water" },
    ];
    const { map, added } = makeMap(withHillshade);
    applyBasemapSatelliteImagery(map, "terrain");
    expect(added[0]!.beforeId).toBe(BASEMAP_HILLSHADE_LAYER_ID);
  });

  it("지형은 흰 natural_earth 래스터를 숨겨 타일 로딩 틈이 하얗게 번쩍이지 않는다", () => {
    const { map, layouts } = makeMap(LIBERTY_LAYERS);
    applyBasemapSatelliteImagery(map, "terrain");
    // Liberty의 ne2sr(Natural Earth)은 평균 RGB 237,239,237인 거의 흰색 래스터 — Blue Marble이 이미 덮으므로 숨긴다
    expect(layouts.get("natural_earth")?.["visibility"]).toBe("none");
  });

  it("인텔로 돌아오면 natural_earth를 다시 보이고, 지형으로 다시 오면 또 숨긴다", () => {
    const layers: LayerDef[] = [...LIBERTY_LAYERS];
    const { map, layouts } = makeMap(layers);
    const originalAddLayer = map.addLayer!;
    map.addLayer = (layer, beforeId) => {
      originalAddLayer(layer, beforeId);
      layers.push({ id: String(layer.id), type: layer.type as string });
    };
    applyBasemapSatelliteImagery(map, "terrain");
    expect(layouts.get("natural_earth")?.["visibility"]).toBe("none");

    applyBasemapSatelliteImagery(map, "intel");
    expect(layouts.get("natural_earth")?.["visibility"]).toBe("visible");

    // 레이어가 살아 있는 상태(따뜻한 경로)로 지형에 돌아와도 natural_earth는 다시 숨긴다
    applyBasemapSatelliteImagery(map, "terrain");
    expect(layouts.get("natural_earth")?.["visibility"]).toBe("none");
  });

  it("지형은 육지 피복과 바다를 비우고, 바탕지도 도로망은 숨기며 경계·라벨은 그대로 둔다", () => {
    const { map, paints, layouts } = makeMap(LIBERTY_LAYERS);
    applyBasemapSatelliteImagery(map, "terrain");
    for (const id of ["landuse_residential", "landcover_wood", "park", "landcover_sand"]) {
      expect(paints.get(id)?.["fill-opacity"]).toBe(TERRAIN_SATELLITE_FILL_FADE_OPACITY_EXPR);
    }
    expect(paints.get("water")?.["fill-opacity"]).toBe(TERRAIN_SATELLITE_FILL_FADE_OPACITY_EXPR);
    // 바탕지도 도로 레이어는 visibility none으로 숨긴다(낮 지구본 도로 거미줄 제거)
    expect(layouts.get("road_motorway")?.["visibility"]).toBe("none");
    expect(paints.get("road_motorway")).toBeUndefined();
    // 라벨은 손대지 않는다. 국경선은 사진 위에서 읽히도록 밝은 선으로 바꾼다
    expect(layouts.get("label_city")).toBeUndefined();
    expect(paints.get("label_city")).toBeUndefined();
    expect(paints.get("boundary_2")?.["line-color"]).toBe(TERRAIN_BOUNDARY_COLOR);
    expect(paints.get("boundary_2")?.["line-width"]).toBe(TERRAIN_BOUNDARY_WIDTH_EXPR);
  });

  it("육지 피복·바다 면은 저줌에서 아주 옅게 깔려 위성이 비치고 8.5부터 0이 된다", () => {
    expect(evalAtZoom(TERRAIN_SATELLITE_FILL_FADE_OPACITY_EXPR, 0)).toBeCloseTo(0.1, 5);
    expect(evalAtZoom(TERRAIN_SATELLITE_FILL_FADE_OPACITY_EXPR, 3)).toBeCloseTo(0.12, 5);
    expect(evalAtZoom(TERRAIN_SATELLITE_FILL_FADE_OPACITY_EXPR, 5)).toBeCloseTo(0.15, 5);
    expect(evalAtZoom(TERRAIN_SATELLITE_FILL_FADE_OPACITY_EXPR, 5.5)).toBeCloseTo(0.2, 5);
    expect(evalAtZoom(TERRAIN_SATELLITE_FILL_FADE_OPACITY_EXPR, 7)).toBeCloseTo(0.1, 5);
    expect(evalAtZoom(TERRAIN_SATELLITE_FILL_FADE_OPACITY_EXPR, 8.5)).toBe(0);
    expect(evalAtZoom(TERRAIN_SATELLITE_FILL_FADE_OPACITY_EXPR, 13)).toBe(0);
    // 저줌에서 육지 피복이 위성을 덮어 낮 지형을 흐려 버리지 않는다
    expect(Number(evalAtZoom(TERRAIN_SATELLITE_FILL_FADE_OPACITY_EXPR, 2))).toBeLessThan(0.2);
    expect(
      Number(evalAtZoom(TERRAIN_SATELLITE_FILL_FADE_OPACITY_EXPR, 5.5)),
    ).toBeLessThanOrEqual(0.25);
    // 육지 피복 판별은 Liberty의 landcover·landuse·park·sand 레이어를 잡는다
    for (const id of ["landcover_wood", "landuse_residential", "park", "landcover_sand"]) {
      expect(TERRAIN_SATELLITE_FADE_ID_RE.test(id)).toBe(true);
    }
    expect(TERRAIN_SATELLITE_FADE_ID_RE.test("boundary_2")).toBe(false);
  });
});

describe("저줌 바탕 — NASA Blue Marble (지형 모드)", () => {
  it("지형은 Blue Marble을 Esri 사진 바로 아래에 올린다", () => {
    const { map, added } = makeMap(LIBERTY_LAYERS);
    applyBasemapSatelliteImagery(map, "terrain");
    const blue = added.find((layer) => layer.id === BLUE_MARBLE_LAYER_ID);
    expect(blue).toBeDefined();
    expect(blue!.type).toBe("raster");
    expect(blue!.minzoom).toBe(0);
    // 같은 자리(바다 fill 아래)에 먼저 깔려야 Esri가 그 위에 쌓인다
    expect(added.map((layer) => layer.id).indexOf(SATELLITE_IMAGERY_LAYER_ID)).toBeLessThan(
      added.map((layer) => layer.id).indexOf(BLUE_MARBLE_LAYER_ID),
    );
    expect(blue!.beforeId).toBe("water");
  });

  it("GIBS 주소는 시간 차원 없는 Level8 JPEG이다", () => {
    expect(BLUE_MARBLE_TILES).toHaveLength(1);
    expect(BLUE_MARBLE_TILES[0]).toBe(
      "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpeg",
    );
    expect(BLUE_MARBLE_SOURCE_ID.startsWith("basemap-")).toBe(true);
    expect(BLUE_MARBLE_LAYER_ID.startsWith("basemap-")).toBe(true);
  });

  it("줌 7.5까지 꽉 차고 8.5에서 사라지며, 9 위에서는 레이어를 그리지 않는다", () => {
    expect(evalAtZoom(BLUE_MARBLE_RASTER_OPACITY_EXPR, 0)).toBe(1);
    expect(evalAtZoom(BLUE_MARBLE_RASTER_OPACITY_EXPR, 7.5)).toBe(1);
    expect(Number(evalAtZoom(BLUE_MARBLE_RASTER_OPACITY_EXPR, 8))).toBeGreaterThan(0);
    expect(Number(evalAtZoom(BLUE_MARBLE_RASTER_OPACITY_EXPR, 8))).toBeLessThan(1);
    expect(evalAtZoom(BLUE_MARBLE_RASTER_OPACITY_EXPR, 8.5)).toBe(0);
    // 불투명도가 0이 되는 8.5에서 레이어를 끈다 — 8.5~9 구간에서 쓸모없는 타일을 더 받지 않는다
    expect(BLUE_MARBLE_LAYER_MAX_ZOOM).toBeGreaterThanOrEqual(8.5);
    expect(BLUE_MARBLE_LAYER_MAX_ZOOM).toBe(8.5);
  });

  it("두 사진이 겹치는 구간에서 바탕이 Esri 단독(0.94)보다 더 비치지 않는다", () => {
    for (const zoom of [3.5, 4, 5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5]) {
      const blue = Number(evalAtZoom(BLUE_MARBLE_RASTER_OPACITY_EXPR, zoom));
      const esri = Number(evalAtZoom(TERRAIN_SATELLITE_RASTER_OPACITY_EXPR, zoom));
      // 겹쳐 그릴 때 아래 사진이 비치는 정도: 1 - (1-blue)(1-esri)
      expect(1 - (1 - blue) * (1 - esri)).toBeGreaterThanOrEqual(0.94);
    }
  });

  it("인텔(다크)은 Blue Marble을 받지 않는다", () => {
    const intel = makeMap(DARK_LAYERS);
    applyBasemapSatelliteImagery(intel.map, "intel");
    expect(intel.added.some((layer) => layer.id === BLUE_MARBLE_LAYER_ID)).toBe(false);
  });

  it("이미 올라간 Blue Marble은 다시 올리지 않는다", () => {
    const layers: LayerDef[] = [
      ...LIBERTY_LAYERS,
      { id: SATELLITE_IMAGERY_LAYER_ID, type: "raster" },
      { id: BLUE_MARBLE_LAYER_ID, type: "raster" },
    ];
    const first = makeMap(layers.map((l) => ({ ...l })));
    applyBasemapSatelliteImagery(first.map, "terrain");
    expect(first.added.some((layer) => layer.id === BLUE_MARBLE_LAYER_ID)).toBe(false);
    expect(first.added.some((layer) => layer.id === SATELLITE_IMAGERY_LAYER_ID)).toBe(false);
    expect(first.paints.get(BLUE_MARBLE_LAYER_ID)?.["raster-opacity"]).toBe(
      BLUE_MARBLE_RASTER_OPACITY_EXPR,
    );
    expect(first.paints.get("water")?.["fill-opacity"]).toBe(
      TERRAIN_SATELLITE_FILL_FADE_OPACITY_EXPR,
    );
  });
});

describe("applyBasemapSatelliteImagery 다시 부르기", () => {
  it("같은 지형이면 Ultra-Lite 값이 달라도 레이어 paint를 두 번 칠하지 않는다", () => {
    const layers: LayerDef[] = [...LIBERTY_LAYERS];
    const { map } = makeMap(layers);
    const originalAddLayer = map.addLayer!;
    map.addLayer = (layer, beforeId) => {
      originalAddLayer(layer, beforeId);
      layers.push({ id: String(layer.id), type: layer.type as string });
    };
    let paintCalls = 0;
    const originalSetPaint = map.setPaintProperty!;
    map.setPaintProperty = (id, name, value) => {
      paintCalls += 1;
      originalSetPaint(id, name, value);
    };

    applyBasemapSatelliteImagery(map, "terrain", { ultraLite: true });
    const afterFirst = paintCalls;
    applyBasemapSatelliteImagery(map, "terrain", { ultraLite: true });
    expect(paintCalls).toBe(afterFirst);

    // 지형은 초경량을 꺼도 저줌 바탕이 같아 레이어를 다시 맞추지 않는다
    applyBasemapSatelliteImagery(map, "terrain", { ultraLite: false });
    expect(paintCalls).toBe(afterFirst);

    // 인텔로 바꾸면 위성 레이어를 지우지 않고 숨긴다
    applyBasemapSatelliteImagery(map, "intel");
    expect(map.getLayer(SATELLITE_IMAGERY_LAYER_ID)).toBeDefined();
    expect(map.getLayer(BLUE_MARBLE_LAYER_ID)).toBeDefined();
    expect(map.getLayoutProperty?.(SATELLITE_IMAGERY_LAYER_ID, "visibility")).toBe("none");
    expect(map.getLayoutProperty?.(BLUE_MARBLE_LAYER_ID, "visibility")).toBe("none");
  });
});

describe("applyBasemapHillshade — 지형 산맥 윤곽 (지형 모드 전용)", () => {
  it("저줌 2~5에도 산맥 요철이 살짝 읽히게 과장하고 줌 10에서 0.85로 세운다", () => {
    const { map, added } = makeMap(LIBERTY_LAYERS);
    map.getSource = () => ({});
    applyBasemapHillshade(map, "terrain");
    const exaggeration = added[0]!.paint?.["hillshade-exaggeration"];
    expect(evalAtZoom(exaggeration, 0)).toBeCloseTo(0.32, 5);
    expect(evalAtZoom(exaggeration, 2.4)).toBeCloseTo(0.42, 5);
    expect(evalAtZoom(exaggeration, 4)).toBeCloseTo(0.56, 5);
    expect(evalAtZoom(exaggeration, 5)).toBeCloseTo(0.64, 5);
    expect(evalAtZoom(exaggeration, 7)).toBeCloseTo(0.74, 5);
    expect(evalAtZoom(exaggeration, 10)).toBeCloseTo(0.85, 5);
    // 2026-12-31 후속 — 고줌에서는 DEM이 세밀해져 과장을 낮춰 은은한 기복만 남긴다
    expect(evalAtZoom(exaggeration, 14)).toBeCloseTo(0.72, 5);
    expect(evalAtZoom(exaggeration, 18)).toBeCloseTo(0.62, 5);
  });

  it("초경량 모드는 예전 과장 곡선을 그대로 쓴다", () => {
    const { map, added } = makeMap(LIBERTY_LAYERS);
    map.getSource = () => ({});
    applyBasemapHillshade(map, "terrain", { ultraLite: true });
    const exaggeration = added[0]!.paint?.["hillshade-exaggeration"];
    expect(evalAtZoom(exaggeration, 2.4)).toBeCloseTo(0.25, 5);
    expect(evalAtZoom(exaggeration, 4)).toBeCloseTo(0.4, 5);
    expect(evalAtZoom(exaggeration, 7)).toBeCloseTo(0.68, 5);
    expect(evalAtZoom(exaggeration, 10)).toBeCloseTo(0.85, 5);
  });

  it("고줌 사광 음영 — 그림자·하이라이트·accent를 낮추고 하이라이트를 옅은 금빛으로 바꾼다", () => {
    const { map, added } = makeMap(LIBERTY_LAYERS);
    map.getSource = () => ({});
    applyBasemapHillshade(map, "terrain");
    expect(added[0]!.paint?.["hillshade-shadow-color"]).toBe(BASEMAP_HILLSHADE_SHADOW);
    expect(added[0]!.paint?.["hillshade-highlight-color"]).toBe(BASEMAP_HILLSHADE_HIGHLIGHT);
    expect(added[0]!.paint?.["hillshade-accent-color"]).toBe(BASEMAP_HILLSHADE_ACCENT);
    expect(BASEMAP_HILLSHADE_SHADOW).toMatch(/0\.82\)/);
    expect(BASEMAP_HILLSHADE_HIGHLIGHT).toMatch(/180,\s*188,\s*198/);
    expect(BASEMAP_HILLSHADE_HIGHLIGHT).toMatch(/0\.36\)/);
    expect(BASEMAP_HILLSHADE_ACCENT).toMatch(/0\.46\)/);
  });

  it("태양 방위각을 주면 그 방향을 지도 기준 빛으로 쓴다", () => {
    const { map, added } = makeMap(LIBERTY_LAYERS);
    map.getSource = () => ({});
    applyBasemapHillshade(map, "terrain", { sunAzimuthDeg: 123.4 });
    expect(added[0]!.paint?.["hillshade-illumination-direction"]).toBe(123);
    expect(added[0]!.paint?.["hillshade-illumination-anchor"]).toBe("map");
  });

  it("태양 방위각이 없으면 북서쪽 기본 빛을 그대로 쓴다", () => {
    const { map, added } = makeMap(LIBERTY_LAYERS);
    map.getSource = () => ({});
    applyBasemapHillshade(map, "terrain");
    expect(added[0]!.paint?.["hillshade-illumination-direction"]).toBe(
      HILLSHADE_FALLBACK_ILLUMINATION_DEG,
    );
    expect(added[0]!.paint?.["hillshade-illumination-anchor"]).toBe("viewport");
  });

  it("인텔(다크) 다크 벡터는 산맥 음영을 쓰지 않는다 — 남아 있으면 내린다", () => {
    const withLayer: LayerDef[] = [
      { id: "background", type: "background" },
      { id: BASEMAP_HILLSHADE_LAYER_ID, type: "hillshade" },
      { id: "water", type: "fill", "source-layer": "water" },
    ];
    const { map, removedLayers, added } = makeMap(withLayer);
    map.getSource = () => ({});
    applyBasemapHillshade(map, "intel");
    expect(added).toHaveLength(0);
    expect(removedLayers).toContain(BASEMAP_HILLSHADE_LAYER_ID);
  });

  it("이미 있는 음영 레이어도 빛 방향을 태양 쪽으로 돌린다", () => {
    const withLayer: LayerDef[] = [
      { id: "background", type: "background" },
      { id: BASEMAP_HILLSHADE_LAYER_ID, type: "hillshade" },
      { id: "water", type: "fill", "source-layer": "water" },
    ];
    const { map, paints, added } = makeMap(withLayer);
    map.getSource = () => ({});
    applyBasemapHillshade(map, "terrain", { sunAzimuthDeg: 200 });
    expect(added).toHaveLength(0);
    expect(paints.get(BASEMAP_HILLSHADE_LAYER_ID)?.["hillshade-illumination-direction"]).toBe(200);
    expect(paints.get(BASEMAP_HILLSHADE_LAYER_ID)?.["hillshade-illumination-anchor"]).toBe("map");

    // 같은 방향·과장을 다시 줘도 setPaint를 반복하지 않는다
    const setPaint = vi.fn(map.setPaintProperty);
    map.setPaintProperty = setPaint;
    applyBasemapHillshade(map, "terrain", { sunAzimuthDeg: 200.2 });
    expect(setPaint).not.toHaveBeenCalled();

    // 방향이 바뀌면 다시 돌린다 (360도 감김 포함: -10 → 350)
    applyBasemapHillshade(map, "terrain", { sunAzimuthDeg: 350 });
    expect(paints.get(BASEMAP_HILLSHADE_LAYER_ID)?.["hillshade-illumination-direction"]).toBe(350);
  });

  it("위도를 벗어난 방위각은 0~359로 접는다", () => {
    const { map, added } = makeMap(LIBERTY_LAYERS);
    map.getSource = () => ({});
    applyBasemapHillshade(map, "terrain", { sunAzimuthDeg: -10 });
    expect(added[0]!.paint?.["hillshade-illumination-direction"]).toBe(350);
    const second = makeMap(LIBERTY_LAYERS);
    second.map.getSource = () => ({});
    applyBasemapHillshade(second.map, "terrain", { sunAzimuthDeg: 359.7 });
    expect(second.added[0]!.paint?.["hillshade-illumination-direction"]).toBe(0);
  });
});
