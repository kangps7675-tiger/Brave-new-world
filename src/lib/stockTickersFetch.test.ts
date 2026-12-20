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

  it("stub 카탈로그에도 신규 지정학·매크로 심볼이 들어가고 값을 지어내지 않는다", () => {
    const items = stubStockTickers();
    const bySymbol = new Map(items.map((item) => [item.symbol, item]));
    for (const symbol of [
      "AVAV", "KTOS", "PLTR", "CRWD", "PANW", "CCJ", "URA", "MP", "LHX", "RKLB", "MOS",
      "TLT", "TIP", "HYG", "KRE", "GS",
      "BABA", "BIDU", "0700.HK", "0981.HK", "1211.HK", "0883.HK", "FXI",
      "CEG", "VST", "SMR", "BWXT", "HII", "329180.KS", "042660.KS", "GEV", "ETN", "PWR", "VRT",
      "RHM.DE", "BA.L", "LRCX", "LNG", "ALB", "FCX", "IRDM", "CIEN",
    ]) {
      const item = bySymbol.get(symbol);
      expect(item, symbol).toBeDefined();
      expect(item!.price, symbol).toBeNull();
      expect(item!.changePercent, symbol).toBeNull();
    }
  });
});
