import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { quoteMock, chartMock, fredMock } = vi.hoisted(() => ({
  quoteMock: vi.fn(),
  chartMock: vi.fn(),
  fredMock: vi.fn(),
}));

vi.mock("yahoo-finance2", () => ({
  default: class {
    quote = quoteMock;
    chart = chartMock;
  },
}));

vi.mock("@/lib/fred", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/fred")>();
  return { ...actual, hasFredApiKey: () => true, fetchFredReadingsBySymbol: fredMock };
});

import { fetchStockTickers, preferQuote, yahooAsOf } from "./stockTickersFetch";

/**
 * 2026-12-20 점검: 천연가스가 12/08 FRED 현물값인데 「전일 대비 +21.65%」로 떴다.
 * FRED가 Yahoo의 새 시세를 덮어쓰지 않고, 묵은 값은 등락률을 비우는지 본다.
 */
describe("시세 날짜 — FRED가 새 시세를 덮지 않는다", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-20T01:30:00Z")); // 일요일
    quoteMock.mockReset();
    chartMock.mockReset();
    fredMock.mockReset();
    chartMock.mockResolvedValue({ quotes: [] });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it("Yahoo 금요일 시세가 있으면 12/08 FRED 값으로 바꾸지 않는다", async () => {
    quoteMock.mockResolvedValue([
      {
        symbol: "NG=F",
        regularMarketPrice: 3.4,
        regularMarketPreviousClose: 3.5,
        regularMarketTime: new Date("2026-12-18T21:59:00Z"),
      },
    ]);
    fredMock.mockResolvedValue(
      new Map([
        [
          "NG=F",
          { price: 3.09, changePercent: 21.65, sparkline: [2.54, 3.09], sparklineAt: [0, 1], asOf: "2026-12-08" },
        ],
      ]),
    );
    const items = await fetchStockTickers();
    const gas = items.find((item) => item.symbol === "NG=F")!;
    expect(gas.price).toBe(3.4);
    expect(gas.quoteSource).toBe("yahoo");
    expect(gas.asOf).toBe("2026-12-18");
    expect(gas.stale).toBeFalsy();
    expect(gas.changePercent).toBeCloseTo(-2.857, 2);
  });

  it("Yahoo가 비어 FRED 값만 남으면 쓰되, 묵었으면 등락률을 비운다", async () => {
    quoteMock.mockResolvedValue([{ symbol: "CL=F", regularMarketPrice: 70, regularMarketPreviousClose: 69 }]);
    fredMock.mockResolvedValue(
      new Map([
        [
          "NG=F",
          { price: 3.09, changePercent: 21.65, sparkline: [2.54, 3.09], sparklineAt: [0, 1], asOf: "2026-12-08" },
        ],
      ]),
    );
    const items = await fetchStockTickers();
    const gas = items.find((item) => item.symbol === "NG=F")!;
    expect(gas.price).toBe(3.09);
    expect(gas.quoteSource).toBe("fred");
    expect(gas.asOf).toBe("2026-12-08");
    expect(gas.stale).toBe(true);
    expect(gas.changePercent).toBeNull();
  });
});

describe("preferQuote · yahooAsOf", () => {
  const base = { label: "x", changeBasis: "prev-day" as const, sparkline: [] };

  it("Databento 일봉이 Yahoo보다 하루 늦으면 Yahoo를 지킨다", () => {
    const yahoo = { ...base, symbol: "CL=F", price: 71, changePercent: 1, asOf: "2026-12-18" };
    const db = { ...base, symbol: "CL=F", price: 70, changePercent: 0.5, asOf: "2026-12-17" };
    expect(preferQuote(yahoo, db)).toBe(yahoo);
    expect(preferQuote(yahoo, { ...db, asOf: "2026-12-18" })).toEqual({ ...db, asOf: "2026-12-18" });
    expect(preferQuote({ ...yahoo, price: null }, db)).toBe(db);
  });

  it("시세 시각이 초 단위 숫자여도 날짜로 읽고, 없으면 마지막 일봉 날짜를 쓴다", () => {
    expect(yahooAsOf({ regularMarketTime: 1797627540 })).toBe("2026-12-18");
    expect(yahooAsOf(undefined, [Date.parse("2026-12-17T05:00:00Z")])).toBe("2026-12-17");
    expect(yahooAsOf(undefined, [])).toBeNull();
  });
});
