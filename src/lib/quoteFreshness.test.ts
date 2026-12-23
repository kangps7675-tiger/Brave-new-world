import { describe, expect, it } from "vitest";
import type { StockTickerItem } from "./stockTickers";
import {
  applyQuoteFreshness,
  isNewerQuote,
  isQuoteStale,
  quoteAsOfLabel,
  weekdaysSince,
} from "./quoteFreshness";

const SUN = Date.parse("2026-12-20T01:30:00Z");
const WED = Date.parse("2026-12-23T09:00:00Z");

describe("isQuoteStale", () => {
  it("금요일 값은 주말·월·화요일까지 산다", () => {
    expect(isQuoteStale({ symbol: "CL=F", asOf: "2026-12-18" }, SUN)).toBe(false);
    expect(isQuoteStale({ symbol: "CL=F", asOf: "2026-12-18" }, Date.parse("2026-12-22T12:00:00Z"))).toBe(false);
    expect(isQuoteStale({ symbol: "CL=F", asOf: "2026-12-18" }, WED)).toBe(true);
  });

  it("점검에서 본 값 — 유가 12/15, 천연가스 12/08은 일요일 기준으로 묵었다", () => {
    expect(isQuoteStale({ symbol: "CL=F", asOf: "2026-12-15" }, SUN)).toBe(true);
    expect(isQuoteStale({ symbol: "NG=F", asOf: "2026-12-08" }, SUN)).toBe(true);
  });

  it("월간 계열은 두 달까지 묵었다고 보지 않는다", () => {
    expect(isQuoteStale({ symbol: "FEDFUNDS", asOf: "2026-11-01" }, SUN)).toBe(false);
    expect(isQuoteStale({ symbol: "FEDFUNDS", asOf: "2026-09-01" }, SUN)).toBe(true);
  });

  it("날짜를 모르면 묵었다고 적지 않는다", () => {
    expect(isQuoteStale({ symbol: "CL=F", asOf: null }, SUN)).toBe(false);
    expect(isQuoteStale({ symbol: "CL=F", asOf: "garbage" }, SUN)).toBe(false);
  });

  it("평일 수를 센다", () => {
    expect(weekdaysSince(Date.parse("2026-12-18T00:00:00Z"), SUN)).toBe(0);
    expect(weekdaysSince(Date.parse("2026-12-15T00:00:00Z"), SUN)).toBe(3);
  });
});

describe("applyQuoteFreshness", () => {
  it("묵은 값은 등락률을 비우고 가격과 날짜는 남긴다", () => {
    const [gas, oil] = applyQuoteFreshness<StockTickerItem>(
      [
        { symbol: "NG=F", label: "g", price: 3.09, changePercent: 21.65, asOf: "2026-12-08", sparkline: [] },
        { symbol: "CL=F", label: "o", price: 70, changePercent: -1, asOf: "2026-12-18", sparkline: [] },
      ],
      SUN,
    );
    expect(gas).toMatchObject({ price: 3.09, changePercent: null, stale: true, asOf: "2026-12-08" });
    expect(oil).toMatchObject({ changePercent: -1 });
    expect(oil.stale).toBeUndefined();
  });
});

describe("isNewerQuote · quoteAsOfLabel", () => {
  it("날짜가 더 새로울 때만 바꾼다", () => {
    expect(isNewerQuote("2026-12-18", "2026-12-15")).toBe(true);
    expect(isNewerQuote("2026-12-08", "2026-12-18")).toBe(false);
    expect(isNewerQuote("2026-12-18", "2026-12-18")).toBe(false);
    expect(isNewerQuote(null, "2026-12-18")).toBe(false);
    expect(isNewerQuote("2026-12-18", null)).toBe(false);
  });

  it("기준일 표기", () => {
    expect(quoteAsOfLabel("2026-12-08", false)).toBe("12/08 기준");
    expect(quoteAsOfLabel("2026-12-08", true)).toBe("as of 12/08");
    expect(quoteAsOfLabel(null, false)).toBeNull();
  });
});
