import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EquityMajorMovesView } from "@/components/EquityMajorMovesPanel";
import {
  classifyCoreEquityMoves,
  containsEquityMoveForbiddenWording,
  type EquityMoveFilterMode,
} from "@/lib/markets/equityMoveFilter";
import { buildEquityMoveClues, type EquityMoveClueBundle } from "@/lib/markets/equityMoveClues";
import type { StockTickerItem } from "@/lib/stockTickers";

function ticker(
  symbol: string,
  changePercent: number | null,
  change1mPercent: number | null = null,
  change3mPercent: number | null = null,
): StockTickerItem {
  return {
    symbol,
    label: symbol,
    price: 100,
    changePercent,
    changeBasis: "prev-day",
    asOf: "2026-12-22",
    change1mPercent,
    change3mPercent,
    sparkline: [95, 96, 97, 100],
  };
}

const NOW = Date.parse("2026-12-22T12:00:00Z");

const rows = classifyCoreEquityMoves([
  ticker("LMT", 4.3, 6.0, 12.0), // 단기 급등락
  ticker("NVDA", 1.0, 16.5, 30.0), // 1개월·3개월 추세
  ticker("TSM", 1.2, 2.0, 3.0), // 임계치 미만
]);

function bundleForLmt(): EquityMoveClueBundle {
  return buildEquityMoveClues({
    ticker: "LMT",
    sector: "defense",
    companyName: "Lockheed Martin Corp",
    lang: "ko",
    filings: [
      {
        id: "8k-1",
        category: "material",
        form: "8-K",
        filingDate: "2026-12-21",
        reportDate: "2026-12-21",
        items: ["2.02"],
        documentUrl: "https://www.sec.gov/Archives/edgar/data/936468/8k.htm",
        indexUrl: "https://www.sec.gov/Archives/edgar/data/936468/index.htm",
      },
    ],
    news: [
      {
        id: "news-1",
        title: "Lockheed Martin wins missile defense contract",
        source: "Reuters",
        tier: 1,
        publishedAt: "2026-12-22T10:00:00.000Z",
        link: "https://example.com/lmt-news",
      },
    ],
    officialRecords: [
      {
        id: "dod-1",
        docNumber: "DOD-1",
        agency: "U.S. Department of Defense · Contracts",
        source: "U.S. DoD Contracts",
        sourceId: "dod-contracts",
        publishedAt: "2026-12-22T08:00:00.000Z",
        tier: 1,
        importanceTier: 1,
        title: "U.S. Army · Lockheed Martin Corp — $250.0M",
        summary: "Army contract award.",
        excerpt: "Lockheed Martin Corp was awarded a $250,000,000 contract.",
        sourceUrl: "https://www.war.gov/News/Contracts/Contract/Article/art-1/",
        countries: [],
        matchedKeywords: ["LMT"],
        tickers: ["LMT"],
      },
    ],
    dscaItems: [],
    newsStream: [],
    now: NOW,
  });
}

function renderView(
  over: {
    status?: "loading" | "ready" | "failed";
    mode?: EquityMoveFilterMode;
    expandedTicker?: string | null;
    bundles?: Record<string, EquityMoveClueBundle>;
    onRetry?: () => void;
    lang?: "ko" | "en";
  } = {},
): string {
  return renderToStaticMarkup(
    createElement(EquityMajorMovesView, {
      lang: over.lang ?? "ko",
      status: over.status ?? "ready",
      rows,
      mode: over.mode ?? "all",
      expandedTicker: over.expandedTicker ?? null,
      bundles: over.bundles ?? {},
      onRetry: over.onRetry,
    }),
  );
}

function visibleText(html: string): string {
  return html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
}

describe("EquityMajorMovesView — 전체 보기(기본) · 주목 변동", () => {
  it("기본 화면은 「전체 보기」 — 23개사를 모두 보여 주고 「주목 변동」 종목을 맨 위에 올린다", () => {
    const html = renderView();
    expect(html).toContain("data-equity-major-moves");
    expect(html).toContain('data-equity-major-moves-mode="all"');
    expect(html).toContain('data-equity-major-moves-major-count="2"');
    // 토글 두 개 — 기본은 전체 보기, 보조로 주목 변동만 보기 (전체 보기가 앞)
    expect(html).toMatch(/<button[^>]*aria-pressed="true"[^>]*data-equity-move-mode="all"[^>]*>전체 보기<\/button>/);
    expect(html).toMatch(/<button[^>]*aria-pressed="false"[^>]*data-equity-move-mode="major"[^>]*>주목 변동만 보기<\/button>/);
    expect(html.indexOf('data-equity-move-mode="all"')).toBeLessThan(html.indexOf('data-equity-move-mode="major"'));
    // 23개 줄이 모두 있다
    expect((html.match(/data-equity-move-row=/g) ?? []).length).toBe(23);
    // 주목 변동(NVDA·LMT)이 임계치 미만(TSM)보다 위에 온다 — 초과 폭이 큰 NVDA가 먼저
    const nvdaIdx = html.indexOf('data-equity-move-row="NVDA"');
    const lmtIdx = html.indexOf('data-equity-move-row="LMT"');
    const tsmIdx = html.indexOf('data-equity-move-row="TSM"');
    expect(nvdaIdx).toBeGreaterThan(-1);
    expect(lmtIdx).toBeGreaterThan(nvdaIdx);
    expect(tsmIdx).toBeGreaterThan(lmtIdx);
    expect(html).toContain('data-equity-move-badge="major"');
    // 전체 보기에서는 숨김 건수 줄을 적지 않는다
    expect(html).not.toContain("data-equity-major-moves-hidden");
    // 임계치 안내
    expect(visibleText(html)).toContain("4.0%");
    expect(visibleText(html)).toContain("15.0%");
    expect(visibleText(html)).toContain("25.0%");
  });

  it("「주목 변동만 보기」로 좁히면 주목 변동 종목만 남고, 숨긴 수를 적는다", () => {
    const html = renderView({ mode: "major" });
    expect(html).toContain('data-equity-major-moves-mode="major"');
    expect((html.match(/data-equity-move-row=/g) ?? []).length).toBe(2);
    expect(html).toContain('data-equity-move-row="LMT"');
    expect(html).toContain('data-equity-move-row="NVDA"');
    expect(html).not.toContain('data-equity-move-row="TSM"');
    expect(visibleText(html)).toContain("임계치 미만 21개 숨김 · 전체 23개");
  });

  it("주목 변동 줄은 「주목 변동」 배지 · 넘은 임계치 이름 · 1일/1개월/3개월 값을 단다", () => {
    const html = renderView();
    expect(html).toContain('data-equity-move-badge="major"');
    expect(visibleText(html)).toContain("주목 변동");
    expect(html).toContain('data-equity-move-trigger="1d"');
    expect(html).toContain('data-equity-move-trigger="1m"');
    expect(html).toContain('data-equity-move-trigger="3m"');
    expect(visibleText(html)).toContain("단기 급등락");
    expect(visibleText(html)).toContain("1개월 추세");
    expect(visibleText(html)).toContain("3개월 추세");
    expect(html).toMatch(/data-equity-move-value="1d"[^>]*>\+4\.3%</);
    expect(html).toMatch(/data-equity-move-value="1m"[^>]*>\+16\.5%</);
    expect(html).toMatch(/data-equity-move-value="3m"[^>]*>\+30\.0%</);
  });

  it("「전체 보기」는 23개사를 모두 보여 주되, 임계치 미만 종목의 등락 배지는 숨기고 「임계치 미만」만 적는다", () => {
    const html = renderView({ mode: "all" });
    expect(html).toContain('data-equity-major-moves-mode="all"');
    expect(html).toContain("data-equity-move-row=\"LMT\"");
    expect(html).toContain("data-equity-move-row=\"TSM\"");
    expect(html).toMatch(/data-equity-move-row="TSM"[^>]*data-equity-move-major="0"/);
    const tsmRow = html.slice(html.indexOf('data-equity-move-row="TSM"'));
    const tsmBlock = tsmRow.slice(0, tsmRow.indexOf("</li>"));
    expect(tsmBlock).toContain("data-equity-move-minor");
    expect(visibleText(tsmBlock)).toContain("임계치 미만");
    // 등락 배지(값·컬러 숫자)가 숨는다
    expect(tsmBlock).not.toContain("data-equity-move-value");
    expect(tsmBlock).not.toContain("data-equity-move-badge");
    // 전체 보기에서는 숨김 건수 줄을 적지 않는다
    expect(html).not.toContain("data-equity-major-moves-hidden");
    // 23개 줄이 모두 있다
    expect((html.match(/data-equity-move-row=/g) ?? []).length).toBe(23);
  });

  it("장기 이력이 없는 기간은 숫자를 지어내지 않고 「장기 이력 미확인」으로 남긴다", () => {
    const noLongRows = classifyCoreEquityMoves([ticker("ZIM", 5.0, null, null)]);
    const html = renderToStaticMarkup(
      createElement(EquityMajorMovesView, { lang: "ko", status: "ready", rows: noLongRows, mode: "major" }),
    );
    expect(html).toContain("data-equity-move-row=\"ZIM\"");
    expect(html).toContain('data-equity-move-unconfirmed="1m"');
    expect(html).toContain('data-equity-move-unconfirmed="3m"');
    expect(visibleText(html)).toContain("장기 이력 미확인");
    expect(html).not.toContain('data-equity-move-value="1m"');
    expect(html).not.toContain('data-equity-move-value="3m"');
    // 1일 값은 있으므로 그대로 적는다
    expect(html).toContain('data-equity-move-value="1d"');
  });

  it("펼치면 3종 단서 묶음 — 고정 문구와 빈 갈래 문구, 원문 링크를 보여 준다", () => {
    const bundles = { LMT: bundleForLmt() };
    const html = renderView({ expandedTicker: "LMT", bundles });
    expect(html).toContain('data-equity-move-clues="LMT"');
    expect(html).toContain("data-equity-clue-group=\"documents\"");
    expect(html).toContain("data-equity-clue-group=\"defense\"");
    expect(html).toContain("data-equity-clue-group=\"geopolitical\"");
    const text = visibleText(html);
    expect(text).toContain("기업 뉴스 · SEC 8-K 공시");
    expect(text).toContain("DoD/DSCA 공고");
    expect(text).toContain("동시간대 지정학 이벤트");
    // 반드시 이 문구가 그대로 있어야 한다
    expect(html).toContain("data-equity-move-clue-disclaimer");
    expect(text).toContain("동시간대 확인된 공시·보도 · 원인 단정 아님");
    // 자료가 있는 갈래 — 8-K 공시와 보도, 국방부 계약
    expect(text).toContain("8-K");
    expect(text).toContain("Lockheed Martin wins missile defense contract");
    expect(text).toContain("U.S. Army · Lockheed Martin Corp — $250.0M");
    // 자료가 없는 갈래 — 「확인된 관련 기록 없음」으로 비운다
    expect(html).toContain("data-equity-clue-empty");
    expect(text).toContain("확인된 관련 기록 없음");
    // 원문 링크는 새 탭으로
    expect(html).toContain('data-equity-clue-link');
    expect(html).toContain('rel="noopener noreferrer"');
  });

  it("펼쳤는데 단서를 아직 만들지 못했으면 로딩 문구만 두고 자료를 지어내지 않는다", () => {
    const html = renderView({ expandedTicker: "LMT", bundles: {} });
    expect(html).toContain('data-equity-move-clues-loading="LMT"');
    expect(html).not.toContain("data-equity-clue-group");
  });

  it("불러오는 중 · 실패 상태는 숫자 없이 미확인 안내만 두고, 실패에는 다시 시도를 둔다", () => {
    const loadingHtml = renderToStaticMarkup(
      createElement(EquityMajorMovesView, { lang: "ko", status: "loading", rows: [], mode: "major" }),
    );
    expect(loadingHtml).toContain("data-equity-major-moves-loading");
    expect(visibleText(loadingHtml)).toContain("가격을 확인하는 중… 미확인");
    expect(loadingHtml).not.toContain("data-equity-move-row");

    const failedHtml = renderToStaticMarkup(
      createElement(EquityMajorMovesView, {
        lang: "ko",
        status: "failed",
        rows: [],
        mode: "major",
        onRetry: () => undefined,
      }),
    );
    expect(failedHtml).toContain("data-equity-major-moves-failed");
    expect(failedHtml).toContain("data-equity-major-moves-retry");
    expect(visibleText(failedHtml)).toContain("값을 지어내지 않습니다");
  });

  it("임계치를 넘은 종목이 하나도 없으면 그렇게 적고, 전체 보기로 안내한다", () => {
    const noneRows = classifyCoreEquityMoves([ticker("TSM", 1.0, 2.0, 3.0)]);
    const html = renderToStaticMarkup(
      createElement(EquityMajorMovesView, { lang: "ko", status: "ready", rows: noneRows, mode: "major" }),
    );
    expect(html).toContain("data-equity-major-moves-empty-major");
    expect(visibleText(html)).toContain("지금은 임계치를 넘은 핵심 기업 종목이 없습니다");
    expect(html).not.toContain("data-equity-move-row");
  });

  it("영문 화면에는 한국어가 남지 않는다", () => {
    const html = renderView({ lang: "en" });
    const text = visibleText(html);
    expect(text).toContain("Sharp moves");
    expect(text).toContain("Major moves only");
    expect(text).toContain("Show all");
    expect(text).toContain("Major move");
    expect(/[가-힣]/.test(text)).toBe(false);
  });

  it("화면 문구에는 인과 단정·매매 의견 표현이 없다", () => {
    const text = visibleText(renderView({ expandedTicker: "LMT", bundles: { LMT: bundleForLmt() } }));
    // 기사 제목(원문)은 그대로 두므로 원문을 뺀 우리 문구만 검사
    const ownCopy = text.replace("Lockheed Martin wins missile defense contract", "");
    expect(containsEquityMoveForbiddenWording(ownCopy)).toBe(false);
  });
});
