import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { TopMenuDropdown } from "@/components/TopMenuDropdown";
import { UtilityChromeMenu } from "@/components/UtilityChromeMenu";
import { FIRST_VISIT_TOUR_STEPS } from "@/lib/firstVisitTour";

const noop = () => {};

function renderMenu(flat: boolean) {
  return renderToStaticMarkup(
    createElement(UtilityChromeMenu, {
      lang: "ko",
      flat,
      menuAlign: "left",
      showProTip: false,
      captureFrame: async () => null,
      onTour: noop,
      onHelp: noop,
      onOpenLayers: noop,
      onOpenSettings: noop,
      onOpenData: noop,
      onOpenControlsGuide: noop,
      onOpenSources: noop,
      onSceneStart: noop,
    }),
  );
}

describe("TopMenuDropdown — 상단 좌측 「메뉴」 버튼", () => {
  it("접힌 채로 메뉴 버튼을 그리고, 펼치기 전에는 창을 포털하지 않는다", () => {
    const html = renderToStaticMarkup(
      createElement(TopMenuDropdown, {
        lang: "ko",
        triggerId: "chrome-menu-peep",
        children: createElement("span", null, "레이어"),
      }),
    );

    expect(html).toContain('id="chrome-menu-peep"');
    expect(html).toContain('aria-haspopup="dialog"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain("메뉴");
    expect(html).not.toContain("레이어");
  });

  it("영문이면 Menu 로 표기한다", () => {
    const html = renderToStaticMarkup(
      createElement(TopMenuDropdown, {
        lang: "en",
        triggerId: "chrome-menu-peep",
        children: createElement("span", null, "layers"),
      }),
    );
    expect(html).toContain("Menu");
    expect(html).not.toContain("메뉴");
  });
});

describe("UtilityChromeMenu flat — 드롭다운 안 항목", () => {
  it("드롭다운 안에서는 자체 프레임·트리거 없이 항목만 그린다", () => {
    const html = renderMenu(true);
    expect(html).not.toContain("utility-chrome-menu-trigger");
    expect(html).not.toContain("max-h-[min(70vh");
    expect(html).toContain("지도에 올릴 것");
    expect(html).toContain("화면 설정");
    expect(html).toContain("데이터·출처");
    expect(html).toContain("조작키");
  });
});

describe("첫 방문 투어 — 메뉴 단계", () => {
  it("메뉴·도움말 단계에서 드롭다운을 펼치고, 버튼 id는 그대로 쓴다", () => {
    const menu = FIRST_VISIT_TOUR_STEPS.find((step) => step.id === "menu")!;
    const help = FIRST_VISIT_TOUR_STEPS.find((step) => step.id === "help")!;
    expect(menu.openMenu).toBe(true);
    expect(help.openMenu).toBe(true);
    expect(menu.targetSelector).toBe("#chrome-menu-peep");
    expect(help.targetSelector).toBe("#chrome-menu-peep");
  });

  it("메뉴 설명이 왼쪽 가장자리 손잡이를 가리키지 않는다", () => {
    const menu = FIRST_VISIT_TOUR_STEPS.find((step) => step.id === "menu")!;
    const help = FIRST_VISIT_TOUR_STEPS.find((step) => step.id === "help")!;
    expect(menu.bodyKo).not.toMatch(/왼쪽 가장자리/);
    expect(help.bodyKo).not.toMatch(/왼쪽 「메뉴」/);
    expect(menu.bodyKo).toMatch(/메뉴/);
  });
});
