import { describe, expect, it, vi } from "vitest";
import { CHART_DAY_MS, CHART_HOUR_MS, CHART_TIMEFRAME_KEYS } from "@/lib/chartRanges";
import {
  cadenceFromObservationDates,
  fetchStockHistory,
  isKnownStockHistorySymbol,
  parseYahooStockBars,
  shapeStockHistory,
  stockHistorySourceUrl,
  yahooStockChartUrl,
} from "@/lib/stockHistory";

function yahooChart(timestamps: number[], closes: Array<number | null>) {
  return {
    chart: {
      result: [{ timestamp: timestamps, indicators: { quote: [{ close: closes }] } }],
      error: null,
    },
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

const NOW = new Date("2026-12-22T04:00:00Z");

describe("stockHistory — 거래 자산 기간별 Yahoo 이력", () => {
  it("10단 모두 Yahoo 구간·간격을 싣는 URL을 만든다", () => {
    for (const key of CHART_TIMEFRAME_KEYS) {
      const url = yahooStockChartUrl("ES=F", key);
      expect(url).toContain("/v8/finance/chart/ES%3DF?range=");
      expect(url).toMatch(/&interval=(5m|15m|30m|1d|1wk|1mo)$/);
    }
    expect(yahooStockChartUrl("ES=F", "6H")).toContain("range=1d&interval=5m");
    expect(yahooStockChartUrl("ES=F", "1D")).toContain("range=5d&interval=15m");
    expect(yahooStockChartUrl("ES=F", "1W")).toContain("range=1mo&interval=30m");
    expect(yahooStockChartUrl("AAPL", "1M")).toContain("range=1mo&interval=1d");
    expect(yahooStockChartUrl("AAPL", "3M")).toContain("range=3mo&interval=1d");
    expect(yahooStockChartUrl("AAPL", "6M")).toContain("range=6mo&interval=1d");
    expect(yahooStockChartUrl("AAPL", "1Y")).toContain("range=1y&interval=1d");
    expect(yahooStockChartUrl("AAPL", "3Y")).toContain("range=5y&interval=1wk");
    expect(yahooStockChartUrl("AAPL", "5Y")).toContain("range=5y&interval=1wk");
    expect(yahooStockChartUrl("AAPL", "10Y")).toContain("range=10y&interval=1mo");
  });

  it("Yahoo 봉은 종가가 유효한 것만, 시각 순서로, 중복 없이 남긴다", () => {
    const bars = parseYahooStockBars(
      yahooChart(
        [300, 100, 200, 200, 400, 500],
        [3, 1, null, 2.5, 0, -4],
      ),
    );
    expect(bars).toEqual([
      { t: 100_000, c: 1 },
      { t: 200_000, c: 2.5 },
      { t: 300_000, c: 3 },
    ]);
  });

  it("1일 이하 구간은 마지막 봉 시각에서 뒤로 잘라 낸다 — 6시간은 마지막 6시간만", () => {
    const last = Date.parse("2026-12-22T04:00:00Z");
    const stamps = Array.from({ length: 24 * 12 }, (_, i) => last - (24 * 12 - 1 - i) * 5 * 60_000); // 24h 5분봉
    const raw = stamps.map((t, i) => ({ t, c: 100 + i }));
    const shaped = shapeStockHistory(raw, "6H");
    expect(shaped[shaped.length - 1]!.t).toBe(last);
    expect(shaped[0]!.t).toBeGreaterThanOrEqual(last - 6 * CHART_HOUR_MS);
    expect(shaped.length).toBeLessThanOrEqual(73);
  });

  it("1W는 1개월치 30분봉에서 마지막 봉 기준 정확히 7일만 남긴다 — 24시간 자산도", () => {
    const last = Date.parse("2026-12-27T08:30:00Z");
    const stamps = Array.from({ length: 30 * 48 }, (_, i) => last - (30 * 48 - 1 - i) * 30 * 60_000); // 30일 30분봉
    const raw = stamps.map((t, i) => ({ t, c: 100 + i }));
    const shaped = shapeStockHistory(raw, "1W");
    expect(shaped[shaped.length - 1]!.t).toBe(last);
    expect(shaped[0]!.t).toBeGreaterThanOrEqual(last - 7 * CHART_DAY_MS);
    expect(shaped[shaped.length - 1]!.t - shaped[0]!.t).toBeLessThanOrEqual(7 * CHART_DAY_MS);
    expect(shaped.length).toBeGreaterThanOrEqual(48 * 7 - 1);
  });

  it("점이 많으면 균등하게 솎아 낸다", () => {
    const last = Date.parse("2026-12-22T04:00:00Z");
    const raw = Array.from({ length: 400 }, (_, i) => ({ t: last - (400 - 1 - i) * CHART_DAY_MS, c: i }));
    const shaped = shapeStockHistory(raw, "1M");
    expect(shaped.length).toBeLessThanOrEqual(31);
    expect(shaped[shaped.length - 1]!.t).toBe(last);
  });

  it("봉이 2개 미만이면 ok:false · points:[]로 비운다 — 값을 지어내지 않는다", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse(yahooChart([1_797_000_000], [7420])),
    ) as unknown as typeof fetch;
    const out = await fetchStockHistory("ES=F", "6H", { fetchImpl, now: NOW });
    expect(out.ok).toBe(false);
    expect(out.points).toEqual([]);
    expect(out.from).toBeNull();
    expect(out.error).toContain("2개 미만");
    expect(out.source).toBe("yahoo");
  });

  it("정상 응답이면 봉·구간·간격·출처를 그대로 싣는다", async () => {
    const last = 1_797_912_000; // 2026-12-22T04:00:00Z 근처
    const bars = Array.from({ length: 20 }, (_, i) => ({
      t: last - (19 - i) * 300,
      c: 7400 + i,
    }));
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      expect(String(input)).toContain("/v8/finance/chart/ES%3DF?range=1d&interval=5m");
      return jsonResponse(yahooChart(bars.map((b) => b.t), bars.map((b) => b.c)));
    }) as unknown as typeof fetch;
    const out = await fetchStockHistory("ES=F", "6H", { fetchImpl, now: NOW });
    expect(out.ok).toBe(true);
    expect(out.cadence).toBe("intraday");
    expect(out.granularity).toBe("5m");
    expect(out.points).toHaveLength(20);
    expect(out.from).toBe(bars[0]!.t * 1000);
    expect(out.to).toBe(bars[19]!.t * 1000);
    expect(out.requestedFrom).toBe(NOW.getTime() - 6 * CHART_HOUR_MS);
    expect(out.source).toBe("yahoo");
    expect(out.sourceUrl).toContain("finance.yahoo.com");
  });

  it("Yahoo가 실패하면 ok:false와 사유만 싣는다", async () => {
    const fetchImpl = vi.fn(async () => new Response("no", { status: 429 })) as unknown as typeof fetch;
    const out = await fetchStockHistory("AAPL", "1Y", { fetchImpl, now: NOW });
    expect(out.ok).toBe(false);
    expect(out.points).toEqual([]);
    expect(out.error).toContain("Yahoo HTTP 429");
  });

  it("FRED 전용 심볼(FEDFUNDS)은 FRED 관측으로 그리고 월간 주기로 잠근다", async () => {
    const csv = [
      "observation_date,FEDFUNDS",
      "2025-01-01,4.33",
      "2025-02-01,4.33",
      "2025-03-01,4.33",
      "2025-04-01,4.33",
      "2025-05-01,4.33",
      "2025-06-01,4.33",
      "2025-07-01,4.33",
      "2025-08-01,4.33",
      "2025-09-01,4.22",
      "2025-10-01,4.22",
      "2025-11-01,4.09",
      "2025-12-01,3.88",
    ].join("\n");
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      expect(url).toContain("fredgraph.csv?id=FEDFUNDS");
      return new Response(csv, { status: 200, headers: { "content-type": "text/csv" } });
    }) as unknown as typeof fetch;
    const out = await fetchStockHistory("FEDFUNDS", "1Y", { fetchImpl, now: NOW, fredApiKey: null });
    expect(out.ok).toBe(true);
    expect(out.source).toBe("fred");
    expect(out.cadence).toBe("monthly");
    expect(out.granularity).toBe("1mo");
    expect(out.points).toHaveLength(12);
    expect(out.points[0]!.c).toBe(4.33);
    expect(out.sourceUrl).toContain("fred.stlouisfed.org/series/FEDFUNDS");
  });

  it("발표 주기 추정 — 월간 간격이면 monthly", () => {
    expect(cadenceFromObservationDates(["2026-01-01", "2026-02-01", "2026-03-01", "2026-04-01"])).toBe("monthly");
    expect(cadenceFromObservationDates(["2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18"])).toBe("daily");
  });

  it("앱이 쓰는 심볼만 이력 조회를 허용한다", () => {
    expect(isKnownStockHistorySymbol("ES=F")).toBe(true);
    expect(isKnownStockHistorySymbol("NVDA")).toBe(true);
    expect(isKnownStockHistorySymbol("FEDFUNDS")).toBe(true);
    expect(isKnownStockHistorySymbol("EVIL")).toBe(false);
    expect(isKnownStockHistorySymbol("../etc/passwd")).toBe(false);
    expect(stockHistorySourceUrl("ES=F", "yahoo")).toBe("https://finance.yahoo.com/quote/ES%3DF");
  });
});

describe("Yahoo 봉 — 시가·고가·저가 (트레이더 월 봉 차트)", () => {
  it("시가·고가·저가가 앞뒤가 맞으면 붙이고, 빠지거나 어긋나면 종가만 둔다", () => {
    const bars = parseYahooStockBars({
      chart: {
        result: [
          {
            timestamp: [100, 200, 300],
            indicators: {
              quote: [
                {
                  open: [10, 11, 12],
                  high: [12, 10, null],
                  low: [9, 9, 11],
                  close: [11, 10.5, 12.5],
                },
              ],
            },
          },
        ],
      },
    });
    expect(bars).toEqual([
      { t: 100_000, c: 11, o: 10, h: 12, l: 9 },
      // 고가(10)가 시가(11)보다 낮다 — 어긋난 봉은 종가만
      { t: 200_000, c: 10.5 },
      // 고가가 없다 — 종가만
      { t: 300_000, c: 12.5 },
    ]);
  });

  it("S&P 500 구성 종목은 이력 조회를 허용하고, 그 밖의 임의 심볼은 그대로 막는다", () => {
    expect(isKnownStockHistorySymbol("BRK-B")).toBe(true);
    expect(isKnownStockHistorySymbol("ZTS")).toBe(true);
    expect(isKnownStockHistorySymbol("^SOX")).toBe(true);
    expect(isKnownStockHistorySymbol("2YY=F")).toBe(true);
    expect(isKnownStockHistorySymbol("NOTREAL")).toBe(false);
  });
});
