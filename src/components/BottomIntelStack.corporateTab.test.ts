import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  IntelNewsSheet,
  NewsStreamProvider,
} from "@/components/BottomIntelStack";
import type { BreakingFeedEntry } from "@/lib/news/breakingFeed";

/**
 * 하단 서랍 「트레이딩」 — [기업] 알약.
 * 2026-12-26 대개편: 상위 탭은 트레이딩(기본)·시그널·자료·보고서·원문 넷이고,
 * 「기업」은 트레이딩 안쪽 알약이다. 그 알약을 고르면 핵심 섹터 기업 뉴스 패널을 따로 그린다.
 */

const entries: BreakingFeedEntry[] = [
  {
    id: "verified-1",
    title: "Strait of Hormuz closed after tanker seizure",
    kind: "verified",
    theater: "middle-east",
    source: "Reuters",
    summary: "Tanker traffic halted.",
    at: Date.parse("2026-12-21T09:00:00Z"),
    url: "https://example.com/1",
    priority: 60,
  },
];

function renderSheet(initialIntelTab?: "trading" | "signal" | "corporate" | "reports" | "original"): string {
  return renderToStaticMarkup(
    createElement(
      NewsStreamProvider,
      {
        visible: false,
        theaterFilter: "all",
        onTheaterFilterChange: () => undefined,
        extraFeedEntries: entries,
      },
      createElement(IntelNewsSheet, {
        open: true,
        onClose: () => undefined,
        ...(initialIntelTab ? { initialIntelTab } : {}),
      }),
    ),
  );
}

describe("하단 서랍 — 트레이딩 · [기업] 알약", () => {
  it("상위 탭은 트레이딩·시그널·자료·보고서·원문 넷이고, 트레이딩 안에 [기업] 알약이 있다", () => {
    const html = renderSheet();
    expect(html).toContain("data-intel-primary-tab=\"trading\"");
    expect(html).toContain("data-intel-primary-tab=\"signal\"");
    expect(html).toContain("data-intel-primary-tab=\"reports\"");
    expect(html).toContain("data-intel-primary-tab=\"original\"");
    // 옛 속보 피드(news) 탭은 기본 탭에서 빠졌다
    expect(html).not.toContain("data-intel-sheet-tab=\"news\"");
    // 트레이딩 알약 줄 — 기본은 시장·거시, [기업] 알약이 함께 선다
    expect(html).toContain("data-intel-pill-row=\"trading\"");
    expect(html).toContain('data-intel-sheet-tab="corporate"');
    expect(html).toContain(">기업<");
    expect(html).toContain('aria-selected="true" data-intel-pill="market-macro"');
    // 기본 화면에 핵심 기업 패널이 끼어들지 않는다
    expect(html).not.toContain("data-core-company-news-panel");
    expect(html).not.toContain("data-core-company-news-row");
  });

  it("[기업] 알약을 고르면 핵심 섹터 기업 뉴스 패널이 열린다", () => {
    const html = renderSheet("corporate");
    expect(html).toContain("data-core-company-news-panel");
    expect(html).toContain('data-core-company-news-status="loading"');
    expect(html).toContain("핵심 섹터 기업 뉴스");
    // 트레이딩 안쪽 알약 [기업]이 켜진다
    expect(html).toMatch(/aria-selected="true"[^>]*data-intel-sheet-tab="corporate"|data-intel-sheet-tab="corporate"[^>]*aria-selected="true"/);
  });

  it("기본 탭 상태·openNewsPanel 기본값은 trading이고, [기업] 패널은 시트가 열렸을 때만 active다", () => {
    const source = readFileSync(join(__dirname, "BottomIntelStack.tsx"), "utf8");
    expect(source).toContain('| "corporate"');
    expect(source).toContain('initialIntelTab = "trading"');
    expect(source).toContain('tab: IntelSheetTab = "trading"');
    expect(source).toContain("CoreCompanyNewsPanel");
    expect(source).toContain("active={open && !suppressed}");
    // [기업] 알약은 지정학 시트(트레이딩)에만 붙는다(경제 모드 탭에는 넣지 않는다)
    const tabBar = source.slice(source.indexOf("function IntelSheetTabBar"), source.indexOf("type IntelNewsSheetProps"));
    expect(tabBar).toContain('primaryBtn("trading"');
    expect(tabBar.slice(tabBar.indexOf("if (economyMode)"), tabBar.indexOf("const primaryBtn"))).not.toContain("corporate");
    // 옛 이름 corporate는 트레이딩 알약으로 매핑된다
    expect(source).toContain('case "corporate":');
  });

  it("핵심 기업 뉴스는 기본 속보 피드·플래시로 흘러들지 않는다", () => {
    const source = readFileSync(join(__dirname, "BottomIntelStack.tsx"), "utf8");
    // 뉴스 스트림 Provider(속보 피드 합치기)에는 핵심 기업 뉴스를 넣지 않는다
    const provider = source.slice(
      source.indexOf("export function NewsStreamProvider"),
      source.indexOf("type IntelCompactBarProps"),
    );
    expect(provider).not.toContain("CoreCompanyNewsPanel");
    expect(provider).not.toContain("company-news/core");
    expect(provider).not.toContain("CORE_SECTOR");
    // 플래시(속보 알림) 문구·판정을 새로 만들지 않는다 — 기존 시장 플래시 트리거 그대로
    const panelSource = readFileSync(join(__dirname, "CoreCompanyNewsPanel.tsx"), "utf8");
    expect(panelSource).not.toMatch(/breakingFlash|emitBreakingDispatchSound|flashHero/i);
  });
});
