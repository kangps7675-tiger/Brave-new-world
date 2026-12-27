import { describe, expect, it } from "vitest";
import {
  CHART_DAY_MS,
  CHART_HOUR_MS,
  CHART_TIMEFRAMES,
  CHART_TIMEFRAME_KEYS,
  YAHOO_CHART_SPEC,
  chartTimeframe,
  chartTimeframeLabel,
  chartTimeframeOptions,
  dataSpanMsFromDates,
  dataSpanMsFromTimes,
  downsampleChartPoints,
  isChartTimeframeKey,
  isTimeframeEnabledForCadence,
  slicePointsByTimeframeDate,
  slicePointsByTimeframeTime,
  sliceWeeklyValuesByTimeframe,
  trimPointsToLastWindow,
  weeklyHistorySpanMs,
} from "@/lib/chartRanges";

describe("chartRanges — 10단 기간 공용 규격", () => {
  it("10단 키와 한/영 표기가 사용자 확정 순서 그대로다", () => {
    expect([...CHART_TIMEFRAME_KEYS]).toEqual(["6H", "1D", "1W", "1M", "3M", "6M", "1Y", "3Y", "5Y", "10Y"]);
    expect(CHART_TIMEFRAMES.map((t) => t.labelKo)).toEqual([
      "6시간",
      "1일",
      "1주",
      "1개월",
      "3개월",
      "6개월",
      "1년",
      "3년",
      "5년",
      "10년",
    ]);
    expect(CHART_TIMEFRAMES.map((t) => t.labelEn)).toEqual([
      "6H",
      "1D",
      "1W",
      "1M",
      "3M",
      "6M",
      "1Y",
      "3Y",
      "5Y",
      "10Y",
    ]);
  });

  it("구간 길이는 오름차순이고 시간·일 상수와 맞다", () => {
    expect(chartTimeframe("6H").windowMs).toBe(6 * CHART_HOUR_MS);
    expect(chartTimeframe("1D").windowMs).toBe(CHART_DAY_MS);
    expect(chartTimeframe("10Y").windowMs).toBe(10 * 365 * CHART_DAY_MS);
    for (let i = 1; i < CHART_TIMEFRAMES.length; i += 1) {
      expect(CHART_TIMEFRAMES[i]!.windowMs).toBeGreaterThan(CHART_TIMEFRAMES[i - 1]!.windowMs);
    }
  });

  it("키 판별·라벨 도우미가 아는 키만 받는다", () => {
    expect(isChartTimeframeKey("6H")).toBe(true);
    expect(isChartTimeframeKey("10Y")).toBe(true);
    expect(isChartTimeframeKey("2Y")).toBe(false);
    expect(isChartTimeframeKey(null)).toBe(false);
    expect(chartTimeframeLabel("3M", "ko")).toBe("3개월");
    expect(chartTimeframeLabel("3M", "en")).toBe("3M");
  });

  it("거래 자산(장중 시세)은 10단 모두 연다", () => {
    const options = chartTimeframeOptions("intraday", "ko");
    expect(options).toHaveLength(10);
    expect(options.every((o) => o.enabled && o.reason == null)).toBe(true);
  });

  it("일간 계열은 6시간·1일을 잠그고 「일 1회 발표 지표」라고 적는다", () => {
    const options = chartTimeframeOptions("daily", "ko");
    const off = options.filter((o) => !o.enabled);
    expect(off.map((o) => o.key)).toEqual(["6H", "1D"]);
    expect(off.every((o) => o.reason === "일 1회 발표 지표")).toBe(true);
    expect(options.filter((o) => o.enabled).map((o) => o.key)).toEqual([
      "1W",
      "1M",
      "3M",
      "6M",
      "1Y",
      "3Y",
      "5Y",
      "10Y",
    ]);
  });

  it("주간(COT) 계열은 6시간·1일·1주를 잠근다 — 「주 1회 발표 지표」", () => {
    const options = chartTimeframeOptions("weekly", "en");
    expect(options.filter((o) => !o.enabled).map((o) => o.key)).toEqual(["6H", "1D", "1W"]);
    expect(options.find((o) => o.key === "1W")!.reason).toBe("Weekly series");
    expect(options.find((o) => o.key === "1M")!.enabled).toBe(true);
  });

  it("월간(M2) 계열은 6시간·1일·1주·1개월을 잠그고 3개월부터 연다", () => {
    const options = chartTimeframeOptions("monthly", "ko");
    expect(options.filter((o) => !o.enabled).map((o) => o.key)).toEqual(["6H", "1D", "1W", "1M"]);
    expect(options.find((o) => o.key === "1M")!.reason).toBe("월 1회 발표 지표");
    expect(options.find((o) => o.key === "3M")!.enabled).toBe(true);
  });

  it("보유 시계열보다 긴 구간은 「자료 범위 밖」으로 잠근다", () => {
    // 5년치(260주)만 있는 COT — 10년 구간만 잠기고 5년은 열린다
    const span = 259 * 7 * CHART_DAY_MS;
    const options = chartTimeframeOptions("weekly", "ko", { dataSpanMs: span });
    expect(options.find((o) => o.key === "5Y")!.enabled).toBe(true);
    expect(options.find((o) => o.key === "10Y")!.enabled).toBe(false);
    expect(options.find((o) => o.key === "10Y")!.reason).toBe("자료 범위 밖");
    // 발표 주기 사유가 먼저다
    expect(options.find((o) => o.key === "6H")!.reason).toBe("주 1회 발표 지표");
  });

  it("발표 주기 판정은 순수 함수로도 같다", () => {
    expect(isTimeframeEnabledForCadence("intraday", "6H")).toBe(true);
    expect(isTimeframeEnabledForCadence("daily", "1D")).toBe(false);
    expect(isTimeframeEnabledForCadence("daily", "1W")).toBe(true);
    expect(isTimeframeEnabledForCadence("weekly", "1W")).toBe(false);
    expect(isTimeframeEnabledForCadence("weekly", "1M")).toBe(true);
    expect(isTimeframeEnabledForCadence("monthly", "1M")).toBe(false);
    expect(isTimeframeEnabledForCadence("monthly", "3M")).toBe(true);
  });

  it("Yahoo 10단 구간·간격이 모두 정의돼 있고 기간별로 다른 봉을 고른다", () => {
    for (const key of CHART_TIMEFRAME_KEYS) {
      const spec = YAHOO_CHART_SPEC[key];
      expect(spec.range.length).toBeGreaterThan(0);
      expect(spec.interval.length).toBeGreaterThan(0);
      expect(spec.maxPoints).toBeGreaterThanOrEqual(30);
    }
    expect(YAHOO_CHART_SPEC["6H"]).toMatchObject({ range: "1d", interval: "5m" });
    expect(YAHOO_CHART_SPEC["1D"]).toMatchObject({ range: "5d", interval: "15m" });
    expect(YAHOO_CHART_SPEC["1W"]).toMatchObject({ range: "1mo", interval: "30m", trimLastMs: 7 * CHART_DAY_MS });
    expect(YAHOO_CHART_SPEC["1M"].interval).toBe("1d");
    expect(YAHOO_CHART_SPEC["3Y"].interval).toBe("1wk");
    expect(YAHOO_CHART_SPEC["10Y"]).toMatchObject({ range: "10y", interval: "1mo" });
  });

  it("1W는 정확히 7일 창으로 자른다 — 주식·코인·선물·금리 모두", () => {
    // 1개월치 30분봉(약 30일)을 받아도 마지막 봉에서 뒤로 7일만 남는다
    const last = Date.parse("2026-12-27T08:30:00Z");
    const raw = Array.from({ length: 30 * 48 }, (_, i) => ({ t: last - (30 * 48 - 1 - i) * 30 * 60_000, c: 100 + i }));
    const trimmed = trimPointsToLastWindow(raw, YAHOO_CHART_SPEC["1W"].trimLastMs!);
    expect(YAHOO_CHART_SPEC["1W"].trimLastMs).toBe(chartTimeframe("1W").windowMs);
    expect(YAHOO_CHART_SPEC["1W"].trimLastMs).toBe(7 * CHART_DAY_MS);
    expect(trimmed[trimmed.length - 1]!.t).toBe(last);
    expect(trimmed[0]!.t).toBeGreaterThanOrEqual(last - 7 * CHART_DAY_MS);
    expect(last - trimmed[0]!.t).toBeLessThanOrEqual(7 * CHART_DAY_MS + 30 * 60_000);
    expect(trimmed.length).toBeGreaterThanOrEqual(48 * 7 - 1);
  });

  it("마지막 점 기준으로 구간을 자른다(날짜·시각)", () => {
    const dated = [
      { date: "2026-01-02", value: 1 },
      { date: "2026-05-01", value: 2 },
      { date: "2026-11-25", value: 3 },
      { date: "2026-12-20", value: 4 },
    ];
    expect(slicePointsByTimeframeDate(dated, "1M").map((p) => p.date)).toEqual([
      "2026-11-25",
      "2026-12-20",
    ]);
    expect(slicePointsByTimeframeDate(dated, "3Y")).toHaveLength(4);

    const t0 = Date.parse("2026-12-22T00:00:00Z");
    const timed = [
      { t: t0 - 30 * CHART_HOUR_MS, c: 1 },
      { t: t0 - 5 * CHART_HOUR_MS, c: 2 },
      { t: t0 - 1 * CHART_HOUR_MS, c: 3 },
    ];
    expect(slicePointsByTimeframeTime(timed, "6H").map((p) => p.c)).toEqual([2, 3]);
    expect(trimPointsToLastWindow(timed, 2 * CHART_HOUR_MS).map((p) => p.c)).toEqual([3]);
  });

  it("점을 균등하게 솎되 첫 점과 마지막 점은 남긴다", () => {
    const points = Array.from({ length: 500 }, (_, i) => i);
    const out = downsampleChartPoints(points, 100);
    expect(out.length).toBeLessThanOrEqual(100);
    expect(out[0]).toBe(0);
    expect(out[out.length - 1]).toBe(499);
    expect(downsampleChartPoints([1, 2], 10)).toEqual([1, 2]);
  });

  it("보유 길이를 날짜·시각 목록에서 잰다", () => {
    expect(dataSpanMsFromDates(["2026-12-01", "2026-12-11"])).toBe(10 * CHART_DAY_MS);
    expect(dataSpanMsFromDates(["2026-12-01"])).toBeNull();
    expect(dataSpanMsFromTimes([1000, 2000, 3000])).toBe(2000);
    expect(dataSpanMsFromTimes([])).toBeNull();
  });

  it("주간 값(주 1회 보고)은 주 수로 자른다 — 1개월 4주 · 1년 52주 · 5년 260주", () => {
    const weekly = Array.from({ length: 300 }, (_, i) => i);
    expect(sliceWeeklyValuesByTimeframe(weekly, "1M")).toHaveLength(4);
    expect(sliceWeeklyValuesByTimeframe(weekly, "3M")).toHaveLength(13);
    expect(sliceWeeklyValuesByTimeframe(weekly, "6M")).toHaveLength(26);
    expect(sliceWeeklyValuesByTimeframe(weekly, "1Y")).toHaveLength(52);
    expect(sliceWeeklyValuesByTimeframe(weekly, "3Y")).toHaveLength(156);
    expect(sliceWeeklyValuesByTimeframe(weekly, "5Y")).toHaveLength(261);
    expect(sliceWeeklyValuesByTimeframe(weekly, "5Y")[0]).toBe(39);
    expect(weeklyHistorySpanMs(260)).toBe(259 * 7 * CHART_DAY_MS);
    expect(weeklyHistorySpanMs(1)).toBeNull();
    // 260주(5년)뿐이면 10년 구간은 「자료 범위 밖」으로 잠긴다
    const options = chartTimeframeOptions("weekly", "ko", { dataSpanMs: weeklyHistorySpanMs(260) });
    expect(options.find((o) => o.key === "5Y")!.enabled).toBe(true);
    expect(options.find((o) => o.key === "10Y")!.enabled).toBe(false);
  });
});
