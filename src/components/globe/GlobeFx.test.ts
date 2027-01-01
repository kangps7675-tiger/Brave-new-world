import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { GlobeFxHudView } from "./GlobeFxHud";

const layer = readFileSync("src/components/globe/GlobeFxLayer.tsx", "utf8");
const hud = readFileSync("src/components/globe/GlobeFxHud.tsx", "utf8");
const dashboard = readFileSync("src/components/GlobeDashboard.tsx", "utf8");
const mapView = readFileSync("src/components/MapGlobeView.tsx", "utf8");
const watchers = readFileSync("src/components/globe/DashboardWatchers.tsx", "utf8");

describe("지구본 연출 배선", () => {
  it("레이어는 state·Source·Layer 컴포넌트 없이 지도 API만 쓴다(리렌더 차단)", () => {
    expect(layer).not.toMatch(/useState|useReducer/);
    expect(layer).not.toMatch(/<Source|<Layer/);
    expect(layer).toContain("setData");
    expect(layer).toContain("enabled = true");
    expect(layer).toContain("lite = false");
  });
  it("그릴 게 없으면 루프가 멈추고 숨은 탭에서는 그리지 않는다", () => {
    expect(layer).toContain("fxNextGapMs");
    expect(layer).toContain("document.hidden");
  });
  it("자전은 사용자 조작·창·약한 기기에서 멈춘다", () => {
    for (const s of ["pointerdown", "wheel", "keydown", "canIdleSpin", "BLOCKER_SELECTOR", "map.isMoving()"]) {
      expect(layer).toContain(s);
    }
  });
  it("대시보드는 쓰기만 하고 상태를 만들지 않는다", () => {
    expect(dashboard).toContain("emitGlobeFxArrivals(");
    expect(dashboard).not.toMatch(/useState[^\n]*GlobeFx/);
  });
  it("지도와 표시줄에 한 번씩만 붙는다", () => {
    expect(mapView.match(/<GlobeFxLayer/g)).toHaveLength(1);
    expect(watchers.match(/<GlobeFxHud/g)).toHaveLength(1);
    expect(hud).toContain("memo(");
  });
});

describe("자동 카메라·위치 소리·마우스 반응 배선", () => {
  it("자동 카메라는 기본이 꺼짐이고 사용자가 단추로 켠다", () => {
    expect(layer).toContain("readAutoCamera()");
    expect(layer).toContain("shouldAutoCamera");
    expect(layer).toContain("easeTo");
    expect(hud).toContain("writeAutoCamera");
    expect(hud).toContain("data-globe-fx-camera");
  });
  it("경보급만 위치 소리를 내고 약한 기기는 내지 않는다", () => {
    expect(layer).toContain("playFxPanPing");
    expect(layer).toMatch(/event\.sev >= 3 && !lite/);
  });
  it("마우스 반응은 저장소를 구독하고 가장 가까운 사건이 바뀔 때만 다시 그린다", () => {
    expect(layer).toContain("subscribeHoverStore");
    expect(layer).toContain("nearestFxEvent");
    expect(layer).toContain("if (next === hoverId) return;");
  });
  it("판정 막대 숫자는 바뀔 때 굴러간다", () => {
    const desk = readFileSync("src/components/globe/LiveFlashDesk.tsx", "utf8");
    expect(desk).toContain("data-flash-verdict-count");
    expect(desk).toContain("cv-legend-roll");
  });
});

describe("추가 연출 배선(9종 + 상시 리듬)", () => {
  it("지진·열점 물결과 발사지→착탄지 호, 해협·전선·케이블 흐름을 저장소 구독으로만 받는다", () => {
    for (const s of [
      "subscribeFxWaves",
      "subscribeFxArcs",
      "subscribeGlobeFxStraitFlows",
      "subscribeGlobeFxFrontlines",
      "subscribeGlobeFxFlowPaths",
    ]) {
      expect(layer).toContain(s);
    }
    expect(layer).toContain("buildFxWaveFeatures");
    expect(layer).toContain("buildFxArcFeatures");
    expect(layer).toContain("buildStraitFlowFeatures");
    expect(layer).toContain("buildFrontlineFlowFeatures");
    expect(layer).toContain("buildFlowPathFeatures");
  });
  it("항공기·선박 꼬리는 별도 선 레이어로 그린다", () => {
    expect(layer).toContain("TAIL_SOURCE_ID");
    expect(layer).toContain("TAIL_LAYER_ID");
    expect(layer).toContain("subscribeGlobeFxTrafficTails");
    expect(layer).toContain("buildTrafficTailFeatures");
  });
  it("시세 칩은 실제 좌표를 지도 좌표(map.project)로 옮겨 띄우고 언마운트 때 걷는다", () => {
    expect(layer).toContain("subscribeFlashAlert");
    expect(layer).toContain("fxChipFromAlert");
    expect(layer).toContain("map.project");
    expect(layer).toContain("for (const el of [...chips]) removeChip(el)");
    expect(layer).toContain("data-globe-fx-chip");
  });
  it("하이라이트 투어는 24시간 기록을 쓰고 사용자 조작·모달에서 멈춘다", () => {
    for (const s of [
      "subscribeVerdictUpgrades",
      "recordHighlightFromUpgrade",
      "planHighlightTour",
      "subscribeHighlightTour",
      "stopTour(true)",
      "setHighlightTourEnabled(false)",
    ]) {
      expect(layer).toContain(s);
    }
  });
  it("약한 기기·모션 줄이기 가드는 모든 새 연출에 걸려 있다", () => {
    expect(layer).toContain("{ lite, reduced }");
    expect(layer).toContain("if (!lite && !reduced)");
    expect(layer).toContain("document.hidden");
    expect(layer).toContain("zoomend");
  });
  it("전선 지오데이터는 MapGlobeView가 실제 전선 GeoJSON을 넘긴다", () => {
    expect(mapView).toContain("<GlobeFxLayer enabled lite={liteMode} frontline={ukraineMicroGeoJson} />");
    expect(layer).toContain("setGlobeFxFrontlines(frontline)");
  });
  it("지구본 피드 동기화는 실제 피드만 받아 저장소로 보낸다", () => {
    const feed = readFileSync("src/components/globe/GlobeFxFeedSync.tsx", "utf8");
    for (const s of ["observeSourceWaves", "computeStraitFlows", "collectTrafficTails", "setGlobeFxFlowPaths"]) {
      expect(feed).toContain(s);
    }
    expect(feed).toContain("if (waves.length > 0 && !document.hidden)");
    expect(dashboard).toContain("<GlobeFxFeedSync");
  });
});

describe("카운터 표시줄", () => {
  it("받은 건이 없으면 아무것도 그리지 않는다", () => {
    expect(renderToStaticMarkup(createElement(GlobeFxHudView, { stats: { total: 0, confirmedUp: 0, recent: 0, lastAt: 0 }, en: false }))).toBe("");
  });
  it("건수와 단계 색을 싣는다", () => {
    const html = renderToStaticMarkup(createElement(GlobeFxHudView, { stats: { total: 9, confirmedUp: 2, recent: 7, lastAt: Date.now() - 12_000 }, en: false }));
    expect(html).toContain('data-heat="hot"');
    expect(html).toContain("최근 10분");
    expect(html).toContain(">7<");
    expect(html).toContain("확인으로 오름");
  });
  it("하이라이트 기록이 있을 때만 투어 단추를 싣는다", () => {
    const stats = { total: 3, confirmedUp: 1, recent: 1, lastAt: 1 };
    const off = renderToStaticMarkup(createElement(GlobeFxHudView, { stats, en: false, onToggleTour: () => undefined }));
    expect(off).not.toContain("data-globe-fx-tour");
    const on = renderToStaticMarkup(
      createElement(GlobeFxHudView, { stats, en: false, tourAvailable: true, tourOn: true, onToggleTour: () => undefined }),
    );
    expect(on).toContain('data-globe-fx-tour="on"');
    expect(on).toContain("하이라이트 투어");
  });
});
