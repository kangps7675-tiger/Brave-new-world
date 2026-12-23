import { describe, expect, it } from "vitest";
import {
  areaChartGeometry,
  buildPriceLadder,
  downsampleValues,
  priceSeriesStats,
  summarizeProbabilityHistory,
} from "@/lib/orderbookChart";

// 10~16 사이를 오르내리는 30개 종가
const CLOSES = [
  10, 11, 12, 13, 14, 13, 12, 11, 10, 12, 14, 15, 16, 14, 13, 12, 11, 12, 13, 14, 15, 14, 13, 12, 11, 10, 11, 12,
  13, 14,
];

describe("buildPriceLadder", () => {
  it("최근 30개 값을 9칸으로 나눠 개수·깊이·방향을 센다", () => {
    const ladder = buildPriceLadder(CLOSES, 14, { bins: 9 });
    expect(ladder).not.toBeNull();
    expect(ladder!.samples).toBe(30);
    expect(ladder!.high).toBe(16);
    expect(ladder!.low).toBe(10);
    expect(ladder!.current).toBe(14);
    expect(ladder!.levels).toHaveLength(9);
    expect(ladder!.levels.reduce((sum, level) => sum + level.count, 0)).toBe(30);
    expect(Math.max(...ladder!.levels.map((level) => level.depth))).toBe(1);
    // 비싼 칸부터 내려간다
    for (let i = 1; i < ladder!.levels.length; i += 1) {
      expect(ladder!.levels[i - 1]!.price).toBeGreaterThan(ladder!.levels[i]!.price);
    }
    expect(ladder!.levels[0]!.extreme).toBe("high");
    expect(ladder!.levels[8]!.extreme).toBe("low");
    // 현재값 14가 든 칸은 mid, 그 위는 ask, 그 아래는 bid
    const mid = ladder!.levels.filter((level) => level.side === "mid");
    const asks = ladder!.levels.filter((level) => level.side === "ask");
    const bids = ladder!.levels.filter((level) => level.side === "bid");
    expect(mid).toHaveLength(1);
    expect(asks.length + bids.length + mid.length).toBe(9);
    expect(asks.every((level) => level.price > 14)).toBe(true);
    expect(bids.every((level) => level.price < 14)).toBe(true);
  });

  it("현재값이 범위 위로 벗어나면 모든 칸이 bid, 아래면 ask다", () => {
    const above = buildPriceLadder(CLOSES, 20, { bins: 5 })!;
    expect(above.levels.every((level) => level.side === "bid")).toBe(true);
    const below = buildPriceLadder(CLOSES, 5, { bins: 5 })!;
    expect(below.levels.every((level) => level.side === "ask")).toBe(true);
  });

  it("값이 2개 미만이거나 전부 같으면 null이다", () => {
    expect(buildPriceLadder([], 10)).toBeNull();
    expect(buildPriceLadder([10], 10)).toBeNull();
    expect(buildPriceLadder([10, 10, 10], 10)).toBeNull();
  });

  it("maxPoints를 주면 최근 값만 센다", () => {
    const ladder = buildPriceLadder([1, 2, 3, 4, 5, 100, 101], 100, { bins: 3, maxPoints: 5 })!;
    expect(ladder.samples).toBe(5);
    expect(ladder.low).toBe(3);
    expect(ladder.high).toBe(101);
  });
});

describe("priceSeriesStats", () => {
  it("고가·저가·변화율·범위·일간 변동성을 계산한다", () => {
    const stats = priceSeriesStats([100, 110, 99, 121], 121)!;
    expect(stats.samples).toBe(4);
    expect(stats.high).toBe(121);
    expect(stats.low).toBe(99);
    expect(stats.current).toBe(121);
    expect(stats.changePct).toBe(21);
    expect(stats.rangePct).toBe(22.22);
    expect(stats.dailyVolPct).toBeCloseTo(16.27, 1);
  });

  it("점이 2개 미만이면 null이다", () => {
    expect(priceSeriesStats([100], 100)).toBeNull();
    expect(priceSeriesStats([], null)).toBeNull();
  });

  it("변동성이 0인 평평한 계열도 0으로 둔다", () => {
    const stats = priceSeriesStats([100, 100, 100, 100], 100)!;
    expect(stats.changePct).toBe(0);
    expect(stats.rangePct).toBe(0);
    expect(stats.dailyVolPct).toBe(0);
  });
});

describe("areaChartGeometry", () => {
  it("선+영역 경로와 축 좌표를 만든다", () => {
    const geo = areaChartGeometry([1, 2, 3], {
      width: 300,
      height: 88,
      padLeft: 4,
      padRight: 40,
      padTop: 8,
      padBottom: 12,
    })!;
    expect(geo.points).toHaveLength(3);
    expect(geo.points[0]).toMatchObject({ x: 4, y: 76, value: 1 });
    expect(geo.points[2]).toMatchObject({ x: 260, y: 8, value: 3 });
    expect(geo.linePath).toBe("M4.00 76.00 L132.00 42.00 L260.00 8.00");
    expect(geo.areaPath).toBe("M4.00 76.00 L132.00 42.00 L260.00 8.00 L260.00 76.00 L4.00 76.00 Z");
    expect(geo.dataMin).toBe(1);
    expect(geo.dataMax).toBe(3);
    expect(geo.plot).toEqual({ left: 4, right: 260, top: 8, bottom: 76 });
    expect(geo.last).toEqual({ x: 260, y: 8 });
  });

  it("평평한 계열은 y축 범위를 벌려 그리고, 2점 미만이면 null이다", () => {
    const flat = areaChartGeometry([5, 5, 5])!;
    expect(flat.max).toBeGreaterThan(flat.min);
    expect(flat.linePath.startsWith("M")).toBe(true);
    expect(areaChartGeometry([5])).toBeNull();
    expect(areaChartGeometry([Number.NaN, 5])).toBeNull();
  });

  it("labels를 주면 점마다 같은 순서로 붙는다", () => {
    const geo = areaChartGeometry([1, 2], { labels: ["2026-01", "2026-02"] })!;
    expect(geo.points[0]!.label).toBe("2026-01");
    expect(geo.points[1]!.label).toBe("2026-02");
  });
});

describe("downsampleValues · summarizeProbabilityHistory", () => {
  it("첫 점과 마지막 점을 남기고 고르게 솎는다", () => {
    const input = Array.from({ length: 100 }, (_, i) => i);
    const out = downsampleValues(input, 10);
    expect(out).toHaveLength(10);
    expect(out[0]).toBe(0);
    expect(out[out.length - 1]).toBe(99);
    expect(downsampleValues(input, 500)).toHaveLength(100);
    expect(downsampleValues([], 10)).toEqual([]);
  });

  it("확률 이력의 고가·저가·변화(%p)·범위를 낸다", () => {
    const summary = summarizeProbabilityHistory([
      { t: 4, p: 0.3 },
      { t: 1, p: 0.2 },
      { t: 2, p: 0.4 },
      { t: 3, p: 0.6 },
    ])!;
    expect(summary.samples).toBe(4);
    expect(summary.values).toEqual([0.2, 0.4, 0.6, 0.3]);
    expect(summary.timestamps).toEqual([1, 2, 3, 4]);
    expect(summary.high).toBe(0.6);
    expect(summary.low).toBe(0.2);
    expect(summary.first).toBe(0.2);
    expect(summary.latest).toBe(0.3);
    expect(summary.changePp).toBe(10);
    expect(summary.rangePp).toBe(40);
  });

  it("범위 밖의 값은 버리고, 점이 2개 미만이면 null이다", () => {
    expect(summarizeProbabilityHistory([{ t: 1, p: 0.5 }, { t: 2, p: 1.4 }])).toBeNull();
    expect(summarizeProbabilityHistory([{ t: 1, p: 0.5 }])).toBeNull();
    const filtered = summarizeProbabilityHistory([
      { t: 1, p: 0.5 },
      { t: 2, p: -0.1 },
      { t: 3, p: 0.7 },
    ])!;
    expect(filtered.samples).toBe(2);
  });
});
