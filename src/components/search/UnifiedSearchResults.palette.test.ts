import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { UnifiedSearchResults } from "@/components/search/UnifiedSearchResults";
import { searchCommandPaletteActions } from "@/lib/commandPaletteActions";
import type { UnifiedResult } from "@/lib/unifiedSearch";

const read = (rel: string) => readFileSync(join(__dirname, "..", "..", rel), "utf8");

const EMPTY_RESULTS: UnifiedResult = { place: [], news: [], doc: [], market: [], command: [] };

function renderPalette(query: string, en: boolean, options?: { withActions?: boolean }) {
  const actions = options?.withActions === false ? [] : searchCommandPaletteActions(query);
  return renderToStaticMarkup(
    createElement(UnifiedSearchResults, {
      query,
      en,
      results: EMPTY_RESULTS,
      keywordSuggestions: [],
      actions,
      onPick: () => {},
      onPickAction: () => {},
    }),
  );
}

describe("⌘K 커맨드 팔레트 — 결과 판 UI", () => {
  it("빈 검색창을 열면 빠른 실행 추천 액션이 맨 위에 뜨고, 첫 항목이 선택 하이라이트된다", () => {
    const html = renderPalette("", false);
    expect(html).toContain("data-palette-actions");
    expect(html).toContain("빠른 실행");
    expect(html).toContain('data-palette-action="ukmto-a4"');
    expect(html).toContain("최신 UKMTO 피격 A4 보기");
    // 추천 5~6개
    const actionRows = html.match(/data-palette-action=/g) ?? [];
    expect(actionRows.length).toBeGreaterThanOrEqual(5);
    expect(actionRows.length).toBeLessThanOrEqual(6);
    // 우측 힌트 태그
    expect(html).toContain("data-palette-hint");
    expect(html).toContain("UKMTO");
    expect(html).toContain("LITE");
    // 첫 항목 하이라이트 링 + aria-selected + aria-activedescendant용 옵션 id
    expect(html).toContain('id="unified-option-action-ukmto-a4"');
    expect(html).toContain('aria-selected="true"');
    expect(html).toContain('data-active="true"');
    expect(html).toContain("ring-cv-amber");
    // 빈 검색어에서는 통합 검색 탭을 그리지 않는다
    expect(html).not.toContain('data-unified-tab="all"');
  });

  it("하단에 slim 키보드 안내 바가 고정 표시된다(한국어)", () => {
    const html = renderPalette("", false);
    expect(html).toContain("data-palette-footer");
    expect(html).toContain("↑↓ 이동 · Enter 실행 · Esc 닫기");
  });

  it("영어 화면에는 영어 키보드 안내 바와 영어 라벨이 나온다", () => {
    const html = renderPalette("", true);
    expect(html).toContain("↑↓ Navigate · Enter Run · Esc Close");
    expect(html).toContain("Open latest UKMTO attack A4");
    expect(html).toContain("Quick actions");
  });

  it("검색어가 있으면 빠른 실행 섹션이 기존 통합 검색 탭보다 위에 붙는다", () => {
    const html = renderPalette("호르무즈", false);
    expect(html).toContain('data-palette-action="ukmto-a4"');
    expect(html).toContain('data-unified-tab="all"');
    expect(html.indexOf("data-palette-actions")).toBeLessThan(html.indexOf('data-unified-tab="all"'));
    expect(html).toContain("↑↓ 이동 · Enter 실행 · Esc 닫기");
  });

  it("맞는 액션이 없어도 기존 검색 결과 판과 안내 바는 그대로다", () => {
    const html = renderPalette("zzzzqqqq", false, { withActions: false });
    expect(html).not.toContain("data-palette-action=");
    expect(html).toContain('data-unified-tab="all"');
    expect(html).toContain("data-palette-footer");
  });
});

describe("⌘K 커맨드 팔레트 — 키보드·배지 배선", () => {
  it("검색 입력이 combobox·aria-activedescendant로 선택 항목을 알린다", () => {
    const nav = read("components/HoverNav.tsx");
    expect(nav).toContain('role="combobox"');
    expect(nav).toContain("aria-activedescendant={paletteOpen && activeDescendant ? activeDescendant : undefined}");
    expect(nav).toContain("aria-controls=\"unified-search-listbox\"");
    expect(nav).toContain("onActiveIdChange={setActiveDescendant}");
    const panel = read("components/search/UnifiedSearchResults.tsx");
    expect(panel).toContain('id="unified-search-listbox"');
    expect(panel).toContain("onActiveIdChange?.(activeId)");
  });

  it("↑↓ 선택 · Enter 실행 · Esc 닫기가 입력 키보드 핸들러에 연결돼 있다", () => {
    const nav = read("components/HoverNav.tsx");
    expect(nav).toContain('event.key === "ArrowDown" || event.key === "ArrowUp"');
    expect(nav).toContain("resultsRef.current?.moveActive(");
    expect(nav).toContain('event.key === "Enter" && paletteOpen');
    expect(nav).toContain("resultsRef.current?.runActive()");
    expect(nav).toContain('event.key === "Escape"');
    expect(nav).toContain("closePalette()");
    expect(nav).toContain("event.key.toLowerCase() === \"k\"");
    expect(nav).toContain("event.key === \"/\"");
    const panel = read("components/search/UnifiedSearchResults.tsx");
    expect(panel).toContain("moveActive(delta: number)");
    expect(panel).toContain("runActive()");
  });

  it("검색 트리거 버튼에 ⌘K / Ctrl+K 배지가 있고 터치 전용 모바일(compact)에서는 숨긴다", () => {
    const nav = read("components/HoverNav.tsx");
    expect(nav).toContain("data-search-kbd-trigger");
    expect(nav).toContain("data-search-kbd-badge");
    expect(nav).toContain('isMac ? "⌘K" : "Ctrl+K"');
    expect(nav).toContain("${compact ? \"hidden\" : \"hidden shrink-0 sm:inline-flex\"}");
  });

  it("실제 핸들러가 있는 액션만 HoverNav로 넘어간다 — 가짜 액션 0건", () => {
    const chrome = read("components/globe/DashboardTopChrome.tsx");
    expect(chrome).toContain("paletteActionHandlers={paletteActionHandlers}");
    for (const id of [
      "ukmto-a4",
      "toggle-basemap",
      "toggle-lite",
      "toggle-language",
      "open-leadership",
      "open-prediction-market",
      "open-corporate-news",
      "open-signal-desk",
    ]) {
      expect(chrome).toContain(`handlers["${id}"]`);
    }
    expect(chrome).toContain("if (onUltraLiteToggle && !isCompactUi)");
    const nav = read("components/HoverNav.tsx");
    expect(nav).toContain('typeof paletteActionHandlers?.[def.id] !== "function"');
    expect(nav).toContain('if (def.id === "toggle-lite" && compact) continue;');
    expect(nav).toContain("const run = paletteActionHandlers?.[action.id];");
  });

  it("GlobeDashboard가 각 액션을 실제 기존 핸들러에 연결한다", () => {
    const shell = read("components/GlobeDashboard.tsx");
    expect(shell).toContain("openUkmtoAlertA4(latestUkmtoIncident)");
    expect(shell).toContain("sortUkmtoForDesk(ukmtoIncidents)[0]");
    expect(shell).toContain("onOpenUkmtoAlertA4={latestUkmtoIncident ? onOpenLatestUkmtoA4Stable : undefined}");
    expect(shell).toContain("handleBasemapModeChange(basemapMode === \"terrain\" ? \"intel\" : \"terrain\")");
    expect(shell).toContain("setLabelLanguage(labelLanguage === \"en\" ? \"ko\" : \"en\")");
    expect(shell).toContain("openIntelSheet({ tab: \"corporate\" })");
    expect(shell).toContain('openIntelSheet({ tab: "corporate" })');
    expect(shell).toContain("setDeskInboxOpen(true)");
    expect(shell).toContain("onToggleBasemap={onToggleBasemapStable}");
    expect(shell).toContain("onToggleLanguage={onToggleLanguageStable}");
    expect(shell).toContain("onOpenCorporateNews={onOpenCorporateNewsStable}");
    expect(shell).toContain("onOpenSignalDesk={onOpenSignalDeskStable}");
    // 2026-12-26 대개편: 하단 서랍 상위 탭이 넷으로 바뀌어 openIntelSheet 의 tab 도 공용 타입 IntelSheetTab 을 쓴다
    expect(shell).toContain("tab?: IntelSheetTab;");
    expect(shell).toContain("type IntelSheetTab");
  });
});
