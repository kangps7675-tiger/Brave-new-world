import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  MobileKalshiRow,
  MobileMarketCoreSummary,
  MobileMarketDesk,
  topMovingAssets,
} from "@/components/mobile/MobileMarketDesk";
import type { KalshiMarket } from "@/lib/kalshi/types";
import type { M2LiquidityPayload } from "@/lib/m2Liquidity";
import type { MacroDeskIndicator, MacroDeskPayload, MacroDeskSeries } from "@/lib/macroDeskSignals";
import type { DollarLiquidityPayload } from "@/lib/dollarLiquidity";

const read = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");

function macroSeries(over: Partial<MacroDeskSeries> & Pick<MacroDeskSeries, "sourceId">): MacroDeskSeries {
  return {
    ok: true,
    sourceUrl: "https://example.org",
    unit: "index",
    digits: 1,
    cadenceId: "yahoo-delayed-15m",
    value: null,
    date: null,
    previous: null,
    previousDate: null,
    change: null,
    weekAgo: null,
    weekAgoDate: null,
    weeklyChange: null,
    stats: null,
    history: [],
    ...over,
  };
}

function indicator(id: MacroDeskIndicator["id"], series: MacroDeskSeries[]): MacroDeskIndicator {
  return { id, ok: true, series, ladders: [], regime: null, secondaryRegime: null };
}

const M2 = {
  ok: true,
  seriesId: "M2SL",
  latest: { valueTrillion: 23.3, valueBn: 23300, date: "2026-10-01" },
  yoyPct: 4.42,
  impulse3mAnnualizedPct: 5.18,
  series: [],
} as unknown as M2LiquidityPayload;

const MACRO = {
  ok: true,
  fetchedAt: "2026-12-19T03:00:00.000Z",
  indicators: [
    indicator("liquidity", [
      macroSeries({
        sourceId: "derived-net-liquidity",
        unit: "usd_tn",
        digits: 2,
        cadenceId: "mixed-weekly-daily",
        value: 6.1,
        weeklyChange: 0.0123,
      }),
    ]),
    indicator("risk", [
      macroSeries({ sourceId: "yahoo-move", value: 105.2, digits: 1 }),
      macroSeries({ sourceId: "fred-hy-oas", unit: "pct", digits: 2, value: 3.12 }),
    ]),
  ],
  sources: [],
  notes: [],
} as unknown as MacroDeskPayload;

const LIQUIDITY = {
  ok: true,
  net: { ok: true, dailyDrainBn: null, weeklyDrainBn: -12.4, direction: "supply" },
} as unknown as DollarLiquidityPayload;

describe("폰 시장 화면 — Figma 터미널 팔레트 · 핵심 위주", () => {
  it("바탕은 #02040a 터미널, 첫 화면에는 핵심 수치 한 줄과 탭·급변 시장만 펼쳐진다", () => {
    const html = renderToStaticMarkup(createElement(MobileMarketDesk, { lang: "ko" }));
    expect(html).toContain('data-mobile-market-desk');
    expect(html).toContain('data-mobile-market-palette="figma-terminal"');
    expect(html).toContain("background:#02040a");
    // 핵심 수치 1줄 — M2 유동성 · 순유동성 · MOVE
    expect(html).toContain("data-mobile-market-core-summary");
    expect(html).toContain('data-mobile-market-core-cell="m2"');
    expect(html).toContain('data-mobile-market-core-cell="liquidity"');
    expect(html).toContain('data-mobile-market-core-cell="macro"');
    expect(html).toContain("M2 유동성");
    expect(html).toContain("순유동성");
    expect(html).toContain(">MOVE<");
    // 탭 다섯 개
    for (const tab of ["all", "prediction", "futures", "options", "fx"]) {
      expect(html).toContain(`data-mobile-market-tab="${tab}"`);
    }
    for (const label of ["전체", "예측시장", "선물", "옵션", "환율"]) expect(html).toContain(label);
    expect(html).toContain("data-mobile-market-board");
    // 상세 표·차트는 처음에 접혀 있다
    expect(html).not.toContain("data-m2-body");
    expect(html).not.toContain("data-liquidity-cot-body");
    expect(html).not.toContain("data-macro-desk-body");
    expect(html).not.toContain("data-orderbook-panel");
    expect(html).toContain('data-mobile-market-fold="indices"');
    expect(html).toContain('data-mobile-market-fold="rates"');
    expect(html).toContain('data-mobile-market-fold="geo"');
    expect(html).toContain('data-mobile-market-fold="chokes"');
    // 접힌 블록의 무거운 부품(국채 금리 판·지경학 게이지)은 열기 전에는 마운트하지 않는다
    expect(html).not.toContain("data-sovereign-rates");
    expect(html).not.toContain("finint-ticker");
  });

  it("출처 표기는 API 약어가 아니라 원문 기관 이름을 쓴다", () => {
    const src = read("./MobileMarketDesk.tsx");
    expect(src).toContain("야후 파이낸스");
    expect(src).toContain("미 연준 공식 통계");
    expect(src).not.toMatch(/\bFRED\b/);
    expect(src).not.toContain("AGSI+");
    expect(src).not.toContain("Fiscal Data");
  });

  it("핵심 수치 칸은 받은 값만 적는다 — M2·순유동성·MOVE", () => {
    const html = renderToStaticMarkup(
      createElement(MobileMarketCoreSummary, {
        lang: "ko",
        m2: M2,
        macro: MACRO,
        liquidity: LIQUIDITY,
        loading: false,
        open: { m2: false, liquidity: true, macro: false },
        onSelect: () => {},
      }),
    );
    expect(html).toContain("$23.30T");
    expect(html).toContain("YoY +4.4%");
    expect(html).toContain("$6.10T");
    expect(html).toContain("MOVE 105.2");
    expect(html).toContain("HY 3.12%");
    // 열린 칸은 aria-expanded=true, 접힌 칸은 false
    expect(html).toMatch(/data-mobile-market-core-cell="liquidity"[^>]*aria-expanded="true"|aria-expanded="true"[^>]*data-mobile-market-core-cell="liquidity"/);
    expect(html).toMatch(/data-mobile-market-core-cell="m2"[^>]*aria-expanded="false"|aria-expanded="false"[^>]*data-mobile-market-core-cell="m2"/);
  });

  it("자료가 없으면 0으로 채우지 않고 「자료 없음」으로 둔다", () => {
    const html = renderToStaticMarkup(
      createElement(MobileMarketCoreSummary, {
        lang: "ko",
        m2: null,
        macro: null,
        liquidity: null,
        loading: false,
        open: { m2: false, liquidity: false, macro: false },
        onSelect: () => {},
      }),
    );
    expect(html).toContain("자료 없음");
    expect(html).not.toContain("$0");
  });

  it("급변 자산은 등락률 절댓값이 큰 순서 — 등락률을 모르는 자산은 뒤로", () => {
    const rows = [
      { symbol: "A", changePercent: 0.2 },
      { symbol: "B", changePercent: -3.4 },
      { symbol: "C", changePercent: null },
      { symbol: "D", changePercent: 1.1 },
    ];
    expect(topMovingAssets(rows, 3).map((r) => r.symbol)).toEqual(["B", "D", "A"]);
  });
});

describe("Kalshi 카드 한글화 — Polymarket과 같은 번역 지도(2026-12-22 감사)", () => {
  const QUESTION = "Will Nicolás Maduro be the head of state of Venezuela on Dec 31, 2026?";
  const market = {
    ticker: "KXVENPRES-26DEC31",
    eventTicker: "KXVENPRES",
    seriesTicker: "KXVENPRES",
    eventTitle: "Venezuela head of state on Dec 31, 2026?",
    question: QUESTION,
    subtitle: null,
    topic: "geopolitics",
    category: "politics",
    probability: 0.974,
    priceBasis: "mid",
    yesBid: 0.97,
    yesAsk: 0.98,
    lastPrice: 0.97,
    volume24h: 36800,
    openInterest: null,
    closeTime: "2026-12-31T00:00:00Z",
    daysToClose: 10,
    url: "https://kalshi.com/markets/kxvenpres",
    evidence: null,
  } as unknown as KalshiMarket;

  it("번역 지도에 한국어가 있으면 질문을 한국어로 보여 준다", () => {
    const koQuestion = "2026년 12월 31일 니콜라스 마두로가 베네수엘라 국가원수인가?";
    const html = renderToStaticMarkup(
      createElement(MobileKalshiRow, {
        market,
        lang: "ko",
        tr: (s: string) => (s === QUESTION ? koQuestion : s),
      }),
    );
    expect(html).toContain("data-mobile-kalshi=\"KXVENPRES-26DEC31\"");
    expect(html).toContain(koQuestion);
    expect(html).not.toContain(QUESTION);
  });

  it("번역 전·영어 화면이면 원문 영어 질문 그대로 — 지어내지 않는다", () => {
    const koFallback = renderToStaticMarkup(
      createElement(MobileKalshiRow, { market, lang: "ko", tr: (s: string) => s }),
    );
    expect(koFallback).toContain(QUESTION);
    const en = renderToStaticMarkup(createElement(MobileKalshiRow, { market, lang: "en" }));
    expect(en).toContain(QUESTION);
  });

  it("증시 탭이 Kalshi 질문을 useTr 입력에 넣고 행에 tr을 넘긴다", () => {
    const src = read("./MobileMarketDesk.tsx");
    expect(src).toContain("kalshi.markets.slice(0, 6).map((market) => market.question || market.eventTitle)");
    expect(src).toContain("<MobileKalshiRow key={market.ticker} market={market} lang={lang} tr={tr} />");
    // 유료 번역 루프를 새로 붙이지 않는다 — 기존 useTr 지도만 쓴다
    expect(src).toContain("const tr = useTr(");
  });
});
