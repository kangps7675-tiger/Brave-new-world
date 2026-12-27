import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { quoteMock, chartMock } = vi.hoisted(() => ({
  quoteMock: vi.fn(),
  chartMock: vi.fn(),
}));

vi.mock("yahoo-finance2", () => ({
  default: class {
    quote = quoteMock;
    chart = chartMock;
  },
}));

import { fetchStockTickers, stubStockTickers } from "./stockTickersFetch";

/**
 * 실제 시가총액 — 이미 받아 오는 Yahoo quote 응답의 `marketCap`을 그대로 옮긴다(추가 호출 0회).
 * 응답에 없거나 양수가 아니면 null — 0이나 추정 숫자로 채우지 않는다.
 */
describe("Yahoo 시세의 실제 marketCap 옮기기", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-18T22:30:00Z"));
    quoteMock.mockReset();
    chartMock.mockReset();
    chartMock.mockResolvedValue({ quotes: [] });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it("quote.marketCap(숫자·문자열)을 StockTickerItem.marketCap으로 옮긴다 — 추가 호출 없다", async () => {
    quoteMock.mockResolvedValue([
      { symbol: "AAPL", regularMarketPrice: 250.1, regularMarketPreviousClose: 248, marketCap: 5_023_300_000_000 },
      { symbol: "MSFT", regularMarketPrice: 480.2, regularMarketPreviousClose: 483, marketCap: "3400000000000" },
    ]);
    const items = await fetchStockTickers();
    const aapl = items.find((item) => item.symbol === "AAPL")!;
    const msft = items.find((item) => item.symbol === "MSFT")!;
    expect(aapl.marketCap).toBe(5_023_300_000_000);
    expect(msft.marketCap).toBe(3_400_000_000_000);
    // 기존 quote 묶음 호출 한 번뿐 — 시총을 따로 더 부르지 않는다
    expect(quoteMock).toHaveBeenCalledTimes(1);
    expect(chartMock.mock.calls.every(([symbol]) => typeof symbol === "string")).toBe(true);
  });

  it("시총이 없거나 0·음수·문자가 아니면 null — 지어내지 않는다", async () => {
    quoteMock.mockResolvedValue([
      { symbol: "AAPL", regularMarketPrice: 250.1, regularMarketPreviousClose: 248 },
      { symbol: "MSFT", regularMarketPrice: 480.2, regularMarketPreviousClose: 483, marketCap: 0 },
      { symbol: "NVDA", regularMarketPrice: 180.4, regularMarketPreviousClose: 178, marketCap: -1 },
      { symbol: "TSM", regularMarketPrice: 190.2, regularMarketPreviousClose: 188, marketCap: "not-a-number" },
    ]);
    const items = await fetchStockTickers();
    for (const symbol of ["AAPL", "MSFT", "NVDA", "TSM"]) {
      expect(items.find((item) => item.symbol === symbol)!.marketCap).toBeNull();
    }
    // quote가 없는 다른 종목(선물·지수 등)도 null
    expect(items.find((item) => item.symbol === "CL=F")!.marketCap).toBeNull();
  });

  it("stub 시세도 시총은 null — 숫자를 지어내지 않는다", () => {
    const items = stubStockTickers();
    expect(items.length).toBeGreaterThan(0);
    expect(items.every((item) => item.marketCap === null)).toBe(true);
  });
});
