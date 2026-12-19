import { describe, expect, it, vi } from "vitest";
import {
  BLUE_MARBLE_LAYER_ID,
  BLUE_MARBLE_LAYER_MAX_ZOOM,
  BLUE_MARBLE_RASTER_OPACITY_EXPR,
  BLUE_MARBLE_SOURCE_ID,
  BLUE_MARBLE_TILES,
  BASEMAP_HILLSHADE_HIGHLIGHT,
  BASEMAP_HILLSHADE_LAYER_ID,
  BASEMAP_HILLSHADE_SHADOW,
  HILLSHADE_FALLBACK_ILLUMINATION_DEG,
  INTEL_LAND_FADE_OPACITY_EXPR,
  INTEL_SATELLITE_LAYER_MIN_ZOOM,
  INTEL_SATELLITE_RASTER_BRIGHTNESS_MAX,
  INTEL_SATELLITE_RASTER_CONTRAST,
  INTEL_SATELLITE_RASTER_OPACITY_EXPR,
  INTEL_SATELLITE_RASTER_SATURATION,
  INTEL_WATER_FADE_OPACITY_EXPR,
  INTEL_BOUNDARY_COLOR,
  INTEL_BOUNDARY_WIDTH_EXPR,
  SATELLITE_IMAGERY_LAYER_ID,
  SATELLITE_LAYER_MIN_ZOOM,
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
  const map: BasemapMapLike = {
    getStyle: () => ({ layers }),
    getLayer: (id) => layers.find((l) => l.id === id),
    setLayoutProperty: vi.fn((id: string, name: string, value: unknown) => {
      const cur = layouts.get(id) ?? {};
      cur[name] = value;
      layouts.set(id, cur);
    }),
    setPaintProperty: (id, name, value) => {
      const cur = paints.get(id) ?? {};
      cur[name] = value;
      paints.set(id, cur);
    },
    setLayerZoomRange: (id, minzoom, maxzoom) => {
      zoomRanges.push({ id, minzoom, maxzoom });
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
  return { map, paints, layouts, added, zoomRanges };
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

/** 인텔(Dark) style.json 실제 레이어 순서를 줄인 것 */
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

describe("인텔 위성 — 워룸 톤 실제 지형", () => {
  it("Esri 사진은 Blue Marble 위로 3.5~7에서 올라오고, 마커가 읽히도록 1은 아니다", () => {
    expect(evalAtZoom(INTEL_SATELLITE_RASTER_OPACITY_EXPR, 3.5)).toBe(0);
    expect(evalAtZoom(INTEL_SATELLITE_RASTER_OPACITY_EXPR, 5.5)).toBeCloseTo(0.5, 5);
    expect(evalAtZoom(INTEL_SATELLITE_RASTER_OPACITY_EXPR, 7)).toBeCloseTo(0.85, 5);
    expect(evalAtZoom(INTEL_SATELLITE_RASTER_OPACITY_EXPR, 8.5)).toBeCloseTo(0.94, 5);
    expect(evalAtZoom(INTEL_SATELLITE_RASTER_OPACITY_EXPR, 12)).toBeCloseTo(0.95, 5);
    expect(evalAtZoom(INTEL_SATELLITE_RASTER_OPACITY_EXPR, 18)).toBeCloseTo(0.95, 5);
    expect(Number(evalAtZoom(INTEL_SATELLITE_RASTER_OPACITY_EXPR, 18))).toBeLessThan(1);
  });

  it("밝기 상한을 거의 풀고 채도·대비를 올려 대낮 지형으로 보이게 한다", () => {
    const paint = satelliteImageryPaint("intel");
    expect(paint["raster-saturation"]).toBe(INTEL_SATELLITE_RASTER_SATURATION);
    expect(paint["raster-brightness-max"]).toBe(INTEL_SATELLITE_RASTER_BRIGHTNESS_MAX);
    expect(paint["raster-contrast"]).toBe(INTEL_SATELLITE_RASTER_CONTRAST);
    expect(INTEL_SATELLITE_RASTER_SATURATION).toBeGreaterThanOrEqual(0);
    expect(INTEL_SATELLITE_RASTER_SATURATION).toBeLessThan(0.3);
    expect(INTEL_SATELLITE_RASTER_BRIGHTNESS_MAX).toBeGreaterThan(0.85);
    expect(INTEL_SATELLITE_RASTER_BRIGHTNESS_MAX).toBeLessThanOrEqual(1);
    expect(INTEL_SATELLITE_RASTER_CONTRAST).toBeGreaterThan(0);
  });

  it("지형 모드는 기존 풀 컬러 위성을 그대로 쓴다", () => {
    const paint = satelliteImageryPaint("terrain");
    expect(paint["raster-saturation"]).toBeUndefined();
    expect(paint["raster-brightness-max"]).toBeUndefined();
    expect(paint["raster-contrast"]).toBeUndefined();
    // 지형은 줌 11에서야 사진이 올라온다
    expect(evalAtZoom(paint["raster-opacity"], 9)).toBe(0);
    expect(evalAtZoom(paint["raster-opacity"], 14)).toBe(1);
  });

  it("인텔도 위성 레이어를 올리고 background 바로 위(바다 fill 아래)에 넣는다", () => {
    const { map, added } = makeMap(DARK_LAYERS);
    applyBasemapSatelliteImagery(map, "intel");
    const satellite = added.find((layer) => layer.id === SATELLITE_IMAGERY_LAYER_ID);
    expect(satellite).toBeDefined();
    expect(satellite!.beforeId).toBe("water");
    expect(satellite!.paint?.["raster-saturation"]).toBe(INTEL_SATELLITE_RASTER_SATURATION);
  });

  it("일반 모드 인텔은 줌 3.5부터 Esri 사진을 받고, 그 아래는 Blue Marble이 맡는다", () => {
    const { map, added } = makeMap(DARK_LAYERS);
    applyBasemapSatelliteImagery(map, "intel");
    const satellite = added.find((layer) => layer.id === SATELLITE_IMAGERY_LAYER_ID);
    expect(satellite!.minzoom).toBe(INTEL_SATELLITE_LAYER_MIN_ZOOM);
    expect(INTEL_SATELLITE_LAYER_MIN_ZOOM).toBe(3.5);
  });

  it("초경량 모드에서도 인텔이면 Blue Marble과 저줌 위성 페이드를 그대로 켠다", () => {
    const { map, added, paints } = makeMap(DARK_LAYERS);
    applyBasemapSatelliteImagery(map, "intel", { ultraLite: true });
    const satellite = added.find((layer) => layer.id === SATELLITE_IMAGERY_LAYER_ID);
    const blue = added.find((layer) => layer.id === BLUE_MARBLE_LAYER_ID);
    expect(satellite!.minzoom).toBe(INTEL_SATELLITE_LAYER_MIN_ZOOM);
    expect(INTEL_SATELLITE_LAYER_MIN_ZOOM).toBe(3.5);
    expect(blue).toBeDefined();
    expect(blue!.minzoom).toBe(0);
    expect(blue!.paint?.["raster-opacity"]).toBe(BLUE_MARBLE_RASTER_OPACITY_EXPR);
    // 바다·육지 피복도 저줌에서 비워 아래 Blue Marble 색감이 그대로 비친다
    expect(paints.get("water")?.["fill-opacity"]).toBe(INTEL_WATER_FADE_OPACITY_EXPR);
    expect(paints.get("landcover_wood")?.["fill-opacity"]).toBe(INTEL_LAND_FADE_OPACITY_EXPR);
  });

  it("산맥 음영이 이미 있으면 그 아래로 넣어 음영이 위에서 빛을 만든다", () => {
    const withHillshade: LayerDef[] = [
      { id: "background", type: "background" },
      { id: BASEMAP_HILLSHADE_LAYER_ID, type: "hillshade" },
      { id: "water", type: "fill", "source-layer": "water" },
    ];
    const { map, added } = makeMap(withHillshade);
    applyBasemapSatelliteImagery(map, "intel");
    expect(added[0]!.beforeId).toBe(BASEMAP_HILLSHADE_LAYER_ID);
  });

  it("인텔은 육지 피복과 바다를 비우고, 바탕지도 도로망은 숨기며 경계·라벨은 그대로 둔다", () => {
    const { map, paints, layouts } = makeMap(DARK_LAYERS);
    applyBasemapSatelliteImagery(map, "intel");
    for (const id of [
      "landcover_ice_shelf",
      "landuse_residential",
      "landcover_wood",
      "landuse_park",
    ]) {
      expect(paints.get(id)?.["fill-opacity"]).toBeDefined();
    }
    expect(paints.get("water")?.["fill-opacity"]).toBe(INTEL_WATER_FADE_OPACITY_EXPR);
    // 바탕지도 도로 레이어는 visibility none으로 숨긴다(낮 지구본 도로 거미줄 제거)
    expect(layouts.get("highway_major_inner")?.["visibility"]).toBe("none");
    expect(paints.get("highway_major_inner")).toBeUndefined();
    // 라벨은 손대지 않는다. 국경선은 사진 위에서 읽히도록 밝은 선으로 바꾼다
    expect(layouts.get("place_city")).toBeUndefined();
    expect(paints.get("place_city")).toBeUndefined();
    expect(paints.get("boundary_country_z5-")?.["line-color"]).toBe(INTEL_BOUNDARY_COLOR);
    expect(paints.get("boundary_country_z5-")?.["line-width"]).toBe(INTEL_BOUNDARY_WIDTH_EXPR);
  });

  it("바다 fill은 저줌에서 위성 바다(해구·얕은 바다)가 보일 만큼 비우고 8.5부터 꽉 채운다", () => {
    expect(Number(evalAtZoom(INTEL_WATER_FADE_OPACITY_EXPR, 0))).toBeLessThan(0.15);
    expect(Number(evalAtZoom(INTEL_WATER_FADE_OPACITY_EXPR, 5))).toBeLessThan(0.5);
    expect(evalAtZoom(INTEL_WATER_FADE_OPACITY_EXPR, 8.5)).toBe(1);
    expect(evalAtZoom(INTEL_WATER_FADE_OPACITY_EXPR, 12)).toBe(1);
  });

  it("육지 피복은 저줌에서 아주 옅게 깔려 위성이 비치고, 7에서 0.1, 8.5부터 0", () => {
    expect(evalAtZoom(INTEL_LAND_FADE_OPACITY_EXPR, 0)).toBeCloseTo(0.1, 5);
    expect(evalAtZoom(INTEL_LAND_FADE_OPACITY_EXPR, 3)).toBeCloseTo(0.12, 5);
    expect(evalAtZoom(INTEL_LAND_FADE_OPACITY_EXPR, 5)).toBeCloseTo(0.15, 5);
    expect(evalAtZoom(INTEL_LAND_FADE_OPACITY_EXPR, 5.5)).toBeCloseTo(0.2, 5);
    expect(evalAtZoom(INTEL_LAND_FADE_OPACITY_EXPR, 7)).toBeCloseTo(0.1, 5);
    expect(evalAtZoom(INTEL_LAND_FADE_OPACITY_EXPR, 8.5)).toBe(0);
    expect(evalAtZoom(INTEL_LAND_FADE_OPACITY_EXPR, 13)).toBe(0);
    // 저줌에서 육지 피복이 위성을 덮어 낮 지형을 흐려 버리지 않는다
    expect(Number(evalAtZoom(INTEL_LAND_FADE_OPACITY_EXPR, 2))).toBeLessThan(0.2);
    expect(Number(evalAtZoom(INTEL_LAND_FADE_OPACITY_EXPR, 5.5))).toBeLessThanOrEqual(0.25);
  });

  it("지형 모드에서도 같은 소스를 쓰고 수역 fill을 걷는다", () => {
    const libertyLayers: LayerDef[] = [
      { id: "background", type: "background" },
      { id: "natural_earth", type: "raster" },
      { id: "park", type: "fill", "source-layer": "park" },
      { id: "water", type: "fill", "source-layer": "water" },
      { id: "road_motorway", type: "line", "source-layer": "transportation" },
    ];
    const { map, added, paints } = makeMap(libertyLayers);
    applyBasemapSatelliteImagery(map, "terrain");
    expect(added).toHaveLength(1);
    expect(added[0]!.beforeId).toBe("water");
    expect(added[0]!.minzoom).toBe(SATELLITE_LAYER_MIN_ZOOM);
    expect(paints.get("water")?.["fill-opacity"]).toBeDefined();
    expect(paints.get("park")?.["fill-opacity"]).toBeDefined();
  });
});

describe("저줌 바탕 — NASA Blue Marble", () => {
  it("인텔(일반)은 Blue Marble을 Esri 사진 바로 아래에 올린다", () => {
    const { map, added } = makeMap(DARK_LAYERS);
    applyBasemapSatelliteImagery(map, "intel");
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
    expect(BLUE_MARBLE_LAYER_MAX_ZOOM).toBeGreaterThanOrEqual(8.5);
  });

  it("두 사진이 겹치는 구간에서 바탕이 Esri 단독(0.94)보다 더 비치지 않는다", () => {
    for (const zoom of [3.5, 4, 5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5]) {
      const blue = Number(evalAtZoom(BLUE_MARBLE_RASTER_OPACITY_EXPR, zoom));
      const esri = Number(evalAtZoom(INTEL_SATELLITE_RASTER_OPACITY_EXPR, zoom));
      // 겹쳐 그릴 때 아래 사진이 비치는 정도: 1 - (1-blue)(1-esri)
      expect(1 - (1 - blue) * (1 - esri)).toBeGreaterThanOrEqual(0.94);
    }
  });

  it("지형 모드는 Blue Marble을 받지 않고, 초경량 인텔은 받는다", () => {
    const terrain = makeMap(DARK_LAYERS);
    applyBasemapSatelliteImagery(terrain.map, "terrain");
    expect(terrain.added.some((layer) => layer.id === BLUE_MARBLE_LAYER_ID)).toBe(false);

    const lite = makeMap(DARK_LAYERS);
    applyBasemapSatelliteImagery(lite.map, "intel", { ultraLite: true });
    expect(lite.added.some((layer) => layer.id === BLUE_MARBLE_LAYER_ID)).toBe(true);
  });

  it("이미 올라간 Blue Marble은 다시 올리지 않고, 초경량으로 바뀌어도 유지한다", () => {
    const layers: LayerDef[] = [...DARK_LAYERS, { id: BLUE_MARBLE_LAYER_ID, type: "raster" }];
    const first = makeMap(layers);
    applyBasemapSatelliteImagery(first.map, "intel");
    expect(first.added.some((layer) => layer.id === BLUE_MARBLE_LAYER_ID)).toBe(false);
    expect(first.paints.get(BLUE_MARBLE_LAYER_ID)?.["raster-opacity"]).toBe(BLUE_MARBLE_RASTER_OPACITY_EXPR);

    const second = makeMap(layers);
    const removeLayer = vi.fn();
    second.map.removeLayer = removeLayer;
    applyBasemapSatelliteImagery(second.map, "intel", { ultraLite: true });
    expect(removeLayer).not.toHaveBeenCalled();
    expect(second.paints.get(BLUE_MARBLE_LAYER_ID)?.["raster-opacity"]).toBe(BLUE_MARBLE_RASTER_OPACITY_EXPR);
    expect(second.paints.get("water")?.["fill-opacity"]).toBe(INTEL_WATER_FADE_OPACITY_EXPR);
  });
});

describe("applyBasemapSatelliteImagery 다시 부르기", () => {
  it("같은 모드면 Ultra-Lite 값이 달라도 레이어 paint를 두 번 칠하지 않는다", () => {
    const layers: LayerDef[] = [...DARK_LAYERS];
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

    applyBasemapSatelliteImagery(map, "intel", { ultraLite: true });
    const afterFirst = paintCalls;
    applyBasemapSatelliteImagery(map, "intel", { ultraLite: true });
    expect(paintCalls).toBe(afterFirst);

    // 인텔은 초경량을 꺼도 저줌 바탕이 같아 레이어를 다시 맞추지 않는다
    applyBasemapSatelliteImagery(map, "intel", { ultraLite: false });
    expect(paintCalls).toBe(afterFirst);

    // 지형으로 바꾸면 레이어 구성이 달라지므로 다시 맞춘다
    applyBasemapSatelliteImagery(map, "terrain");
    expect(paintCalls).toBeGreaterThan(afterFirst);
  });
});

describe("applyBasemapHillshade — 산맥 윤곽 강화", () => {
  it("저줌 2~5에도 산맥 요철이 살짝 읽히게 과장하고 줌 10에서 0.85로 세운다", () => {
    const { map, added } = makeMap(DARK_LAYERS);
    map.getSource = () => ({});
    applyBasemapHillshade(map, "intel");
    const exaggeration = added[0]!.paint?.["hillshade-exaggeration"];
    expect(evalAtZoom(exaggeration, 0)).toBeCloseTo(0.32, 5);
    expect(evalAtZoom(exaggeration, 2.4)).toBeCloseTo(0.42, 5);
    expect(evalAtZoom(exaggeration, 4)).toBeCloseTo(0.56, 5);
    expect(evalAtZoom(exaggeration, 5)).toBeCloseTo(0.64, 5);
    expect(evalAtZoom(exaggeration, 7)).toBeCloseTo(0.74, 5);
    expect(evalAtZoom(exaggeration, 10)).toBeCloseTo(0.85, 5);
  });

  it("초경량 모드는 예전 과장 곡선을 그대로 쓴다", () => {
    const { map, added } = makeMap(DARK_LAYERS);
    map.getSource = () => ({});
    applyBasemapHillshade(map, "intel", { ultraLite: true });
    const exaggeration = added[0]!.paint?.["hillshade-exaggeration"];
    expect(evalAtZoom(exaggeration, 2.4)).toBeCloseTo(0.25, 5);
    expect(evalAtZoom(exaggeration, 4)).toBeCloseTo(0.4, 5);
    expect(evalAtZoom(exaggeration, 7)).toBeCloseTo(0.68, 5);
    expect(evalAtZoom(exaggeration, 10)).toBeCloseTo(0.85, 5);
  });

  it("그늘은 더 어둡게, 하이라이트는 더 밝게", () => {
    const { map, added } = makeMap(DARK_LAYERS);
    map.getSource = () => ({});
    applyBasemapHillshade(map, "intel");
    expect(added[0]!.paint?.["hillshade-shadow-color"]).toBe(BASEMAP_HILLSHADE_SHADOW);
    expect(added[0]!.paint?.["hillshade-highlight-color"]).toBe(BASEMAP_HILLSHADE_HIGHLIGHT);
    expect(BASEMAP_HILLSHADE_SHADOW).toMatch(/0\.90?\)/);
    expect(BASEMAP_HILLSHADE_HIGHLIGHT).toMatch(/148,\s*178,\s*214/);
  });

  it("태양 방위각을 주면 그 방향을 지도 기준 빛으로 쓴다", () => {
    const { map, added } = makeMap(DARK_LAYERS);
    map.getSource = () => ({});
    applyBasemapHillshade(map, "intel", { sunAzimuthDeg: 123.4 });
    expect(added[0]!.paint?.["hillshade-illumination-direction"]).toBe(123);
    expect(added[0]!.paint?.["hillshade-illumination-anchor"]).toBe("map");
  });

  it("태양 방위각이 없으면 북서쪽 기본 빛을 그대로 쓴다", () => {
    const { map, added } = makeMap(DARK_LAYERS);
    map.getSource = () => ({});
    applyBasemapHillshade(map, "intel");
    expect(added[0]!.paint?.["hillshade-illumination-direction"]).toBe(
      HILLSHADE_FALLBACK_ILLUMINATION_DEG,
    );
    expect(added[0]!.paint?.["hillshade-illumination-anchor"]).toBe("viewport");
  });

  it("이미 있는 음영 레이어도 빛 방향을 태양 쪽으로 돌린다", () => {
    const withLayer: LayerDef[] = [
      { id: "background", type: "background" },
      { id: BASEMAP_HILLSHADE_LAYER_ID, type: "hillshade" },
      { id: "water", type: "fill", "source-layer": "water" },
    ];
    const { map, paints, added } = makeMap(withLayer);
    map.getSource = () => ({});
    applyBasemapHillshade(map, "intel", { sunAzimuthDeg: 200 });
    expect(added).toHaveLength(0);
    expect(paints.get(BASEMAP_HILLSHADE_LAYER_ID)?.["hillshade-illumination-direction"]).toBe(200);
    expect(paints.get(BASEMAP_HILLSHADE_LAYER_ID)?.["hillshade-illumination-anchor"]).toBe("map");

    // 같은 방향·과장을 다시 줘도 setPaint를 반복하지 않는다
    const setPaint = vi.fn(map.setPaintProperty);
    map.setPaintProperty = setPaint;
    applyBasemapHillshade(map, "intel", { sunAzimuthDeg: 200.2 });
    expect(setPaint).not.toHaveBeenCalled();

    // 방향이 바뀌면 다시 돌린다 (360도 감김 포함: -10 → 350)
    applyBasemapHillshade(map, "intel", { sunAzimuthDeg: 350 });
    expect(paints.get(BASEMAP_HILLSHADE_LAYER_ID)?.["hillshade-illumination-direction"]).toBe(350);
  });

  it("위도를 벗어난 방위각은 0~359로 접는다", () => {
    const { map, added } = makeMap(DARK_LAYERS);
    map.getSource = () => ({});
    applyBasemapHillshade(map, "intel", { sunAzimuthDeg: -10 });
    expect(added[0]!.paint?.["hillshade-illumination-direction"]).toBe(350);
    const second = makeMap(DARK_LAYERS);
    second.map.getSource = () => ({});
    applyBasemapHillshade(second.map, "intel", { sunAzimuthDeg: 359.7 });
    expect(second.added[0]!.paint?.["hillshade-illumination-direction"]).toBe(0);
  });
});
