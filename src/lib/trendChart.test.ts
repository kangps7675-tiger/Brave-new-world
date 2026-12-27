import { describe, expect, it } from "vitest";
import {
  TREND_DOWN_COLOR,
  TREND_FLAT_COLOR,
  TREND_UP_COLOR,
  buildTrendSegments,
  buildTrendSparklineGeometry,
  buildTrendTooltip,
  formatTrendClock,
  nearestTrendIndex,
  trendColorForDirection,
  trendDirection,
  trendSegmentColor,
  utcDateLabel,
  type TrendPoint,
} from "@/lib/trendChart";

describe("선 구간 색 — 오르면 초록 · 내리면 빨강 · 보합 중립", () => {
  it("인접한 두 값을 비교해 방향과 색을 정한다", () => {
    expect(trendDirection(10, 12)).toBe("up");
    expect(trendDirection(12, 10)).toBe("down");
    expect(trendDirection(10, 10)).toBe("flat");
    expect(trendSegmentColor(10, 12)).toBe(TREND_UP_COLOR);
    expect(trendSegmentColor(12, 10)).toBe(TREND_DOWN_COLOR);
    expect(trendSegmentColor(10, 10)).toBe(TREND_FLAT_COLOR);
    expect(trendColorForDirection("up")).toBe("#34d399");
    expect(trendColorForDirection("down")).toBe("#ef4444");
    expect(trendColorForDirection("flat")).toBe("#64748b");
  });

  it("시계열을 인접 구간(i−1 → i)으로 쪼개 한 그래프 안에 오름·내림·보합이 섞이게 한다", () => {
    const segments = buildTrendSegments([
      { x: 0, y: 30, value: 10 },
      { x: 10, y: 10, value: 12 },
      { x: 20, y: 20, value: 11 },
      { x: 30, y: 20, value: 11 },
      { x: 40, y: 5, value: 12.5 },
    ]);
    expect(segments).toHaveLength(4);
    expect(segments.map((s) => s.index)).toEqual([1, 2, 3, 4]);
    expect(segments.map((s) => s.direction)).toEqual(["up", "down", "flat", "up"]);
    expect(segments.map((s) => s.color)).toEqual([
      "#34d399",
      "#ef4444",
      "#64748b",
      "#34d399",
    ]);
    // 좌표·값·변화
    expect(segments[0]).toMatchObject({ x1: 0, y1: 30, x2: 10, y2: 10, from: 10, to: 12, delta: 2 });
    expect(segments[0]!.deltaPct).toBeCloseTo(20, 5);
    expect(segments[1]).toMatchObject({ from: 12, to: 11, delta: -1, color: "#ef4444" });
    expect(segments[1]!.deltaPct).toBeCloseTo(-8.3333, 3);
    expect(segments[2]).toMatchObject({ delta: 0, color: "#64748b" });
    expect(segments[2]!.deltaPct).toBe(0);
  });

  it("직전 값이 0이면 %를 지어내지 않고 null로 둔다", () => {
    const [seg] = buildTrendSegments([
      { x: 0, y: 10, value: 0 },
      { x: 10, y: 0, value: 5 },
    ]);
    expect(seg!.direction).toBe("up");
    expect(seg!.deltaPct).toBeNull();
  });

  it("점이 하나거나 없으면 구간도 없다", () => {
    expect(buildTrendSegments([])).toEqual([]);
    expect(buildTrendSegments([{ x: 0, y: 0, value: 1 }])).toEqual([]);
  });
});

describe("스파크라인 기하 — 기존 sparklinePoints 와 같은 식", () => {
  it("등간격 x, 값 범위를 위아래 여백 안에 맞춘다", () => {
    const geo = buildTrendSparklineGeometry([10, 12, 11], 100, 40, 2)!;
    expect(geo.points.map((p) => p.x)).toEqual([0, 50, 100]);
    expect(geo.points[0]!.y).toBeCloseTo(38, 5); // 최소값 = 아래
    expect(geo.points[1]!.y).toBeCloseTo(2, 5); // 최대값 = 위
    expect(geo.points[2]!.y).toBeCloseTo(20, 5); // 가운데
    expect(geo.areaPath.endsWith("Z")).toBe(true);
    expect(geo.areaPath).not.toContain("NaN");
    expect(geo.zeroY).toBeNull(); // 전부 양수 — 0선 없음
  });

  it("0을 사이에 두면 zeroY를 채우고, 평평한 값은 가운데 가로선이 된다", () => {
    const zero = buildTrendSparklineGeometry([-1, 1], 100, 40, 2)!;
    expect(zero.zeroY).toBeCloseTo(20, 5);
    const flat = buildTrendSparklineGeometry([5, 5, 5], 100, 40, 2)!;
    expect(flat.points.every((p) => p.y === 20)).toBe(true);
    expect(flat.areaPath).not.toContain("NaN");
  });

  it("점이 2개 미만이거나 크기가 이상하면 null이다", () => {
    expect(buildTrendSparklineGeometry([], 100, 40)).toBeNull();
    expect(buildTrendSparklineGeometry([1], 100, 40)).toBeNull();
    expect(buildTrendSparklineGeometry([1, 2], 0, 40)).toBeNull();
    expect(buildTrendSparklineGeometry([1, 2], 100, 40, 30)).toBeNull();
    expect(buildTrendSparklineGeometry([1, Number.NaN, 2], 100, 40)!.points).toHaveLength(2);
  });
});

describe("호버 — 가장 가까운 점과 툴팁 문구", () => {
  it("viewBox x에서 가장 가까운 점 인덱스를 찾는다", () => {
    expect(nearestTrendIndex([0, 10, 20], 14)).toBe(1);
    expect(nearestTrendIndex([0, 10, 20], 16)).toBe(2);
    expect(nearestTrendIndex([0, 10, 20], -5)).toBe(0);
    expect(nearestTrendIndex([], 5)).toBeNull();
    expect(nearestTrendIndex([0, 10], Number.NaN)).toBeNull();
  });

  it("시각(epoch ms)이 있으면 KST 시각, 날짜만 있으면 관측일·시각 미확인, 없으면 시각 미확인", () => {
    expect(formatTrendClock(Date.parse("2026-12-27T01:15:00Z"))).toBe("2026-12-27 10:15 KST");
    expect(formatTrendClock(0)).toBeNull();
    expect(formatTrendClock(Number.NaN)).toBeNull();
    expect(utcDateLabel(Date.parse("2026-10-01T00:00:00Z"))).toBe("2026-10-01");
    expect(utcDateLabel(Number.NaN)).toBeNull();

    const withTime: TrendPoint[] = [
      { value: 100, timestamp: Date.parse("2026-12-27T01:00:00Z") },
      { value: 101.5, timestamp: Date.parse("2026-12-27T01:15:00Z") },
    ];
    const t1 = buildTrendTooltip({ points: withTime, index: 1, formatValue: (v) => v.toFixed(2) })!;
    expect(t1.timeKnown).toBe(true);
    expect(t1.timeText).toBe("2026-12-27 10:15 KST");
    expect(t1.valueText).toBe("101.50");
    expect(t1.direction).toBe("up");
    expect(t1.changeText).toBe("+1.50 (+1.50%)");

    const dateOnly: TrendPoint[] = [
      { value: 21, date: "2026-09" },
      { value: 21.5, date: "2026-10" },
    ];
    const t2 = buildTrendTooltip({ points: dateOnly, index: 1, formatValue: (v) => `$${v.toFixed(2)}T` })!;
    expect(t2.timeKnown).toBe(false);
    expect(t2.timeText).toBe("2026-10 · 시각 미확인");
    expect(t2.dateText).toBe("2026-10");
    const t2en = buildTrendTooltip({ points: dateOnly, index: 1, formatValue: (v) => `$${v.toFixed(2)}T`, lang: "en" })!;
    expect(t2en.timeText).toBe("2026-10 · time unknown");

    const noTime: TrendPoint[] = [{ value: 5 }, { value: 4 }];
    const t3 = buildTrendTooltip({ points: noTime, index: 1, formatValue: (v) => String(v) })!;
    expect(t3.timeKnown).toBe(false);
    expect(t3.timeText).toBe("시각 미확인");
    expect(t3.direction).toBe("down");
    expect(t3.changeText).toBe("-1 (-20.00%)");
    const t3en = buildTrendTooltip({ points: noTime, index: 1, formatValue: (v) => String(v), lang: "en" })!;
    expect(t3en.timeText).toBe("time unknown");
  });

  it("첫 점은 직전이 없으므로 등락이 「—」이고, 부호 있는 변화는 formatDelta 로 단위를 맞춘다", () => {
    const points: TrendPoint[] = [
      { value: 5.5, date: "2026-12-11" },
      { value: 5.7, date: "2026-12-18" },
    ];
    const first = buildTrendTooltip({ points, index: 0, formatValue: (v) => `$${v.toFixed(2)}T` })!;
    expect(first.changeKnown).toBe(false);
    expect(first.changeText).toBe("—");
    expect(first.direction).toBe("flat");
    const custom = buildTrendTooltip({
      points,
      index: 1,
      formatValue: (v) => `$${v.toFixed(2)}T`,
      formatDelta: (d) => `+$${d.toFixed(2)}T`,
      seriesLabel: "순유동성",
    })!;
    expect(custom.changeText).toBe("+$0.20T (+3.64%)");
    expect(custom.seriesLabel).toBe("순유동성");
    // 직전 값이 0이면 % 없이 변화만
    const zeroBase = buildTrendTooltip({
      points: [
        { value: 0, date: "2026-12-17" },
        { value: 2, date: "2026-12-18" },
      ],
      index: 1,
      formatValue: (v) => String(v),
    })!;
    expect(zeroBase.deltaPct).toBeNull();
    expect(zeroBase.changeText).toBe("+2");
  });

  it("범위 밖 인덱스는 null이다", () => {
    expect(buildTrendTooltip({ points: [{ value: 1 }], index: 3, formatValue: String })).toBeNull();
    expect(buildTrendTooltip({ points: [], index: 0, formatValue: String })).toBeNull();
  });
});
