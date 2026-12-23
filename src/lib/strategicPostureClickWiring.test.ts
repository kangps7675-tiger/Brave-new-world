import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(__dirname, "..");
const read = (relative: string) => readFileSync(join(root, relative), "utf8");

describe("전략 거점 마커 — 지구본 배치와 클릭 연결 계약", () => {
  it("지정학 개관 레이어가 중국·러시아 거점을 한 목록으로 그린다", () => {
    const overlays = read("components/globe/hooks/useEpisodePostureOverlays.ts");
    expect(overlays).toContain("strategicPostureHtmlMarkers()");
    expect(overlays).toContain("isEconomyViewer || isMaritimeView || globalChromeHidden");
    const markers = read("lib/strategicFormationMarkers.ts");
    expect(markers).toContain("ALL_STRATEGIC_POSTURE_SEEDS.map");
  });

  it("전략 거점 클릭은 위치로 이동하고 출처가 있으면 열고, 없으면 첨보 패널을 연다", () => {
    const src = read("components/globe/markers/createDashboardHtmlOverlayElement.ts");
    expect(src).toContain('if (item.displayKind === "strategic-posture") {');
    expect(src).toContain("createStrategicPostureElement(item, deps.labelLanguage === \"en\" ? \"en\" : \"ko\", {");
    expect(src).toContain("deps.skipNextGlobeClickRef.current = true;");
    expect(src).toContain("deps.flyTo(item.lat, item.lng, 0.72);");
    // 외부 출처 URL 은 safeHttpUrl 을 거치는 openExternalUrl 로만 연다(javascript: 차단)
    expect(src).toContain("if (!openExternalUrl(item.sourceUrl)) {");
    expect(src).toContain("deps.openIntelFromCoords(item.lat, item.lng, 0.92);");
  });

  it("상황실 대러시아 도감도 군사·전략 거점을 먼저 보여 준다", () => {
    const src = read("components/globe/CrinkWatchWindow.tsx");
    expect(src).toContain("isRussiaStrategicGroup(p.group)");
    expect(src).toContain("const strategic = RUSSIA_OSINT_PLACES.filter");
  });
});
