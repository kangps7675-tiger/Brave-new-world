import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(__dirname, "..");
const mapGlobe = readFileSync(join(root, "components/MapGlobeView.tsx"), "utf8");
const dashboard = readFileSync(join(root, "components/GlobeDashboard.tsx"), "utf8");
const starField = readFileSync(join(root, "components/globe/StarField.tsx"), "utf8");
const strikeFlash = readFileSync(join(root, "components/globe/StrikeFlashOverlay.tsx"), "utf8");

describe("Ultra-Lite를 꺼도 지도·레이어를 다시 만들지 않는다", () => {
  it("Ultra-Lite 토글은 픽셀 비율을 바꿔 캔버스를 다시 잡지 않는다", () => {
    expect(mapGlobe).toContain("pixelRatioRef.current = pixelRatio;");
    expect(mapGlobe).toContain("map.setPixelRatio(pixelRatioRef.current);");
    expect(mapGlobe).not.toContain("map.setPixelRatio(pixelRatio);");
    expect(mapGlobe).not.toContain("}, [mapLoaded, pixelRatio]);");
  });

  it("Ultra-Lite가 들어간 거대 효과가 토글마다 밤 음영·대기·라벨을 다시 적용하지 않는다", () => {
    expect(mapGlobe).not.toContain("}, [mapLoaded, showNightSide, ultraLite]);");
    expect(mapGlobe).not.toContain("}, [basemapMode, mapLoaded, ultraLite, mapStyleUrl, showCityLabels]);");
    expect(mapGlobe).not.toContain("}, [mapLoaded, basemapMode, ultraLite, mapStyleUrl, terrainWanted]);");
    // 토글 전용 효과는 지형·산맥 음영·위성 바탕 셋만 제자리에서 맞춘다
    const toggleEffect = mapGlobe.slice(
      mapGlobe.indexOf("Ultra-Lite 켜기·끄기 — 스타일·레이어 트리를 다시 만들지 않고"),
      mapGlobe.indexOf("}, [mapLoaded, ultraLite]);"),
    );
    expect(toggleEffect).toContain("applyBasemapHillshade(");
    expect(toggleEffect).toContain("applyTerrainForMap(");
    expect(toggleEffect).toContain("applyBasemapSatelliteImagery(");
    expect(toggleEffect).not.toContain("applyBasemapAtmosphere(");
    expect(toggleEffect).not.toContain("applyBasemapPlaceLabelScale(");
    expect(toggleEffect).not.toContain("syncNightSide(");
  });

  it("밤하늘·공습 섬광은 조건부로 붙였다 떼지 않고 켜짐만 바꾼다", () => {
    expect(mapGlobe).toContain(
      "<StarField mapRef={mapRef} mapLoaded={mapLoaded} active={!ultraLite} />",
    );
    expect(mapGlobe).not.toContain("!ultraLite && extrasFit ? <StarField");
    expect(starField).toContain("active?: boolean");
    expect(starField).toContain("}, [mapRef, mapLoaded, active]);");
    expect(mapGlobe).toContain(
      "<StrikeFlashOverlay strikes={liveuaStrikesData} enabled={showStrikeFlash} />",
    );
    expect(mapGlobe).not.toContain("showStrikeFlash ? <StrikeFlashOverlay");
    expect(strikeFlash).toContain("enabled?: boolean");
    expect(strikeFlash).toContain("}, [ref, enabled]);");
  });

  it("야경·도시 불빛·3D 건물 레이어는 늘 붙여 두고 보이기만 바꾼다", () => {
    expect(mapGlobe).toContain("ALL_NIGHT_LIGHTS_SOURCE_KEYS.map((key)");
    expect(mapGlobe).toContain("CITY_GLOW_SPECS.map((spec)");
    expect(mapGlobe).not.toContain("cityGlowSpecsFor");
    expect(mapGlobe).not.toContain("nightLightsGlobalSpecsFor");
    expect(mapGlobe).toContain("layout={{ visibility: ultraLite ? \"none\" : \"visible\" }}");
    expect(mapGlobe).toContain("liteNightLights && (key === \"roadsMinor\" || key === \"glow\")");
    expect(mapGlobe).toContain("const showVectorBuildings = !showOsmBuildings;");
  });

  it("대시보드 토글은 레이어 값이 그대로면 설정을 다시 커밋하지 않는다", () => {
    expect(dashboard).toContain("layerPrefsForUltraLiteToggle(base, on)");
    expect(dashboard).toContain("if (layerPrefsEqual(next, layerPrefs) && layerPrefsEqual(next, draftPrefs)) return;");
    expect(dashboard).not.toContain("on ? applyUltraLiteToLayerPrefs(base) : applyNormalCapToLayerPrefs(base)");
  });
});
