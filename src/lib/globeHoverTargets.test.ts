import { describe, expect, it } from "vitest";
import { isHoverablePolygonFeature } from "./globeHoverTargets";

describe("지구본 폴리곤 호버 대상 판정", () => {
  it("국가 영토(country) 폴리곤은 호버 대상에서 뺀다", () => {
    expect(isHoverablePolygonFeature({ polygonLayer: "country", name: "대한민국" })).toBe(false);
  });

  it("다른 데이터 레이어 폴리곤은 그대로 호버 대상이다", () => {
    for (const polygonLayer of [
      "allied-bloc",
      "axis-hub",
      "axis-satellite",
      "military-base",
      "resource-deposit",
      "missile-silo-field",
      "missile-belt",
      "conflict-zone",
      "ukraine-ru",
      "ukraine-ua",
      "ukraine-contested",
      "gps-jam",
    ]) {
      expect(isHoverablePolygonFeature({ polygonLayer }), polygonLayer).toBe(true);
    }
  });

  it("객체가 아니면 호버 대상이 아니다", () => {
    expect(isHoverablePolygonFeature(null)).toBe(false);
    expect(isHoverablePolygonFeature(undefined)).toBe(false);
    expect(isHoverablePolygonFeature("country")).toBe(false);
  });

  it("레이어 표시가 없는 객체는 국가가 아니므로 그대로 통과시킨다", () => {
    expect(isHoverablePolygonFeature({ name: "no layer" })).toBe(true);
  });
});
