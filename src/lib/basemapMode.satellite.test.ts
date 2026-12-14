import { describe, expect, it, vi } from "vitest";
import {
  BASEMAP_HILLSHADE_HIGHLIGHT,
  BASEMAP_HILLSHADE_LAYER_ID,
  BASEMAP_HILLSHADE_SHADOW,
  INTEL_LAND_FADE_OPACITY_EXPR,
  INTEL_SATELLITE_RASTER_BRIGHTNESS_MAX,
  INTEL_SATELLITE_RASTER_CONTRAST,
  INTEL_SATELLITE_RASTER_OPACITY_EXPR,
  INTEL_SATELLITE_RASTER_SATURATION,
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
  const added: {
    id: string;
    type?: string;
    beforeId?: string;
    paint?: Record<string, unknown>;
    minzoom?: number;
  }[] = [];
  const sources = new Set<string>();
  const map: BasemapMapLike = {
    getStyle: () => ({ layers }),
    getLayer: (id) => layers.find((l) => l.id === id),
    setLayoutProperty: vi.fn(),
    setPaintProperty: (id, name, value) => {
      const cur = paints.get(id) ?? {};
      cur[name] = value;
      paints.set(id, cur);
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
  return { map, paints, added };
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
  it("줌 5까지는 0, 6.5에서 0.45, 8.5에서 0.68, 12부터 0.75", () => {
    expect(evalAtZoom(INTEL_SATELLITE_RASTER_OPACITY_EXPR, 3.2)).toBe(0);
    expect(evalAtZoom(INTEL_SATELLITE_RASTER_OPACITY_EXPR, 5)).toBe(0);
    expect(evalAtZoom(INTEL_SATELLITE_RASTER_OPACITY_EXPR, 6.5)).toBeCloseTo(0.45, 5);
    expect(evalAtZoom(INTEL_SATELLITE_RASTER_OPACITY_EXPR, 8.5)).toBeCloseTo(0.68, 5);
    expect(evalAtZoom(INTEL_SATELLITE_RASTER_OPACITY_EXPR, 12)).toBeCloseTo(0.75, 5);
    expect(evalAtZoom(INTEL_SATELLITE_RASTER_OPACITY_EXPR, 18)).toBeCloseTo(0.75, 5);
  });

  it("낮은 채도·밝기 상한·약한 대비로 마커가 묻히지 않게 한다", () => {
    const paint = satelliteImageryPaint("intel");
    expect(paint["raster-saturation"]).toBe(INTEL_SATELLITE_RASTER_SATURATION);
    expect(paint["raster-brightness-max"]).toBe(INTEL_SATELLITE_RASTER_BRIGHTNESS_MAX);
    expect(paint["raster-contrast"]).toBe(INTEL_SATELLITE_RASTER_CONTRAST);
    expect(INTEL_SATELLITE_RASTER_SATURATION).toBeLessThan(0);
    expect(INTEL_SATELLITE_RASTER_BRIGHTNESS_MAX).toBeLessThan(0.7);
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
    expect(added).toHaveLength(1);
    expect(added[0]!.id).toBe(SATELLITE_IMAGERY_LAYER_ID);
    expect(added[0]!.beforeId).toBe("water");
    expect(added[0]!.paint?.["raster-saturation"]).toBe(INTEL_SATELLITE_RASTER_SATURATION);
  });

  it("저줌에서 타일을 받지 않도록 레이어 minzoom을 둔다", () => {
    const { map, added } = makeMap(DARK_LAYERS);
    applyBasemapSatelliteImagery(map, "intel");
    expect(added[0]!.minzoom).toBe(SATELLITE_LAYER_MIN_ZOOM);
    expect(SATELLITE_LAYER_MIN_ZOOM).toBeGreaterThan(4);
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

  it("인텔은 육지 피복 fill만 걷고 바다 fill은 그대로 둔다", () => {
    const { map, paints } = makeMap(DARK_LAYERS);
    applyBasemapSatelliteImagery(map, "intel");
    for (const id of [
      "landcover_ice_shelf",
      "landuse_residential",
      "landcover_wood",
      "landuse_park",
    ]) {
      expect(paints.get(id)?.["fill-opacity"]).toBeDefined();
    }
    expect(paints.get("water")?.["fill-opacity"]).toBeUndefined();
    // 도로·경계·라벨은 손대지 않는다
    expect(paints.get("highway_major_inner")).toBeUndefined();
    expect(paints.get("boundary_country_z5-")).toBeUndefined();
    expect(paints.get("place_city")).toBeUndefined();
  });

  it("육지 피복은 줌 5.5까지 그대로, 7에서 0.2, 8.5부터 0", () => {
    expect(evalAtZoom(INTEL_LAND_FADE_OPACITY_EXPR, 4)).toBe(1);
    expect(evalAtZoom(INTEL_LAND_FADE_OPACITY_EXPR, 5.5)).toBe(1);
    expect(evalAtZoom(INTEL_LAND_FADE_OPACITY_EXPR, 7)).toBeCloseTo(0.2, 5);
    expect(evalAtZoom(INTEL_LAND_FADE_OPACITY_EXPR, 8.5)).toBe(0);
    expect(evalAtZoom(INTEL_LAND_FADE_OPACITY_EXPR, 13)).toBe(0);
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
    expect(paints.get("water")?.["fill-opacity"]).toBeDefined();
    expect(paints.get("park")?.["fill-opacity"]).toBeDefined();
  });
});

describe("applyBasemapHillshade — 산맥 윤곽 강화", () => {
  it("줌 7에서 0.68, 줌 10에서 0.85로 기복을 세운다", () => {
    const { map, added } = makeMap(DARK_LAYERS);
    map.getSource = () => ({});
    applyBasemapHillshade(map, "intel");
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
});
