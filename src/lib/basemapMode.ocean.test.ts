import { describe, expect, it, vi } from "vitest";
import {
  TERRAIN_OCEAN_FILL,
  BASEMAP_INTEL_LAND,
  BASEMAP_TERRAIN_BASE,
  INTEL_OCEAN_FILL,
  INTEL_WATERWAY_COLOR,
  BASEMAP_HILLSHADE_LAYER_ID,
  TERRAIN_MIN_ZOOM,
  applyBasemapHillshade,
  applyBasemapOceanColors,
  applyBasemapSky,
  applyBasemapSpaceBackground,
  applyBasemapTerrain,
  shouldEnableBasemapTerrain,
  fogForBasemapMode,
  skyForBasemapMode,
  skyForSun,
  type BasemapMapLike,
} from "@/lib/basemapMode";

function makeMap(layers: { id: string; type?: string; "source-layer"?: string }[]) {
  const paints = new Map<string, Record<string, unknown>>();
  const added: { id: string; type?: string; beforeId?: string; paint?: Record<string, unknown> }[] =
    [];
  const map: BasemapMapLike = {
    getStyle: () => ({ layers }),
    getLayer: (id) => layers.find((l) => l.id === id) ?? undefined,
    setLayoutProperty: vi.fn(),
    setPaintProperty: (id, name, value) => {
      const cur = paints.get(id) ?? {};
      cur[name] = value;
      paints.set(id, cur);
    },
    setFog: vi.fn(),
    setSky: vi.fn(),
    setTerrain: vi.fn(),
    getSource: vi.fn(),
    addLayer: (layer, beforeId) => {
      added.push({
        id: String(layer.id),
        type: layer.type as string,
        beforeId,
        paint: layer.paint as Record<string, unknown>,
      });
    },
    removeLayer: vi.fn(),
  };
  return { map, paints, added };
}

describe("applyBasemapOceanColors", () => {
  it("paints Liberty water fill in terrain mode", () => {
    const { map, paints } = makeMap([
      { id: "background", type: "background" },
      { id: "natural_earth", type: "raster" },
      { id: "water", type: "fill", "source-layer": "water" },
      { id: "waterway_river", type: "line", "source-layer": "waterway" },
    ]);
    applyBasemapOceanColors(map, "terrain");
    expect(paints.get("water")?.["fill-color"]).toBe(TERRAIN_OCEAN_FILL);
    expect(paints.get("waterway_river")?.["line-color"]).toBe(TERRAIN_OCEAN_FILL);
    // 흰 Natural Earth 래스터는 여기서 건드리지 않는다 — 지형 모드에서는 applyBasemapSatelliteImagery가 숨긴다
    expect(paints.get("natural_earth")).toBeUndefined();
  });

  it("paints the intel ocean deep navy instead of near-black", () => {
    const { map, paints } = makeMap([
      { id: "background", type: "background" },
      { id: "water", type: "fill", "source-layer": "water" },
      { id: "waterway", type: "line", "source-layer": "waterway" },
    ]);
    applyBasemapOceanColors(map, "intel");
    expect(paints.get("water")?.["fill-color"]).toBe(INTEL_OCEAN_FILL);
    expect(paints.get("waterway")?.["line-color"]).toBe(INTEL_WATERWAY_COLOR);
    // 바다가 육지 바탕보다 어두워야 해안선이 산다
    const water = INTEL_OCEAN_FILL.match(/\d+/g)!.map(Number);
    const land = BASEMAP_INTEL_LAND.slice(1).match(/../g)!.map((h) => parseInt(h, 16));
    expect(water[0] + water[1] + water[2]).toBeLessThan(land[0] + land[1] + land[2]);
  });
});

describe("fog, sky and space background", () => {
  it("keeps the legacy fog payloads for older builds", () => {
    const terrain = fogForBasemapMode("terrain");
    const intel = fogForBasemapMode("intel");
    // 2026-12-31 ISS 톤 — 뿌연 회남색(198,218,238) 대신 일렉트릭 블루 대기 + 칠흑 우주
    expect(terrain.color).toMatch(/92,\s*158,\s*255/);
    expect(terrain["space-color"]).toMatch(/2,\s*4,\s*9/);
    expect(intel.color).toMatch(/8,\s*13,\s*20/);
    expect(terrain["space-color"]).toBeDefined();
  });

  it("terrain sky is ISS-like: near-black space and a thin electric-blue limb instead of a milky haze", () => {
    const terrain = skyForBasemapMode("terrain");
    const sky = terrain["sky-color"]!.match(/\d+/g)!.map(Number);
    const horizon = terrain["horizon-color"]!.match(/\d+/g)!.map(Number);
    // 우주는 칠흑, 지평선 띠는 파랑이 지배하는 일렉트릭 블루
    expect(sky[0] + sky[1] + sky[2]).toBeLessThan(30);
    expect(horizon[2]).toBeGreaterThan(200);
    expect(horizon[2]).toBeGreaterThan(horizon[0] * 2);
    // 띠가 하늘 깊숙이 퍼지지 않도록 블렌드를 낮게, 지면은 안개에 덜 씻기게
    expect(Number(terrain["sky-horizon-blend"])).toBeLessThan(0.35);
    expect(Number(terrain["horizon-fog-blend"])).toBeLessThan(0.12);
    expect(Number(terrain["fog-ground-blend"])).toBeLessThan(0.25);
    expect(Number(terrain["atmosphere-blend"])).toBeGreaterThan(0.25);
    expect(Number(terrain["atmosphere-blend"])).toBeLessThanOrEqual(0.6);
  });

  it("기울임(pitch) 지평선 — 지면 안개 블렌드를 살짝 올려 대기 산란이 자연스럽게 이어지고 우주는 칠흑이다", () => {
    const terrain = skyForBasemapMode("terrain");
    // fog-ground-blend 0.12는 기울인 고줌에서 지면·하늘 경계가 칼같이 끊겼다 — 0.18로 살짝만 올린다
    expect(Number(terrain["fog-ground-blend"])).toBeGreaterThanOrEqual(0.16);
    expect(Number(terrain["fog-ground-blend"])).toBeLessThanOrEqual(0.22);
    expect(Number(terrain["horizon-fog-blend"])).toBeGreaterThanOrEqual(0.08);
    expect(Number(terrain["horizon-fog-blend"])).toBeLessThanOrEqual(0.12);
    expect(Number(terrain["sky-horizon-blend"])).toBeLessThanOrEqual(0.25);
    const sky = terrain["sky-color"]!.match(/\d+/g)!.map(Number);
    expect(sky[0] + sky[1] + sky[2]).toBeLessThan(30);
  });

  it("gives the intel globe a rim glow with dark space", () => {
    const intel = skyForBasemapMode("intel");
    const skyColor = intel["sky-color"]!.match(/\d+/g)!.map(Number);
    const horizon = intel["horizon-color"]!.match(/\d+/g)!.map(Number);
    // 우주는 거의 검정, 지평선은 그보다 밝은 청색
    expect(skyColor[0] + skyColor[1] + skyColor[2]).toBeLessThan(40);
    expect(horizon[2]).toBeGreaterThan(horizon[0]);
    expect(horizon[0] + horizon[1] + horizon[2]).toBeGreaterThan(80);
    expect(Number(intel["atmosphere-blend"])).toBeGreaterThan(0.5);
  });

  it("applies sky through setSky", () => {
    const { map } = makeMap([]);
    expect(applyBasemapSky(map, "intel")).toBe(true);
    expect(map.setSky).toHaveBeenCalledWith(skyForBasemapMode("intel"));
  });

  it("reports false when the build has no setSky", () => {
    const { map } = makeMap([]);
    const legacy = { ...map, setSky: undefined } as BasemapMapLike;
    expect(applyBasemapSky(legacy, "intel")).toBe(false);
  });

  it("terrain mode paints the Liberty background with the dark sea base instead of cream white", () => {
    const { map, paints } = makeMap([
      { id: "background", type: "background" },
      { id: "water", type: "fill", "source-layer": "water" },
    ]);
    applyBasemapSpaceBackground(map, "terrain");
    expect(paints.get("background")?.["background-color"]).toBe(BASEMAP_TERRAIN_BASE);
    expect(paints.get("water")).toBeUndefined();
    // Liberty 기본 크림(#f8f4f0)보다 확실히 어둡다 — 타일 로딩 틈이 하얗게 번쩍이지 않는다
    const base = BASEMAP_TERRAIN_BASE.slice(1).match(/../g)!.map((h) => parseInt(h, 16));
    expect(base[0] + base[1] + base[2]).toBeLessThan(120);
  });

  it("lifts the intel land base off the void so it reads as land", () => {
    const { map, paints } = makeMap([{ id: "background", type: "background" }]);
    applyBasemapSpaceBackground(map, "intel");
    expect(paints.get("background")?.["background-color"]).toBe(BASEMAP_INTEL_LAND);
  });
});

describe("applyBasemapHillshade", () => {
  const layers = [
    { id: "background", type: "background" },
    { id: "water", type: "fill", "source-layer": "water" },
    { id: "place_country_major", type: "symbol" },
  ];

  it("adds a dark monochrome hillshade just under the water fill (지형 위성 바탕)", () => {
    const { map, added } = makeMap(layers);
    map.getSource = () => ({});
    applyBasemapHillshade(map, "terrain");
    expect(added).toHaveLength(1);
    const layer = added[0]!;
    expect(layer.id).toBe(BASEMAP_HILLSHADE_LAYER_ID);
    expect(layer.type).toBe("hillshade");
    expect(layer.beforeId).toBe("water");
    expect(String(layer.paint?.["hillshade-shadow-color"])).toMatch(/0,\s*0,\s*0/);
    // 2026-12-31 후속 — 푸른 금속빛 대신 사광에 가까운 중성~옅은 금빛 하이라이트
    expect(String(layer.paint?.["hillshade-highlight-color"])).toMatch(/180,\s*188,\s*198/);
  });

  it("인텔(다크) 다크 벡터는 산맥 음영을 쓰지 않는다", () => {
    const { map, added } = makeMap(layers);
    map.getSource = () => ({});
    applyBasemapHillshade(map, "intel");
    expect(added).toHaveLength(0);
  });

  it("waits for the DEM source", () => {
    const { map, added } = makeMap(layers);
    map.getSource = () => undefined;
    applyBasemapHillshade(map, "terrain");
    expect(added).toHaveLength(0);
  });

  it("같은 과장·빛 방향이면 다시 칠하지 않고 Ultra-Lite가 바뀔 때만 과장을 바꾼다", () => {
    const withLayer = [...layers, { id: BASEMAP_HILLSHADE_LAYER_ID, type: "hillshade" }];
    const { map } = makeMap(withLayer);
    map.getSource = () => ({});
    const paintCalls: { id: string; name: string }[] = [];
    map.setPaintProperty = (id, name) => {
      paintCalls.push({ id, name });
    };
    applyBasemapHillshade(map, "terrain", { ultraLite: true });
    applyBasemapHillshade(map, "terrain", { ultraLite: true });
    expect(paintCalls.filter((c) => c.name === "hillshade-exaggeration")).toHaveLength(1);

    applyBasemapHillshade(map, "terrain", { ultraLite: false });
    expect(paintCalls.filter((c) => c.name === "hillshade-exaggeration")).toHaveLength(2);
  });
});

describe("shouldEnableBasemapTerrain", () => {
  it("stays off at globe zoom even in intel", () => {
    expect(shouldEnableBasemapTerrain({ mode: "intel", zoom: 3.2 })).toBe(false);
    expect(shouldEnableBasemapTerrain({ mode: "intel", zoom: TERRAIN_MIN_ZOOM })).toBe(true);
  });

  it("regional zoom을 6.5까지 올려 저줌(지구본 전체~대륙)에서는 DEM 메쉬를 굽지 않는다", () => {
    expect(TERRAIN_MIN_ZOOM).toBe(6.5);
    expect(shouldEnableBasemapTerrain({ mode: "intel", zoom: 4.99 })).toBe(false);
    expect(shouldEnableBasemapTerrain({ mode: "intel", zoom: 5 })).toBe(false);
    expect(shouldEnableBasemapTerrain({ mode: "intel", zoom: 6.49 })).toBe(false);
    expect(shouldEnableBasemapTerrain({ mode: "intel", zoom: 6.5 })).toBe(true);
    expect(shouldEnableBasemapTerrain({ mode: "terrain", zoom: 5.4 })).toBe(false);
    expect(shouldEnableBasemapTerrain({ mode: "terrain", zoom: 6.5 })).toBe(true);
  });

  it("ultraLite는 지형 모드여도 줌 6.5를 넘겨도 DEM을 켜지 않는다", () => {
    expect(shouldEnableBasemapTerrain({ mode: "intel", zoom: 5, ultraLite: true })).toBe(false);
    expect(shouldEnableBasemapTerrain({ mode: "intel", zoom: 8, ultraLite: true })).toBe(false);
    expect(shouldEnableBasemapTerrain({ mode: "terrain", zoom: 8, ultraLite: true })).toBe(false);
  });

  it("stays off when zoom is unknown (boot)", () => {
    expect(shouldEnableBasemapTerrain({ mode: "terrain" })).toBe(false);
  });
});

describe("applyBasemapTerrain", () => {
  it("clears DEM below globe-safe zoom", () => {
    const { map } = makeMap([]);
    map.getSource = () => ({});
    map.getZoom = () => 3.2;
    applyBasemapTerrain(map, "intel", { zoom: 3.2 });
    expect(map.setTerrain).toHaveBeenCalledWith(null);
  });

  it("enables DEM once zoomed in past 6.5", () => {
    const { map } = makeMap([]);
    map.getSource = () => ({});
    applyBasemapTerrain(map, "intel", { zoom: 7.2 });
    expect(map.setTerrain).toHaveBeenCalledWith(
      expect.objectContaining({ source: "terrain-dem", exaggeration: 1.35 }),
    );
  });

  it("저줌(6.5 미만)에서는 지형 모드여도 DEM을 켜지 않는다", () => {
    const { map } = makeMap([]);
    map.getSource = () => ({});
    applyBasemapTerrain(map, "intel", { zoom: 5.4 });
    expect(map.setTerrain).toHaveBeenCalledWith(null);
    const terrain = makeMap([]);
    terrain.map.getSource = () => ({});
    applyBasemapTerrain(terrain.map, "terrain", { zoom: 6.4 });
    expect(terrain.map.setTerrain).toHaveBeenCalledWith(null);
  });

  it("ultraLite는 지형 모드라도 줌 7.2에서 DEM을 켜지 않는다", () => {
    const { map } = makeMap([]);
    map.getSource = () => ({});
    applyBasemapTerrain(map, "terrain", { zoom: 7.2, ultraLite: true });
    expect(map.setTerrain).toHaveBeenCalledWith(null);
  });

  it("ultraLite intel은 줌 5.4에서도 DEM을 켜지 않는다", () => {
    const { map } = makeMap([]);
    map.getSource = () => ({});
    applyBasemapTerrain(map, "intel", { zoom: 5.4, ultraLite: true });
    expect(map.setTerrain).toHaveBeenCalledWith(null);
  });

  it("같은 지형 설정을 다시 적용하면 setTerrain을 또 부르지 않는다", () => {
    const { map } = makeMap([]);
    map.getSource = () => ({});
    applyBasemapTerrain(map, "intel", { zoom: 7.2 });
    applyBasemapTerrain(map, "intel", { zoom: 7.2 });
    expect(map.setTerrain).toHaveBeenCalledTimes(1);
  });

  it("이미 꺼져 있으면 끄기를 다시 부르지 않는다", () => {
    const { map } = makeMap([]);
    map.getSource = () => ({});
    applyBasemapTerrain(map, "intel", { zoom: 3.2 });
    applyBasemapTerrain(map, "intel", { zoom: 3.2 });
    expect(map.setTerrain).toHaveBeenCalledTimes(1);
  });

  it("getTerrain이 현재 설정을 알려주면 같은 값은 건너뛰고 다른 값만 부른다", () => {
    const { map } = makeMap([]);
    map.getSource = () => ({});
    map.getTerrain = () => ({ source: "terrain-dem", exaggeration: 1.35 });
    applyBasemapTerrain(map, "intel", { zoom: 7.2 });
    expect(map.setTerrain).not.toHaveBeenCalled();
    applyBasemapTerrain(map, "intel", { zoom: 7.2, ultraLite: true });
    expect(map.setTerrain).toHaveBeenCalledWith(null);
  });

  it("적응형 globe면 같은 줌에서 terrain을 켠다", () => {
    const { map } = makeMap([]);
    map.getSource = () => ({});
    map.getProjection = () => ({ type: "globe" });
    applyBasemapTerrain(map, "intel", { zoom: 7.2 });
    expect(map.setTerrain).toHaveBeenCalledWith(
      expect.objectContaining({ source: "terrain-dem", exaggeration: 1.35 }),
    );
  });

  it("투영이 vertical-perspective 폴백이면 3D terrain을 켜지 않는다(일반 모드 확대·회전 깨짐 방지)", () => {
    const { map } = makeMap([]);
    map.getSource = () => ({});
    map.getProjection = () => ({ type: "vertical-perspective" });
    applyBasemapTerrain(map, "intel", { zoom: 7.2 });
    expect(map.setTerrain).not.toHaveBeenCalledWith(
      expect.objectContaining({ source: "terrain-dem" }),
    );

    // 이미 켜져 있었으면 끈다 — vertical-perspective에서는 지형 메쉬가 타일을 찢는다
    const on = makeMap([]);
    on.map.getSource = () => ({});
    on.map.getProjection = () => ({ type: "vertical-perspective" });
    on.map.getTerrain = () => ({ source: "terrain-dem", exaggeration: 1.35 });
    applyBasemapTerrain(on.map, "intel", { zoom: 7.2 });
    expect(on.map.setTerrain).toHaveBeenCalledWith(null);
  });
});

describe("해를 따르는 대기 (skyForSun)", () => {
  const rgb = (css: string | undefined) => (css?.match(/\d+/g) ?? []).map(Number);

  it("낮 쪽을 보면 후광이 더 밝고 푸르다", () => {
    const night = skyForSun("intel", -0.5);
    const day = skyForSun("intel", 0.8);
    const [nr, , nb] = rgb(night["horizon-color"]);
    const [dr, dg, db] = rgb(day["horizon-color"]);
    expect(db!).toBeGreaterThan(nb!);
    expect(dr! + dg! + db!).toBeGreaterThan(nr! + 62 + nb!);
    expect(day["atmosphere-blend"]).toBeGreaterThan(night["atmosphere-blend"] ?? 0);
  });

  it("깊은 밤은 예전 어두운 후광 그대로다", () => {
    expect(skyForSun("intel", -0.6)).toEqual(skyForBasemapMode("intel"));
  });

  it("우주색(sky-color)은 낮에도 건드리지 않는다", () => {
    expect(skyForSun("intel", 0.9)["sky-color"]).toBe(skyForBasemapMode("intel")["sky-color"]);
  });

  it("낮밤 경계 가까이에서는 낮보다 붉다", () => {
    const dusk = rgb(skyForSun("intel", -0.04)["horizon-color"]);
    const noon = rgb(skyForSun("intel", 0.9)["horizon-color"]);
    expect(dusk[0]! - dusk[2]!).toBeGreaterThan(noon[0]! - noon[2]!);
  });

  it("지형 모드와 잘못된 값은 기본 대기를 돌려준다", () => {
    expect(skyForSun("terrain", 0.8)).toEqual(skyForBasemapMode("terrain"));
    expect(skyForSun("intel", Number.NaN)).toEqual(skyForBasemapMode("intel"));
  });

  it("applyBasemapSky는 태양 고도를 주면 그 대기를, 안 주면 기본 대기를 쓴다", () => {
    const map = { setSky: vi.fn(() => true) } as unknown as BasemapMapLike;
    expect(applyBasemapSky(map, "intel", 0.8)).toBe(true);
    expect(map.setSky).toHaveBeenLastCalledWith(skyForSun("intel", 0.8));
    applyBasemapSky(map, "intel");
    expect(map.setSky).toHaveBeenLastCalledWith(skyForBasemapMode("intel"));
  });

  it("낮 대기의 값은 모두 0~255 범위의 rgb 문자열이다", () => {
    for (const sin of [-0.6, -0.15, -0.05, 0, 0.05, 0.3, 0.9]) {
      const sky = skyForSun("intel", sin);
      for (const key of ["horizon-color", "fog-color"] as const) {
        const parts = rgb(sky[key]);
        expect(parts).toHaveLength(3);
        for (const c of parts) {
          expect(c).toBeGreaterThanOrEqual(0);
          expect(c).toBeLessThanOrEqual(255);
        }
      }
    }
  });
});
