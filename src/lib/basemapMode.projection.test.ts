import { describe, expect, it, vi } from "vitest";
import {
  BASEMAP_GLOBE_PROJECTION,
  applyBasemapGlobeProjection,
  injectGlobeProjection,
  isMercatorProjection,
  setCityBuildingsMercator,
  type BasemapMapLike,
} from "@/lib/basemapMode";

function mockMap(initialType: string | undefined = "mercator"): BasemapMapLike & {
  _type: string | undefined;
} {
  const map = {
    _type: initialType as string | undefined,
    getStyle: () => ({ layers: [] }),
    setLayoutProperty: vi.fn(),
    setFog: vi.fn(),
    setTerrain: vi.fn(),
    getSource: () => null,
    getLayer: () => null,
    getProjection: () => (map._type ? { type: map._type } : undefined),
    setProjection: (p: { type: string }) => {
      map._type = p.type;
    },
  };
  return map;
}

describe("applyBasemapGlobeProjection", () => {
  it("적응형 globe를 쓴다 — vertical-perspective는 3D terrain에서 타일이 찢어진다(일반 모드 줌·회전 깨짐 원인)", () => {
    // MapLibre 6.17은 vertical-perspective + setTerrain 조합을 지원하지 않는다
    // ('terrain is not fully supported on vertical perspective projection').
    // 일반 모드가 줌 6.5 이상에서 DEM을 켜므로 기본 투영은 terrain을 지원하는 globe여야 한다.
    expect(BASEMAP_GLOBE_PROJECTION.type).toBe("globe");
    expect(BASEMAP_GLOBE_PROJECTION.type).not.toBe("vertical-perspective");

    const map = mockMap("mercator");
    applyBasemapGlobeProjection(map);
    expect(map.getProjection?.()?.type).toBe("globe");
    expect(isMercatorProjection(map)).toBe(false);
  });

  it("globe를 모르는 빌드면 vertical-perspective로 폴백한다", () => {
    const map = mockMap("mercator");
    map.setProjection = (p: { type: string }) => {
      if (p.type === "vertical-perspective") map._type = "vertical-perspective";
    };
    applyBasemapGlobeProjection(map);
    expect(map.getProjection?.()?.type).toBe("vertical-perspective");
  });

  it("keeps mercator while city 3D buildings are armed", () => {
    const map = mockMap("globe");
    setCityBuildingsMercator(map, true);
    expect(map.getProjection?.()?.type).toBe("mercator");
    applyBasemapGlobeProjection(map);
    expect(map.getProjection?.()?.type).toBe("mercator");
    setCityBuildingsMercator(map, false);
    expect(map.getProjection?.()?.type).toBe("globe");
  });

  it("이미 globe면 setProjection을 다시 부르지 않는다", () => {
    const map = mockMap("globe");
    const setProjection = vi.fn(map.setProjection);
    map.setProjection = setProjection;
    applyBasemapGlobeProjection(map);
    expect(setProjection).not.toHaveBeenCalled();
    expect(map.getProjection?.()?.type).toBe("globe");
  });

  it("detects unset projection as mercator-like", () => {
    const map = mockMap(undefined);
    expect(isMercatorProjection(map)).toBe(true);
  });
});

describe("injectGlobeProjection", () => {
  it("stamps the adaptive globe onto a style object", () => {
    const next = injectGlobeProjection({
      version: 8,
      sources: {},
      layers: [],
    });
    expect(next.projection).toEqual({ type: "globe" });
    expect(next.version).toBe(8);
  });
});
