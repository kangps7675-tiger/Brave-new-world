import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LeadRow, MarketAssetBoardView, MoverRow, SpreadRow } from "./MarketMoversCard";
import { buildMarketAssetGroups } from "@/lib/marketAssetBoard";
import type { KalshiSpreadMatch } from "@/lib/kalshi/types";
import type { LeadSignal } from "@/lib/marketLeadSignals";
import type { MarketLeadLag } from "@/lib/marketLeadLag";
import type { MarketMover } from "@/lib/marketMovers";
import type { PolymarketMarket } from "@/lib/polymarket/types";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { StockTickerItem } from "@/lib/stockTickers";

function ticker(
  symbol: string,
  price: number | null,
  changePercent: number | null,
  sparkline: number[] = [10, 11, 10.5, 12],
): StockTickerItem {
  return {
    symbol,
    label: symbol,
    price,
    changePercent,
    changeBasis: "prev-day",
    asOf: null,
    sparkline,
  };
}

const FIXTURE: StockTickerItem[] = [
  ticker("ES=F", 5800.5, 1.244),
  ticker("CL=F", 81.32, -0.854),
  ticker("NG=F", 3.1, 0.001),
  ticker("NQ=F", null, null, []),
  ticker("^VIX", 18.98, 2.1),
  ticker("KRW=X", 1344.36, -0.32),
];

function render(over: {
  lang?: LabelLanguage;
  filter?: "all" | "futures" | "options" | "fx" | "defense";
  state?: "loading" | "ready" | "failed";
  tickers?: StockTickerItem[];
  expandedSymbol?: string | null;
  onToggleSymbol?: (symbol: string) => void;
} = {}): string {
  const lang = over.lang ?? "ko";
  const filter = over.filter ?? "all";
  const state = over.state ?? "ready";
  const groups = buildMarketAssetGroups(over.tickers ?? FIXTURE, filter);
  return renderToStaticMarkup(
    createElement(MarketAssetBoardView, {
      lang,
      filter,
      groups,
      state,
      onFilterChange: () => {},
      onSelect: () => {},
      ...(over.expandedSymbol !== undefined ? { expandedSymbol: over.expandedSymbol } : {}),
      ...(over.onToggleSymbol ? { onToggleSymbol: over.onToggleSymbol } : {}),
    }),
  );
}

describe("선물 · 옵션 · 환율 · 방산주식 보드", () => {
  it("탭 다섯 개와 전일 대비 기준을 보여 준다", () => {
    const html = render();
    expect(html).toContain("data-market-asset-board");
    expect(html).toContain("선물 · 옵션 · 환율 · 방산주식");
    expect(html).toContain("data-asset-filter=\"all\"");
    expect(html).toContain("data-asset-filter=\"futures\"");
    expect(html).toContain("data-asset-filter=\"options\"");
    expect(html).toContain("data-asset-filter=\"fx\"");
    expect(html).toContain("data-asset-filter=\"defense\"");
    expect(html).toContain("전체");
    expect(html).toContain("선물");
    expect(html).toContain("옵션");
    expect(html).toContain("환율");
    expect(html).toContain("방산·주식");
  });

  it("가격이 있는 자산만 이름·현재가·등락률과 함께 그리고, 심볼은 툴팁에 둔다", () => {
    const html = render();
    expect(html).toContain("S&amp;P 500 선물");
    expect(html).toContain("5800.50");
    expect(html).toContain("▲ +1.24%");
    expect(html).toContain("WTI 원유");
    expect(html).toContain("81.32");
    expect(html).toContain("▼ -0.85%");
    expect(html).toContain("data-market-asset=\"ES=F\"");
    expect(html).toContain("data-asset-tone=\"up\"");
    expect(html).toContain("data-asset-tone=\"down\"");
    expect(html).toContain("ES=F —");
    // 가격 null인 나스닥 선물은 행을 만들지 않는다
    expect(html).not.toContain("data-market-asset=\"NQ=F\"");
  });

  it("터미널 관례대로 상승은 ok 초록(#34d399), 하락은 danger 빨강(#ef4444) 스파크라인이다", () => {
    const html = render();
    expect(html).toContain("data-market-asset-spark");
    expect(html).toContain("#34d399");
    expect(html).toContain("#ef4444");
    expect(html).toContain("text-cv-up");
    expect(html).toContain("text-cv-down");
  });

  it("보합은 muted 회색으로 두고 화살표를 붙이지 않는다", () => {
    const html = render();
    expect(html).toContain("data-market-asset=\"NG=F\" data-asset-tone=\"flat\"");
    expect(html).toContain(">0.00%</span>");
    expect(html).toContain("#64748b");
  });

  it("확인 못 한 자산 수를 미확인으로 센다", () => {
    const html = render();
    expect(html).toContain("data-market-asset-unconfirmed=\"futures\"");
    expect(html).toContain("data-market-asset-unconfirmed=\"defense\"");
    expect(html).toContain("미확인 16");
    expect(html).toContain('data-market-asset-unconfirmed="defense">미확인 18');
    // 선물 16 + 옵션 5 + 환율 13 + 방산·주식 18 + 지정학·공급망 22 + 중국 7 + 전략산업 11 + 반도체 10 + 매크로 7 = 109
    // fixture 가격이 있는 5개(선물 3·옵션 1·환율 1)를 뺀 합계와 일치한다
    expect(html).toContain("응답 없음 109개 (미확인)");
  });

  it("옵션·환율 탭은 그 그룹만 그린다", () => {
    const options = render({ filter: "options" });
    expect(options).toContain("data-market-asset=\"^VIX\"");
    expect(options).not.toContain("data-market-asset=\"ES=F\"");
    expect(options).not.toContain("data-market-asset=\"KRW=X\"");

    const fx = render({ filter: "fx" });
    expect(fx).toContain("data-market-asset=\"KRW=X\"");
    expect(fx).toContain("원/달러 환율");
    expect(fx).not.toContain("data-market-asset=\"ES=F\"");
  });

  it("방산·주식 탭은 방산 종목만 그린다 — 하단 뉴스 「방산」 탭에서 옮겨 온 종목", () => {
    const html = render({
      filter: "defense",
      tickers: [
        ticker("LMT", 512.4, 1.24),
        ticker("RTX", 121.8, -0.5),
        ticker("012450.KS", 412000, 2.4),
        ticker("047810.KS", 61200, 0.3),
      ],
    });
    expect(html).toContain("data-market-asset-group=\"defense\"");
    expect(html).toContain("data-market-asset=\"LMT\"");
    expect(html).toContain("록히드마틴");
    expect(html).toContain("data-market-asset=\"012450.KS\"");
    expect(html).toContain("한화에어로스페이스");
    expect(html).toContain("한국항공우주");
    expect(html).not.toContain("data-market-asset=\"ES=F\"");
    expect(html).not.toContain("data-market-asset=\"KRW=X\"");
    expect(html).toContain("미확인 14");
  });

  it("방산 종목 줄도 펼치면 같은 호가창 스타일 차트(30일 사다리 + SVG)가 붙는다", () => {
    const html = render({
      filter: "defense",
      tickers: [
        ticker("LMT", 512.4, 1.24, [480, 490, 500, 512.4, 505, 512.4]),
      ],
      expandedSymbol: "LMT",
      onToggleSymbol: () => {},
    });
    expect(html).toContain('data-ob-expanded="1"');
    expect(html).toContain('data-orderbook-panel="ticker"');
    expect(html).toContain('data-ob-symbol="LMT"');
    expect(html).toContain("호가창 스타일 차트");
    expect(html).toContain("가격 사다리 · 1개월 종가");
    expect(html).toContain('data-ob-chart-svg="ticker"');
    expect(html).toMatch(/data-market-asset="LMT"[^>]*>.*?aria-expanded="true"/);
    expect(html.split("data-orderbook-panel=").length - 1).toBe(1);
  });

  it("읽는 중에는 숫자를 지어내지 않고 미확인으로 적는다", () => {
    const html = render({ state: "loading", tickers: [] });
    expect(html).toContain("data-market-asset-loading");
    expect(html).toContain("미확인");
    expect(html).not.toContain("data-market-asset-spark");
    expect(html).not.toContain("▲");
  });

  it("응답을 못 받으면 미확인 문구만 두고 행을 만들지 않는다", () => {
    const html = render({ state: "failed", tickers: [] });
    expect(html).toContain("data-market-asset-failed");
    expect(html).toContain("미확인");
    expect(html).not.toContain("data-market-asset=\"");
    expect(html).not.toContain("data-market-asset-spark");
  });

  it("응답은 왔지만 가격이 하나도 없으면 미확인으로 적는다", () => {
    const html = render({ state: "ready", tickers: [] });
    expect(html).toContain("data-market-asset-empty");
    expect(html).toContain("미확인");
    expect(html).not.toContain("data-market-asset-spark");
  });

  it("영어 화면에는 한국어가 한 글자도 남지 않는다", () => {
    const html = render({ lang: "en" });
    expect(html).toContain("Futures · Options · FX");
    expect(html).toContain("Futures");
    expect(html).toContain("Options");
    expect(html).toContain("FX");
    expect(html).toContain("All");
    expect(html).toContain("S&amp;P 500 Futures");
    expect(html).not.toMatch(/[가-힣]/);
  });

  it("자산 행을 누르면 그 자리에서 호가창 스타일 차트가 펼쳐진다", () => {
    const tickers = [
      ...FIXTURE.filter((item) => item.symbol !== "ES=F"),
      ticker("ES=F", 5800.5, 1.244, [5700, 5750, 5800.5, 5850, 5820, 5800.5]),
    ];
    const html = render({ tickers, expandedSymbol: "ES=F", onToggleSymbol: () => {} });
    expect(html).toContain('data-ob-expanded="1"');
    expect(html).toContain('data-orderbook-panel="ticker"');
    expect(html).toContain('data-ob-symbol="ES=F"');
    expect(html).toContain("호가창 스타일 차트");
    expect(html).toContain("가격 사다리 · 1개월 종가");
    expect(html).toContain('data-ob-chart-svg="ticker"');
    expect(html).toMatch(/data-market-asset="ES=F"[^>]*>.*?aria-expanded="true"/);
    // 펴지 않은 다른 행에는 패널이 없다
    expect(html).not.toContain('data-ob-symbol="CL=F"');
    expect(html.split("data-orderbook-panel=").length - 1).toBe(1);
  });

  it("접힌 행은 패널을 그리지 않고 aria-expanded=false다", () => {
    const html = render();
    expect(html).not.toContain("data-orderbook-panel");
    expect(html).not.toContain("data-ob-expanded");
    expect(html).toContain('aria-expanded="false"');
  });
});

function polymarketMarket(over: Partial<PolymarketMarket> = {}): PolymarketMarket {
  return {
    id: "pm-1",
    eventId: "ev-1",
    eventSlug: "ev-1-slug",
    eventTitle: "Event",
    question: "Will the strait close by March?",
    tags: "",
    topic: "conflict",
    probability: 0.42,
    change24h: 0.08,
    volume24h: 50_000,
    liquidity: 20_000,
    endDate: null,
    daysToClose: null,
    tokenId: "60334728322755728651948753466407142412171531973247759248865420413821215288990",
    noTokenId: null,
    conditionId: null,
    url: "https://polymarket.com/event/ev-1-slug",
    focus: null,
    theater: null,
    keywordIds: [],
    subjects: { ko: [], en: [] },
    evidence: null,
    resolution: null,
    ...over,
  };
}

const NOW = Date.parse("2026-12-19T03:00:00Z");

function mover(over: Partial<MarketMover> = {}): MarketMover {
  return {
    market: polymarketMarket(),
    deltaPp: 8.2,
    cause: null,
    chips: [],
    ...over,
  };
}

function lead(over: Partial<LeadSignal> = {}): LeadSignal {
  return {
    market: polymarketMarket(),
    deltaPp: 1.2,
    news: { id: "n-1", title: "Headline", source: "Reuters", at: NOW - 3_600_000, ageMinutes: 60 },
    chips: [],
    reasons: [{ kind: "none" }],
    ...over,
  };
}

const SPREAD: KalshiSpreadMatch = {
  polymarketId: "pm-1",
  polymarketQuestion: "Will the strait close by March?",
  polymarketEndDate: null,
  polymarketProbability: 0.42,
  kalshiTicker: "K-1",
  kalshiEventTicker: "KE-1",
  kalshiQuestion: "Will the strait close?",
  kalshiSubtitle: null,
  kalshiCloseTime: null,
  kalshiProbability: 0.34,
  spreadPp: 8,
  url: "https://kalshi.com/markets/K-1",
  basis: { similarity: 0.9, deadlineGapDays: 0 },
};

describe("Polymarket 줄의 호가창 스타일 차트 펼침", () => {
  it("오늘 움직인 사안 줄을 누르면 그 자리에서 호가창 패널이 펼쳐진다", () => {
    const expanded = renderToStaticMarkup(
      createElement(MoverRow, {
        mover: mover(),
        en: false,
        lang: "ko",
        tr: (s: string) => s,
        now: NOW,
        expanded: true,
        onToggle: () => {},
        onOpenMarket: () => {},
      }),
    );
    expect(expanded).toContain('data-ob-expanded="1"');
    expect(expanded).toContain('data-orderbook-panel="polymarket"');
    expect(expanded).toContain('data-ob-market="pm-1"');
    expect(expanded).toContain('aria-expanded="true"');
    // 서버 첫 렌더에서는 호가창을 불러오는 중이다
    expect(expanded).toContain("data-ob-book-loading");

    const collapsed = renderToStaticMarkup(
      createElement(MoverRow, {
        mover: mover(),
        en: false,
        lang: "ko",
        tr: (s: string) => s,
        now: NOW,
        onOpenMarket: () => {},
      }),
    );
    expect(collapsed).not.toContain("data-orderbook-panel");
    expect(collapsed).toContain('aria-expanded="false"');
  });

  it("잠잠한 사안 줄도 펼치면 호가창 패널이 붙는다", () => {
    const html = renderToStaticMarkup(
      createElement(LeadRow, {
        lead: lead(),
        prices: null,
        en: false,
        lang: "ko",
        tr: (s: string) => s,
        now: NOW,
        expanded: true,
        onToggle: () => {},
        onOpenMarket: () => {},
      }),
    );
    expect(html).toContain('data-ob-expanded="1"');
    expect(html).toContain('data-orderbook-panel="polymarket"');
    expect(html).toContain("data-ob-book-loading");
  });

  it("괴리 줄은 마켓을 찾았으면 호가창, 못 찾았으면 빈 안내를 붙인다", () => {
    const withMarket = renderToStaticMarkup(
      createElement(SpreadRow, {
        match: SPREAD,
        market: polymarketMarket(),
        en: false,
        lang: "ko",
        tr: (s: string) => s,
        expanded: true,
        onToggle: () => {},
        onOpenMarket: () => {},
      }),
    );
    expect(withMarket).toContain('data-orderbook-panel="polymarket"');
    expect(withMarket).toContain("data-ob-book-loading");

    const withoutMarket = renderToStaticMarkup(
      createElement(SpreadRow, {
        match: SPREAD,
        market: null,
        en: false,
        lang: "ko",
        tr: (s: string) => s,
        expanded: true,
        onToggle: () => {},
        onOpenMarket: () => {},
      }),
    );
    expect(withoutMarket).toContain('data-orderbook-panel="polymarket-missing"');
    expect(withoutMarket).toContain("차트를 열지 못했습니다");
  });
});

describe("실물 선행신호 시차 배지 — 예측시장 줄", () => {
  const leadLag: MarketLeadLag = {
    market: polymarketMarket({ change24h: 0.011 }),
    deltaPp: 1.1,
    state: "muted",
    signals: [
      {
        id: "chokepoint:choke-hormuz",
        kind: "chokepoint",
        tags: ["hormuz"],
        subjects: ["hormuz"],
        actions: [],
        terms: [],
        label: "호르무즈 통항 −23.5%",
        detail: "최근 7일 일평균 45.2척 · 기준선 59.1척 대비 −23.5%",
        statement: "호르무즈 통항 7일 평균이 기준선 59.1척 대비 −23.5%(45.2척)입니다.",
        source: "IMF PortWatch",
        at: NOW - 3_600_000,
        tone: "alert",
        weight: 23.5,
        url: null,
      },
    ],
    count: 1,
    badge: "선행신호 1건 · 시장 +1.1%p",
    insight: "호르무즈 통항 7일 평균이 기준선 59.1척 대비 −23.5%(45.2척)입니다. 이 마켓은 24시간 +1.1%p로 거의 제자리였습니다.",
  };

  it("잠잠한 사안 줄에 «선행신호 1건 · 시장 +1.1%p»와 인사이트가 붙는다", () => {
    const html = renderToStaticMarkup(
      createElement(LeadRow, {
        lead: lead(),
        prices: null,
        en: false,
        lang: "ko",
        tr: (s: string) => s,
        now: NOW,
        onOpenMarket: () => {},
        leadLag,
      }),
    );
    expect(html).toContain('data-leadlag-badge="muted"');
    expect(html).toContain("선행신호 1건 · 시장 +1.1%p");
    expect(html).toContain("이 마켓은 24시간 +1.1%p로 거의 제자리였습니다.");
    expect(html).toContain('data-leadlag-insight');
  });

  it("움직인 사안 줄과 괴리 줄에도 같은 배지가 붙고, 평가가 없으면 붙지 않는다", () => {
    const moverHtml = renderToStaticMarkup(
      createElement(MoverRow, {
        mover: mover(),
        en: false,
        lang: "ko",
        tr: (s: string) => s,
        now: NOW,
        onOpenMarket: () => {},
        leadLag: { ...leadLag, state: "priced-in", badge: "동반 반응 · 시장 +8.2%p" },
      }),
    );
    expect(moverHtml).toContain('data-leadlag-state="priced-in"');
    expect(moverHtml).toContain("동반 반응 · 시장 +8.2%p");

    const spreadHtml = renderToStaticMarkup(
      createElement(SpreadRow, {
        match: SPREAD,
        market: polymarketMarket(),
        en: false,
        lang: "ko",
        tr: (s: string) => s,
        onOpenMarket: () => {},
        leadLag,
      }),
    );
    expect(spreadHtml).toContain('data-leadlag-badge="muted"');

    const without = renderToStaticMarkup(
      createElement(MoverRow, {
        mover: mover(),
        en: false,
        lang: "ko",
        tr: (s: string) => s,
        now: NOW,
        onOpenMarket: () => {},
      }),
    );
    expect(without).not.toContain("data-leadlag");
  });
});
