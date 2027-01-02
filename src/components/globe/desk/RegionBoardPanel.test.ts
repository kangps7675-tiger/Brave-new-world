import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { RegionBoardPanel } from "./RegionBoardPanel";

describe("RegionBoardPanel", () => {
  it("자료를 아무것도 못 받은 첫 화면은 여섯 줄 모두 자료 미수신이고 이상 없음을 쓰지 않는다", () => {
    const html = renderToStaticMarkup(createElement(RegionBoardPanel, { en: false, items: [] }));
    expect(html).toContain("data-region-lanes");
    for (const lane of ["sea", "airspace", "aircraft", "ground", "diplomacy", "flash"]) {
      expect(html).toContain(`data-region-lane="${lane}"`);
    }
    expect(html.match(/data-region-lane-state="unknown"/g)?.length).toBe(6);
    expect(html).not.toContain("data-region-lane-state=\"clear\"");
    expect(html).toContain("data-region-empty");
  });

  it("NOTAM·대사관 줄은 준비 중이라고 밝힌다", () => {
    const html = renderToStaticMarkup(createElement(RegionBoardPanel, { en: false, items: [] }));
    expect(html).toContain("NOTAM·GPS 재밍 · 준비 중");
    expect(html).toContain("대사관·여행경보 · 준비 중");
  });

  it("권역 칩이 네 개 서고 영어 화면은 영어 이름을 쓴다", () => {
    const html = renderToStaticMarkup(createElement(RegionBoardPanel, { en: true, items: [] }));
    expect(html.match(/data-region-chip=/g)?.length).toBe(4);
    expect(html).toContain("Middle East theater");
  });

  it("서랍 상위 탭에 연결돼 있고 번역·AI 호출이 없다", () => {
    const drawer = readFileSync("src/components/BottomIntelStack.tsx", "utf8");
    expect(drawer).toContain("<RegionBoardPanel");
    expect(drawer).toContain('primaryBtn("region"');
    const src = readFileSync("src/components/globe/desk/RegionBoardPanel.tsx", "utf8");
    expect(src).not.toMatch(/translate|claude|anthropic/i);
    const logic = readFileSync("src/lib/regionBoard/regionBoard.ts", "utf8");
    expect(logic).not.toMatch(/translate|claude|anthropic|fetch\(/i);
  });
});
