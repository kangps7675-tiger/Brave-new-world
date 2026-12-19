import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MarketAssetBoardView } from "./MarketMoversCard";
import { buildMarketAssetGroups } from "@/lib/marketAssetBoard";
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
  filter?: "all" | "futures" | "options" | "fx";
  state?: "loading" | "ready" | "failed";
  tickers?: StockTickerItem[];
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
    }),
  );
}

describe("선물 · 옵션 · 환율 보드", () => {
  it("탭 네 개와 전일 대비 기준을 보여 준다", () => {
    const html = render();
    expect(html).toContain("data-market-asset-board");
    expect(html).toContain("선물 · 옵션 · 환율");
    expect(html).toContain("data-asset-filter=\"all\"");
    expect(html).toContain("data-asset-filter=\"futures\"");
    expect(html).toContain("data-asset-filter=\"options\"");
    expect(html).toContain("data-asset-filter=\"fx\"");
    expect(html).toContain("전체");
    expect(html).toContain("선물");
    expect(html).toContain("옵션");
    expect(html).toContain("환율");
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
    expect(html).toContain("미확인 16");
    expect(html).toContain("응답 없음 30개 (미확인)");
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
});
