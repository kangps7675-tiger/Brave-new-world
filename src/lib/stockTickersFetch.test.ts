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

import { fetchStockTickers } from "./stockTickersFetch";

/**
 * Yahoo 시세 방어 — 형식이 바뀌거나 한 종목이 깨져도 화면 전체가 502가 되지 않게.
 * 숫자를 문자열로 주는 응답도 읽고, 묶음이 터지면 종목별로 다시 묻는다.
 */
describe("Yahoo 시세 받기", () => {
  beforeEach(() => {
    quoteMock.mockReset();
    chartMock.mockReset();
    chartMock.mockResolvedValue({ quotes: [] });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("문자열로 온 가격·등락도 숫자로 읽는다", async () => {
    quoteMock.mockResolvedValue([
      { symbol: "CL=F", regularMarketPrice: "71.25", regularMarketPreviousClose: "70.00" },
    ]);
    const items = await fetchStockTickers();
    const oil = items.find((item) => item.symbol === "CL=F")!;
    expect(oil.price).toBe(71.25);
    expect(oil.changePercent).toBeCloseTo(1.7857, 3);
  });

  it("묶음 호출이 터지면 종목별로 다시 물어 읽힌 종목만 쓴다", async () => {
    quoteMock.mockImplementation(async (symbols: unknown) => {
      if (Array.isArray(symbols)) throw new Error("Failed to validate quote response");
      if (symbols === "CL=F") throw new Error("quote not found");
      return [{ symbol: symbols, regularMarketPrice: 10, regularMarketPreviousClose: 9 }] as never;
    });
    const items = await fetchStockTickers();
    expect(items.find((item) => item.symbol === "CL=F")!.price).toBeNull();
    expect(items.some((item) => item.price === 10)).toBe(true);
  });

  it("한 건도 못 읽으면 빈 시세를 200으로 내보내지 않는다", async () => {
    quoteMock.mockRejectedValue(new Error("down"));
    await expect(fetchStockTickers()).rejects.toThrow(/시세를 한 건도/);
  });
});
