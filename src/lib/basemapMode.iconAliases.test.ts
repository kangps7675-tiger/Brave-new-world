import { describe, expect, it } from "vitest";
import {
  applyBasemapIconAliases,
  BASEMAP_GLOBE_PROJECTION,
  patchLegacySpriteIconExpression,
  patchLegacySpriteIconsInStyle,
  transformBasemapStyle,
  type BasemapMapLike,
} from "./basemapMode";

/**
 * OpenFreeMap Dark(`https://tiles.openfreemap.org/styles/dark`)의 place_town ·
 * place_city · place_city_large 는 sprite(ofm_f384)에 없는 `circle-11` 을 icon-image 로
 * 부른다 — 실제 sprite 키는 `circle_11` 이다. 그대로 두면 MapLibre 가
 * `Image "circle-11" could not be loaded` 를 경고하고 도시 점 아이콘이 빠진다.
 */
describe("OpenFreeMap Dark 없는 sprite 아이콘 이름 보정", () => {
  const darkStyle = {
    version: 8,
    sources: {},
    layers: [
      {
        id: "place_city",
        type: "symbol",
        layout: {
          "icon-image": ["step", ["zoom"], "circle-11", 9, ""],
          "text-field": ["get", "name"],
        },
      },
      {
        id: "place_town",
        type: "symbol",
        layout: { "icon-image": ["step", ["zoom"], "circle-11", 9, ""] },
      },
      {
        id: "highway-shield",
        type: "symbol",
        layout: { "icon-image": ["concat", "road_", ["get", "ref"]] },
      },
    ],
  };

  it("표현식 안의 circle-11 만 circle_11 로 바꾼다", () => {
    const patched = patchLegacySpriteIconExpression(["step", ["zoom"], "circle-11", 9, ""]);
    expect(patched).toEqual(["step", ["zoom"], "circle_11", 9, ""]);
    // 바꿀 게 없으면 원본 참조 그대로
    const other = ["concat", "road_", ["get", "ref"]];
    expect(patchLegacySpriteIconExpression(other)).toBe(other);
    expect(patchLegacySpriteIconExpression("circle_11")).toBe("circle_11");
    expect(patchLegacySpriteIconExpression("marker-15")).toBe("marker-15");
  });

  it("스타일 복사본에서 circle-11 을 쓰는 레이어만 고치고 원본은 건드리지 않는다", () => {
    const patched = patchLegacySpriteIconsInStyle(darkStyle);
    expect(patched).not.toBe(darkStyle);
    const byId = new Map(patched.layers.map((l) => [l.id, l]));
    expect(byId.get("place_city")?.layout?.["icon-image"]).toEqual(["step", ["zoom"], "circle_11", 9, ""]);
    expect(byId.get("place_town")?.layout?.["icon-image"]).toEqual(["step", ["zoom"], "circle_11", 9, ""]);
    expect(byId.get("highway-shield")).toBe(darkStyle.layers[2]);
    // 원본은 그대로
    expect(darkStyle.layers[0].layout["icon-image"]).toEqual(["step", ["zoom"], "circle-11", 9, ""]);
  });

  it("바꿀 레이어가 없으면 원본 스타일을 그대로 돌려준다", () => {
    const liberty = { version: 8, layers: [{ id: "label_city", type: "symbol", layout: { "icon-image": "circle_11" } }] };
    expect(patchLegacySpriteIconsInStyle(liberty)).toBe(liberty);
  });

  it("transformBasemapStyle 은 globe 투영을 주입하면서 아이콘 이름도 고친다", () => {
    const out = transformBasemapStyle({}, darkStyle);
    expect(out.projection).toEqual(BASEMAP_GLOBE_PROJECTION);
    expect(out.layers[0].layout["icon-image"]).toEqual(["step", ["zoom"], "circle_11", 9, ""]);
  });

  it("이미 로드된 스타일(applyBasemapIconAliases)도 같은 보정을 건다", () => {
    const calls: Array<[string, string, unknown]> = [];
    const map = {
      getStyle: () => ({
        layers: [
          { id: "place_city", type: "symbol", layout: { "icon-image": ["step", ["zoom"], "circle-11", 9, ""] } },
          { id: "background", type: "background" },
        ],
      }),
      setLayoutProperty: (id: string, name: string, value: unknown) => {
        calls.push([id, name, value]);
      },
    } as unknown as BasemapMapLike;
    expect(applyBasemapIconAliases(map)).toBe(true);
    expect(calls).toEqual([["place_city", "icon-image", ["step", ["zoom"], "circle_11", 9, ""]]]);
  });
});
