import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(__dirname, "..");
const read = (relative: string) => readFileSync(join(root, relative), "utf8");

describe("군사훈련 레이어 — 폴리곤·작은 콜아웃·토글 연결 계약", () => {
  it("useEpisodePostureOverlays: 폴리곤과 콜아웃이 showMilitaryExercises 하나로 함께 꺼진다", () => {
    const src = read("components/globe/hooks/useEpisodePostureOverlays.ts");
    expect(src).toContain("if (!showMilitaryExercises || combinedMilitaryExercises.length === 0) return [];");
    expect(src).toContain("showMilitaryExercises\n        ? militaryExerciseHtmlMarkers(displayMilitaryExercises, { zoom: mapZoom })");
    expect(src).toContain("[displayMilitaryExercises, mapZoom, showMilitaryExercises]");
  });

  it("마커 클릭은 훈련 브리프를 열고, 언어를 마커에 넘긴다", () => {
    const src = read("components/globe/markers/createDashboardHtmlOverlayElement.ts");
    expect(src).toContain("createMilitaryExerciseMarkerElement(\n      item,\n      deps.labelLanguage === \"en\" ? \"en\" : \"ko\"");
    expect(src).toContain("buildExerciseBriefingContent(exercise");
    expect(src).toContain("deps.setExerciseBriefing(brief)");
  });

  it("콜아웃 마커는 에너지 시설 이상신호와 같은 양식(14px 핀 + 작은 모노 칩)을 쓴다", () => {
    const src = read("lib/militaryExerciseMarkers.ts");
    expect(src).toContain("width:14px");
    expect(src).toContain("height:14px");
    expect(src).toContain("font-size:11px");
    expect(src).toContain("background:rgba(22,22,22,0.92)");
    expect(src).toContain("left:20px");
    // 구분 뱃지·참여국·기간·원문 출처 화살표
    expect(src).toContain("↗");
    expect(src).toContain("badge");
  });

  it("레이어 패널에 군사 훈련 구역 토글이 있다", () => {
    const panel = read("components/globe/hooks/useLayerPanelCategories.tsx");
    expect(panel).toContain('id: "military-exercises"');
    expect(panel).toContain("checked: layerPrefs.showMilitaryExercises");
    expect(panel).toContain("onChange: setShowMilitaryExercises");
    const prefKeys = read("lib/layerItemPrefKeys.ts");
    expect(prefKeys).toContain('"military-exercises": "showMilitaryExercises"');
  });

  it("기본값은 켜짐, 첫 화면 히어로와 레이어 캡 유지 순위에도 들어간다", () => {
    const prefs = read("lib/layerPrefs.ts");
    expect(prefs).toContain("showMilitaryExercises: true");
    const first = read("lib/firstScreenLayers.ts");
    expect(first).toContain("showMilitaryExercises: true");
    const cap = read("lib/layerExclusiveCap.ts");
    expect(cap).toContain('"showMilitaryExercises"');
    // 인텔/지형 모드 토글은 베이스맵만 바꾸고 오버레이를 거르지 않는다
    const chips = read("components/globe/ExternalLayerChips.tsx");
    expect(chips).not.toContain("showMilitaryExercises");
  });

  it("호버 카드는 훈련 구분색·국가·기간·출처를 행으로 보여 준다", () => {
    const hover = read("components/globe/hooks/useHoverCard.ts");
    expect(hover).toContain("militaryExerciseHoverRows(exerciseHit, lang)");
    expect(hover).toContain("tone: domain");
    const card = read("components/globe/MilitaryZoneHoverCard.tsx");
    expect(card).toContain('tone = "amber"');
    expect(card).toContain("cyan-400");
    expect(card).toContain("amber-400");
    expect(card).toContain("violet-400");
  });
});
