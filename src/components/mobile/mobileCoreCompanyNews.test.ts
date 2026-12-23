import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  MOBILE_CORE_COMPANY_NEWS_LIMIT,
  MobileMarketAlertsView,
} from "@/components/mobile/MobileMarketAlertsTab";
import type { MarketMacroFeedSnapshot } from "@/lib/news/marketMacroStore";
import type { CoreCompanyNewsItem } from "@/lib/companyNewsCore";

/**
 * 2026-12-23 모바일 홈 「알림」 — 기업 · 핵심 23개사 섹션.
 *  - 핵심 23개사 최신 기업보도(무료 `/api/company-news/core` 재사용)를 제목 + 메타 + [원문 ↗] 2줄 카드로 최대 5건
 *  - 「기업 전체 보기」 버튼 → 전체 목록 시트
 *  - 값이 없거나 실패하면 지어내지 않고 미확인 문구만 둔다
 */

const NOW_ISO = "2026-12-22T09:30:00Z";

function coreItem(over: Partial<CoreCompanyNewsItem> = {}): CoreCompanyNewsItem {
  return {
    id: "core-1",
    ticker: "LMT",
    companyName: "Lockheed Martin Corp",
    sector: "defense",
    title: "Lockheed Martin wins missile defense contract",
    source: "Reuters",
    tier: 1,
    publishedAt: NOW_ISO,
    link: "https://www.reuters.com/business/aerospace-defense/lmt-contract",
    ...over,
  };
}

function macroSnapshot(): MarketMacroFeedSnapshot {
  return {
    fetchedAt: NOW_ISO,
    pending: false,
    items: [],
    urgent: [],
    error: null,
  } as unknown as MarketMacroFeedSnapshot;
}

function renderAlerts(over: Partial<Parameters<typeof MobileMarketAlertsView>[0]> = {}) {
  return renderToStaticMarkup(
    createElement(MobileMarketAlertsView, {
      lang: "ko",
      macro: macroSnapshot(),
      filter: "all",
      onFilterChange: () => {},
      companyNews: [],
      companyNewsState: "ready",
      companyNewsNote: "",
      filingAlerts: [],
      officialRecords: [],
      geopolitics: [],
      coreCompanyNewsState: "ready",
      onOpenCase: () => {},
      onOpenOfficialA4: () => {},
      onRefresh: () => {},
      ...over,
    }),
  );
}

describe("모바일 알림 — 기업 · 핵심 23개사 섹션", () => {
  it("섹션 제목은 「기업 · 핵심 23개사」 — 제목 + 메타 + [원문 ↗] 2줄 카드로 최신 5건만 먼저 보여 준다", () => {
    const items = Array.from({ length: 7 }, (_, i) =>
      coreItem({
        id: `core-${i}`,
        ticker: i === 1 ? "NVDA" : i === 2 ? "XOM" : i === 3 ? "ZIM" : "LMT",
        sector: i === 1 ? "semis" : i === 2 ? "energy" : i === 3 ? "shipping" : "defense",
        title: `Core company headline ${i + 1}`,
      }),
    );
    const html = renderAlerts({ coreCompanyNews: items });

    expect(html).toContain("data-mobile-alert-core-section");
    expect(html).toContain("기업 · 핵심 23개사");
    // 최대 5건만 먼저
    expect(MOBILE_CORE_COMPANY_NEWS_LIMIT).toBe(5);
    expect((html.match(/data-mobile-alert-core-item=/g) ?? []).length).toBe(5);
    expect(html).toContain("Core company headline 1");
    expect(html).not.toContain("Core company headline 6");
    // 2줄 카드 — 제목 · 메타 한 줄(티커 · 섹터 · 회사 · 매체 · 날짜) · [원문 ↗]
    expect(html).toContain("data-mobile-alert-core-ticker");
    expect(html).toContain(">LMT<");
    expect(html).toContain("방산");
    expect(html).toContain("Reuters");
    expect(html).toContain("12.22");
    expect(html).toContain("원문 ↗");
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    // 「기업 전체 보기」 버튼
    expect(html).toContain("data-mobile-alert-core-more");
    expect(html).toContain("기업 전체 보기 (7) →");
    // 시트는 닫혀 있을 때 그리지 않는다
    expect(html).not.toContain("data-mobile-core-news-sheet");
    // 목록 행에는 가로 구분선 border-b를 걸지 않는다
    expect(html).not.toMatch(/<li[^>]*border-b/);
  });

  it("「기업 전체 보기」 시트가 열리면 전체 목록(7건)과 닫기 단추를 보여 준다", () => {
    const items = Array.from({ length: 7 }, (_, i) =>
      coreItem({ id: `core-${i}`, title: `Core company headline ${i + 1}` }),
    );
    const html = renderAlerts({ coreCompanyNews: items, coreCompanySheetOpen: true });

    expect(html).toContain("data-mobile-core-news-sheet");
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain("data-mobile-core-news-sheet-list");
    expect((html.match(/data-mobile-alert-core-item=/g) ?? []).length).toBe(7 + 5);
    expect(html).toContain("Core company headline 7");
    expect(html).toContain("data-mobile-core-sheet-close");
    expect(html).toContain("data-mobile-core-sheet-backdrop");
  });

  it("불러오는 중 · 실패 · 0건은 지어내지 않고 상태 문구만 둔다", () => {
    const loading = renderAlerts({ coreCompanyNews: [], coreCompanyNewsState: "loading" });
    expect(loading).toContain("data-mobile-alert-core-loading");
    expect(loading).toContain("핵심 23개사 기업보도를 불러오는 중…");
    expect(loading).not.toContain("data-mobile-alert-core-item=");

    const failed = renderAlerts({ coreCompanyNews: [], coreCompanyNewsState: "failed" });
    expect(failed).toContain("data-mobile-alert-core-failed");
    expect(failed).toContain("미확인");
    expect(failed).not.toContain("data-mobile-alert-core-item=");

    const empty = renderAlerts({ coreCompanyNews: [], coreCompanyNewsState: "ready" });
    expect(empty).toContain("data-mobile-alert-core-empty");
    expect(empty).not.toContain("data-mobile-alert-core-more");
  });

  it("안전하지 않은 링크는 링크로 만들지 않는다", () => {
    const html = renderAlerts({
      coreCompanyNews: [coreItem({ link: "javascript:alert(1)" })],
    });
    expect(html).toContain('data-mobile-alert-core-item="LMT"');
    expect(html).not.toContain("javascript:");
    expect(html).not.toContain('href="javascript');
  });

  it("영어 화면에는 한글이 남지 않는다", () => {
    const items = [coreItem()];
    const html = renderAlerts({ lang: "en", coreCompanyNews: items, coreCompanySheetOpen: true });
    expect(html).toContain("Companies · core 23");
    expect(html).toContain("All company news (1) →");
    expect(html).toContain("Source ↗");
    expect(html).not.toMatch(/[가-힣]/);
  });
});
