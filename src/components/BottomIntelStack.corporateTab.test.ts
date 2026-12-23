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
 * 하단 「속보 피드」 확장 창 — [기업] 탭.
 * 기본 탭은 여전히 지정학 속보 피드(news)이고, [기업] 탭은 핵심 섹터 기업 뉴스 패널을 따로 그린다.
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

function renderSheet(initialIntelTab?: "news" | "corporate"): string {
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

describe("하단 속보 피드 시트 — [기업] 탭", () => {
  it("탭 막대에 [기업] 탭이 있고, 기본 화면은 지정학 속보 피드 그대로다", () => {
    const html = renderSheet();
    expect(html).toContain('data-intel-sheet-tab="corporate"');
    expect(html).toContain(">기업</button>");
    // 기본 탭은 여전히 속보 피드 — 핵심 기업 패널이 끼어들지 않는다
    expect(html).toContain("data-breaking-feed-list");
    expect(html).toContain("Strait of Hormuz closed after tanker seizure");
    expect(html).not.toContain("data-core-company-news-panel");
    expect(html).not.toContain("data-core-company-news-row");
  });

  it("[기업] 탭을 고르면 핵심 섹터 기업 뉴스 패널이 속보 목록 대신 열린다", () => {
    const html = renderSheet("corporate");
    expect(html).toContain("data-core-company-news-panel");
    expect(html).toContain('data-core-company-news-status="loading"');
    expect(html).toContain("핵심 섹터 기업 뉴스");
    // 지정학 속보 목록·전장 칩·등급 토글은 이 탭에 없다
    expect(html).not.toContain("data-breaking-feed-list");
    expect(html).not.toContain("data-breaking-feed-row");
  });

  it("기본 탭 상태·openNewsPanel 기본값은 news이고, [기업] 패널은 시트가 열렸을 때만 active다", () => {
    const source = readFileSync(join(__dirname, "BottomIntelStack.tsx"), "utf8");
    expect(source).toContain('| "corporate"');
    expect(source).toContain("initialIntelTab = \"news\"");
    expect(source).toContain("tab: IntelSheetTab = \"news\"");
    expect(source).toContain("CoreCompanyNewsPanel");
    expect(source).toContain("active={open && !suppressed}");
    // [기업] 탭은 지정학 시트 탭 막대에만 붙는다(경제 모드 탭에는 넣지 않는다)
    const tabBar = source.slice(source.indexOf("function IntelSheetTabBar"), source.indexOf("type IntelNewsSheetProps"));
    expect(tabBar).toContain('onChange("corporate")');
    expect(tabBar.slice(tabBar.indexOf("if (economyMode)"), tabBar.indexOf("return ("))).not.toContain("corporate");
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
