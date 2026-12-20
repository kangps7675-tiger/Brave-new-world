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
import { quoteStatusOf } from "./quoteStatus";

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
      // stub에는 장 상태 메타를 지어내지 않는다
      expect(item!.marketState, symbol).toBeUndefined();
    }
  });

  it("프리마켓(PRE) 상장 종목은 preMarketPrice와 등락률을 우선 쓰고 PRE 메타를 남긴다", async () => {
    quoteMock.mockResolvedValue([
      {
        symbol: "NVDA",
        regularMarketPrice: 100,
        regularMarketPreviousClose: 98,
        regularMarketTime: new Date("2026-12-18T21:00:00Z"),
        marketState: "PRE",
        exchangeDataDelayedBy: 15,
        preMarketPrice: 102.5,
        preMarketChangePercent: 4.59,
        preMarketTime: 1797595500,
      },
    ]);
    const items = await fetchStockTickers();
    const nvda = items.find((item) => item.symbol === "NVDA")!;
    expect(nvda.price).toBe(102.5);
    expect(nvda.changePercent).toBeCloseTo(4.59, 6);
    expect(nvda.marketState).toBe("PRE");
    expect(nvda.exchangeDataDelayedBy).toBe(15);
    expect(nvda.quoteTime).toBe(new Date(1797595500 * 1000).toISOString());
    expect(nvda.asOf).toBe("2026-12-18");
    expect(quoteStatusOf(nvda)).toMatchObject({ kind: "pre" });
  });

  it("애프터마켓(POST)은 postMarketPrice를 우선 쓰고, 가격이 없으면 정규장 값으로 돌아간다", async () => {
    quoteMock.mockResolvedValue([
      {
        symbol: "LMT",
        regularMarketPrice: 500,
        regularMarketPreviousClose: 490,
        regularMarketTime: new Date("2026-12-18T21:00:00Z"),
        marketState: "POST",
        exchangeDataDelayedBy: 15,
        postMarketPrice: 505,
        postMarketChangePercent: 3.06,
        postMarketTime: new Date("2026-12-18T22:10:00Z"),
      },
      {
        symbol: "RTX",
        regularMarketPrice: 180,
        regularMarketPreviousClose: 178,
        marketState: "POST",
        exchangeDataDelayedBy: 15,
      },
    ]);
    const items = await fetchStockTickers();
    const lmt = items.find((item) => item.symbol === "LMT")!;
    expect(lmt.price).toBe(505);
    expect(lmt.changePercent).toBeCloseTo(3.06, 6);
    expect(lmt.quoteTime).toBe("2026-12-18T22:10:00.000Z");
    expect(quoteStatusOf(lmt)?.kind).toBe("post");

    const rtx = items.find((item) => item.symbol === "RTX")!;
    expect(rtx.price).toBe(180);
    expect(quoteStatusOf(rtx)?.kind).toBe("post");
  });

  it("선물·외환·크립토는 프리·애프터마켓 시간대에도 정규 시세를 그대로 쓰고 휴장으로 뭉개지 않는다", async () => {
    quoteMock.mockResolvedValue([
      {
        symbol: "CL=F",
        regularMarketPrice: 71.25,
        regularMarketPreviousClose: 70,
        marketState: "PRE",
        exchangeDataDelayedBy: 15,
        preMarketPrice: 99,
      },
      {
        symbol: "KRW=X",
        regularMarketPrice: 1344.36,
        regularMarketPreviousClose: 1340,
        marketState: "REGULAR",
        exchangeDataDelayedBy: 0,
      },
      {
        symbol: "BTC-USD",
        regularMarketPrice: 95000,
        regularMarketPreviousClose: 94000,
        marketState: "REGULAR",
        exchangeDataDelayedBy: 0,
      },
    ]);
    const items = await fetchStockTickers();
    const oil = items.find((item) => item.symbol === "CL=F")!;
    expect(oil.price).toBe(71.25);
    expect(quoteStatusOf(oil)?.kind).toBe("delayed");
    expect(quoteStatusOf(oil)?.delayMinutes).toBe(15);

    const fx = items.find((item) => item.symbol === "KRW=X")!;
    expect(fx.price).toBe(1344.36);
    expect(quoteStatusOf(fx)?.kind).toBe("live");

    const btc = items.find((item) => item.symbol === "BTC-USD")!;
    expect(quoteStatusOf(btc)?.kind).toBe("live");
  });

  it("장이 닫힌(CLOSED) 주식은 마지막 체결 시각을 메타로 남기고 배지가 휴장으로 읽는다", async () => {
    quoteMock.mockResolvedValue([
      {
        symbol: "AAPL",
        regularMarketPrice: 230,
        regularMarketPreviousClose: 228,
        regularMarketTime: new Date("2026-12-18T21:00:00Z"),
        marketState: "CLOSED",
        exchangeDataDelayedBy: 15,
      },
    ]);
    const items = await fetchStockTickers();
    const aapl = items.find((item) => item.symbol === "AAPL")!;
    const status = quoteStatusOf(aapl);
    expect(status?.kind).toBe("closed");
    expect(status?.asOf).toBe("2026-12-18T21:00:00.000Z");
  });
});
