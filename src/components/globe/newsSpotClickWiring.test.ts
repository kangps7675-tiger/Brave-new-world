import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const dashboard = readFileSync(join(__dirname, "../GlobeDashboard.tsx"), "utf8");
const globeView = readFileSync(join(__dirname, "../MapGlobeView.tsx"), "utf8");

describe("속보 점 클릭 — 카메라는 그대로, 겹치면 사이드바 목록 (2026-12-27)", () => {
  it("openDossierById 는 flyThenOpen 으로 날아가지 않는다", () => {
    const at = dashboard.indexOf("const openDossierById = useCallback((id: string) => {");
    expect(at).toBeGreaterThan(-1);
    const body = dashboard.slice(at, dashboard.indexOf("}, [", at));
    expect(body).not.toContain("flyThenOpen");
    expect(body).not.toContain("altitude");
    expect(body).not.toContain("flyTo");
    expect(body).toContain("revealDeskItem(id)");
  });

  it("속보 점(flash-neon) 클릭은 클러스터 핸들러로 연결된다", () => {
    expect(dashboard).toContain("onFlashNeonClick: handleNewsSpotClick");
    const at = dashboard.indexOf("const handleNewsSpotClick = useCallback(");
    expect(at).toBeGreaterThan(-1);
    const body = dashboard.slice(at, dashboard.indexOf("}, [", at));
    expect(body).toContain("newsSpotCluster(");
    expect(body).toContain("setNewsSpot(");
    expect(body).not.toContain("flyThenOpen");
    expect(body).not.toContain("flyTo(");
  });

  it("겹친 속보 사이드바가 목록을 띄우고 행 선택은 카메라를 옮기지 않는 openDossierById 로 간다", () => {
    expect(dashboard).toContain("<NewsSpotSidebar");
    expect(dashboard).toContain("onSelect={openDossierById}");
    expect(dashboard).toContain("counts={osintCounts}");
    expect(dashboard).toContain("<OsintGroupedLegend");
  });

  it("관측창 야경은 layerPrefs.showNightSide 로 지도에 전달된다", () => {
    expect(dashboard).toContain("showNightSide: layerPrefs.showNightSide");
  });

  it("뉴스 점(flash-neon)은 지형(지형 베이스맵)에서만 그린다", () => {
    expect(globeView).toContain('basemapMode === "terrain" && flashNeonGeoJson.features.length > 0');
  });
});
