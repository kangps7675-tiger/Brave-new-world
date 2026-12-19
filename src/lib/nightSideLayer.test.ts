import { describe, expect, it } from "vitest";
import {
  INTEL_NIGHT_SHADE_ALPHA,
  NIGHT_SHADE_ALPHA,
  NIGHT_SHADE_LAYER_ID,
  NIGHT_SHADE_SOURCE_ID,
  applyNightSide,
  nightAnchorId,
  nightShadeColor,
  nightShadeTileUrl,
  nightSideAppliedKey,
  nightSunKey,
  paintNightShadePixels,
  parseNightTileUrl,
  removeNightSide,
  sunFromNightKey,
  NIGHT_SHADE_PROTOCOL,
  NIGHT_TILE_PX,
  NIGHT_SHADE_BAKE_PX,
  nightShadeTileMode,
  paintNightShadeTilePixels,
  paintDayLightCorners,
  daySunlightColor,
  type NightLayerMap,
} from "@/lib/nightSideLayer";
import {
  latitudeForTileRow,
  longitudeForTileCol,
  nightWeightsFromSines,
  NIGHT_FADE_DAY_SIN,
  sinElevationForTile,
  solarSinElevation,
  subsolarPoint,
} from "@/lib/solarTerminator";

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

describe("타일 주소", () => {
  it("태양 위치를 0.5° 단위로 접는다", () => {
    const key = nightSunKey({ lat: 23.44, lon: -56.2 });
    expect(key).toBe("47_-112");
    expect(sunFromNightKey(key)).toEqual({ lat: 23.5, lon: -56 });
  });

  it("음영 프로토콜 주소를 만든다", () => {
    expect(nightShadeTileUrl(sun)).toContain(`${NIGHT_SHADE_PROTOCOL}://sun/`);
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
    expect(parseNightTileUrl("nightshade://sun/1_2/0/0/0", "nightlights")).toBeNull();
    expect(parseNightTileUrl("", NIGHT_SHADE_PROTOCOL)).toBeNull();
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

describe("applyNightSide — 지도에 올리고 내리기", () => {
  const STACK: FakeLayer[] = [{ id: "background" }, { id: "boundary_state", type: "line" }];

  it("음영 레이어를 국경선 앞에 얹는다", () => {
    const map = makeFakeMap([
      { id: "background", type: "background" },
      { id: "water", type: "fill" },
      { id: "boundary_state", type: "line" },
      { id: "place_city", type: "symbol" },
    ]);
    applyNightSide(map, { on: true, sun });

    expect(map.added.map((entry) => entry.id)).toEqual([NIGHT_SHADE_SOURCE_ID]);
    expect(map.addedLayers.map((entry) => entry.layer.id)).toEqual([NIGHT_SHADE_LAYER_ID]);
    expect(map.addedLayers[0]?.beforeId).toBe("boundary_state");
    expect(nightSideAppliedKey(map)).toBe(nightSunKey(sun));
  });

  it("위성 야경 소스는 더 이상 올리지 않는다", () => {
    const map = makeFakeMap(STACK);
    applyNightSide(map, { on: true, sun });
    expect(map.added.some((entry) => String(entry.id).includes("lights"))).toBe(false);
    expect(map.added.some((entry) => JSON.stringify(entry.source).includes("earthdata.nasa.gov"))).toBe(false);
  });

  it("다시 불러도 음영을 국경선 앞 자리로 되돌린다", () => {
    const map = makeFakeMap(STACK);
    applyNightSide(map, { on: true, sun });
    applyNightSide(map, { on: true, sun });
    expect(map.moved).toContainEqual({ id: NIGHT_SHADE_LAYER_ID, beforeId: "boundary_state" });
  });

  it("두 번 켜도 중복으로 만들지 않는다", () => {
    const map = makeFakeMap(STACK);
    applyNightSide(map, { on: true, sun });
    applyNightSide(map, { on: true, sun });
    expect(map.added).toHaveLength(1);
    expect(map.addedLayers).toHaveLength(1);
  });

  it("끄면 레이어와 소스를 같이 지운다 — 타일 요청도 멈춘다", () => {
    const map = makeFakeMap(STACK);
    applyNightSide(map, { on: true, sun });
    applyNightSide(map, { on: false, sun });
    expect(map.removedLayers).toEqual([NIGHT_SHADE_LAYER_ID]);
    expect(map.removedSources).toEqual([NIGHT_SHADE_SOURCE_ID]);
    expect(nightSideAppliedKey(map)).toBeUndefined();
  });

  it("태양이 움직이면 타일 주소만 갈아 끼운다", () => {
    const map = makeFakeMap(STACK);
    applyNightSide(map, { on: true, sun });
    const later = subsolarPoint(Date.parse("2026-12-15T16:10:00Z"));
    applyNightSide(map, { on: true, sun: later });

    expect(map.added).toHaveLength(1);
    expect(map.setTilesCalls).toHaveLength(1);
    expect(map.setTilesCalls[0]?.tiles).toEqual([nightShadeTileUrl(later)]);
  });

  it("같은 태양 위치로 다시 부르면 아무 일도 하지 않는다", () => {
    const map = makeFakeMap(STACK);
    applyNightSide(map, { on: true, sun });
    applyNightSide(map, { on: true, sun });
    expect(map.setTilesCalls).toHaveLength(0);
  });

  it("밤 음영이 이미 국경선 바로 앞에 있으면 moveLayer를 다시 부르지 않는다", () => {
    const moved: { id: string; beforeId?: string }[] = [];
    const map: NightLayerMap = {
      getStyle: () => ({
        layers: [
          { id: "background", type: "background" },
          { id: NIGHT_SHADE_LAYER_ID, type: "raster" },
          { id: "boundary_state", type: "line" },
        ],
      }),
      getSource: () => ({}),
      getLayer: (id) => ({ id }),
      addSource: () => undefined,
      addLayer: () => undefined,
      moveLayer: (id, beforeId) => moved.push({ id, beforeId }),
      removeLayer: () => undefined,
      removeSource: () => undefined,
    };
    applyNightSide(map, { on: true, sun });
    expect(moved).toEqual([]);
  });

  it("밤 음영이 국경선 뒤에 있으면 다시 앞으로 옮긴다", () => {
    const moved: { id: string; beforeId?: string }[] = [];
    const map: NightLayerMap = {
      getStyle: () => ({
        layers: [
          { id: "background", type: "background" },
          { id: "boundary_state", type: "line" },
          { id: NIGHT_SHADE_LAYER_ID, type: "raster" },
        ],
      }),
      getSource: () => ({}),
      getLayer: (id) => ({ id }),
      addSource: () => undefined,
      addLayer: () => undefined,
      moveLayer: (id, beforeId) => moved.push({ id, beforeId }),
      removeLayer: () => undefined,
      removeSource: () => undefined,
    };
    applyNightSide(map, { on: true, sun });
    expect(moved).toEqual([{ id: NIGHT_SHADE_LAYER_ID, beforeId: "boundary_state" }]);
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
    expect(() => applyNightSide(map, { on: true, sun })).not.toThrow();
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

  it("낮 쪽 광채는 느껴지되 지형 질감을 가리지 않게 15%를 넘지 않는다", async () => {
    const { daySunlightColor } = await import("@/lib/nightSideLayer");
    let max = 0;
    for (let sin = 0.03; sin <= 1; sin += 0.01) max = Math.max(max, daySunlightColor(sin).a);
    expect(max / 255).toBeGreaterThan(0.08);
    expect(max / 255).toBeLessThanOrEqual(0.15);
  });

  it("해가 낮은 아침·저녁 구간도 따뜻한 햇빛이 뚜렷하다", async () => {
    const { daySunlightColor } = await import("@/lib/nightSideLayer");
    const morning = daySunlightColor(0.25);
    expect(morning.a / 255).toBeGreaterThan(0.04);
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
  it("길·건물·시가지 불빛은 낮이면 0, 한밤이면 상한까지 오른다", async () => {
    const m = await import("./nightSideLayer");
    for (const spec of m.CITY_GLOW_SPECS) {
      const peak = (w: number) => (m.cityGlowOpacity(spec, w) as unknown[])[6];
      expect(peak(0)).toBe(0);
      expect(peak(1)).toBe(spec.max);
      expect(peak(2)).toBe(spec.max);
    }
  });

  it("약한 기기는 길 선 세 종류와 큰 길 가로등만 올리고 줌 14까지만 그린다", async () => {
    const m = await import("./nightSideLayer");
    const ids = m.cityGlowSpecsFor(true).map((s) => s.id);
    expect(ids).toEqual([
      "night-road-glow-major",
      "night-road-glow-mid",
      "night-road-glow-minor",
      "night-lamps-major",
    ]);
    expect(m.cityGlowSpecsFor(false).length).toBe(m.CITY_GLOW_SPECS.length);
    expect(m.CITY_GLOW_LITE_MAX_ZOOM).toBe(14);
    // 레이어 maxzoom은 지도 줌 상한보다 커야 맨 끝 줌에서 꺼지지 않는다
    expect(m.CITY_GLOW_LITE_LAYER_MAXZOOM).toBeGreaterThan(m.CITY_GLOW_LITE_MAX_ZOOM);
  });

  it("큰 길은 낮은 줌에서, 골목은 높은 줌에서 켜진다", async () => {
    const m = await import("./nightSideLayer");
    const at = (id: string) => m.CITY_GLOW_SPECS.find((s) => s.id === id)!.minzoom;
    expect(at("night-road-glow-major")).toBeLessThan(at("night-road-glow-mid"));
    expect(at("night-road-glow-mid")).toBeLessThan(at("night-road-glow-minor"));
    expect(at("night-building-glow")).toBeGreaterThanOrEqual(12);
  });

  it("길 번짐 층은 선명한 길 선보다 먼저 깔리고 약한 기기에는 올리지 않는다", async () => {
    const m = await import("./nightSideLayer");
    const ids = m.CITY_GLOW_SPECS.map((s) => s.id);
    const bloom = m.CITY_GLOW_SPECS.find((s) => s.id === "night-road-bloom")!;
    expect(ids.indexOf("night-road-bloom")).toBeLessThan(ids.indexOf("night-road-glow-major"));
    expect(bloom.lite).toBeFalsy();
    // 2026-12-19 23:05 확대 광도 상향으로 0.28→0.5 (길 선 상한 1.0보다 낮게 유지)
    expect(bloom.max).toBeLessThan(0.55);
  });

  it("레이어 id 목록은 명세와 같은 순서로 맞는다", async () => {
    const m = await import("./nightSideLayer");
    expect(m.CITY_GLOW_LAYER_IDS).toEqual(m.CITY_GLOW_SPECS.map((s) => s.id));
  });
});

describe("확대 야경 — 점과 섞여 읽히는 길 선 그물", () => {
  /** 줌별 `interpolate` 값을 푼다 */
  const at = (expr: unknown, zoom: number): number => {
    const arr = expr as [string, unknown, unknown, number, number, number, number];
    expect(arr[0]).toBe("interpolate");
    const stops: [number, number][] = [];
    for (let i = 3; i < arr.length; i += 2) stops.push([arr[i] as number, arr[i + 1] as number]);
    if (zoom <= stops[0][0]) return stops[0][1];
    for (let i = 1; i < stops.length; i += 1) {
      if (zoom <= stops[i][0]) {
        const [a, b] = [stops[i - 1], stops[i]];
        return a[1] + ((b[1] - a[1]) * (zoom - a[0])) / (b[0] - a[0]);
      }
    }
    return stops[stops.length - 1][1];
  };

  it("선 그물은 점이 도드라지는 줌 10~14에서 만해도 화면에 또렷한 폭과 농도로 그려진다", async () => {
    const m = await import("./nightSideLayer");
    const spec = (id: string) => m.CITY_GLOW_SPECS.find((s) => s.id === id)!;
    // 폭 하한: 줌 10에서 0.7px 같은 실오라기 선은 점들 사이에 문힌다
    expect(at(spec("night-road-glow-major").width!, 10)).toBeGreaterThanOrEqual(1);
    expect(at(spec("night-road-glow-mid").width!, 10)).toBeGreaterThanOrEqual(0.6);
    expect(at(spec("night-road-glow-minor").width!, 10)).toBeGreaterThanOrEqual(0.5);
    // 높은 줌에서는 도로 폭만큼 두꺼워져야 한다
    expect(at(spec("night-road-glow-major").width!, 16)).toBeGreaterThanOrEqual(4.5);
    expect(at(spec("night-road-glow-mid").width!, 16)).toBeGreaterThanOrEqual(2.2);
    expect(at(spec("night-road-glow-minor").width!, 16)).toBeGreaterThanOrEqual(1.9);
    // 불투명도 상한은 밤 한과에서 거의 불투명해야 길 끝이 끊어지지 않는다
    expect(spec("night-road-glow-major").max).toBeGreaterThanOrEqual(0.85);
    expect(spec("night-road-glow-mid").max).toBeGreaterThanOrEqual(0.8);
    expect(spec("night-road-glow-minor").max).toBeGreaterThanOrEqual(0.75);
  });

  it("선은 줌 9 전후로 먼저 다 차오르고, 넓은 번짐도 함께 깔린다", async () => {
    const m = await import("./nightSideLayer");
    const spec = (id: string) => m.CITY_GLOW_SPECS.find((s) => s.id === id)!;
    // 줌 10진입과 동시에 선이 서서히 차오르면 그 줄을 점이 먼저 차지한다
    expect(spec("night-road-glow-major").fadeTo).toBeLessThanOrEqual(9);
    expect(spec("night-road-glow-mid").fadeTo).toBeLessThanOrEqual(10);
    expect(spec("night-road-glow-minor").fadeTo).toBeLessThanOrEqual(10.5);
    const bloom = spec("night-road-bloom");
    expect(bloom.fadeFrom).toBeLessThanOrEqual(7.5);
    expect(bloom.max).toBeGreaterThanOrEqual(0.25);
    expect(at(bloom.width!, 12)).toBeGreaterThanOrEqual(6);
  });

  it("가로등·건물 점은 길 선보다 낮게 두어 선을 덮지 않는다", async () => {
    const m = await import("./nightSideLayer");
    const spec = (id: string) => m.CITY_GLOW_SPECS.find((s) => s.id === id)!;
    const linePeak = spec("night-road-glow-major").max;
    for (const id of ["night-lamps-a", "night-lamps-b", "night-lamps-major", "night-building-dots"]) {
      expect(spec(id).max, id).toBeLessThan(linePeak);
      expect(spec(id).max, id).toBeGreaterThanOrEqual(0.5);
    }
  });
});

describe("확대 야경 — 가로등·창 점묘", () => {
  it("길 점줄은 줌 14부터 미터 간격이 고정되고 그 아래는 줌이 오를수록 촘촘해진다", async () => {
    const m = await import("./nightSideLayer");
    const a = m.CITY_GLOW_SPECS.find((s) => s.id === "night-lamps-a")!;
    const b = m.CITY_GLOW_SPECS.find((s) => s.id === "night-lamps-b")!;
    const stops = (spec: typeof a) => {
      const sp = spec.symbol!.spacing as unknown[];
      const out: Record<number, number> = {};
      for (let i = 3; i < sp.length; i += 2) out[sp[i] as number] = sp[i + 1] as number;
      return out;
    };
    for (const spec of [a, b]) {
      expect(spec.type).toBe("symbol");
      expect(spec.symbol?.placement).toBe("line");
      const st = stops(spec);
      // 줌 14 → 17은 세 단계라 px 간격이 8배(지표면 미터는 그대로)
      expect(st[17]! / st[14]!).toBeCloseTo(8, 5);
      // 14 아래는 px 간격이 줄거나 같아 확대할수록 점이 늘어난다
      const lows = Object.keys(st).map(Number).filter((z) => z <= 14).sort((x, y) => x - y);
      for (let i = 1; i < lows.length; i += 1) expect(st[lows[i]]!).toBeLessThanOrEqual(st[lows[i - 1]]!);
    }
    // 점이 줌 12 안에 이미 켜져 있어 확대 중에 디테일이 비는 구간이 없다
    expect(a.fadeFrom).toBeLessThanOrEqual(11);
    const ra = stops(a)[14]!;
    const rb = stops(b)[14]!;
    const ratio = rb / ra;
    // 정수비로 나눠떨어지면 두 줄의 점이 겹쳐 한 줄로 보인다
    expect(Math.abs(ratio * 2 - Math.round(ratio * 2))).toBeGreaterThan(0.05);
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
    const edge = (id: (typeof m.NIGHT_LAMP_SPRITE_IDS)[number]) => px(m.nightLampSprite(m.NIGHT_LAMP_PALETTES[id]), mid, mid + 2).slice(0, 3).join(",");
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


describe("밤 음영 타일 최적화 — LUT 재사용·저해상도 굽기·빠른 경로", () => {
  const equinoxSun = { lat: 0, lon: 0 };

  it("타일 굽는 해상도는 64×64 — 256×256보다 픽셀 수가 16배 적다", () => {
    expect(NIGHT_SHADE_BAKE_PX).toBe(64);
    expect(NIGHT_TILE_PX).toBe(256);
    expect(NIGHT_SHADE_BAKE_PX * 4).toBe(NIGHT_TILE_PX);
  });

  it("픽셀 룩업표는 모듈 상수로 재사용하므로 가중치마다 nightShadeColor와 정확히 같다", () => {
    const weights = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1];
    const px = paintNightShadePixels(weights);
    weights.forEach((w, i) => {
      // 가중치는 256단계로 양자화한 뒤 룩업표를 읽는다
      const c = nightShadeColor(Math.round(w * 256) / 256);
      expect([px[i * 4], px[i * 4 + 1], px[i * 4 + 2], px[i * 4 + 3]]).toEqual([c.r, c.g, c.b, c.a]);
    });
  });

  it("완전한 밤·완전한 낮·박명 경계 타일을 표본으로 갈라낸다", () => {
    // 적도분점 태양(0°, 0°) 기준 z=3 타일: x=0은 한밤(-180~-135°), x=3은 대낮(-45~0°),
    // x=1은 종단선(-90°)에 걸친다
    expect(nightShadeTileMode(3, 0, 3, equinoxSun)).toBe("night");
    expect(nightShadeTileMode(3, 3, 3, equinoxSun)).toBe("day");
    expect(nightShadeTileMode(3, 1, 3, equinoxSun)).toBe("blend");
  });

  it("저해상도 타일 픽셀은 64×64 크기로 기존 paintNightShadePixels와 같은 값을 낸다", () => {
    const z = 2;
    const x = 1;
    const y = 3;
    const sun = { lat: 10, lon: 20 };
    const sines = sinElevationForTile(z, x, y, NIGHT_SHADE_BAKE_PX, NIGHT_SHADE_BAKE_PX, sun);
    const weights = nightWeightsFromSines(sines);
    const expected = paintNightShadePixels(weights, undefined, sines);
    const got = paintNightShadeTilePixels(z, x, y, sun);
    expect(got).toHaveLength(NIGHT_SHADE_BAKE_PX * NIGHT_SHADE_BAKE_PX * 4);
    expect(Array.from(got)).toEqual(Array.from(expected));
  });

  it("완전한 낮 타일의 2×2 햇빛 색은 모서리 태양 고도 sin의 낮 햇빛 색과 같다", () => {
    const z = 3;
    const x = 4;
    const y = 3;
    const corners = paintDayLightCorners(z, x, y, equinoxSun);
    expect(corners).toHaveLength(16);
    const last = NIGHT_TILE_PX - 1;
    const lats = [latitudeForTileRow(z, y, 0, NIGHT_TILE_PX), latitudeForTileRow(z, y, last, NIGHT_TILE_PX)];
    const lons = [longitudeForTileCol(z, x, 0, NIGHT_TILE_PX), longitudeForTileCol(z, x, last, NIGHT_TILE_PX)];
    let maxAlpha = 0;
    for (let row = 0; row < 2; row += 1) {
      for (let col = 0; col < 2; col += 1) {
        const sin = solarSinElevation(lats[row], lons[col], equinoxSun);
        expect(sin).toBeGreaterThanOrEqual(NIGHT_FADE_DAY_SIN);
        const expected = daySunlightColor(sin);
        const o = (row * 2 + col) * 4;
        expect([corners[o], corners[o + 1], corners[o + 2], corners[o + 3]]).toEqual([
          expected.r, expected.g, expected.b, expected.a,
        ]);
        maxAlpha = Math.max(maxAlpha, corners[o + 3]);
      }
    }
    expect(maxAlpha).toBeGreaterThan(0);
    expect(maxAlpha / 255).toBeLessThanOrEqual(0.15);
  });
});

describe("확대 구간 야경 광도 — 줌 5~20에 검은 구멍이 없다", () => {
  /** zoom 보간식을 그대로 푼다(값이 숫자인 식만) */
  const zoomValue = (expr: unknown, zoom: number): number => {
    if (typeof expr === "number") return expr;
    const arr = expr as [string, unknown, unknown, number, number];
    if (arr[0] !== "interpolate") return NaN;
    const stops: [number, number][] = [];
    for (let i = 3; i < arr.length; i += 2) stops.push([arr[i] as number, arr[i + 1] as number]);
    if (zoom <= stops[0][0]) return stops[0][1];
    for (let i = 1; i < stops.length; i += 1) {
      if (zoom <= stops[i][0]) {
        const [a, b] = [stops[i - 1], stops[i]];
        return a[1] + ((b[1] - a[1]) * (zoom - a[0])) / (b[0] - a[0]);
      }
    }
    return stops[stops.length - 1][1];
  };

  it("확대용 불빛(도로선·번짐·가로등·건물)은 줌 8 이상 어디서나 상당한 세기로 켜져 있다", async () => {
    const m = await import("./nightSideLayer");
    const peak = (spec: (typeof m.CITY_GLOW_SPECS)[number]) => spec.max;
    // 한밤(weight 1)에서 레이어별 최대 불투명도
    const at = (id: string, z: number) => {
      const spec = m.CITY_GLOW_SPECS.find((s) => s.id === id)!;
      return zoomValue(m.cityGlowOpacity(spec, 1), z);
    };
    // 2026-12-19 23:05: 도로선 세 종류는 1.0까지, 번짐 0.5, 가로등·건물 점은 0.8 이상
    expect(peak(m.CITY_GLOW_SPECS.find((s) => s.id === "night-road-glow-major")!)).toBeCloseTo(1, 3);
    expect(peak(m.CITY_GLOW_SPECS.find((s) => s.id === "night-road-glow-mid")!)).toBeCloseTo(1, 3);
    expect(peak(m.CITY_GLOW_SPECS.find((s) => s.id === "night-road-glow-minor")!)).toBeCloseTo(1, 3);
    expect(peak(m.CITY_GLOW_SPECS.find((s) => s.id === "night-road-bloom")!)).toBeCloseTo(0.5, 3);
    for (const id of ["night-lamps-a", "night-lamps-b", "night-lamps-major", "night-building-dots"]) {
      expect(peak(m.CITY_GLOW_SPECS.find((s) => s.id === id)!), id).toBeGreaterThanOrEqual(0.8);
    }
    // 줌 8.5부터 간선도로 불빛이 이미 절반 넘게 켜지고, 줌 9.5부터는 도로선 세 종류가 모두 붙는다
    expect(at("night-road-glow-major", 8.5)).toBeGreaterThan(0.9);
    expect(at("night-road-glow-mid", 9.5)).toBeGreaterThan(0.8);
    expect(at("night-road-glow-minor", 9.8)).toBeGreaterThan(0.6);
    // 줌 12~20: 선·점·건물 불빛이 꺼지는 구간이 없다(약한 기기 제외)
    for (let z = 12; z <= 20; z += 0.5) {
      const sum = ["night-road-glow-major", "night-road-glow-mid", "night-road-glow-minor", "night-lamps-a", "night-lamps-b", "night-lamps-major", "night-building-dots"].reduce(
        (acc, id) => acc + at(id, z),
        0,
      );
      expect(sum, `줌 ${z}`).toBeGreaterThan(4);
    }
  });

  it("전역 야경이 바탕지도 불빛으로 넘어가는 줌 5~13에서 켜진 층이 끊기지 않는다", async () => {
    const g = await import("./nightLightsGlobal");
    const m = await import("./nightSideLayer");
    const sun = { lat: -23.4, lon: -31.2 };
    const globalOpacity = (spec: (typeof g.NIGHT_LIGHTS_GLOBAL_SPECS)[number], z: number) => {
      const expr = g.nightLightsGlobalOpacity(spec, sun) as unknown[];
      // ["interpolate", ["linear"], ["zoom"], z, valueExpr, ...] — 밤(weight 1) 기준 값만 본다
      const stops: [number, number][] = [];
      for (let i = 3; i < expr.length; i += 2) {
        const v = expr[i + 1];
        stops.push([expr[i] as number, typeof v === "number" ? v : (Number((v as unknown[])[1]) as number)]);
      }
      if (z <= stops[0][0]) return stops[0][1];
      for (let i = 1; i < stops.length; i += 1) {
        if (z <= stops[i][0]) {
          const [a, b] = [stops[i - 1], stops[i]];
          return a[1] + ((b[1] - a[1]) * (z - a[0])) / (b[0] - a[0]);
        }
      }
      return stops[stops.length - 1][1];
    };
    // 히트맵 세기까지 곱한 실제 밝기(밤 weight 1)
    const heat = g.NIGHT_LIGHTS_GLOBAL_SPECS.find((s) => s.kind === "heatmap")!;
    const heatIntensity = heat.paint["heatmap-intensity"] as unknown[];
    const heatAt = (z: number) => zoomValue(heatIntensity, z) * globalOpacity(heat, z);
    // 예전에는 줌 6에서 히트맵 세기가 0.35로 떨어진 뒤 줌 7~8에서 거의 0이었다
    for (const z of [5, 6, 7, 8]) expect(heatAt(z), `히트맵 줌 ${z}`).toBeGreaterThan(0.12);
    // 줌 6~12에서 전역 층(도시 점·도시 둘레·길) 중 최소 하나는 확실히 켜져 있다
    for (let z = 6; z <= 12; z += 0.25) {
      const top = Math.max(
        ...g.NIGHT_LIGHTS_GLOBAL_SPECS.filter((s) => s.kind !== "heatmap").map((s) => globalOpacity(s, z)),
      );
      expect(top, `줌 ${z}`).toBeGreaterThan(0.15);
    }
    // 줌 10~12에서 도시 점·둘레 불빛이 살아 있고, 바탕지도 길 불빛(1.0)과 겹쳐 이어진다
    const core = g.NIGHT_LIGHTS_GLOBAL_SPECS.find((s) => s.id === "night-places-core")!;
    expect(globalOpacity(core, 10.5)).toBeGreaterThan(0.4);
    expect(globalOpacity(core, 12)).toBeGreaterThan(0.15);
    expect(globalOpacity(core, 13)).toBe(0);
    // 가로등 점이 전역 불빛보다 먼저 켜져 빈 구간이 없다
    const lampMajor = m.CITY_GLOW_SPECS.find((s) => s.id === "night-lamps-major")!;
    expect(lampMajor.fadeFrom).toBeLessThanOrEqual(10);
  });

  it("가로등 점 이미지의 심지가 밝고 번짐이 넓어 확대해도 점이 또렷하다", async () => {
    const m = await import("./nightSideLayer");
    const img = m.nightLampSprite();
    const mid = Math.floor(img.width / 2);
    const alphaAt = (dx: number) => img.data[(mid * img.width + (mid + dx)) * 4 + 3];
    // 가운데는 꽉 찬 밝기(255 근처), 바깥 2px도 번짐이 남는다(2026-12-19 23:05 광도 상향)
    expect(alphaAt(0)).toBeGreaterThanOrEqual(250);
    expect(alphaAt(2)).toBeGreaterThanOrEqual(95); // 예전 0.55번짐·0.2심지에서 약 82 → 95 이상
    expect(alphaAt(4)).toBeLessThan(alphaAt(2));
    expect(alphaAt(4)).toBeGreaterThan(10); // 예전엔 4px 바깥이 거의 0이었다
    expect(img.data[3]).toBe(0); // 모서리는 투명
  });
});

describe("인텔(다크) 톤 낮/밤 음영", () => {
  it("인텔 타일 주소는 intel-sun 호스트로 톤을 싣고 다시 풀린다", () => {
    const url = nightShadeTileUrl(sun, "intel");
    expect(url).toContain(`${NIGHT_SHADE_PROTOCOL}://intel-sun/`);
    const withCoords = url.replace("{z}", "3").replace("{x}", "4").replace("{y}", "2");
    const parsed = parseNightTileUrl(withCoords, NIGHT_SHADE_PROTOCOL);
    expect(parsed?.tone).toBe("intel");
    expect(parsed?.sun.lat).toBeCloseTo(Math.round(sun.lat * 2) / 2, 5);
    // 예전 terrain 주소는 terrain 톤으로 읽힌다
    expect(parseNightTileUrl("nightshade://sun/0_0/0/0/0", NIGHT_SHADE_PROTOCOL)?.tone).toBe(
      "terrain",
    );
  });

  it("인텔 한밤은 지형(위성)보다 더 깊은 블랙이고 더 세게 누른다", () => {
    const terrain = nightShadeColor(1);
    const intel = nightShadeColor(1, "intel");
    expect(intel.r + intel.g + intel.b).toBeLessThan(terrain.r + terrain.g + terrain.b);
    expect(intel.a).toBeGreaterThanOrEqual(terrain.a);
    expect(INTEL_NIGHT_SHADE_ALPHA).toBeGreaterThan(NIGHT_SHADE_ALPHA);
    // 2026-12-19 23:05 "인텔모드도 야경 지형모드 급"으로 밤 바탕을 [1,3,8]→[3,6,12]로 올렸다(합 21, 지형 [3,6,15] 24보다 어둡다)
    expect(intel.r + intel.g + intel.b).toBeLessThan(24);
    expect(intel.r + intel.g + intel.b).toBeGreaterThan(19);
  });

  it("인텔 낮은 위성색 없이 짙은 다크 슬레이트·네이비 — 밤보다 밝되 어두운 톤을 지킨다", () => {
    const base = [22, 27, 35]; // 인텔 육지 바탕 #161b23
    const composite = (c: { r: number; g: number; b: number; a: number }) =>
      base.map((v, i) => v + ([c.r, c.g, c.b][i]! - v) * (c.a / 255));
    const sum = (rgb: number[]) => rgb.reduce((s, v) => s + v, 0);
    const night = composite(nightShadeColor(1, "intel"));
    const day = composite(daySunlightColor(0.9, "intel"));
    expect(sum(day)).toBeGreaterThan(sum(night) * 2);
    // 밝은 위성 대낮처럼 튀지 않는다
    expect(sum(day)).toBeLessThan(200);
    // 네이비 기운 — 파랑이 빨강보다 높다
    expect(day[2]!).toBeGreaterThan(day[0]! + 10);
    // 위성(지형) 톤은 따뜻한 흰빛, 인텔 톤은 다크 슬레이트·네이비라 서로 다르다
    expect(daySunlightColor(0.9, "terrain").r).toBeGreaterThan(240);
    expect(daySunlightColor(0.9, "intel").r).toBeLessThan(120);
  });

  it("인텔 톤은 같은 태양 위치에서도 타일을 갈아 끼운다", () => {
    const map = makeFakeMap([{ id: "background" }, { id: "boundary_state", type: "line" }]);
    applyNightSide(map, { on: true, sun, tone: "terrain" });
    expect(map.added[0]?.source.tiles).toEqual([nightShadeTileUrl(sun, "terrain")]);
    applyNightSide(map, { on: true, sun, tone: "intel" });
    expect(map.setTilesCalls).toHaveLength(1);
    expect(map.setTilesCalls[0]?.tiles).toEqual([nightShadeTileUrl(sun, "intel")]);
    expect(nightSideAppliedKey(map)).toBe(`${nightSunKey(sun)}|intel`);
  });
});
