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
    expect(layer).toMatch(/enabled = true, lite = false/);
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

describe("카운터 표시줄", () => {
  it("받은 건이 없으면 아무것도 그리지 않는다", () => {
    expect(renderToStaticMarkup(createElement(GlobeFxHudView, { stats: { total: 0, confirmedUp: 0, recent: 0 }, en: false }))).toBe("");
  });
  it("건수와 단계 색을 싣는다", () => {
    const html = renderToStaticMarkup(createElement(GlobeFxHudView, { stats: { total: 9, confirmedUp: 2, recent: 7 }, en: false }));
    expect(html).toContain('data-heat="hot"');
    expect(html).toContain("최근 10분");
    expect(html).toContain(">7<");
    expect(html).toContain("확인으로 오름");
  });
});
