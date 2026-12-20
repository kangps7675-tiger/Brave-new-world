import { describe, expect, it } from "vitest";
import {
  VECTOR_BUILDINGS_MIN_ZOOM,
  vectorBuildingBaseExpression,
  vectorBuildingHeightExpression,
  vectorBuildingsMinZoomForMode,
} from "@/lib/osmVectorBuildings";

describe("실제 OSM 건물 3D (3d-buildings) 설정", () => {
  it("줌 12부터 올라온다 — 인텔·지형 공통", () => {
    expect(VECTOR_BUILDINGS_MIN_ZOOM).toBe(12);
    expect(vectorBuildingsMinZoomForMode("intel")).toBe(12);
    expect(vectorBuildingsMinZoomForMode("terrain")).toBe(12);
  });

  it("높이 식은 최상위 interpolate의 입력으로 zoom을 쓰고, render_height→height→levels×3→10m 순으로 떨어진다", () => {
    const h = vectorBuildingHeightExpression() as unknown[];
    expect(h[0]).toBe("interpolate");
    expect(h[2]).toEqual(["zoom"]);
    const json = JSON.stringify(h);
    expect(json.indexOf("render_height")).toBeLessThan(json.indexOf('"height"'));
    expect(json.indexOf('"height"')).toBeLessThan(json.indexOf("levels"));
    expect(json).toContain("to-number");
    expect(h[4]).toBe(0);
  });

  it("바닥 식은 render_min_height→min_height→0", () => {
    expect(vectorBuildingBaseExpression()).toEqual([
      "coalesce",
      ["get", "render_min_height"],
      ["get", "min_height"],
      0,
    ]);
  });

  it("minZoom을 바꿔 넘기면 식의 시작 줌도 따라간다", () => {
    const h = vectorBuildingHeightExpression(14) as unknown[];
    expect(h[3]).toBe(14);
    expect(h[5]).toBe(15);
  });
});
