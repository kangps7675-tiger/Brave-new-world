import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  MATTE_MAP_DEFAULT_CENTER,
  MATTE_MAP_FOCUS_SPAN,
  MATTE_MAP_HEIGHT,
  MATTE_MAP_WIDTH,
  MATTE_MAP_WORLD_SPAN,
  findMatteCountry,
  loadPredictionMatteMap,
  matteCountryAnchor,
  matteCountryPath,
  matteMapViewFor,
  projectLngLat,
  resetPredictionMatteMapCache,
  wrapLngDelta,
  type PredictionMatteMapData,
} from "@/lib/predictionMatteMap";

describe("예측 모드 매트 지도 계산", () => {
  it("강조 국가가 있으면 그 좌표를 중심으로 시야를 좁히고, 없으면 기본 시야다", () => {
    const focused = matteMapViewFor({ lat: 32.17, lng: 54.93 });
    expect(focused.centerLat).toBeCloseTo(32.17);
    expect(focused.centerLng).toBeCloseTo(54.93);
    expect(focused.spanLng).toBe(MATTE_MAP_FOCUS_SPAN);
    const world = matteMapViewFor(null);
    expect(world.centerLat).toBe(MATTE_MAP_DEFAULT_CENTER.lat);
    expect(world.centerLng).toBe(MATTE_MAP_DEFAULT_CENTER.lng);
    expect(world.spanLng).toBe(MATTE_MAP_WORLD_SPAN);
    // 위도 극단값은 시야가 뒤집히지 않게 자른다
    expect(matteMapViewFor({ lat: 89, lng: 0 }).centerLat).toBeLessThanOrEqual(70);
    expect(matteMapViewFor({ lat: Number.NaN, lng: 0 }).spanLng).toBe(MATTE_MAP_WORLD_SPAN);
  });

  it("중심은 화면 한가운데, 동쪽은 오른쪽·북쪽은 위쪽에 찍힌다", () => {
    const view = matteMapViewFor({ lat: 30, lng: 40 });
    const center = projectLngLat(40, 30, view);
    expect(center.x).toBeCloseTo(MATTE_MAP_WIDTH / 2);
    expect(center.y).toBeCloseTo(MATTE_MAP_HEIGHT / 2);
    expect(projectLngLat(45, 30, view).x).toBeGreaterThan(center.x);
    expect(projectLngLat(40, 35, view).y).toBeLessThan(center.y);
  });

  it("날짜변경선 차이는 [-180, 180]으로 접는다", () => {
    expect(wrapLngDelta(179, -179)).toBeCloseTo(-2);
    expect(wrapLngDelta(-179, 179)).toBeCloseTo(2);
    expect(wrapLngDelta(10, 0)).toBeCloseTo(10);
  });

  it("국가 윤곽은 화면 안이면 path를 내고, 화면 밖 국가는 null이다", () => {
    const view = matteMapViewFor({ lat: 32, lng: 53 });
    const iran: import("@/lib/predictionMatteMap").MatteCountry = {
      id: "IRN",
      name: "Iran",
      center: [54.93, 32.17],
      rings: [
        [
          [44, 39],
          [48, 38],
          [53, 37],
          [61, 36],
          [61, 25],
          [52, 27],
          [48, 30],
          [44, 39],
        ],
      ],
    };
    const path = matteCountryPath(iran, view);
    expect(path).toMatch(/^M[\d. ]+(?:L[\d. ]+)+Z$/);
    // 칠레는 이 시야 밖
    const chile: import("@/lib/predictionMatteMap").MatteCountry = {
      id: "CHL",
      name: "Chile",
      center: [-72.3, -38.2],
      rings: [
        [
          [-70, -18],
          [-71, -18],
          [-72, -40],
          [-73, -50],
          [-70, -18],
        ],
      ],
    };
    expect(matteCountryPath(chile, view)).toBeNull();
    // 점이 부족한 링은 그리지 않는다
    expect(matteCountryPath({ ...chile, rings: [[[0, 0], [1, 1]]] }, view)).toBeNull();
  });

  it("구운 매트 지도 JSON — countries.json에서 나온 실제 국가 코드·좌표만 있다", () => {
    const data = JSON.parse(
      readFileSync(new URL("../../public/data/prediction-matte-map.json", import.meta.url), "utf8"),
    ) as PredictionMatteMapData;
    expect(data.countries.length).toBeGreaterThan(150);
    expect(findMatteCountry(data, "IRN")?.name).toContain("Iran");
    expect(findMatteCountry(data, "UKR")).not.toBeNull();
    expect(findMatteCountry(data, "TWN")).not.toBeNull();
    expect(findMatteCountry(data, "ZZZ")).toBeNull();
    // 모든 점이 경도·위도 범위 안이고 유한하다
    for (const c of data.countries) {
      for (const ring of c.rings) {
        for (const p of ring) {
          expect(Number.isFinite(p[0]) && Number.isFinite(p[1])).toBe(true);
          expect(p[0]).toBeGreaterThanOrEqual(-180);
          expect(p[0]).toBeLessThanOrEqual(180);
          expect(p[1]).toBeGreaterThanOrEqual(-90);
          expect(p[1]).toBeLessThanOrEqual(90);
        }
      }
    }
    // 강조 기준점 — center가 있으면 center
    const iran = findMatteCountry(data, "IRN")!;
    expect(matteCountryAnchor(iran)).toEqual(iran.center);
  });

  it("loadPredictionMatteMap은 한 번만 받고, 실패는 캐시하지 않는다", async () => {
    resetPredictionMatteMapCache();
    let calls = 0;
    const okFetch = (async () => {
      calls += 1;
      return {
        ok: true,
        json: async () => ({ source: "test", toleranceDeg: 0.12, countries: [] }),
      } as unknown as Response;
    }) as unknown as typeof fetch;
    const a = await loadPredictionMatteMap(okFetch);
    const b = await loadPredictionMatteMap(okFetch);
    expect(a).toBe(b);
    expect(calls).toBe(1);

    resetPredictionMatteMapCache();
    const failFetch = (async () => {
      calls += 1;
      return { ok: false, status: 503, json: async () => ({}) } as unknown as Response;
    }) as unknown as typeof fetch;
    expect(await loadPredictionMatteMap(failFetch)).toBeNull();
    expect(await loadPredictionMatteMap(okFetch)).not.toBeNull();
    expect(calls).toBe(3);
    resetPredictionMatteMapCache();
  });
});
