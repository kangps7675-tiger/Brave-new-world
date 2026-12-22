import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  CoreCompanyNewsList,
  CoreCompanyNewsPanel,
  type CoreCompanyNewsStatus,
} from "@/components/CoreCompanyNewsPanel";
import type { CoreCompanyNewsItem, CoreSectorFilter } from "@/lib/companyNewsCore";

const items: CoreCompanyNewsItem[] = [
  {
    id: "https://example.com/lmt",
    title: "Lockheed Martin wins missile defense contract",
    source: "Reuters",
    tier: 1,
    publishedAt: "2026-12-18T14:05:00.000Z",
    link: "https://example.com/lmt",
    ticker: "LMT",
    companyName: "Lockheed Martin Corp",
    sector: "defense",
  },
  {
    id: "https://example.com/nvda",
    title: "NVIDIA raises data-center outlook",
    source: "Bloomberg",
    tier: 1,
    publishedAt: "2026-12-21T09:00:00.000Z",
    link: "https://example.com/nvda",
    ticker: "NVDA",
    companyName: "NVIDIA Corp",
    sector: "semis",
  },
  {
    id: "https://example.com/xom",
    title: "ExxonMobil signs LNG supply deal",
    source: "CNBC",
    tier: 2,
    publishedAt: "2026-12-21T23:00:00.000Z",
    link: "javascript:alert(1)",
    ticker: "XOM",
    companyName: "ExxonMobil Holdings Corp",
    sector: "energy",
  },
];

function renderList(
  opts: {
    status?: CoreCompanyNewsStatus;
    items?: readonly CoreCompanyNewsItem[];
    sector?: CoreSectorFilter;
    fetchedAt?: string | null;
    onRetry?: () => void;
  } = {},
): string {
  return renderToStaticMarkup(
    createElement(CoreCompanyNewsList, {
      lang: "ko",
      status: opts.status ?? "ready",
      items: opts.items ?? items,
      fetchedAt: opts.fetchedAt === undefined ? "2026-12-22T03:00:00.000Z" : opts.fetchedAt,
      sector: opts.sector ?? "all",
      onSectorChange: () => undefined,
      onRetry: opts.onRetry,
    }),
  );
}

function visibleText(html: string): string {
  return html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
}

describe("[기업] 탭 — 핵심 섹터 기업 뉴스 목록", () => {
  it("티커 배지·섹터 태그·출처·시각을 달고, 줄 전체가 새 탭 원문 링크다", () => {
    const html = renderList();
    expect(html).toContain("data-core-company-news-panel");
    expect(html).toContain('data-core-company-news-status="ready"');
    expect(html).toContain("data-core-company-news-list");
    expect(html).toContain("data-core-company-news-row");
    expect(html).toMatch(/<span[^>]*data-core-company-news-ticker[^>]*>LMT<\/span>/);
    expect(html).toMatch(/<span[^>]*data-core-company-news-ticker[^>]*>NVDA<\/span>/);
    expect(html).toContain('data-core-company-news-sector="defense"');
    expect(html).toContain('data-core-company-news-sector="semis"');
    expect(html).toMatch(/<a[^>]*data-core-company-news-link[^>]*href="https:\/\/example\.com\/lmt"[^>]*>|<a[^>]*href="https:\/\/example\.com\/lmt"[^>]*data-core-company-news-link/);
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    const text = visibleText(html);
    expect(text).toContain("Lockheed Martin wins missile defense contract");
    expect(text).toContain("방산");
    expect(text).toContain("반도체");
    expect(text).toContain("Reuters");
    expect(text).toContain("Bloomberg");
    // 24시간이 지난 기사는 한국 시간 절대 시각, 24시간 안쪽은 상대 시각
    expect(text).toContain("12.18 23:05");
    expect(text).toContain("18시간 전");
  });

  it("스크립트 스킴 링크는 앵커로 그리지 않는다", () => {
    const html = renderList({ sector: "energy" });
    expect(html).not.toContain("javascript:");
    expect(html).not.toContain("data-core-company-news-link");
    expect(visibleText(html)).toContain("ExxonMobil signs LNG supply deal");
  });

  it("섹터 필터에 고른 섹터 기사만 남고, 섹터 칩에 건수가 붙는다", () => {
    const semis = renderList({ sector: "semis" });
    expect(semis).toContain("data-core-company-news-row");
    expect(semis).toMatch(/data-core-company-news-row-ticker="NVDA"/);
    expect(semis).not.toMatch(/data-core-company-news-row-ticker="LMT"/);
    expect(semis).toMatch(/<button[^>]*aria-selected="true"[^>]*data-core-company-news-filter="semis"/);

    const all = renderList();
    expect(all).toMatch(/<button[^>]*aria-selected="true"[^>]*data-core-company-news-filter="all"/);
    expect(visibleText(all)).toMatch(/방산\s*1/);
    expect(visibleText(all)).toContain("전체");
  });

  it("로딩·실패·빈 목록은 값을 지어내지 않고 상태 문구와 다시 시도를 보여 준다", () => {
    const loading = renderList({ status: "loading", items: [] });
    expect(loading).toContain("data-core-company-news-loading");
    expect(visibleText(loading)).toContain("핵심 기업 뉴스 동기화 중");
    expect(loading).not.toContain("data-core-company-news-row");

    const failed = renderList({ status: "failed", items: [], onRetry: () => undefined });
    expect(failed).toContain("data-core-company-news-error");
    expect(failed).toContain("data-core-company-news-retry");
    expect(visibleText(failed)).toContain("핵심 기업 뉴스를 불러오지 못했습니다");
    expect(visibleText(failed)).toContain("다시 시도");

    const empty = renderList({ status: "ready", items: [] });
    expect(empty).toContain("data-core-company-news-empty");
    expect(visibleText(empty)).toContain("확인된 최신 핵심 기업 뉴스 없음");
    expect(empty).not.toContain("data-core-company-news-row");
  });

  it("영문 화면은 섹터·회사 이름을 영문으로 둔다", () => {
    const html = renderToStaticMarkup(
      createElement(CoreCompanyNewsList, {
        lang: "en",
        status: "ready",
        items,
        fetchedAt: "2026-12-22T03:00:00.000Z",
        sector: "all",
        onSectorChange: () => undefined,
      }),
    );
    const text = visibleText(html);
    expect(text).toContain("Defense");
    expect(text).toContain("Semiconductors");
    expect(text).toContain("Lockheed Martin");
  });
});

describe("[기업] 탭 패널 — 배선", () => {
  const source = readFileSync(join(__dirname, "CoreCompanyNewsPanel.tsx"), "utf8");

  it("처음에는 로딩 상태를 그리고, 시트가 열려 있을 때만 /api/company-news/core를 부른다", () => {
    const html = renderToStaticMarkup(createElement(CoreCompanyNewsPanel, { active: false, lang: "ko" }));
    expect(html).toContain("data-core-company-news-panel");
    expect(html).toContain('data-core-company-news-status="loading"');
    expect(html).toContain("data-core-company-news-loading");
    expect(source).toContain('fetch("/api/company-news/core"');
    expect(source).toContain("if (!active) return;");
    expect(source).toContain("cache: \"no-store\"");
    expect(source).toContain("AbortController");
  });

  it("번역은 기존 클라이언트 번역 맵을 제목에만 쓰고, 영문 화면은 원문 제목을 둔다", () => {
    expect(source).toContain("useLocalizedTextMap(localizeEntries");
    expect(source).toContain("if (en) return [];");
    expect(source).toContain("localizedMap.get(`core:${item.id}`) ?? item.title");
  });
});
