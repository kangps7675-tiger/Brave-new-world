import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  PolymarketOrderbookDrawer,
  PolymarketOrderbookPanel,
  type BookFetchState,
  type HistoryFetchState,
} from "@/components/globe/markets/PolymarketOrderbookChart";
import { TickerOrderbookChartPanel } from "@/components/globe/markets/TickerOrderbookChart";
import { normalizeOrderBook } from "@/lib/polymarket/clob";
import type { PolymarketMarket } from "@/lib/polymarket/types";
import type { StockTickerItem } from "@/lib/stockTickers";

const CLOSES = [
  100, 101, 102, 103, 104, 105, 104, 103, 102, 101, 100, 101, 102, 103, 104, 105, 106, 107, 108, 107, 106, 105,
  104, 105, 106, 107, 108, 109, 110, 111,
];

function ticker(over: Partial<StockTickerItem> = {}): StockTickerItem {
  return {
    symbol: "ES=F",
    label: "S&P 500 Futures",
    price: 106,
    changePercent: 1.24,
    changeBasis: "prev-day",
    asOf: null,
    sparkline: CLOSES,
    ...over,
  };
}

const TOKEN_A = "60334728322755728651948753466407142412171531973247759248865420413821215288990";
const TOKEN_B = "60730745928797065185120835367538680192781544605174726191127542798507314723678";

function market(over: Partial<PolymarketMarket> = {}): PolymarketMarket {
  return {
    id: "7393476",
    eventId: "ev-7393476",
    eventSlug: "iran-full-airspace-closure",
    eventTitle: "Iran full airspace closure",
    question: "Iran full airspace closure by December 15, 2026?",
    tags: "",
    topic: "conflict",
    probability: 0.42,
    change24h: 0.08,
    volume24h: 50_000,
    liquidity: 20_000,
    endDate: "2026-12-16T04:59:00Z",
    daysToClose: 10,
    tokenId: TOKEN_A,
    noTokenId: TOKEN_B,
    conditionId: null,
    url: "https://polymarket.com/event/iran-full-airspace-closure",
    focus: null,
    theater: null,
    keywordIds: [],
    subjects: { ko: [], en: [] },
    evidence: null,
    resolution: null,
    ...over,
  };
}

const YES_BOOK = normalizeOrderBook({
  bids: [
    { price: "0.41", size: "1000" },
    { price: "0.40", size: "500" },
  ],
  asks: [
    { price: "0.43", size: "800" },
    { price: "0.44", size: "300" },
  ],
  timestamp: 1797650000,
});

const NO_BOOK = normalizeOrderBook({
  bids: [{ price: "0.57", size: "400" }],
  asks: [{ price: "0.59", size: "250" }],
  timestamp: 1797650000,
});

const READY_BOOK: BookFetchState = { status: "ready", book: YES_BOOK };
const READY_NO_BOOK: BookFetchState = { status: "ready", book: NO_BOOK };
const READY_HISTORY: HistoryFetchState = {
  status: "ready",
  points: [
    { t: 1000, p: 0.3 },
    { t: 2000, p: 0.36 },
    { t: 3000, p: 0.42 },
  ],
};

describe("TickerOrderbookChartPanel — 선물·옵션·환율 호가창 스타일 차트", () => {
  it("가격 사다리(ask 빨강·bid 초록)와 30일 가격 그래프를 그리고 호가가 아님을 밝힌다", () => {
    const html = renderToStaticMarkup(
      createElement(TickerOrderbookChartPanel, { row: ticker(), lang: "ko" }),
    );
    expect(html).toContain('data-orderbook-panel="ticker"');
    expect(html).toContain('data-ob-symbol="ES=F"');
    expect(html).toContain("호가창 스타일 차트");
    // 기간 10단(6시간~10년) 공용 선택기 — 거래 자산은 10단 모두 열려 있다
    expect(html).toContain('data-chart-timeframe-selector="intraday"');
    expect([...html.matchAll(/data-chart-timeframe="[^"]+" data-enabled="1"/g)]).toHaveLength(10);
    expect(html).toContain('data-ob-timeframe="1M"');
    expect(html).toContain('data-chart-timeframe="1M" data-enabled="1" aria-pressed="true"');
    expect(html).toContain("가격 사다리 · 1개월 종가");
    expect(html).toContain("data-ob-not-live");
    expect(html).toContain("실시간 호가 아님");
    expect(html).toContain('data-ob-level="ask"');
    expect(html).toContain('data-ob-level="bid"');
    expect(html).toContain("color:#ef4444");
    expect(html).toContain("color:#34d399");
    expect(html).toContain('data-ob-level="mid"');
    expect(html).toContain("111.00"); // 30일 고가
    expect(html).toContain("100.00"); // 30일 저가
    expect(html).toContain("최근 1개월 가격");
    expect(html).toContain('data-ob-chart-svg="ticker"');
    expect(html).toContain("data-ob-chart-area");
    expect(html).toContain("data-ob-chart-line");
    expect(html).toContain("▲ +6.00%"); // 100 → 106
    expect(html).toContain("data-ob-stats");
    expect(html).toContain("일간 변동성 σ");
    expect(html).toContain("1개월 일봉 종가(Yahoo Finance · 미 연준 공식 통계)");
    expect(html).not.toContain("FRED");
  });

  it("속보 시점 차트 열기 버튼은 콜백을 줬을 때만 나온다", () => {
    const without = renderToStaticMarkup(
      createElement(TickerOrderbookChartPanel, { row: ticker(), lang: "ko" }),
    );
    expect(without).not.toContain("data-ob-open-breaking");

    const withCallback = renderToStaticMarkup(
      createElement(TickerOrderbookChartPanel, { row: ticker(), lang: "ko", onOpenBreaking: () => {} }),
    );
    expect(withCallback).toContain("data-ob-open-breaking");
    expect(withCallback).toContain("속보 시점 차트 열기 →");
  });

  it("일봉 이력이 없으면 사다리·그래프를 비워 두고 숫자를 지어내지 않는다", () => {
    const html = renderToStaticMarkup(
      createElement(TickerOrderbookChartPanel, { row: ticker({ sparkline: [] }), lang: "ko" }),
    );
    expect(html).toContain("data-ob-ladder-missing");
    expect(html).toContain("data-ob-chart-missing");
    expect(html).not.toContain("data-ob-chart-svg");
    expect(html).not.toContain("data-ob-level=");
  });

  it("영어 화면에는 한국어가 한 글자도 남지 않는다", () => {
    const html = renderToStaticMarkup(
      createElement(TickerOrderbookChartPanel, { row: ticker(), lang: "en", onOpenBreaking: () => {} }),
    );
    expect(html).toContain("Orderbook-style chart");
    expect(html).toContain("Price ladder · 1M closes");
    expect(html).toContain("not live quotes");
    expect(html).toContain("1M price");
    expect(html).toContain("Open breaking-time chart");
    expect(html).not.toMatch(/[가-힣]/);
  });

  it("FRED 월간 전용 심볼(FEDFUNDS)은 월간 주기로 잠그고 「월 1회 발표 지표」라고 적는다", () => {
    const html = renderToStaticMarkup(
      createElement(TickerOrderbookChartPanel, {
        row: ticker({ symbol: "FEDFUNDS", label: "Fed funds (effective)", sparkline: [], sparklineAt: [] }),
        lang: "ko",
      }),
    );
    expect(html).toContain('data-chart-timeframe-selector="monthly"');
    expect(html).toMatch(/data-chart-timeframe="6H" data-enabled="0"[^>]*disabled=""/);
    expect(html).toMatch(/data-chart-timeframe="1M" data-enabled="0"[^>]*disabled=""/);
    expect(html).toMatch(/data-chart-timeframe="3M" data-enabled="1"/);
    expect(html).toContain("월 1회 발표 지표: 6시간·1일·1주·1개월 비활성");
    expect(html).toContain('data-ob-timeframe="3Y"');
  });
});

describe("PolymarketOrderbookPanel — 호가창 · 확률 그래프", () => {
  const baseProps = {
    market: market(),
    lang: "ko" as const,
    yesBook: READY_BOOK,
    noBook: READY_NO_BOOK,
    history: READY_HISTORY,
    onOpenMarket: () => {},
  };

  it("실제 CLOB 호가창(YES)의 스프레드·물량·NO 최우선 호가와 1개월 확률 그래프를 그린다", () => {
    const html = renderToStaticMarkup(createElement(PolymarketOrderbookPanel, baseProps));
    expect(html).toContain('data-orderbook-panel="polymarket"');
    expect(html).toContain('data-ob-market="7393476"');
    expect(html).toContain('data-ob-book-state="live"');
    expect(html).toContain("Polymarket CLOB");
    expect(html).toContain("2¢"); // 스프레드 0.02
    expect(html).toContain("4.8%");
    expect(html).toContain("43%"); // 최우선 매도
    expect(html).toContain("41%"); // 최우선 매수
    expect(html).toContain("data-ob-book-price=\"0.43\"");
    expect(html).toContain("data-ob-book-price=\"0.41\"");
    expect(html).toContain("누적 $344");
    expect(html).toContain("누적 $476");
    expect(html).toContain("±2¢ 깊이: 사려는 쪽 $610 · 팔려는 쪽 $476");
    expect(html).toContain("data-ob-no-book");
    expect(html).toContain("NO 매수 57% · 매도 59%");
    expect(html).toContain('data-ob-chart-svg="polymarket"');
    expect(html).toContain("data-ob-chart-line");
    expect(html).toContain("+12.0%p");
    expect(html).toContain("고가 42%");
    expect(html).toContain("저가 30%");
    expect(html).toContain("24시 거래대금 $50k");
    expect(html).toContain("유동성 $20k");
    expect(html).toContain("data-ob-open-market");
    expect(html).toContain("이 마켓 열기 →");
  });

  it("호가창을 못 받으면 확률 이력 분포 사다리를 «실시간 호가 아님»으로 대신 그린다", () => {
    const html = renderToStaticMarkup(
      createElement(PolymarketOrderbookPanel, {
        ...baseProps,
        yesBook: { status: "failed", book: null },
        noBook: { status: "failed", book: null },
      }),
    );
    expect(html).toContain("data-ob-ladder-fallback");
    expect(html).toContain("확률 이력 분포");
    expect(html).toContain("실시간 호가 아님");
    expect(html).toContain("확률 이력의 분포로 대신합니다");
    expect(html).not.toContain('data-ob-book-state="live"');
    expect(html).toContain('data-ob-chart-svg="polymarket"');
    expect(html).not.toContain("data-ob-book-missing");
  });

  it("호가창과 이력이 모두 없으면 두 칸을 비워 두고 숫자를 지어내지 않는다", () => {
    const html = renderToStaticMarkup(
      createElement(PolymarketOrderbookPanel, {
        ...baseProps,
        yesBook: { status: "failed", book: null },
        noBook: null,
        history: { status: "failed", points: [] },
      }),
    );
    expect(html).toContain("data-ob-book-missing");
    expect(html).toContain("data-ob-chart-missing");
    expect(html).not.toContain("data-ob-chart-svg");
    expect(html).not.toContain("data-ob-ladder-fallback");
    expect(html).not.toContain("+12.0%p");
  });

  it("받는 중에는 불러오는 중 문구만 둔다", () => {
    const html = renderToStaticMarkup(
      createElement(PolymarketOrderbookPanel, {
        ...baseProps,
        yesBook: { status: "loading", book: null },
        noBook: { status: "loading", book: null },
        history: { status: "loading", points: [] },
      }),
    );
    expect(html).toContain("data-ob-book-loading");
    expect(html).toContain("data-ob-chart-loading");
    expect(html).not.toContain("data-ob-chart-svg");
  });

  it("영어 화면에는 한국어가 한 글자도 남지 않는다", () => {
    const html = renderToStaticMarkup(
      createElement(PolymarketOrderbookPanel, { ...baseProps, lang: "en" }),
    );
    expect(html).toContain("Orderbook-style chart");
    expect(html).toContain("Order book · YES");
    expect(html).toContain("24h vol");
    expect(html).toContain("Open this market");
    expect(html).not.toMatch(/[가-힣]/);
  });

  it("마켓 객체가 없으면 빈 안내만 그린다", () => {
    const html = renderToStaticMarkup(
      createElement(PolymarketOrderbookDrawer, { market: null, lang: "ko" }),
    );
    expect(html).toContain('data-orderbook-panel="polymarket-missing"');
    expect(html).toContain("차트를 열지 못했습니다");
  });

  it("연결 래퍼의 첫 렌더(서버)는 호가창 불러오는 중이다", () => {
    const html = renderToStaticMarkup(
      createElement(PolymarketOrderbookDrawer, { market: market(), lang: "ko" }),
    );
    expect(html).toContain('data-orderbook-panel="polymarket"');
    expect(html).toContain("data-ob-book-loading");
  });
});
