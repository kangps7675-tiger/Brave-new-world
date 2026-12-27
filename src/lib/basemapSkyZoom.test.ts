import { describe, expect, it } from "vitest";
import {
  applyBasemapSky,
  SKY_BLUE_ZOOM_FROM,
  SKY_BLUE_ZOOM_TO,
  skyBlueZoomT,
  skyForSun,
  skyForView,
  withLyingPitchFog,
  type BasemapMapLike,
} from "./basemapMode";

function rgb(css: string | undefined): [number, number, number] {
  const m = css?.match(/(\d+)\D+(\d+)\D+(\d+)/);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : [0, 0, 0];
}

const NOON = 1; // 해가 머리 위
const MIDNIGHT = -1;
const DUSK = -0.03;

describe("skyBlueZoomT", () => {
  it("지구 전체 줌이면 0, 충분히 들어가면 1, 그 사이는 늘어난다", () => {
    expect(skyBlueZoomT(2)).toBe(0);
    expect(skyBlueZoomT(SKY_BLUE_ZOOM_FROM)).toBe(0);
    expect(skyBlueZoomT(SKY_BLUE_ZOOM_TO)).toBe(1);
    expect(skyBlueZoomT(12)).toBe(1);
    expect(skyBlueZoomT(6)).toBeGreaterThan(skyBlueZoomT(5));
    expect(skyBlueZoomT(Number.NaN)).toBe(0);
  });

  it("1/24 단계로 끊겨 줌을 돌리는 동안 값이 계단으로 바뀐다", () => {
    for (const z of [3.5, 4.2, 5.1, 6.6, 7.9]) {
      const t = skyBlueZoomT(z);
      expect(Math.abs(t * 24 - Math.round(t * 24))).toBeLessThan(1e-9);
    }
  });
});

describe("skyForView 줌인할수록 하늘이 파래진다", () => {
  it("지구 전체 줌에서는 skyForSun과 같다(우주 검정)", () => {
    expect(skyForView("intel", NOON, 2)).toEqual(skyForSun("intel", NOON));
    expect(rgb(skyForView("intel", NOON, 2)["sky-color"])).toEqual([3, 6, 10]);
  });

  it("낮 쪽은 줌이 오를수록 파랑이 커지고 빨강보다 파랑이 훨씬 크다", () => {
    const blues = [3.5, 5, 6.5, 8.5].map((z) => rgb(skyForView("intel", NOON, z)["sky-color"])[2]);
    for (let i = 1; i < blues.length; i++) expect(blues[i]).toBeGreaterThan(blues[i - 1]);
    const [r, , b] = rgb(skyForView("intel", NOON, 9)["sky-color"]);
    expect(b).toBeGreaterThan(r + 100);
  });

  it("밤 쪽은 가까이서도 파랗게 되지 않고 짙은 남색에 머문다", () => {
    const [r, g, b] = rgb(skyForView("intel", MIDNIGHT, 9)["sky-color"]);
    expect(b).toBeLessThan(60);
    expect(r).toBeLessThan(30);
    expect(g).toBeLessThan(40);
    const dayB = rgb(skyForView("intel", NOON, 9)["sky-color"])[2];
    expect(dayB).toBeGreaterThan(b * 3);
  });

  it("해 뜨고 지는 쪽은 낮 파랑과 밤 남색 사이 남보라로 간다", () => {
    const dusk = rgb(skyForView("intel", DUSK, 9)["sky-color"]);
    const day = rgb(skyForView("intel", NOON, 9)["sky-color"]);
    expect(dusk[0]).toBeGreaterThan(day[0]);
    expect(dusk[2]).toBeLessThan(day[2]);
  });

  it("낮에 가까이서 보면 지평선이 위쪽 하늘보다 옅고 하늘-지평선 섞임이 커진다", () => {
    const far = skyForView("intel", NOON, 2);
    const near = skyForView("intel", NOON, 9);
    const horizon = rgb(near["horizon-color"]);
    const sky = rgb(near["sky-color"]);
    expect(horizon[0]).toBeGreaterThan(sky[0]);
    expect(horizon[1]).toBeGreaterThan(sky[1]);
    expect(near["sky-horizon-blend"]!).toBeGreaterThan(far["sky-horizon-blend"]!);
  });

  it("지형 모드와 줌을 모르는 경우는 건드리지 않는다", () => {
    expect(skyForView("terrain", NOON, 9)).toEqual(skyForSun("terrain", NOON));
    expect(skyForView("intel", NOON, undefined)).toEqual(skyForSun("intel", NOON));
  });
});

describe("applyBasemapSky", () => {
  it("줌을 주면 줌을 반영한 하늘을 setSky에 넘긴다", () => {
    const calls: Array<Record<string, unknown>> = [];
    const map = { setSky: (s: Record<string, unknown>) => void calls.push(s) } as unknown as BasemapMapLike;
    expect(applyBasemapSky(map, "intel", NOON, 9)).toBe(true);
    expect(rgb(calls[0]["sky-color"] as string)[2]).toBeGreaterThan(150);
    expect(applyBasemapSky(map, "intel", NOON)).toBe(true);
    expect(rgb(calls[1]["sky-color"] as string)).toEqual([3, 6, 10]);
  });
});

describe("눕힌 시점에서는 땅 안개가 줄어 땅과 바다가 보인다", () => {
  const base = skyForSun("intel", NOON);
  it("기울기 55도 이하는 그대로, 85도에서는 안개가 40%만 남는다", () => {
    expect(withLyingPitchFog(base, "intel", 40)).toEqual(base);
    const lying = withLyingPitchFog(base, "intel", 85);
    expect(lying["fog-ground-blend"]!).toBeCloseTo(base["fog-ground-blend"]! * 0.4, 2);
    expect(lying["horizon-fog-blend"]!).toBeCloseTo(base["horizon-fog-blend"]! * 0.4, 2);
    expect(withLyingPitchFog(base, "intel", 70)["fog-ground-blend"]!).toBeGreaterThan(lying["fog-ground-blend"]!);
  });
  it("지형 모드와 기울기를 모르는 경우는 건드리지 않는다", () => {
    expect(withLyingPitchFog(base, "terrain", 85)).toEqual(base);
    expect(withLyingPitchFog(base, "intel", undefined)).toEqual(base);
  });
  it("skyForView도 기울기를 반영한다", () => {
    expect(skyForView("intel", NOON, 9, 85)["fog-ground-blend"]!).toBeLessThan(skyForView("intel", NOON, 9, 0)["fog-ground-blend"]!);
  });
});
