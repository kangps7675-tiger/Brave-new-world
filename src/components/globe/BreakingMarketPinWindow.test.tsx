import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TickerChartBody } from "@/components/globe/BreakingMarketPinWindow";
import type { StockTickerItem } from "@/lib/stockTickers";

const DAY = 24 * 60 * 60 * 1000;
const T0 = Date.UTC(2026, 11, 1, 0, 0, 0);

const ticker: StockTickerItem = {
  symbol: "BZ=F",
  label: "Brent Crude",
  price: 74.2,
  changePercent: 3.2,
  changeBasis: "prev-day",
  asOf: null,
  sparkline: [70, 71.5, 72.2, 73.9, 74.2],
  sparklineAt: [T0, T0 + DAY, T0 + 2 * DAY, T0 + 3 * DAY, T0 + 4 * DAY],
};

function renderChart(value: StockTickerItem, at: number, en = false, quoteAt: number | null = null) {
  return renderToStaticMarkup(
    createElement(TickerChartBody, {
      ticker: value,
      at,
      quoteAt,
      title: en ? "Iran closes Strait of Hormuz" : "이란 호르무즈 해협 봉쇄",
      en,
      lang: en ? "en" : "ko",
    }),
  );
}

describe("속보 시점 시세 차트", () => {
  it("시간축 안의 속보 시각이면 세로선 핀과 라벨을 꽂는다", () => {
    const at = T0 + 2.5 * DAY;
    const html = renderChart(ticker, at);
    expect(html).toContain("data-breaking-market-pin");
    expect(html).toContain("data-breaking-market-pin-label");
    expect(html).toContain("속보 발생 ·");
    // 종목 심볼은 바깥 창 머리글(`BreakingMarketPinWindow`)이 그린다 — 차트 본문은 가격·등락·제목만
    expect(html).toContain("이란 호르무즈 해협 봉쇄");
    expect(html).toContain("+3.2%");
    expect(html).toContain("74.20");
    expect(html).not.toContain("data-breaking-market-pin-none");
  });

  it("속보 시각이 차트 기간 밖이면 핀을 찍지 않고 그 사실만 적는다", () => {
    const html = renderChart(ticker, T0 + 30 * DAY);
    expect(html).not.toContain("data-breaking-market-pin=");
    expect(html).not.toContain("data-breaking-market-pin-label");
    expect(html).toContain("data-breaking-market-pin-none");
  });

  it("시간축이 없는 종목에는 핀을 찍지 않는다", () => {
    const html = renderChart({ ...ticker, sparklineAt: undefined }, T0 + 2 * DAY);
    expect(html).not.toContain("data-breaking-market-pin-label");
    expect(html).toContain("data-breaking-market-pin-none");
  });

  it("시세 응답 시각까지 차트 끝을 맞춰 방금 온 속보를 축 끝에 꽂는다", () => {
    const at = T0 + 4 * DAY + 3 * 60 * 60 * 1000;
    const quoteAt = at + 2 * 60 * 1000;
    // 응답 시각이 없으면 마지막 봉 너머라 핀이 없다
    expect(renderChart(ticker, at)).not.toContain("data-breaking-market-pin=");
    const html = renderChart(ticker, at, false, quoteAt);
    expect(html).toContain("data-breaking-market-pin");
    expect(html).toContain("data-breaking-market-pin-label");
  });

  it("스파크라인이 없으면 선 대신 없다고 적는다", () => {
    const html = renderChart({ ...ticker, sparkline: [], sparklineAt: [] }, T0);
    expect(html).toContain("data-breaking-market-no-series");
    expect(html).not.toContain("data-breaking-market-pin");
  });

  it("영어 화면에는 한국어가 남지 않는다", () => {
    const html = renderChart(ticker, T0 + 2.5 * DAY, true);
    expect(html).toContain("Breaking ·");
    expect(html).not.toMatch(/[가-힣]/);
  });
});
