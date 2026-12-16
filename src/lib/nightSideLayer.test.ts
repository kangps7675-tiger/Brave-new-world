import { describe, expect, it } from "vitest";
import {
  NIGHT_LIGHTS_LAYER_ID,
  NIGHT_LIGHTS_SOURCE_ID,
  NIGHT_SHADE_ALPHA,
  NIGHT_SHADE_LAYER_ID,
  NIGHT_SHADE_SOURCE_ID,
  applyNightCityLights,
  applyNightSide,
  BLOC_COUNTRY_LAYER_IDS,
  nightAnchorId,
  nightLightsAnchorId,
  nightLightsRasterUrl,
  nightLightsTileUrl,
  nightShadeColor,
  nightShadeTileUrl,
  nightSideAppliedKey,
  nightSunKey,
  paintNightShadePixels,
  parseNightTileUrl,
  removeNightSide,
  sunFromNightKey,
  NIGHT_LIGHTS_PROTOCOL,
  NIGHT_SHADE_PROTOCOL,
  type NightLayerMap,
} from "@/lib/nightSideLayer";
import { subsolarPoint } from "@/lib/solarTerminator";

const sun = subsolarPoint(Date.parse("2026-12-15T15:40:00Z"));

type FakeLayer = { id: string; type?: string };

function makeFakeMap(layers: FakeLayer[] = [{ id: "background" }]) {
  const added: { id: string; source: Record<string, unknown> }[] = [];
  const addedLayers: { layer: Record<string, unknown>; beforeId?: string }[] = [];
  const removedLayers: string[] = [];
  const removedSources: string[] = [];
  const moved: { id: string; beforeId?: string }[] = [];
  const sources = new Map<string, Record<string, unknown>>();
  const setTilesCalls: { id: string; tiles: string[] }[] = [];
  const layerIds = new Set(layers.map((layer) => layer.id));

  const map: NightLayerMap & {
    added: typeof added;
    addedLayers: typeof addedLayers;
    removedLayers: string[];
    removedSources: string[];
    moved: typeof moved;
    setTilesCalls: typeof setTilesCalls;
  } = {
    getStyle: () => ({ layers }),
    getSource: (id: string) => sources.get(id) ?? null,
    getLayer: (id: string) => (layerIds.has(id) ? { id } : null),
    addSource: (id, source) => {
      sources.set(id, {
        ...source,
        setTiles: (tiles: string[]) => setTilesCalls.push({ id, tiles }),
      });
      added.push({ id, source });
    },
    removeSource: (id) => {
      sources.delete(id);
      removedSources.push(id);
    },
    addLayer: (layer, beforeId) => {
      addedLayers.push({ layer, beforeId });
      layerIds.add(String(layer.id));
    },
    removeLayer: (id) => {
      layerIds.delete(id);
      removedLayers.push(id);
    },
    moveLayer: (id, beforeId) => {
      moved.push({ id, beforeId });
    },
    added,
    addedLayers,
    removedLayers,
    removedSources,
    moved,
    setTilesCalls,
  };
  return map;
}

describe("nightShadeColor — 밤 음영 한 픽셀", () => {
  it("깊은 밤은 짙은 남색이고 알파가 0.94다", () => {
    const color = nightShadeColor(1);
    expect(color.a).toBe(Math.round(NIGHT_SHADE_ALPHA * 255));
    expect(NIGHT_SHADE_ALPHA).toBeGreaterThan(0.9);
    expect(color.r).toBeLessThan(20);
    expect(color.b).toBeLessThan(30);
  });

  it("낮에는 완전히 투명하다", () => {
    expect(nightShadeColor(0).a).toBe(0);
  });

  it("경계 바로 안쪽은 한밤보다 따뜻한 쪽으로 기운다", () => {
    const edge = nightShadeColor(0.1);
    const deep = nightShadeColor(1);
    expect(edge.r).toBeGreaterThan(deep.r + 40);
    // 따뜻한 기운은 얇게만 — 알파가 올라가면 진흙 띠가 된다
    expect(edge.a / 255).toBeLessThan(0.2);
  });

  it("경계에서 한밤으로 가는 중간은 푸른 기운이다", () => {
    const middle = nightShadeColor(0.5);
    expect(middle.b).toBeGreaterThan(middle.r);
  });

  it("밤 정도가 커질수록 어두워진다", () => {
    let previous = 0;
    for (let w = 0; w <= 1; w += 0.05) {
      const alpha = nightShadeColor(w).a;
      expect(alpha).toBeGreaterThanOrEqual(previous - 1);
      previous = alpha;
    }
  });
});

describe("paintNightShadePixels — RGBA 버퍼", () => {
  it("픽셀 수만큼 RGBA를 채운다", () => {
    const weights = new Float32Array([0, 0.5, 1]);
    const pixels = paintNightShadePixels(weights);
    expect(pixels).toHaveLength(12);
    expect(pixels[3]).toBe(0);
    expect(pixels[11]).toBe(Math.round(NIGHT_SHADE_ALPHA * 255));
  });

  it("넘겨준 버퍼에 그대로 쓴다", () => {
    const out = new Uint8ClampedArray(8);
    const weights = new Float32Array([1, 1]);
    expect(paintNightShadePixels(weights, out)).toBe(out);
    expect(out[3]).toBe(Math.round(NIGHT_SHADE_ALPHA * 255));
  });
});

describe("applyNightCityLights — 검은 배경 지우고 네온으로", () => {
  function tile(width: number, height: number, fill: number) {
    const data = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < width * height; i += 1) {
      data[i * 4] = fill;
      data[i * 4 + 1] = fill;
      data[i * 4 + 2] = fill + 4;
      data[i * 4 + 3] = 255;
    }
    return data;
  }

  it("불빛 없는 고른 면은 통째로 투명해진다 — 그린란드 빙상 방지", () => {
    const data = tile(32, 32, 81);
    const weights = new Float32Array(32 * 32).fill(1);
    applyNightCityLights(data, 32, 32, weights);
    let visible = 0;
    for (let i = 0; i < 32 * 32; i += 1) if (data[i * 4 + 3] > 0) visible += 1;
    expect(visible).toBe(0);
  });

  it("도시 불빛은 호박금색으로 남는다", () => {
    const data = tile(32, 32, 30);
    const weights = new Float32Array(32 * 32).fill(1);
    // 한가운데 밝은 점
    const center = (16 * 32 + 16) * 4;
    data[center] = 250;
    data[center + 1] = 245;
    data[center + 2] = 232;
    applyNightCityLights(data, 32, 32, weights);
    expect(data[center + 3]).toBeGreaterThan(200);
    expect(data[center]).toBeGreaterThan(200);
    expect(data[center + 2]).toBeLessThan(data[center] + 40);
  });

  it("낮 쪽은 불빛을 지운다", () => {
    const data = tile(16, 16, 30);
    const weights = new Float32Array(16 * 16).fill(0);
    const center = (8 * 16 + 8) * 4;
    data[center] = 255;
    applyNightCityLights(data, 16, 16, weights);
    expect(data[center + 3]).toBe(0);
  });
});

describe("타일 주소", () => {
  it("태양 위치를 0.5° 단위로 접는다", () => {
    const key = nightSunKey({ lat: 23.44, lon: -56.2 });
    expect(key).toBe("47_-112");
    expect(sunFromNightKey(key)).toEqual({ lat: 23.5, lon: -56 });
  });

  it("음영·야경 프로토콜 주소를 각각 만든다", () => {
    expect(nightShadeTileUrl(sun)).toContain(`${NIGHT_SHADE_PROTOCOL}://sun/`);
    expect(nightLightsTileUrl(sun)).toContain(`${NIGHT_LIGHTS_PROTOCOL}://sun/`);
  });

  it("주소를 거꾸로 풀면 태양 위치와 타일 좌표가 나온다", () => {
    const url = nightShadeTileUrl(sun).replace("{z}", "3").replace("{x}", "4").replace("{y}", "2");
    const parsed = parseNightTileUrl(url, NIGHT_SHADE_PROTOCOL);
    expect(parsed?.z).toBe(3);
    expect(parsed?.x).toBe(4);
    expect(parsed?.y).toBe(2);
    expect(parsed?.sun.lat).toBeCloseTo(Math.round(sun.lat * 2) / 2, 5);
  });

  it("다른 프로토콜 주소는 풀지 않는다", () => {
    expect(parseNightTileUrl("nightshade://sun/1_2/0/0/0", NIGHT_LIGHTS_PROTOCOL)).toBeNull();
    expect(parseNightTileUrl("", NIGHT_SHADE_PROTOCOL)).toBeNull();
  });

  it("GIBS 주소는 {z}/{y}/{x} 순서다", () => {
    const url = nightLightsRasterUrl(4, 6, 8);
    expect(url).toContain("/4/8/6.png");
    expect(url.startsWith("https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/")).toBe(
      true,
    );
  });
});

describe("nightAnchorId — 끼워 넣을 자리", () => {
  it("첫 국경선 레이어 앞 — 지명·국경선은 위에 남는다", () => {
    const map = makeFakeMap([
      { id: "background", type: "background" },
      { id: "water", type: "fill" },
      { id: "highway_motorway_inner", type: "line" },
      { id: "boundary_state", type: "line" },
      { id: "boundary_country_z5-", type: "line" },
      { id: "place_city", type: "symbol" },
    ]);
    expect(nightAnchorId(map)).toBe("boundary_state");
  });

  it("국경선이 없으면 지명(symbol) 앞으로 물러난다", () => {
    const map = makeFakeMap([
      { id: "background", type: "background" },
      { id: "water", type: "fill" },
      { id: "place_city", type: "symbol" },
    ]);
    expect(nightAnchorId(map)).toBe("place_city");
  });

  it("스타일이 비어 있으면 자리를 정하지 않는다", () => {
    expect(nightAnchorId(makeFakeMap([]))).toBeUndefined();
  });
});

const BLOC_STACK: FakeLayer[] = [
  { id: "background", type: "background" },
  { id: "water", type: "fill" },
  { id: "boundary_state", type: "line" },
  { id: "place_city", type: "symbol" },
  { id: "map-polygons-fill", type: "fill" },
  { id: "axis-satellite-countries-fill", type: "fill" },
  { id: "axis-satellite-countries-outline", type: "line" },
  { id: "axis-hub-countries-fill", type: "fill" },
  { id: "axis-hub-countries-outline", type: "line" },
  { id: "allied-bloc-countries-fill", type: "fill" },
  { id: "allied-bloc-countries-outline", type: "line" },
  { id: "geoecon-bloc-countries-fill", type: "fill" },
  { id: "geoecon-bloc-countries-outline", type: "line" },
  { id: "map-paths-solid", type: "line" },
  { id: "map-crink-points-glow", type: "circle" },
  { id: "flash-neon", type: "circle" },
  { id: "ukraine-macro-fill", type: "fill" },
  { id: "map-labels-text", type: "symbol" },
];

describe("nightLightsAnchorId — 야경 불빛은 진영 면 위·마커 아래", () => {
  it("마지막 진영 면 바로 다음 레이어 앞 — 경로·마커·전선·라벨은 위에 남는다", () => {
    const map = makeFakeMap(BLOC_STACK);
    expect(nightLightsAnchorId(map)).toBe("map-paths-solid");
    expect(nightAnchorId(map)).toBe("boundary_state");
  });

  it("진영 면 묶음이 일부만 켜져도 그 묶음 바로 위에 놓는다", () => {
    const map = makeFakeMap([
      { id: "boundary_state", type: "line" },
      { id: "geoecon-bloc-countries-fill", type: "fill" },
      { id: "geoecon-bloc-countries-outline", type: "line" },
      { id: "map-paths-solid", type: "line" },
    ]);
    expect(nightLightsAnchorId(map)).toBe("map-paths-solid");
  });

  it("진영 면이 없으면 음영과 같은 국경선 앞으로 물러난다", () => {
    const map = makeFakeMap([
      { id: "background", type: "background" },
      { id: "boundary_state", type: "line" },
      { id: "place_city", type: "symbol" },
    ]);
    expect(nightLightsAnchorId(map)).toBe(nightAnchorId(map));
    expect(nightLightsAnchorId(map)).toBe("boundary_state");
  });

  it("진영 면이 스타일의 마지막 레이어면 앞에 둘 레이어가 없다", () => {
    const map = makeFakeMap([
      { id: "boundary_state", type: "line" },
      { id: "axis-hub-countries-fill", type: "fill" },
    ]);
    expect(nightLightsAnchorId(map)).toBeUndefined();
  });

  it("진영 면 레이어 목록은 MapGlobeView의 네 면과 여섯 경계를 모두 덮는다", () => {
    expect(BLOC_COUNTRY_LAYER_IDS).toContain("axis-satellite-countries-fill");
    expect(BLOC_COUNTRY_LAYER_IDS).toContain("axis-hub-countries-fill");
    expect(BLOC_COUNTRY_LAYER_IDS).toContain("allied-bloc-countries-fill");
    expect(BLOC_COUNTRY_LAYER_IDS).toContain("geoecon-bloc-countries-outline");
  });
});

describe("applyNightSide — 지도에 올리고 내리기", () => {
  it("음영·야경 두 레이어를 국경선 앞에 차례로 얹는다", () => {
    const map = makeFakeMap([
      { id: "background", type: "background" },
      { id: "water", type: "fill" },
      { id: "boundary_state", type: "line" },
      { id: "place_city", type: "symbol" },
    ]);
    applyNightSide(map, { on: true, lights: true, sun });

    expect(map.added.map((entry) => entry.id)).toEqual([
      NIGHT_SHADE_SOURCE_ID,
      NIGHT_LIGHTS_SOURCE_ID,
    ]);
    expect(map.addedLayers.map((entry) => entry.layer.id)).toEqual([
      NIGHT_SHADE_LAYER_ID,
      NIGHT_LIGHTS_LAYER_ID,
    ]);
    for (const entry of map.addedLayers) expect(entry.beforeId).toBe("boundary_state");
    expect(nightSideAppliedKey(map)).toBe(nightSunKey(sun));
  });

  it("음영은 국경선 앞, 야경 불빛은 진영 면 바로 위에 얹는다", () => {
    const map = makeFakeMap(BLOC_STACK);
    applyNightSide(map, { on: true, lights: true, sun });

    const shade = map.addedLayers.find((entry) => entry.layer.id === NIGHT_SHADE_LAYER_ID);
    const lights = map.addedLayers.find((entry) => entry.layer.id === NIGHT_LIGHTS_LAYER_ID);
    expect(shade?.beforeId).toBe("boundary_state");
    expect(lights?.beforeId).toBe("map-paths-solid");
  });

  it("다시 불러도 야경 불빛을 진영 면 바로 위 자리로 되돌린다", () => {
    const map = makeFakeMap(BLOC_STACK);
    applyNightSide(map, { on: true, lights: true, sun });
    applyNightSide(map, { on: true, lights: true, sun });

    expect(map.moved).toContainEqual({ id: NIGHT_SHADE_LAYER_ID, beforeId: "boundary_state" });
    expect(map.moved).toContainEqual({ id: NIGHT_LIGHTS_LAYER_ID, beforeId: "map-paths-solid" });
  });

  it("야경 소스에 출처를 붙인다", () => {
    const map = makeFakeMap([{ id: "background" }, { id: "boundary_state", type: "line" }]);
    applyNightSide(map, { on: true, lights: true, sun });
    const lights = map.added.find((entry) => entry.id === NIGHT_LIGHTS_SOURCE_ID);
    expect(String(lights?.source.attribution)).toContain("NASA");
  });

  it("두 번 켜도 중복으로 만들지 않는다", () => {
    const map = makeFakeMap([{ id: "background" }, { id: "boundary_state", type: "line" }]);
    applyNightSide(map, { on: true, lights: true, sun });
    applyNightSide(map, { on: true, lights: true, sun });
    expect(map.added).toHaveLength(2);
    expect(map.addedLayers).toHaveLength(2);
  });

  it("끄면 레이어와 소스를 같이 지운다 — 타일 요청도 멈춘다", () => {
    const map = makeFakeMap([{ id: "background" }, { id: "boundary_state", type: "line" }]);
    applyNightSide(map, { on: true, lights: true, sun });
    applyNightSide(map, { on: false, lights: true, sun });
    expect(map.removedLayers).toContain(NIGHT_SHADE_LAYER_ID);
    expect(map.removedLayers).toContain(NIGHT_LIGHTS_LAYER_ID);
    expect(map.removedSources).toContain(NIGHT_SHADE_SOURCE_ID);
    expect(map.removedSources).toContain(NIGHT_LIGHTS_SOURCE_ID);
    expect(nightSideAppliedKey(map)).toBeUndefined();
  });

  it("초경량(야경 끔)이면 음영만 얹는다", () => {
    const map = makeFakeMap([{ id: "background" }, { id: "boundary_state", type: "line" }]);
    applyNightSide(map, { on: true, lights: false, sun });
    expect(map.added).toHaveLength(1);
    expect(map.addedLayers[0]?.layer.id).toBe(NIGHT_SHADE_LAYER_ID);
  });

  it("야경을 나중에 끄면 야경 레이어만 지운다", () => {
    const map = makeFakeMap([{ id: "background" }, { id: "boundary_state", type: "line" }]);
    applyNightSide(map, { on: true, lights: true, sun });
    applyNightSide(map, { on: true, lights: false, sun });
    expect(map.removedLayers).toEqual([NIGHT_LIGHTS_LAYER_ID]);
    expect(map.removedSources).toEqual([NIGHT_LIGHTS_SOURCE_ID]);
  });

  it("태양이 움직이면 타일 주소만 갈아 끼운다", () => {
    const map = makeFakeMap([{ id: "background" }, { id: "boundary_state", type: "line" }]);
    applyNightSide(map, { on: true, lights: true, sun });
    const later = subsolarPoint(Date.parse("2026-12-15T16:10:00Z"));
    applyNightSide(map, { on: true, lights: true, sun: later });

    expect(map.added).toHaveLength(2);
    expect(map.setTilesCalls).toHaveLength(2);
    expect(map.setTilesCalls[0]?.tiles).toEqual([nightShadeTileUrl(later)]);
    expect(map.setTilesCalls[1]?.tiles).toEqual([nightLightsTileUrl(later)]);
  });

  it("같은 태양 위치로 다시 부르면 아무 일도 하지 않는다", () => {
    const map = makeFakeMap([{ id: "background" }, { id: "boundary_state", type: "line" }]);
    applyNightSide(map, { on: true, lights: true, sun });
    applyNightSide(map, { on: true, lights: true, sun });
    expect(map.setTilesCalls).toHaveLength(0);
  });

  it("지도가 소스 조작을 거부해도 던지지 않는다 — 밤 레이어 없이 지도는 돈다", () => {
    const map: NightLayerMap = {
      getStyle: () => ({ layers: [] }),
      getSource: () => null,
      getLayer: () => null,
      addSource: () => {
        throw new Error("style not loaded");
      },
    };
    expect(() => applyNightSide(map, { on: true, lights: true, sun })).not.toThrow();
    expect(() => removeNightSide(map)).not.toThrow();
  });
});

describe("낮 쪽 햇빛", () => {
  it("경계(완전한 낮이 시작되는 고도)에서는 투명해 밤 음영과 이음매 없이 이어진다", async () => {
    const { daySunlightColor } = await import("@/lib/nightSideLayer");
    const { NIGHT_FADE_DAY_SIN } = await import("@/lib/solarTerminator");
    expect(daySunlightColor(NIGHT_FADE_DAY_SIN).a).toBe(0);
    expect(daySunlightColor(NIGHT_FADE_DAY_SIN - 0.05).a).toBe(0);
    expect(daySunlightColor(NIGHT_FADE_DAY_SIN + 0.002).a).toBeLessThan(2);
  });

  it("낮 쪽 광채는 눈에 띄게 밝고 35%를 넘지 않는다", async () => {
    const { daySunlightColor } = await import("@/lib/nightSideLayer");
    let max = 0;
    for (let sin = 0.03; sin <= 1; sin += 0.01) max = Math.max(max, daySunlightColor(sin).a);
    expect(max / 255).toBeGreaterThan(0.25);
    expect(max / 255).toBeLessThanOrEqual(0.35);
  });

  it("해가 낮은 아침·저녁 구간도 따뜻한 햇빛이 뚜렷하다", async () => {
    const { daySunlightColor } = await import("@/lib/nightSideLayer");
    const morning = daySunlightColor(0.25);
    expect(morning.a / 255).toBeGreaterThan(0.08);
    expect(morning.b).toBeLessThan(morning.r);
  });

  it("직하점 쪽이 경계 쪽보다 밝고, 경계 쪽은 따뜻한 빛이다", async () => {
    const { daySunlightColor } = await import("@/lib/nightSideLayer");
    const low = daySunlightColor(0.12);
    const high = daySunlightColor(1);
    expect(high.a).toBeGreaterThan(low.a);
    // 낮은 해는 파랑이 적어 호박빛, 높은 해는 흰빛에 가깝다
    expect(low.b).toBeLessThan(high.b);
    expect(high.r).toBeGreaterThan(240);
  });

  it("타일에서 밤 음영과 낮 햇빛은 같은 픽셀에 겹치지 않고 경계가 같은 값에서 갈린다", async () => {
    const { paintNightShadePixels } = await import("@/lib/nightSideLayer");
    const { sinElevationForTile, nightWeightsFromSines, NIGHT_FADE_DAY_SIN } = await import(
      "@/lib/solarTerminator"
    );
    const sun = { lat: 10, lon: 20 };
    const sines = sinElevationForTile(1, 1, 0, 64, 64, sun);
    const weights = nightWeightsFromSines(sines);
    const withDay = paintNightShadePixels(weights, undefined, sines);
    const nightOnly = paintNightShadePixels(weights);
    let dayPixels = 0;
    for (let i = 0; i < weights.length; i += 1) {
      const changed = withDay[i * 4 + 3] !== nightOnly[i * 4 + 3];
      if (changed) {
        dayPixels += 1;
        // 햇빛이 얹힌 픽셀은 밤 정도가 0이고 태양이 경계보다 높다
        expect(weights[i]).toBe(0);
        expect(sines[i]).toBeGreaterThan(NIGHT_FADE_DAY_SIN);
      }
      if (weights[i] > 0) expect(withDay[i * 4 + 3]).toBe(nightOnly[i * 4 + 3]);
    }
    expect(dayPixels).toBeGreaterThan(100);
  });

  it("sines를 주지 않으면 예전과 같은 밤 음영만 나온다", async () => {
    const { paintNightShadePixels } = await import("@/lib/nightSideLayer");
    const out = paintNightShadePixels([0, 0.5, 1]);
    expect(out[3]).toBe(0);
    expect(out[11]).toBeGreaterThan(200);
  });
});

describe("확대 시 야경 교체", () => {
  it("위성 야경은 줌 8.5에서 완전히 사라진다", async () => {
    const m = await import("./nightSideLayer");
    const expr = m.NIGHT_LIGHTS_RASTER_OPACITY as readonly unknown[];
    expect(expr.slice(-2)).toEqual([8.5, 0]);
  });

  it("길·건물·시가지 불빛은 낮이면 0, 한밤이면 상한까지 오른다", async () => {
    const m = await import("./nightSideLayer");
    for (const spec of m.CITY_GLOW_SPECS) {
      const peak = (w: number) => (m.cityGlowOpacity(spec, w) as unknown[])[6];
      expect(peak(0)).toBe(0);
      expect(peak(1)).toBe(spec.max);
      expect(peak(2)).toBe(spec.max);
    }
  });

  it("약한 기기는 큰 길과 중간 길만 올리고 줌 12까지만 그린다", async () => {
    const m = await import("./nightSideLayer");
    const ids = m.cityGlowSpecsFor(true).map((s) => s.id);
    expect(ids).toEqual(["night-road-glow-major", "night-road-glow-mid"]);
    expect(m.cityGlowSpecsFor(false).length).toBe(m.CITY_GLOW_SPECS.length);
    expect(m.CITY_GLOW_LITE_MAX_ZOOM).toBe(12);
  });

  it("큰 길은 낮은 줌에서, 골목은 높은 줌에서 켜진다", async () => {
    const m = await import("./nightSideLayer");
    const at = (id: string) => m.CITY_GLOW_SPECS.find((s) => s.id === id)!.minzoom;
    expect(at("night-road-glow-major")).toBeLessThan(at("night-road-glow-mid"));
    expect(at("night-road-glow-mid")).toBeLessThan(at("night-road-glow-minor"));
    expect(at("night-building-glow")).toBeGreaterThanOrEqual(13);
  });

  it("길 번짐 층은 선명한 길 선보다 먼저 깔리고 약한 기기에는 올리지 않는다", async () => {
    const m = await import("./nightSideLayer");
    const ids = m.CITY_GLOW_SPECS.map((s) => s.id);
    const bloom = m.CITY_GLOW_SPECS.find((s) => s.id === "night-road-bloom")!;
    expect(ids.indexOf("night-road-bloom")).toBeLessThan(ids.indexOf("night-road-glow-major"));
    expect(bloom.lite).toBeFalsy();
    expect(bloom.max).toBeLessThan(0.3);
  });
});

describe("확대 야경 — 가로등·창 점묘", () => {
  it("길 점줄은 간격이 미터로 고정되도록 줌마다 두 배로 늘고, 두 줄의 간격이 다르다", async () => {
    const m = await import("./nightSideLayer");
    const a = m.CITY_GLOW_SPECS.find((s) => s.id === "night-lamps-a")!;
    const b = m.CITY_GLOW_SPECS.find((s) => s.id === "night-lamps-b")!;
    for (const spec of [a, b]) {
      expect(spec.type).toBe("symbol");
      expect(spec.symbol?.placement).toBe("line");
      const sp = spec.symbol!.spacing as unknown[];
      expect(sp.slice(0, 3)).toEqual(["interpolate", ["exponential", 2], ["zoom"]]);
      // 줌 14 → 17은 세 단계라 8배
      expect((sp[6] as number) / (sp[4] as number)).toBeCloseTo(8, 5);
    }
    const ra = (a.symbol!.spacing as number[])[4]!;
    const rb = (b.symbol!.spacing as number[])[4]!;
    const ratio = rb / ra;
    // 정수비로 나눠떨어지면 두 줄의 점이 겹쳐 한 줄로 보인다
    expect(Math.abs(ratio * 2 - Math.round(ratio * 2))).toBeGreaterThan(0.05);
  });

  it("건물은 다각형마다 점 하나, 점줄·건물 점은 약한 기기에 올리지 않는다", async () => {
    const m = await import("./nightSideLayer");
    const dots = m.CITY_GLOW_SPECS.find((s) => s.id === "night-building-dots")!;
    expect(dots.symbol?.placement).toBe("point");
    expect(dots.minzoom).toBeGreaterThanOrEqual(15);
    const symbols = m.CITY_GLOW_SPECS.filter((s) => s.type === "symbol");
    expect(symbols.length).toBe(4);
    for (const spec of symbols) expect(spec.lite).toBeFalsy();
    expect(m.cityGlowSpecsFor(true).some((s) => s.type === "symbol")).toBe(false);
  });

  it("불빛 점 이미지는 가운데가 밝고 가장자리는 투명하며 색마다 다르다", async () => {
    const m = await import("./nightSideLayer");
    const img = m.nightLampSprite();
    expect(img.width).toBe(m.NIGHT_LAMP_SPRITE_SIZE);
    expect(img.data.length).toBe(img.width * img.height * 4);
    const mid = Math.floor(img.width / 2);
    const px = (i: ReturnType<typeof m.nightLampSprite>, x: number, y: number) => Array.from(i.data.slice((y * i.width + x) * 4, (y * i.width + x) * 4 + 4));
    expect(px(img, mid, mid)[3]).toBeGreaterThan(200);
    expect(px(img, 0, 0)[3]).toBe(0);
    expect(px(img, mid, 0)[3]).toBeLessThan(px(img, mid, mid)[3]!);
    // 색이 서로 다르다: 번짐 가장자리 쪽 색을 비교한다
    const edge = (id: (typeof m.NIGHT_LAMP_SPRITE_IDS)[number]) => px(m.nightLampSprite(m.NIGHT_LAMP_PALETTES[id]), mid, mid + 6).slice(0, 3).join(",");
    expect(new Set(m.NIGHT_LAMP_SPRITE_IDS.map(edge)).size).toBe(m.NIGHT_LAMP_SPRITE_IDS.length);
  });

  it("점 레이어가 고르는 이미지 이름은 모두 등록된 이미지다", async () => {
    const m = await import("./nightSideLayer");
    const names = new Set<string>();
    const walk = (v: unknown) => {
      if (typeof v === "string" && v.startsWith("night-lamp-")) names.add(v);
      else if (Array.isArray(v)) v.forEach(walk);
    };
    for (const spec of m.CITY_GLOW_SPECS) if (spec.symbol) walk(spec.symbol.image);
    expect(names.size).toBeGreaterThanOrEqual(4);
    for (const name of names) expect(m.NIGHT_LAMP_SPRITE_IDS as string[]).toContain(name);
  });

  it("길·시가지 색은 종류에 따라 갈린다", async () => {
    const m = await import("./nightSideLayer");
    const colorOf = (id: string) => JSON.stringify(m.CITY_GLOW_SPECS.find((s) => s.id === id)!.color);
    expect(colorOf(m.CITY_GLOW_LAYER_ID)).toContain("industrial");
    expect(colorOf("night-road-glow-major")).toContain("motorway");
    expect(colorOf(m.CITY_GLOW_LAYER_ID)).not.toBe(colorOf("night-road-glow-major"));
  });
});

describe("applyNightSide — 야경 타일 줌 상한", () => {
  it("lightsMaxZoom을 주면 야경 소스의 maxzoom이 그 값이다", () => {
    const sources = new Map<string, Record<string, unknown>>();
    const layers = new Set<string>();
    const map = {
      getStyle: () => ({ layers: [] }),
      getSource: (id: string) => sources.get(id),
      getLayer: (id: string) => (layers.has(id) ? {} : undefined),
      addSource: (id: string, source: Record<string, unknown>) => void sources.set(id, source),
      removeSource: (id: string) => void sources.delete(id),
      addLayer: (layer: Record<string, unknown>) => void layers.add(String(layer.id)),
      removeLayer: (id: string) => void layers.delete(id),
      moveLayer: () => undefined,
    };
    applyNightSide(map, { on: true, lights: true, sun, lightsMaxZoom: 4 });
    expect(sources.get("night-city-lights-source")?.maxzoom).toBe(4);
    applyNightSide(map, { on: true, lights: true, sun });
    expect(sources.get("night-city-lights-source")?.maxzoom).toBe(8);
  });
});
