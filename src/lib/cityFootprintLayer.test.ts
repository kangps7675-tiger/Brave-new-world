import { describe, expect, it } from "vitest";
import {
  CITY_FOOTPRINT_CLASSES,
  CITY_FOOTPRINT_LAYER_ID,
  CITY_FOOTPRINT_MIN_ZOOM,
  cityFootprintLayer,
} from "@/lib/cityFootprintLayer";
import { isOwnMapLayerId } from "@/lib/basemapMode";

describe("도시 경계 면", () => {
  it("landuse 면 가운데 시가지 분류만 고른다", () => {
    const layer = cityFootprintLayer("intel");
    expect(layer["source-layer"]).toBe("landuse");
    expect(layer.filter).toEqual(["in", ["get", "class"], ["literal", [...CITY_FOOTPRINT_CLASSES]]]);
    expect(CITY_FOOTPRINT_CLASSES).not.toContain("park");
  });

  it("첫 지구본 화면(낮은 줌)에서는 아예 그리지 않는다", () => {
    const layer = cityFootprintLayer("intel");
    expect(layer.minzoom).toBe(CITY_FOOTPRINT_MIN_ZOOM);
    expect(CITY_FOOTPRINT_MIN_ZOOM).toBeGreaterThanOrEqual(6);
    const opacity = (layer.paint as { "fill-opacity": unknown[] })["fill-opacity"];
    // 시작 줌에서 투명, 그다음 단계에서야 보인다
    expect(opacity.slice(3, 5)).toEqual([CITY_FOOTPRINT_MIN_ZOOM, 0]);
  });

  it("윤곽만 읽히게 아주 흐리다", () => {
    for (const mode of ["intel", "terrain"] as const) {
      const opacity = (cityFootprintLayer(mode).paint as { "fill-opacity": unknown[] })["fill-opacity"];
      const values = opacity.filter((_, i) => i >= 4 && i % 2 === 0) as number[];
      expect(Math.max(...values)).toBeLessThanOrEqual(0.15);
    }
  });

  it("바탕지도 모드가 바뀔 때 지워지지 않는 우리 레이어 이름을 쓴다", () => {
    expect(isOwnMapLayerId(CITY_FOOTPRINT_LAYER_ID)).toBe(true);
  });
});
