import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { InfraSubTabs } from "@/components/globe/InfraSubTabs";
import { TopModeSwitcher } from "@/components/globe/TopModeSwitcher";
import { applyGlobeMode } from "@/lib/globeModes";
import { DEFAULT_INFRA_SUB_TAB } from "@/lib/infraSubTabs";
import { DEFAULT_LAYER_PREFS } from "@/lib/layerPrefs";

const read = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");

function tabsHtml(active: "cables-energy" | "maritime" | "both" = "cables-energy", lang: "ko" | "en" = "ko"): string {
  return renderToStaticMarkup(
    createElement(InfraSubTabs, { lang, active, onSelect: () => undefined }),
  ).replace(/<!-- -->/g, "");
}

describe("InfraSubTabs — 4 인프라 안쪽 서브 탭 3개", () => {
  it("케이블·에너지 · 해상·항로 · 함께 보기 세 탭이 이 순서로 선다", () => {
    const out = tabsHtml();
    expect(out).toContain("data-infra-subtabs");
    expect(out).toContain('role="tablist"');
    expect(out.indexOf('data-infra-subtab="cables-energy"')).toBeLessThan(out.indexOf('data-infra-subtab="maritime"'));
    expect(out.indexOf('data-infra-subtab="maritime"')).toBeLessThan(out.indexOf('data-infra-subtab="both"'));
    expect(out).toContain("케이블·에너지");
    expect(out).toContain("해상·항로");
    expect(out).toContain("함께 보기");
  });

  it("활성 탭 하나만 aria-selected=true 이고 aria-selected·role=tab 이다", () => {
    const out = tabsHtml("cables-energy");
    const selected = out.match(/aria-selected="true"/g) ?? [];
    expect(selected.length).toBe(1);
    const firstTab = out.slice(out.indexOf('data-infra-subtab="cables-energy"'), out.indexOf('data-infra-subtab="maritime"'));
    expect(firstTab).toContain('aria-selected="true"');
    expect(firstTab).toContain('role="tab"');
    expect(firstTab).toContain('data-infra-subtab-active="1"');
    const maritime = tabsHtml("maritime");
    const maritimeBtn = maritime.slice(maritime.indexOf('data-infra-subtab="maritime"'), maritime.indexOf('data-infra-subtab="both"'));
    expect(maritimeBtn).toContain('aria-selected="true"');
    const both = tabsHtml("both");
    expect(both.slice(both.indexOf('data-infra-subtab="both"'))).toContain('aria-selected="true"');
  });

  it("영어 화면에서는 영어 이름만 쓴다(한글 누수 0)", () => {
    const out = tabsHtml(DEFAULT_INFRA_SUB_TAB, "en");
    expect(out).toContain("Cables &amp; energy");
    expect(out).toContain("Maritime &amp; lanes");
    expect(out).toContain("Both");
    expect(out).not.toMatch(/[가-힣]/);
  });

  it("기본값은 케이블·에너지다", () => {
    expect(DEFAULT_INFRA_SUB_TAB).toBe("cables-energy");
  });
});

describe("TopModeSwitcher — 4 인프라일 때만 서브 탭이 스위처 바로 아래에 선다", () => {
  function switchHtml(selectedMode: "observe" | "tactical" | "trader" | "prediction" | null, withSubTabs = true): string {
    return renderToStaticMarkup(
      createElement(TopModeSwitcher, {
        lang: "ko",
        prefs: DEFAULT_LAYER_PREFS,
        selectedMode,
        onSelectMode: () => undefined,
        ...(withSubTabs ? { infraSubTab: "cables-energy" as const, onSelectInfraSubTab: () => undefined } : {}),
      }),
    ).replace(/<!-- -->/g, "");
  }

  it("4 인프라 활성이면 서브 탭 3개가 모드 스위처 뒤(아래)에 붙는다", () => {
    const out = switchHtml("observe");
    expect(out).toContain("data-top-mode-switcher");
    expect(out).toContain("data-infra-subtabs");
    // 상단 4모드 버튼 뒤에 서브 탭 줄이 온다 — 스위처 바로 아래
    expect(out.indexOf("data-top-mode-option=\"observe\"")).toBeLessThan(out.indexOf("data-infra-subtabs"));
    expect(out).toContain('data-infra-subtab="cables-energy"');
    expect(out).toContain('data-infra-subtab="maritime"');
    expect(out).toContain('data-infra-subtab="both"');
  });

  it("1 시장 · 2 예측 · 3 전황에서는 서브 탭을 그리지 않는다", () => {
    for (const mode of ["trader", "prediction", "tactical"] as const) {
      expect(switchHtml(mode), mode).not.toContain("data-infra-subtabs");
    }
  });

  it("selectedMode 없이 레이어 값만으로도 4 인프라(기본 케이블·에너지)면 서브 탭이 선다", () => {
    const out = renderToStaticMarkup(
      createElement(TopModeSwitcher, {
        lang: "ko",
        prefs: applyGlobeMode(DEFAULT_LAYER_PREFS, "observe"),
        selectedMode: null,
        onSelectMode: () => undefined,
        infraSubTab: "cables-energy" as const,
        onSelectInfraSubTab: () => undefined,
      }),
    ).replace(/<!-- -->/g, "");
    expect(out).toContain('data-active-globe-mode="observe"');
    expect(out).toContain("data-infra-subtabs");
  });
});

describe("배선 — 대시보드가 서브 탭 프리셋·자동 확대 가드를 거쳐 연결한다", () => {
  const dashboard = read("../GlobeDashboard.tsx");

  it("TopModeSwitcher에 infraSubTab·onSelectInfraSubTab을 넘기고, 탭 전환은 togglePref 경로로 적용한다", () => {
    expect(dashboard).toContain("infraSubTab={infraSubTab}");
    expect(dashboard).toContain("onSelectInfraSubTab={applyInfraSubTab}");
    expect(dashboard).toContain("infraSubTabToggleUpdates(current, tab)");
    expect(dashboard).toContain("setInfraSubTab(DEFAULT_INFRA_SUB_TAB)");
  });

  it("서브 탭 전환도 프리셋이다 — 우크라 자동 확대 가드(globeRegionAutoZoom)를 지난다", () => {
    const start = dashboard.indexOf("const applyInfraSubTab = useCallback(");
    expect(start).toBeGreaterThan(0);
    const end = dashboard.indexOf("\n  );", start);
    const body = dashboard.slice(start, end);
    expect(body).toContain("syncRegionZoomPrevForInfraSubTab");
    expect(body).not.toMatch(/location|reload|router\.|window\.open|href/);
  });

  it("관측 모드로 돌아올 때(지형 → 인텔) 지금 서브 탭 프리셋을 그대로 씌운다", () => {
    expect(dashboard).toContain("applyInfraSubTabToPrefs(");
  });

  it("TopModeSwitcher 소스가 4 인프라에서만 서브 탭을 그린다", () => {
    const src = read("./TopModeSwitcher.tsx");
    expect(src).toContain("InfraSubTabs");
    expect(src).toContain('activeMode === "observe"');
    expect(src).toContain("onSelectInfraSubTab");
  });
});
