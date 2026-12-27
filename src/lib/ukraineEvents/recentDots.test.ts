import { describe, expect, it } from "vitest";
import { GRID_TYPES, parseGridShard } from "./grid";
import { recentViinaDots } from "./recentDots";

const bit = (...names: (typeof GRID_TYPES)[number][]) => names.reduce((m, n) => m | (1 << GRID_TYPES.indexOf(n)), 0);

function shard(month: string, rows: Array<[number, number, number, number, number, number]>) {
  return parseGridShard({ v: 1, month, types: [...GRID_TYPES], rows })!;
}

describe("VIINA 최근 사건 점", () => {
  it("자료가 닿은 마지막 날부터 3일만 뽑고 마지막 날이 age 0이다", () => {
    const s = shard("2026-12", [
      [20, 4800, 3700, bit("airstrike"), 3, 1],
      [19, 4801, 3701, bit("uav"), 1, 1],
      [18, 4802, 3702, bit("artillery"), 2, 1],
      [17, 4803, 3703, bit("armor"), 2, 1],
    ]);
    const out = recentViinaDots([s]);
    expect(out.latestDay).toBe("2026-12-20");
    expect(out.days).toEqual(["2026-12-20", "2026-12-19", "2026-12-18"]);
    expect(out.dots.map((d) => d.age)).toEqual([0, 1, 2]);
    expect(out.dots[0]).toMatchObject({ lat: 48, lng: 37, types: ["airstrike"], reports: 3 });
  });

  it("달이 바뀌어도 창이 이어진다", () => {
    const nov = shard("2026-11", [[30, 4800, 3700, bit("airstrike"), 1, 1]]);
    const dec = shard("2026-12", [[1, 4801, 3701, bit("uav"), 1, 1]]);
    const out = recentViinaDots([nov, dec]);
    expect(out.days).toEqual(["2026-12-01", "2026-11-30", "2026-11-29"]);
    expect(out.dots.map((d) => d.age).sort()).toEqual([0, 1]);
  });

  it("위치가 뭉개진 사건과 유형 표시가 없는 줄은 뺀다", () => {
    const s = shard("2026-12", [
      [20, 4800, 3700, bit("airstrike"), 3, 0],
      [20, 4801, 3701, 0, 3, 1],
      [19, 4802, 3702, bit("uav"), 1, 1],
    ]);
    const out = recentViinaDots([s]);
    expect(out.latestDay).toBe("2026-12-19");
    expect(out.dots).toHaveLength(1);
  });

  it("자료가 없으면 빈 결과다", () => {
    expect(recentViinaDots([])).toEqual({ latestDay: null, days: [], dots: [], truncated: false });
  });

  it("상한을 넘으면 최신, 기사 많은 순으로 남기고 표시한다", () => {
    const rows: Array<[number, number, number, number, number, number]> = [];
    for (let i = 0; i < 10; i += 1) rows.push([20, 4800 + i, 3700, bit("airstrike"), i + 1, 1]);
    rows.push([19, 4900, 3700, bit("uav"), 99, 1]);
    const out = recentViinaDots([shard("2026-12", rows)], { max: 4 });
    expect(out.truncated).toBe(true);
    expect(out.dots).toHaveLength(4);
    expect(out.dots.every((d) => d.age === 0)).toBe(true);
    expect(out.dots[0]?.reports).toBe(10);
  });
});
