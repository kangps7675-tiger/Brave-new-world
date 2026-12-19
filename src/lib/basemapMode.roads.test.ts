import { describe, expect, it } from "vitest";
import {
  BASEMAP_ROAD_SOURCE_LAYERS,
  applyBasemapRoadVisibility,
  type BasemapMapLike,
} from "@/lib/basemapMode";

type LayerDef = { id: string; type?: string; "source-layer"?: string; source?: string };

function makeMap(layers: LayerDef[], opts?: { withoutLayer?: string }) {
  const layouts = new Map<string, Record<string, unknown>>();
  const map: BasemapMapLike = {
    getStyle: () => ({
      layers: layers.filter((l) => l.id !== opts?.withoutLayer),
    }),
    getLayer: (id) => layers.find((l) => l.id === id),
    setLayoutProperty: (id, name, value) => {
      const cur = layouts.get(id) ?? {};
      cur[name] = value;
      layouts.set(id, cur);
    },
    setFog: () => {},
    setTerrain: () => {},
    getSource: () => null,
  };
  return { map, layouts };
}

/**
 * OpenFreeMap Dark(인텔)·Liberty(지형)의 실제 도로 layer id와 앱이 직접 올리는 night-* 레이어를 섞은 스타일.
 * 베이스지도 레이어는 source "openmaptiles", 앱 레이어는 "basemap-city-footprint"를 쓴다.
 */
const STYLE_LAYERS: LayerDef[] = [
  { id: "background", type: "background" },
  { id: "water", type: "fill", "source-layer": "water", source: "openmaptiles" },
  { id: "highway_motorway_inner", type: "line", "source-layer": "transportation", source: "openmaptiles" },
  { id: "highway_major_inner", type: "line", "source-layer": "transportation", source: "openmaptiles" },
  { id: "highway_minor", type: "line", "source-layer": "transportation", source: "openmaptiles" },
  { id: "road_motorway", type: "line", "source-layer": "transportation", source: "openmaptiles" },
  { id: "bridge_motorway", type: "line", "source-layer": "transportation", source: "openmaptiles" },
  { id: "tunnel_minor", type: "line", "source-layer": "transportation", source: "openmaptiles" },
  { id: "road_area_pattern", type: "fill", "source-layer": "transportation", source: "openmaptiles" },
  { id: "highway_name_motorway", type: "symbol", "source-layer": "transportation_name", source: "openmaptiles" },
  { id: "highway-name-minor", type: "symbol", "source-layer": "transportation_name", source: "openmaptiles" },
  { id: "road_shield_us", type: "symbol", "source-layer": "transportation_name", source: "openmaptiles" },
  { id: "boundary_country_z5-", type: "line", "source-layer": "boundary", source: "openmaptiles" },
  { id: "place_city", type: "symbol", "source-layer": "place", source: "openmaptiles" },
  // 앱이 직접 올리는 레이어 — 같은 transportation source-layer를 쓰지만 숨기면 안 된다
  { id: "night-road-glow-major", type: "line", "source-layer": "transportation", source: "basemap-city-footprint" },
  { id: "night-lamps-a", type: "symbol", "source-layer": "transportation", source: "basemap-city-footprint" },
  { id: "night-roads-major", type: "line", "source-layer": "roads", source: "night-lights-roads" },
  { id: "basemap-city-footprint-fill", type: "fill", "source-layer": "landuse", source: "basemap-city-footprint" },
];

describe("applyBasemapRoadVisibility — 바탕지도 도로망 기본 숨김", () => {
  it("도로망 source-layer는 transportation·transportation_name 두 곳이다", () => {
    expect([...BASEMAP_ROAD_SOURCE_LAYERS]).toEqual(["transportation", "transportation_name"]);
  });

  it("OpenFreeMap 도로 선·이름·방패 레이어를 모두 visibility none으로 숨긴다", () => {
    const { map, layouts } = makeMap(STYLE_LAYERS);
    const changed = applyBasemapRoadVisibility(map);
    const roadIds = STYLE_LAYERS.filter(
      (l) => l.source === "openmaptiles" && BASEMAP_ROAD_SOURCE_LAYERS.includes(l["source-layer"] as never),
    ).map((l) => l.id);
    expect(roadIds.length).toBeGreaterThanOrEqual(10);
    for (const id of roadIds) {
      expect(layouts.get(id)?.["visibility"], id).toBe("none");
    }
    expect(changed).toBe(roadIds.length);
  });

  it("도로가 아닌 레이어(수역·국경·도시 라벨)와 앱의 night-* 레이어는 건드리지 않는다", () => {
    const { map, layouts } = makeMap(STYLE_LAYERS);
    applyBasemapRoadVisibility(map);
    for (const id of [
      "background",
      "water",
      "boundary_country_z5-",
      "place_city",
      "night-road-glow-major",
      "night-lamps-a",
      "night-roads-major",
      "basemap-city-footprint-fill",
    ]) {
      expect(layouts.get(id), id).toBeUndefined();
    }
  });

  it("기본값은 숨김이고, visible: true를 주면 다시 보인다", () => {
    const { map, layouts } = makeMap(STYLE_LAYERS);
    applyBasemapRoadVisibility(map);
    expect(layouts.get("highway_major_inner")?.["visibility"]).toBe("none");

    applyBasemapRoadVisibility(map, { visible: true });
    expect(layouts.get("highway_major_inner")?.["visibility"]).toBe("visible");
    expect(layouts.get("highway_name_motorway")?.["visibility"]).toBe("visible");
  });

  it("스타일 교체 직후처럼 레이어가 아직 없으면 건너뛴다", () => {
    const { map, layouts } = makeMap(STYLE_LAYERS, { withoutLayer: "highway_minor" });
    const before = applyBasemapRoadVisibility(map);
    expect(layouts.get("highway_minor")).toBeUndefined();
    expect(before).toBe(9);
  });
});
