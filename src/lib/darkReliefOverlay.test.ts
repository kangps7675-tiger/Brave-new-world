import { describe, expect, it } from "vitest";
import {
  applyStrikeDarkRelief,
  DARK_RELIEF_BACKGROUND_COLOR,
  DARK_RELIEF_BOUNDARY_COLOR,
  DARK_RELIEF_HILLSHADE_LAYER_ID,
  DARK_RELIEF_WATER_COLOR,
  invalidateDarkReliefState,
  planDarkRelief,
  restoreStrikeDarkRelief,
  type DarkReliefStyleLayer,
} from "@/lib/darkReliefOverlay";
import type { BasemapMapLike } from "@/lib/basemapMode";

const BASE_LAYERS: DarkReliefStyleLayer[] = [
  { id: "background", type: "background" },
  { id: "water", type: "fill", "source-layer": "water" },
  { id: "boundary_country", type: "line", "source-layer": "boundary" },
  { id: "boundary_disputed", type: "line", "source-layer": "boundary" },
  { id: "place_town", type: "symbol", "source-layer": "place" },
  { id: "place_city", type: "symbol", "source-layer": "place" },
  { id: "map-paths", type: "line", "source-layer": "paths" },
];

type FakeMap = BasemapMapLike & {
  _paint: Map<string, unknown>;
  _layout: Map<string, unknown>;
  _layers: { id: string; type?: string; source?: string; paint?: Record<string, unknown> }[];
  _added: { layer: Record<string, unknown>; beforeId?: string }[];
  _removed: string[];
  getPaintProperty: (id: string, name: string) => unknown;
  addLayer: (layer: Record<string, unknown>, beforeId?: string) => void;
  removeLayer: (id: string) => void;
  setPaintProperty: (id: string, name: string, value: unknown) => void;
  getLayoutProperty: (id: string, name: string) => unknown;
};

function makeMap(opts?: { terrain?: boolean; layers?: DarkReliefStyleLayer[] }) {
  const layers = opts?.layers ?? BASE_LAYERS;
  const paint = new Map<string, unknown>([
    ["background:background-color", "#101820"],
    ["water:fill-color", "rgb(5, 7, 10)"],
    ["boundary_country:line-color", "rgba(206, 214, 226, 0.14)"],
    ["boundary_country:line-width", 0.45],
    ["boundary_disputed:line-color", "rgba(255, 0, 0, 0.5)"],
  ]);
  const layout = new Map<string, unknown>();
  const mapLayers: FakeMap["_layers"] = layers.map((l) => ({ id: l.id, type: l.type }));
  const added: FakeMap["_added"] = [];
  const removed: string[] = [];
  const map = {
    _paint: paint,
    _layout: layout,
    _layers: mapLayers,
    _added: added,
    _removed: removed,
    getStyle: () => ({
      layers: mapLayers.map((l) => ({
        id: l.id,
        type: l.type,
        ...(l.id.startsWith("boundary_") ? { "source-layer": "boundary" } : {}),
        ...(l.id.startsWith("place_") ? { "source-layer": "place" } : {}),
        ...(l.id === "water" ? { "source-layer": "water" } : {}),
      })),
    }),
    getLayer: (id: string) => mapLayers.find((l) => l.id === id),
    getLayoutProperty: (id: string, name: string) => layout.get(`${id}:${name}`),
    setLayoutProperty: (id: string, name: string, value: unknown) => {
      layout.set(`${id}:${name}`, value);
    },
    setPaintProperty: (id: string, name: string, value: unknown) => {
      paint.set(`${id}:${name}`, value);
    },
    getPaintProperty: (id: string, name: string) => paint.get(`${id}:${name}`),
    getSource: (id: string) => (opts?.terrain !== false && id === "terrain-dem" ? { type: "raster-dem" } : undefined),
    addLayer: (layer: Record<string, unknown>, beforeId?: string) => {
      const id = String(layer.id);
      if (mapLayers.some((l) => l.id === id)) throw new Error("duplicate layer");
      mapLayers.push({ id, type: String(layer.type), source: String(layer.source) });
      added.push({ layer, beforeId });
    },
    removeLayer: (id: string) => {
      const i = mapLayers.findIndex((l) => l.id === id);
      if (i >= 0) mapLayers.splice(i, 1);
      removed.push(id);
    },
    setFog: () => {},
    setTerrain: () => {},
    getZoom: () => 4,
  } as unknown as FakeMap;
  return map;
}

describe("darkReliefOverlay — 순수 계획(planDarkRelief)", () => {
  it("바탕·바다·국경을 어둡고 또렷하게, 소도시 라벨만 숨긴다", () => {
    const plan = planDarkRelief(
      {
        layers: [
          { id: "background", type: "background" },
          { id: "water", type: "fill", "source-layer": "water" },
          { id: "boundary_country", type: "line", "source-layer": "boundary" },
          { id: "boundary_disputed", type: "line", "source-layer": "boundary" },
          { id: "place_town", type: "symbol", "source-layer": "place" },
          { id: "place_city", type: "symbol", "source-layer": "place" },
          { id: "map-paths", type: "line", "source-layer": "paths" },
        ],
      },
      { hasTerrainSource: true },
    );
    expect(plan.paintEdits).toContainEqual({
      layerId: "background",
      prop: "background-color",
      value: DARK_RELIEF_BACKGROUND_COLOR,
    });
    expect(plan.paintEdits).toContainEqual({
      layerId: "water",
      prop: "fill-color",
      value: DARK_RELIEF_WATER_COLOR,
    });
    expect(plan.paintEdits).toContainEqual({
      layerId: "boundary_country",
      prop: "line-color",
      value: DARK_RELIEF_BOUNDARY_COLOR,
    });
    expect(plan.paintEdits.some((e) => e.layerId === "boundary_country" && e.prop === "line-width")).toBe(true);
    // 분쟁선 점선과 우리 레이어는 건드리지 않는다
    expect(plan.paintEdits.some((e) => e.layerId === "boundary_disputed")).toBe(false);
    expect(plan.paintEdits.some((e) => e.layerId === "map-paths")).toBe(false);
    // 소도시 라벨만 숨긴다
    expect(plan.layoutEdits).toContainEqual({ layerId: "place_town", prop: "visibility", value: "none" });
    expect(plan.layoutEdits.some((e) => e.layerId === "place_city")).toBe(false);
    // hillshade는 바다 면 아래에 들어가 바다를 덮지 않는다
    expect(plan.hillshade).not.toBeNull();
    expect(plan.hillshade!.id).toBe(DARK_RELIEF_HILLSHADE_LAYER_ID);
    expect(plan.hillshade!.source).toBe("terrain-dem");
    expect(plan.hillshade!.beforeLayerId).toBe("water");
  });

  it("DEM 소스가 없으면 hillshade를 만들지 않는다 — 페인트·라벨 정리만", () => {
    const plan = planDarkRelief({ layers: BASE_LAYERS }, { hasTerrainSource: false });
    expect(plan.hillshade).toBeNull();
    expect(plan.paintEdits.length).toBeGreaterThan(0);
  });

  it("빈 스타일이면 아무것도 하지 않는다", () => {
    expect(planDarkRelief(undefined, { hasTerrainSource: true })).toEqual({
      paintEdits: [],
      layoutEdits: [],
      hillshade: null,
    });
  });

  it("hillshade는 zoom을 최상위 interpolate 입력으로만 쓴다(verify:maplibre 규칙)", () => {
    const plan = planDarkRelief({ layers: BASE_LAYERS }, { hasTerrainSource: true });
    const ex = plan.hillshade!.paint["hillshade-exaggeration"] as unknown[];
    expect(ex[0]).toBe("interpolate");
    expect(ex[2]).toEqual(["zoom"]);
  });
});

describe("darkReliefOverlay — 적용·되돌리기", () => {
  it("켜면 페인트를 바꾸고 hillshade를 얹으며, 끄면 이전 값을 그대로 되돌린다", () => {
    const map = makeMap();
    expect(applyStrikeDarkRelief(map, true)).toBe(true);
    expect(map._paint.get("background:background-color")).toBe(DARK_RELIEF_BACKGROUND_COLOR);
    expect(map._paint.get("water:fill-color")).toBe(DARK_RELIEF_WATER_COLOR);
    expect(map._paint.get("boundary_country:line-color")).toBe(DARK_RELIEF_BOUNDARY_COLOR);
    expect(map._paint.get("boundary_disputed:line-color")).toBe("rgba(255, 0, 0, 0.5)");
    expect(map._layout.get("place_town:visibility")).toBe("none");
    expect(map._layout.has("place_city:visibility")).toBe(false);
    expect(map._added.length).toBe(1);
    expect(map._added[0]!.beforeId).toBe("water");
    expect(map.getLayer(DARK_RELIEF_HILLSHADE_LAYER_ID)).toBeTruthy();

    restoreStrikeDarkRelief(map);
    expect(map._paint.get("background:background-color")).toBe("#101820");
    expect(map._paint.get("water:fill-color")).toBe("rgb(5, 7, 10)");
    expect(map._paint.get("boundary_country:line-color")).toBe("rgba(206, 214, 226, 0.14)");
    expect(map._paint.get("boundary_country:line-width")).toBe(0.45);
    expect(map._layout.get("place_town:visibility")).toBe("visible");
    expect(map.getLayer(DARK_RELIEF_HILLSHADE_LAYER_ID)).toBeUndefined();
    expect(map._removed).toContain(DARK_RELIEF_HILLSHADE_LAYER_ID);
  });

  it("같은 스타일에서 다시 입혀도 «원래 값»은 처음 저장한 값 그대로다", () => {
    const map = makeMap();
    applyStrikeDarkRelief(map, true);
    // 다른 효과가 덮어쓴 상황을 흉내
    map.setPaintProperty("water", "fill-color", "rgb(16, 40, 82)");
    applyStrikeDarkRelief(map, true);
    expect(map._paint.get("water:fill-color")).toBe(DARK_RELIEF_WATER_COLOR);
    expect(map._added.length).toBe(1);
    restoreStrikeDarkRelief(map);
    expect(map._paint.get("water:fill-color")).toBe("rgb(5, 7, 10)");
  });

  it("스타일이 통째로 바뀌면 새 스타일의 값을 «원래 값»으로 새로 저장한다", () => {
    const map = makeMap();
    applyStrikeDarkRelief(map, true);
    // setStyle로 레이어가 새로 생긴 상황
    map._layers.splice(0, map._layers.length, ...BASE_LAYERS.map((l) => ({ id: l.id, type: l.type })));
    map._paint.set("water:fill-color", "rgb(12, 18, 30)");
    map._paint.set("background:background-color", "#0e131a");
    applyStrikeDarkRelief(map, true);
    expect(map._paint.get("water:fill-color")).toBe(DARK_RELIEF_WATER_COLOR);
    expect(map.getLayer(DARK_RELIEF_HILLSHADE_LAYER_ID)).toBeTruthy();
    restoreStrikeDarkRelief(map);
    expect(map._paint.get("water:fill-color")).toBe("rgb(12, 18, 30)");
    expect(map._paint.get("background:background-color")).toBe("#0e131a");
  });

  it("초경량 모드에서는 DEM hillshade를 얹지 않는다", () => {
    const map = makeMap();
    applyStrikeDarkRelief(map, true, { ultraLite: true });
    expect(map.getLayer(DARK_RELIEF_HILLSHADE_LAYER_ID)).toBeUndefined();
    expect(map._added.length).toBe(0);
    expect(map._paint.get("water:fill-color")).toBe(DARK_RELIEF_WATER_COLOR);
    restoreStrikeDarkRelief(map);
  });

  it("끈 상태에서 다시 끄면 아무 일도 없다", () => {
    const map = makeMap();
    applyStrikeDarkRelief(map, false);
    expect(map._removed.length).toBe(0);
    expect(map._paint.get("water:fill-color")).toBe("rgb(5, 7, 10)");
  });

  it("invalidate는 저장값만 버린다 — 새 스타일에 옛 값을 되돌리지 않는다", () => {
    const map = makeMap();
    applyStrikeDarkRelief(map, true);
    invalidateDarkReliefState(map);
    map.setPaintProperty("water", "fill-color", "rgb(9, 9, 9)");
    restoreStrikeDarkRelief(map);
    expect(map._paint.get("water:fill-color")).toBe("rgb(9, 9, 9)");
  });
});
