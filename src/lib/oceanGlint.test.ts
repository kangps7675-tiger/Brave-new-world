import { describe, expect, it } from "vitest";
import {
  applyOceanGlint,
  glintDirections,
  glintFromKey,
  glintIntensity,
  glintKey,
  landFraction,
  OCEAN_GLINT_BAKE_PX,
  OCEAN_GLINT_HIDE_ZOOM,
  OCEAN_GLINT_LAYER_ID,
  OCEAN_GLINT_SOURCE_ID,
  isOceanGlintVisibleAtZoom,
  oceanGlintTileUrl,
  paintOceanGlintPixels,
  parseGlintTileUrl,
  type GlintLayerMap,
} from "@/lib/oceanGlint";

const sun = { lat: 0, lon: 0 };

describe("반사 방향 (glintDirections)", () => {
  it("카메라가 해 바로 아래면 이등분 벡터도 그 점이다", () => {
    const d = glintDirections(sun, { lat: 0, lon: 0 })!;
    expect(d.hx).toBeCloseTo(1, 6);
    expect(d.hy).toBeCloseTo(0, 6);
  });
  it("카메라가 해 반대편이면 반사 자리가 없다", () => {
    expect(glintDirections(sun, { lat: 0, lon: 180 })).toBeNull();
  });
  it("해와 카메라가 60도 떨어지면 반사점은 30도 지점이다", () => {
    const d = glintDirections(sun, { lat: 0, lon: 60 })!;
    expect(Math.atan2(d.hy, d.hx) * (180 / Math.PI)).toBeCloseTo(30, 4);
  });
  it("값이 유한하지 않으면 null", () => {
    expect(glintDirections({ lat: NaN, lon: 0 }, { lat: 0, lon: 0 })).toBeNull();
  });
});

describe("반사 세기 (glintIntensity)", () => {
  const d = glintDirections(sun, { lat: 0, lon: 60 })!;
  it("반사점(0°, 30°E)이 가장 밝다", () => {
    const peak = glintIntensity(d, 0, 30);
    expect(peak).toBeGreaterThan(0.9);
    expect(peak).toBeGreaterThan(glintIntensity(d, 0, 40));
    expect(peak).toBeGreaterThan(glintIntensity(d, 10, 30));
  });
  it("반사점에서 20도 벗어나면 거의 꺼진다", () => {
    expect(glintIntensity(d, 0, 50)).toBeLessThan(0.01);
  });
  it("해가 지평선 아래면 0이다", () => {
    expect(glintIntensity(d, 0, 100)).toBe(0);
  });
  it("카메라 반대편이면 0이다", () => {
    expect(glintIntensity(d, 0, -120)).toBe(0);
  });
});

describe("육지 격자 (landFraction)", () => {
  it("대양 한가운데는 바다, 내륙은 육지다", () => {
    expect(landFraction(0, -150)).toBeLessThan(0.05); // 태평양
    expect(landFraction(-30, -20)).toBeLessThan(0.05); // 남대서양
    expect(landFraction(50, 90)).toBeGreaterThan(0.95); // 시베리아
    expect(landFraction(-5, -60)).toBeGreaterThan(0.95); // 아마존
    expect(landFraction(25, 15)).toBeGreaterThan(0.95); // 사하라
  });
  it("날짜변경선을 넘어도 값이 이어진다", () => {
    expect(Number.isFinite(landFraction(0, 180))).toBe(true);
    expect(Number.isFinite(landFraction(0, -180))).toBe(true);
  });
});

describe("타일 칠하기 (paintOceanGlintPixels)", () => {
  it("육지 위에서는 번쩍이지 않고 바다에서는 번쩍인다", () => {
    // 해 아래 점 (0,0)과 카메라 (0,0): 반사점은 (0,0)이고 그 서쪽 대서양 적도는 바다, 아프리카 서쪽 가봉은 육지
    const d = glintDirections({ lat: 0, lon: -20 }, { lat: 0, lon: -20 })!; // 대서양 한가운데
    const sea = paintOceanGlintPixels(0, 0, 0, d, 64);
    let seaMax = 0;
    for (let i = 3; i < sea.length; i += 4) seaMax = Math.max(seaMax, sea[i]);
    expect(seaMax).toBeGreaterThan(80);
    const landD = glintDirections({ lat: 0, lon: 20 }, { lat: 0, lon: 20 })!; // 중앙 아프리카
    const land = paintOceanGlintPixels(0, 0, 0, landD, 64);
    let landMax = 0;
    for (let i = 3; i < land.length; i += 4) landMax = Math.max(landMax, land[i]);
    expect(landMax).toBeLessThan(seaMax * 0.35);
  });
  it("알파는 최대 0.55를 넘지 않는다", () => {
    const d = glintDirections({ lat: 0, lon: -150 }, { lat: 0, lon: -150 })!;
    const px = paintOceanGlintPixels(0, 0, 0, d, 64);
    let max = 0;
    for (let i = 3; i < px.length; i += 4) max = Math.max(max, px[i]);
    expect(max).toBeLessThanOrEqual(Math.round(0.55 * 255));
  });
});

describe("타일 주소 키", () => {
  it("해 0.5도, 카메라 2도로 양자화하고 되돌린다", () => {
    const key = glintKey({ sun: { lat: 23.3, lon: -41.2 }, view: { lat: 37.9, lon: 126.7 } });
    const back = glintFromKey(key)!;
    expect(back.sun.lat).toBeCloseTo(23.5, 6);
    expect(back.view.lon).toBeCloseTo(126, 6);
    const url = oceanGlintTileUrl({ sun: back.sun, view: back.view });
    expect(parseGlintTileUrl(url.replace("{z}", "2").replace("{x}", "1").replace("{y}", "3"))).toMatchObject({ z: 2, x: 1, y: 3 });
  });
  it("잘못된 주소는 null", () => {
    expect(parseGlintTileUrl("oceanglint://g/abc/1/2/3")).toBeNull();
  });
});

function fakeMap() {
  const sources = new Map<string, { tiles?: string[]; setTiles?: (t: string[]) => void }>();
  const layers: { id: string; before?: string }[] = [];
  const setTilesCalls: string[][] = [];
  const map: GlintLayerMap = {
    getSource: (id) => sources.get(id),
    getLayer: (id) => layers.find((l) => l.id === id),
    addSource: (id, spec) => {
      sources.set(id, { tiles: spec.tiles as string[], setTiles: (t) => setTilesCalls.push(t) });
    },
    removeSource: (id) => void sources.delete(id),
    addLayer: (layer, before) => void layers.push({ id: layer.id as string, before }),
    removeLayer: (id) => {
      const i = layers.findIndex((l) => l.id === id);
      if (i >= 0) layers.splice(i, 1);
    },
  };
  return { map, sources, layers, setTilesCalls };
}

describe("레이어 켜고 끄기 (applyOceanGlint)", () => {
  const view = { lat: 10, lon: 20 };
  it("켜면 소스와 레이어를 올리고 같은 키로 다시 부르면 주소를 안 바꾼다", () => {
    const f = fakeMap();
    applyOceanGlint(f.map, { on: true, sun, view });
    expect(f.sources.has(OCEAN_GLINT_SOURCE_ID)).toBe(true);
    expect(f.layers.map((l) => l.id)).toEqual([OCEAN_GLINT_LAYER_ID]);
    applyOceanGlint(f.map, { on: true, sun, view });
    expect(f.setTilesCalls).toHaveLength(0);
  });
  it("카메라가 2도 단위로 움직이면 주소만 갈아 끼운다", () => {
    const f = fakeMap();
    applyOceanGlint(f.map, { on: true, sun, view });
    applyOceanGlint(f.map, { on: true, sun, view: { lat: 10, lon: 30 } });
    expect(f.setTilesCalls).toHaveLength(1);
    expect(f.layers).toHaveLength(1);
  });
  it("끄면 둘 다 지운다", () => {
    const f = fakeMap();
    applyOceanGlint(f.map, { on: true, sun, view });
    applyOceanGlint(f.map, { on: false, sun, view });
    expect(f.sources.size).toBe(0);
    expect(f.layers).toHaveLength(0);
  });
  it("beforeId 레이어가 있으면 그 아래에 둔다", () => {
    const f = fakeMap();
    f.layers.push({ id: "night-side-shade" });
    applyOceanGlint(f.map, { on: true, sun, view, beforeId: "night-side-shade" });
    expect(f.layers.find((l) => l.id === OCEAN_GLINT_LAYER_ID)?.before).toBe("night-side-shade");
  });
});


describe("바다 반사광 최적화 — 64×64 굽기와 투명 줌 구간 건너뛰기", () => {
  it("굽는 해상도는 64×64 — 256×256보다 픽셀 연산이 16배 적다", () => {
    expect(OCEAN_GLINT_BAKE_PX).toBe(64);
    expect(OCEAN_GLINT_BAKE_PX * 4).toBe(256);
    const d = glintDirections({ lat: 0, lon: -20 }, { lat: 0, lon: -20 })!;
    expect(paintOceanGlintPixels(0, 0, 0, d)).toHaveLength(OCEAN_GLINT_BAKE_PX * OCEAN_GLINT_BAKE_PX * 4);
    const px = paintOceanGlintPixels(0, 0, 0, d);
    let max = 0;
    for (let i = 3; i < px.length; i += 4) max = Math.max(max, px[i]);
    expect(max).toBeGreaterThan(80);
    expect(max).toBeLessThanOrEqual(Math.round(0.55 * 255));
  });

  it("줌 6.5 이상에서는 불투명도가 0이라 반사광을 보지 않는다", () => {
    expect(OCEAN_GLINT_HIDE_ZOOM).toBe(6.5);
    expect(isOceanGlintVisibleAtZoom(0)).toBe(true);
    expect(isOceanGlintVisibleAtZoom(5)).toBe(true);
    expect(isOceanGlintVisibleAtZoom(6.49)).toBe(true);
    expect(isOceanGlintVisibleAtZoom(6.5)).toBe(false);
    expect(isOceanGlintVisibleAtZoom(9)).toBe(false);
  });

  it("투명 줌 구간에서는 setTiles로 타일 주소를 갈아 끼우지 않는다", () => {
    const f = fakeMap();
    const view = { lat: 10, lon: 20 };
    applyOceanGlint(f.map, { on: true, sun, view, zoom: 5 });
    expect(f.setTilesCalls).toHaveLength(0);
    // 줌 8로 이동해 카메라가 2도 넘게 움직여도, 불투명도 0이라 재굽기(setTiles)를 건너뛴다
    applyOceanGlint(f.map, { on: true, sun, view: { lat: 10, lon: 30 }, zoom: 8 });
    expect(f.setTilesCalls).toHaveLength(0);
    // 다시 보이는 줌으로 돌아오면 그때 최신 주소로 갈아 끼운다
    applyOceanGlint(f.map, { on: true, sun, view: { lat: 10, lon: 30 }, zoom: 5 });
    expect(f.setTilesCalls).toHaveLength(1);
  });

  it("투명 줌 구간에서는 소스·레이어를 새로 올리지도 않는다", () => {
    const f = fakeMap();
    applyOceanGlint(f.map, { on: true, sun, view: { lat: 10, lon: 20 }, zoom: 8 });
    expect(f.sources.size).toBe(0);
    expect(f.layers).toHaveLength(0);
  });
});
