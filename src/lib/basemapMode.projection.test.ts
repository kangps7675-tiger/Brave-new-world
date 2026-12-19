import { describe, expect, it, vi } from "vitest";
import {
  BASEMAP_HIGH_ZOOM_MERCATOR_FROM,
  applyBasemapGlobeProjection,
  injectGlobeProjection,
  isHighZoomMercator,
  isMercatorProjection,
  setCityBuildingsMercator,
  setHighZoomMercator,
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
  it("prefers vertical-perspective over adaptive globe", () => {
    const map = mockMap("mercator");
    applyBasemapGlobeProjection(map);
    expect(map.getProjection?.()?.type).toBe("vertical-perspective");
    expect(isMercatorProjection(map)).toBe(false);
  });

  it("falls back to globe when vertical-perspective does not stick", () => {
    const map = mockMap("mercator");
    map.setProjection = (p: { type: string }) => {
      if (p.type === "globe") map._type = "globe";
    };
    applyBasemapGlobeProjection(map);
    expect(map.getProjection?.()?.type).toBe("globe");
  });

  it("keeps mercator while city 3D buildings are armed", () => {
    const map = mockMap("vertical-perspective");
    setCityBuildingsMercator(map, true);
    expect(map.getProjection?.()?.type).toBe("mercator");
    applyBasemapGlobeProjection(map);
    expect(map.getProjection?.()?.type).toBe("mercator");
    setCityBuildingsMercator(map, false);
    expect(map.getProjection?.()?.type).toBe("vertical-perspective");
  });

  it("detects unset projection as mercator-like", () => {
    const map = mockMap(undefined);
    expect(isMercatorProjection(map)).toBe(true);
  });
});

describe("주택 수준 고줌 mercator 전환", () => {
  it("전환 줌은 16.4 타일 소실 지점보다 낮은 15.5이다", () => {
    expect(BASEMAP_HIGH_ZOOM_MERCATOR_FROM).toBe(15.5);
  });

  it("고줌 mercator를 켜면 mercator로 바뀌고, applyBasemapGlobeProjection도 mercator를 유지한다", () => {
    const map = mockMap("vertical-perspective");
    setHighZoomMercator(map, true);
    expect(map.getProjection?.()?.type).toBe("mercator");
    expect(isHighZoomMercator(map)).toBe(true);
    expect(isMercatorProjection(map)).toBe(true);

    applyBasemapGlobeProjection(map);
    expect(map.getProjection?.()?.type).toBe("mercator");
  });

  it("끄면 지구본 투영으로 돌아가고, 같은 상태를 다시 줘도 setProjection을 반복하지 않는다", () => {
    const map = mockMap("vertical-perspective");
    setHighZoomMercator(map, true);
    const setProjection = vi.fn(map.setProjection);
    map.setProjection = setProjection;
    setHighZoomMercator(map, true);
    expect(setProjection).not.toHaveBeenCalled();

    setHighZoomMercator(map, false);
    expect(isHighZoomMercator(map)).toBe(false);
    expect(map.getProjection?.()?.type).toBe("vertical-perspective");
  });

  it("OSM 3D 건물 mercator를 꺼도 고줌 mercator면 mercator를 유지한다", () => {
    const map = mockMap("vertical-perspective");
    setHighZoomMercator(map, true);
    setCityBuildingsMercator(map, true);
    setCityBuildingsMercator(map, false);
    expect(map.getProjection?.()?.type).toBe("mercator");

    setHighZoomMercator(map, false);
    expect(map.getProjection?.()?.type).toBe("vertical-perspective");
  });
});

describe("injectGlobeProjection", () => {
  it("stamps vertical-perspective onto a style object", () => {
    const next = injectGlobeProjection({
      version: 8,
      sources: {},
      layers: [],
    });
    expect(next.projection).toEqual({ type: "vertical-perspective" });
    expect(next.version).toBe(8);
  });
});
