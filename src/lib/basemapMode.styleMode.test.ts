import { describe, expect, it } from "vitest";
import { basemapStyleMatchesMode, type BasemapMapLike } from "@/lib/basemapMode";

/** getStyle() 만 흉내내는 최소 가짜 지도 */
function mapWithLayers(layers: { id: string; type?: string }[] | null): BasemapMapLike {
  return {
    getStyle: () => (layers === null ? undefined : { layers }),
  } as unknown as BasemapMapLike;
}

const LIBERTY_IDS = [
  { id: "background", type: "background" },
  { id: "natural_earth", type: "raster" },
  { id: "water", type: "fill" },
  { id: "label_city", type: "symbol" },
];

const DARK_IDS = [
  { id: "background", type: "background" },
  { id: "water", type: "fill" },
  { id: "place_city_large", type: "symbol" },
];

describe("basemapStyleMatchesMode — 모드 전환 중 옛 스타일에 새 모드 색을 칠하지 않는다", () => {
  it("Liberty(지형) 레이어가 올라와 있으면 terrain과만 맞는다", () => {
    const map = mapWithLayers(LIBERTY_IDS);
    expect(basemapStyleMatchesMode(map, "terrain")).toBe(true);
    expect(basemapStyleMatchesMode(map, "intel")).toBe(false);
  });

  it("Dark(인텔) 레이어가 올라와 있으면 intel과만 맞는다", () => {
    const map = mapWithLayers(DARK_IDS);
    expect(basemapStyleMatchesMode(map, "intel")).toBe(true);
    expect(basemapStyleMatchesMode(map, "terrain")).toBe(false);
  });

  it("natural_earth 없이 label_* 레이어만 있어도 Liberty로 본다", () => {
    const map = mapWithLayers([
      { id: "background", type: "background" },
      { id: "label_country_1", type: "symbol" },
    ]);
    expect(basemapStyleMatchesMode(map, "terrain")).toBe(true);
  });

  it("스타일이 아직 안 왔거나 레이어가 비어 있으면 어느 모드도 아니다", () => {
    expect(basemapStyleMatchesMode(mapWithLayers([]), "terrain")).toBe(false);
    expect(basemapStyleMatchesMode(mapWithLayers([]), "intel")).toBe(false);
    expect(basemapStyleMatchesMode(mapWithLayers(null), "terrain")).toBe(false);
    const throwing = {
      getStyle: () => {
        throw new Error("style not loaded");
      },
    } as unknown as BasemapMapLike;
    expect(basemapStyleMatchesMode(throwing, "intel")).toBe(false);
  });
});
