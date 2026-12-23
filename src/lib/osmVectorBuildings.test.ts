import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  VECTOR_BUILDINGS_LITE_MIN_ZOOM,
  VECTOR_BUILDINGS_MIN_ZOOM,
  findReusableOpenFreeMapBuildingSourceId,
  vectorBuildingBaseExpression,
  vectorBuildingHeightExpression,
  vectorBuildingVerticalGradient,
  vectorBuildingsMinZoomForMode,
} from "@/lib/osmVectorBuildings";

const root = join(__dirname, "..");
const mapGlobe = readFileSync(join(root, "components/MapGlobeView.tsx"), "utf8");
const groundInfraLayers = readFileSync(
  join(root, "components/globe/GroundInfraLayers.tsx"),
  "utf8",
);

describe("실제 OSM 건물 3D (3d-buildings) 설정", () => {
  it("고성능은 줌 12부터, 저사양(liteMode)은 줌 14부터 올라온다 — 인텔·지형 공통", () => {
    expect(VECTOR_BUILDINGS_MIN_ZOOM).toBe(12);
    expect(VECTOR_BUILDINGS_LITE_MIN_ZOOM).toBe(14);
    expect(vectorBuildingsMinZoomForMode("intel")).toBe(12);
    expect(vectorBuildingsMinZoomForMode("terrain")).toBe(12);
    expect(vectorBuildingsMinZoomForMode("intel", true)).toBe(14);
    expect(vectorBuildingsMinZoomForMode("terrain", true)).toBe(14);
    expect(vectorBuildingsMinZoomForMode("intel", false)).toBe(12);
  });

  it("수직 그라데이션은 고성능에서 켜고 저사양에서 끈다", () => {
    expect(vectorBuildingVerticalGradient(false)).toBe(true);
    expect(vectorBuildingVerticalGradient(true)).toBe(false);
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

describe("스타일의 OpenFreeMap planet 벡터 소스 재사용 감지", () => {
  const planetSource = {
    type: "vector",
    url: "https://tiles.openfreemap.org/planet",
  };

  it("인텔 Dark 스타일처럼 source-layer=building 레이어가 있는 planet 벡터 소스를 찾는다", () => {
    const style = {
      sources: {
        ne2_shaded: { type: "raster", tiles: ["https://tiles.openfreemap.org/natural_earth/ne2sr/{z}/{x}/{y}.png"] },
        openmaptiles: planetSource,
      },
      layers: [
        { id: "water", source: "openmaptiles", "source-layer": "water" },
        { id: "building", source: "openmaptiles", "source-layer": "building" },
      ],
    };
    expect(findReusableOpenFreeMapBuildingSourceId(style, "openfreemap-buildings")).toBe(
      "openmaptiles",
    );
  });

  it("tiles 배열이 planet을 가리키는 벡터 소스도 재사용한다", () => {
    const style = {
      sources: {
        planet: {
          type: "vector",
          tiles: ["https://tiles.openfreemap.org/planet/{z}/{x}/{y}.pbf"],
        },
      },
      layers: [{ id: "building", source: "planet", "source-layer": "building" }],
    };
    expect(findReusableOpenFreeMapBuildingSourceId(style)).toBe("planet");
  });

  it("우리 폴백 소스 자신은 재사용 대상으로 고르지 않는다", () => {
    const style = {
      sources: { "openfreemap-buildings": planetSource },
      layers: [{ id: "3d-buildings", source: "openfreemap-buildings", "source-layer": "building" }],
    };
    expect(findReusableOpenFreeMapBuildingSourceId(style, "openfreemap-buildings")).toBeNull();
  });

  it("building source-layer를 쓰지 않거나 planet 벡터가 아니면 재사용하지 않는다", () => {
    expect(
      findReusableOpenFreeMapBuildingSourceId({
        sources: { openmaptiles: planetSource },
        layers: [{ id: "water", source: "openmaptiles", "source-layer": "water" }],
      }),
    ).toBeNull();
    expect(
      findReusableOpenFreeMapBuildingSourceId({
        sources: { openmaptiles: { type: "raster", url: "https://tiles.openfreemap.org/planet" } },
        layers: [{ id: "building", source: "openmaptiles", "source-layer": "building" }],
      }),
    ).toBeNull();
    expect(
      findReusableOpenFreeMapBuildingSourceId({
        sources: { other: { type: "vector", url: "https://example.test/tiles.json" } },
        layers: [{ id: "building", source: "other", "source-layer": "building" }],
      }),
    ).toBeNull();
  });

  it("스타일이 없거나 망가졌으면 null을 돌려 폴백 소스를 마운트하게 한다", () => {
    expect(findReusableOpenFreeMapBuildingSourceId(undefined)).toBeNull();
    expect(findReusableOpenFreeMapBuildingSourceId(null)).toBeNull();
    expect(findReusableOpenFreeMapBuildingSourceId({})).toBeNull();
    expect(findReusableOpenFreeMapBuildingSourceId({ sources: null, layers: "bad" })).toBeNull();
  });
});

describe("MapGlobeView 3D 건물 최적화 배선", () => {
  it("저사양 기준과 수직 그라데이션, 높이 식을 같은 minZoom으로 맞춘다", () => {
    expect(mapGlobe).toContain("const liteMode = ultraLite || !extrasFit;");
    expect(mapGlobe).toContain("vectorBuildingsMinZoomForMode(basemapMode, liteMode)");
    expect(mapGlobe).toContain('"fill-extrusion-vertical-gradient": vectorBuildingVerticalGradient(liteMode)');
    expect(mapGlobe).toContain(
      '"fill-extrusion-height": vectorBuildingHeightExpression(vectorBuildingsMinZoom)',
    );
  });

  it("스타일에서 찾은 소스를 재사용하고, 없을 때만 폴백 Source를 단다", () => {
    expect(mapGlobe).toContain("findReusableOpenFreeMapBuildingSourceId(style, BASEMAP_SOURCE_IDS.buildings)");
    expect(mapGlobe).toContain("source={reusableBuildingSourceId}");
    expect(mapGlobe).toContain("reusableBuildingSourceId !== null ? (");
    // 폴백 Source는 한 곳(null 분기)에만 남는다
    expect(mapGlobe.split("id={BASEMAP_SOURCE_IDS.buildings}").length - 1).toBe(1);
  });

  it("야경 건물 배치·색 적용은 두 경로가 같은 레이어 id(3d-buildings)를 쓴다", () => {
    expect(mapGlobe).toContain("placeNightLightsAboveBuildings(map, BASEMAP_LAYER_IDS.buildings)");
    expect(mapGlobe).toContain("nightBuildingColor(basemapModeRef.current, weight)");
    expect(mapGlobe).toContain("id: BASEMAP_LAYER_IDS.buildings,");
  });

  it("GroundInfraLayers는 줌 유휴 재렌더에서 GeoJSON 재계산 없이 건너뛴다", () => {
    expect(groundInfraLayers).toContain("memo(function GroundInfraLayers");
  });
});
