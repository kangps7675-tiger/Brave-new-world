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

import {
  EQUITY_TREND_MONTH_LOOKBACK_DAYS,
  EQUITY_TREND_QUARTER_LOOKBACK_DAYS,
  fetchStockTickers,
  lookbackChangePercent,
  stubStockTickers,
} from "./stockTickersFetch";
import { quoteStatusOf } from "./quoteStatus";

/**
 * Yahoo 시세 방어 — 형식이 바뀌거나 한 종목이 깨져도 화면 전체가 502가 되지 않게.
 * 숫자를 문자열로 주는 응답도 읽고, 묶음이 터지면 종목별로 다시 묻는다.
 */
describe("Yahoo 시세 받기", () => {
  beforeEach(() => {
    // 묵은 시세 규칙(평일 이틀 초과)이 실제 시계를 읽으므로, 12/18 고정 값 테스트가 날이 지나면 깨진다.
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

describe("장기 추세 — 1개월·3개월 등락(일봉 이력)", () => {
  const DAY = 24 * 60 * 60 * 1000;
  const LAST = Date.parse("2026-12-22T00:00:00Z");

  it("마지막 봉보다 30일·91일 전의 마지막 봉 종가와 견준다", () => {
    const times = [LAST - 100 * DAY, LAST - 95 * DAY, LAST - 40 * DAY, LAST - 35 * DAY, LAST - 5 * DAY, LAST];
    const closes = [80, 90, 100, 110, 120, 125];
    expect(EQUITY_TREND_MONTH_LOOKBACK_DAYS).toBe(30);
    expect(EQUITY_TREND_QUARTER_LOOKBACK_DAYS).toBe(91);
    // 30일 전(LAST-30일) 이전 마지막 봉은 LAST-35일의 110
    expect(lookbackChangePercent(closes, times, EQUITY_TREND_MONTH_LOOKBACK_DAYS)).toBeCloseTo(((125 - 110) / 110) * 100, 6);
    // 91일 전 이전 마지막 봉은 LAST-95일의 90
    expect(lookbackChangePercent(closes, times, EQUITY_TREND_QUARTER_LOOKBACK_DAYS)).toBeCloseTo(((125 - 90) / 90) * 100, 6);
  });

  it("이력이 목표 시점까지 닿지 않으면 null — 숫자를 지어내지 않는다(장기 이력 미확인)", () => {
    const times = [LAST - 20 * DAY, LAST - 10 * DAY, LAST];
    const closes = [100, 105, 110];
    expect(lookbackChangePercent(closes, times, EQUITY_TREND_MONTH_LOOKBACK_DAYS)).toBeNull();
    expect(lookbackChangePercent(closes, times, EQUITY_TREND_QUARTER_LOOKBACK_DAYS)).toBeNull();
    // 봉이 1개뿐이거나 비어 있어도 null
    expect(lookbackChangePercent([100], [LAST], 30)).toBeNull();
    expect(lookbackChangePercent([], [], 30)).toBeNull();
    // 길이가 어긋나거나 값이 깨졌으면 null
    expect(lookbackChangePercent([100, 101], [LAST], 30)).toBeNull();
    expect(lookbackChangePercent([0, 0, 110], [LAST - 60 * DAY, LAST - 40 * DAY, LAST], 30)).toBeNull();
    expect(lookbackChangePercent([100, 105, 0], [LAST - 60 * DAY, LAST - 40 * DAY, LAST], 30)).toBeNull();
  });

  it("stub 시세에는 장기 추세 값을 지어내지 않고 null로 둔다", () => {
    const items = stubStockTickers();
    for (const symbol of ["LMT", "NVDA", "ZIM"]) {
      const item = items.find((entry) => entry.symbol === symbol)!;
      expect(item.change1mPercent).toBeNull();
      expect(item.change3mPercent).toBeNull();
    }
  });

  it("일봉 차트에서 스파크라인(최근 40일)과 1개월·3개월 추세를 함께 읽는다", async () => {
    const bars = Array.from({ length: 120 }, (_, index) => {
      const t = LAST - (120 - index) * DAY;
      return { date: new Date(t), close: 100 + index };
    });
    chartMock.mockResolvedValue({ quotes: bars });
    quoteMock.mockResolvedValue([
      { symbol: "LMT", regularMarketPrice: 179, regularMarketPreviousClose: 178, marketState: "CLOSED" },
    ]);
    const items = await fetchStockTickers();
    const lmt = items.find((item) => item.symbol === "LMT")!;
    // 스파크라인은 종전처럼 최근 40일 안의 봉만 남긴다
    expect(lmt.sparkline.length).toBeGreaterThan(20);
    expect(lmt.sparkline.length).toBeLessThan(45);
    expect(lmt.sparkline[lmt.sparkline.length - 1]).toBe(219);
    // 1개월·3개월 추세는 전체 일봉 이력에서 계산한다
    expect(typeof lmt.change1mPercent).toBe("number");
    expect(typeof lmt.change3mPercent).toBe("number");
  });
});
