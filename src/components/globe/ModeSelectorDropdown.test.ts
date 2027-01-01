import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ModeSelectorDropdown } from "@/components/globe/ModeSelectorDropdown";
import { applyGlobeMode } from "@/lib/globeModes";
import { DEFAULT_LAYER_PREFS } from "@/lib/layerPrefs";

const read = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");

function render(overrides: Partial<Parameters<typeof ModeSelectorDropdown>[0]> = {}) {
  return renderToStaticMarkup(
    createElement(ModeSelectorDropdown, {
      lang: "ko",
      prefs: DEFAULT_LAYER_PREFS,
      onSelectMode: () => {},
      basemapMode: "intel",
      onBasemapModeChange: () => {},
      ...overrides,
    }),
  );
}

describe("「모드 선택 ▸」 버튼 (닫힌 상태)", () => {
  it("단독 버튼에 '모드 선택 ▸' 라벨과 닫힘 상태가 실린다", () => {
    const html = render();
    expect(html).toContain("data-mode-selector");
    expect(html).toContain("data-mode-selector-button");
    expect(html).toContain("모드 선택");
    expect(html).toContain("▸");
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('aria-haspopup="dialog"');
    expect(html).toContain('aria-controls="globe-mode-popover"');
    // 닫혀 있으면 팝오버는 그리지 않는다
    expect(html).not.toContain("data-mode-selector-popover");
    expect(html).not.toContain("data-mode-preset");
  });

  it("프리셋에 맞는 상태면 그 모드를 점으로 표시하고, 직접 맞춘 상태면 custom이다", () => {
    expect(render()).toContain('data-active-globe-mode="custom"');
    const tactical = render({ prefs: applyGlobeMode(DEFAULT_LAYER_PREFS, "tactical") });
    expect(tactical).toContain('data-active-globe-mode="tactical"');
    expect(tactical).toContain("bg-cv-amber");
    expect(tactical).toContain("현재 전황");
    expect(render({ prefs: applyGlobeMode(DEFAULT_LAYER_PREFS, "trader") })).toContain('data-active-globe-mode="trader"');
    // 보드가 열려 있는 동안 레이어 값이 달라도 selectedMode(trader)로 표시한다
    expect(render({ prefs: DEFAULT_LAYER_PREFS, selectedMode: "trader" })).toContain('data-active-globe-mode="trader"');
    expect(render({ prefs: DEFAULT_LAYER_PREFS, selectedMode: "trader" })).toContain("현재 시장");
    // 「2 예측」도 selectedMode·프리셋 양쪽으로 표시된다
    expect(render({ prefs: DEFAULT_LAYER_PREFS, selectedMode: "prediction" })).toContain('data-active-globe-mode="prediction"');
    expect(render({ prefs: applyGlobeMode(DEFAULT_LAYER_PREFS, "prediction") })).toContain("현재 예측");
    expect(render({ prefs: applyGlobeMode(DEFAULT_LAYER_PREFS, "observe") })).toContain('data-active-globe-mode="observe"');
    expect(render({ prefs: applyGlobeMode(DEFAULT_LAYER_PREFS, "observe") })).toContain("현재 인프라");
  });

  it("3 전황 · 4 인프라가 활성이면 버튼 옆에 작은 Mode 03 / Mode 04 표기가 선다 — 조용한 모노스페이스", () => {
    const tactical = render({ prefs: applyGlobeMode(DEFAULT_LAYER_PREFS, "tactical") });
    expect(tactical).toContain('data-mode-code-label="tactical"');
    expect(tactical).toContain("Mode 03 · 전황");
    expect(tactical).toContain("pointer-events-none absolute left-full");
    const observe = render({ prefs: applyGlobeMode(DEFAULT_LAYER_PREFS, "observe") });
    expect(observe).toContain('data-mode-code-label="observe"');
    expect(observe).toContain("Mode 04 · 인프라");
    // 직접 맞춘(custom) 상태에는 모드 표기가 없다
    expect(render()).not.toContain("data-mode-code-label");
    // 영문 — Mode 03 · Conflict
    const en = render({ lang: "en", prefs: applyGlobeMode(DEFAULT_LAYER_PREFS, "tactical") });
    expect(en).toContain("Mode 03 · Conflict");
  });

  it("영어 화면에서는 Modes로 쓴다", () => {
    const html = render({ lang: "en" });
    expect(html).toContain(">Modes<");
    expect(html).toContain("Mode selector");
    expect(html).not.toContain("모드 선택");
  });

  it("compact에서는 배너(4.25rem) 아래로 내려 앉고 767px 미만은 바로 아래다", () => {
    const html = render({ compact: true });
    expect(html).toContain("4.25rem");
    expect(html).toContain("max-[767px]:top-");
    expect(html).not.toContain("하단 바"); // 주석이 아니라 클래스만 본다 — 아래 배선 검사와 별개
  });
});

describe("팝오버 구성과 배선", () => {
  const src = read("./ModeSelectorDropdown.tsx");

  it("목적별 모드 4개와 금융|물리 구분선 · 바탕 지도 스위치 · 72시간 재생 토글이 팝오버 안에 있다", () => {
    expect(src).toContain("data-mode-selector-popover");
    expect(src).toContain("data-mode-preset={id}");
    expect(src).toContain("GLOBE_MODE_GROUPS.map");
    // 왼쪽 금융(1 시장·2 예측) | 오른쪽 지정학·물리(3 전황·4 인프라) 사이 얇은 구분선
    expect(src).toContain("data-mode-group-divider={group.id}");
    expect(src).toContain("data-mode-group={group.id}");
    expect(src).toContain("role=\"separator\"");
    expect(src).toContain("GLOBE_MODE_HOTKEY_HINT");
    expect(src).toContain("data-mode-basemap-switch");
    expect(src).toContain("data-mode-basemap={id}");
    expect(src).toContain("data-mode-replay-toggle");
    expect(src).toContain("startViinaReplay");
    expect(src).toContain("stopViinaReplay");
    expect(src).toContain("globeViewIntel");
    expect(src).toContain("globeViewTerrain");
    // 기존 칩 줄의 선택자를 겹쳐 쓰지 않는다(e2e가 #external-layer-chips 안에서 찾는다)
    expect(src).not.toContain("data-layer-chip");
    expect(src).not.toContain("data-viina-replay-button");
    expect(src).not.toContain("data-globe-view-mode");
  });

  it("열림/닫힘: 버튼 토글 · Esc · 바깥 클릭 · 항목을 고르면 닫힘", () => {
    expect(src).toContain("setOpen((prev) => !prev)");
    expect(src).toContain("isModeDropdownEscapeKey");
    expect(src).toContain("isOutsideModeDropdown");
    expect(src).toContain("document.addEventListener(\"pointerdown\", onPointerDown)");
    expect(src).toContain("onSelectMode(id);");
    expect(src).toContain("setOpen(false);");
  });

  it("키보드 1/2/3/4는 globeModeHotkeyFromEvent로 판정해 모드를 바꾼다(입력창이면 그 함수가 null)", () => {
    expect(src).toContain("globeModeHotkeyFromEvent(event, event.target, document.activeElement)");
    expect(src).toContain("event.preventDefault();");
    expect(src).toContain("selectMode(mode);");
    // 클릭과 단축키가 같은 길(selectMode)을 쓴다
    expect(src).toContain("const selectMode = useCallback(");
    expect(src).toContain("selectMode(id);");
  });

  it("모드 전환 피드백은 1.3초 HUD 토스트가 맡는다 — 드롭다운은 옛 모드 1줄 토스트를 띄우지 않는다", () => {
    expect(src).not.toContain("pushGlobeModeNotice({ ko: globeModeToast");
    expect(src).toContain("onSelectMode(id);");
    // 다른 출처(신호 맞춤 안내)의 1줄 안내 상자는 그대로 두고 잠시 뒤 스스로 지운다
    expect(src).toContain("dismissGlobeModeNotice(notice.id)");
    expect(src).toContain("data-mode-toast");
    expect(src).toContain("role=\"status\"");
  });

  it("불투명 터미널 표면 토큰만 쓴다(반투명 배경·blur 없음)", () => {
    expect(src).toContain("bg-cv-termBg");
    expect(src).toContain("border-cv-termLine");
    expect(src).not.toMatch(/backdrop-blur/);
    expect(src).not.toMatch(/bg-cv-termBg\/\d/);
  });
});

describe("GlobeDashboard 배선", () => {
  const dashboard = (read("../GlobeDashboard.tsx") + read("../globe/DashboardMapOverlays.tsx"));

  it("좌측 맨 위에 단독으로 마운트하고, 프리셋 적용은 togglePref 경로를 쓴다", () => {
    expect(dashboard).toContain("<ModeSelectorDropdown");
    expect(dashboard).toContain("onSelectMode={applyGlobeModePreset}");
    expect(dashboard).toContain("basemapMode={basemapMode}");
    expect(dashboard).toContain("onBasemapModeChange={handleBasemapModeChange}");
    expect(dashboard).toContain("const applyGlobeModePreset = useCallback(");
    expect(dashboard).toContain("globeModePatch(modeId)");
    // 왼쪽 세로 독 안에는 넣지 않는다
    expect(dashboard).not.toContain("LeftIconDockItem");
  });

  it("핵심 선행 신호 「지구본에서 보기」에 신호→레이어 연동이 붙어 있다", () => {
    expect(dashboard).toContain("applySignalModeHint({ kind: model.signal.kind");
    expect(dashboard).toContain("applySignalModeHint({");
    expect(dashboard).toContain("recommendModeForSignal(input)");
    expect(dashboard).toContain("missingSignalLayers(peekDraftPrefs(), rec)");
    expect(dashboard).toContain("pushGlobeModeNotice({ ko: `신호 맞춤 · ${rec.ko}`");
    // 기존 flyTo는 그대로 남는다
    expect(dashboard).toContain("unifiedFlyTo(focus.lat, focus.lng, 0.9);");
  });

  it("「핵심 선행 신호」 배너는 모드 버튼 자리를 비워 왼쪽 7.5rem에서 시작한다", () => {
    expect(dashboard).toContain("left: isCompactUi ? \"0.75rem\" : \"7.5rem\"");
  });

  it("모드 전환 1.3초 HUD 토스트를 지구본에 마운트한다", () => {
    expect(dashboard).toContain('import { ModeTransitionHud } from "@/components/globe/ModeTransitionHud"');
    expect(dashboard).toContain("<ModeTransitionHud mode={globeMode} lang={labelLanguage} />");
  });

  it("네 프리셋은 같은 핸들러로 레이어 값만 바꾸고, 페이지를 옮기거나 새로 열지 않는다", () => {
    const start = dashboard.indexOf("const applyGlobeModePreset = useCallback(");
    expect(start).toBeGreaterThan(0);
    const end = dashboard.indexOf("\n  );", start);
    expect(end).toBeGreaterThan(start);
    const body = dashboard.slice(start, end);
    // 관측·전술·트레이더가 같은 길(togglePref 루프)을 쓴다
    expect(body).toContain("globeModePatch(modeId)");
    expect(body).toContain("setPref(key as keyof LayerPrefs, value)");
    // 페이지 리로드·네비게이션을 부르는 줄이 없다 — 관측만 다르게 동작할 코드가 없다
    expect(body).not.toMatch(/location|reload|router\.|window\.open|href/);
    // 모드 선택 팝오버 버튼도 selectMode만 부른다(링크 아님)
    expect(read("./ModeSelectorDropdown.tsx")).toContain("type=\"button\"");
    expect(read("./ModeSelectorDropdown.tsx")).not.toContain("window.location");
  });
});
