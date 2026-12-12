import { describe, expect, it } from "vitest";
import {
  GRID_TYPES,
  gridMonthsFor,
  parseGridShard,
  viinaEvidenceText,
  viinaNearby,
} from "./grid";

const bit = (...names: (typeof GRID_TYPES)[number][]) => names.reduce((m, n) => m | (1 << GRID_TYPES.indexOf(n)), 0);

function shard(month: string, rows: Array<[number, number, number, number, number, number]>) {
  return parseGridShard({ v: 1, month, types: [...GRID_TYPES], rows })!;
}

describe("VIINA 격자", () => {
  it("유형 순서가 다르면 읽지 않는다", () => {
    const types = [...GRID_TYPES].reverse();
    expect(parseGridShard({ v: 1, month: "2026-12", types, rows: [] })).toBeNull();
    expect(parseGridShard({ v: 2, month: "2026-12", types: [...GRID_TYPES], rows: [] })).toBeNull();
  });

  it("사건 날짜 앞뒤에 걸치는 달을 모두 돌려준다", () => {
    expect(gridMonthsFor("2026-12-02", 33, 1)).toEqual(["2026-10", "2026-11", "2026-12"]);
    expect(gridMonthsFor("2026-12-15", 31, 1)).toEqual(["2026-11", "2026-12"]);
    expect(gridMonthsFor("2026-01-01", 1, 1)).toEqual(["2025-12", "2026-01"]);
  });

  it("반경 안, 날짜 창 안의 사건만 유형별로 센다", () => {
    // 중심 (48.00, 37.00). 0.05도 ≈ 5.5km
    const s = shard("2026-12", [
      [10, 4800, 3700, bit("airstrike"), 3, 1], // 당일, 정확히 그 자리
      [10, 4805, 3700, bit("artillery", "property"), 2, 1], // 당일, 약 5.6km
      [11, 4800, 3700, bit("uav"), 1, 1], // 하루 뒤, 창 안
      [13, 4800, 3700, bit("airstrike"), 1, 1], // 창 밖
      [10, 4850, 3700, bit("airstrike"), 1, 1], // 반경 밖
      [10, 4800, 3700, bit("airstrike"), 1, 0], // 위치 정밀도 낮음
    ]);
    const n = viinaNearby([s], { lat: 48, lng: 37, radiusKm: 10, centerDay: "2026-12-10" });
    expect(n.events).toBe(3);
    expect(n.reports).toBe(6);
    expect(n.byType).toEqual({ airstrike: 1, artillery: 1, property: 1, uav: 1 });
    expect(n.nearestKm).toBe(0);
    expect(n.windowFrom).toBe("2026-12-09");
    expect(n.windowTo).toBe("2026-12-11");
  });

  it("직전 30일 평균은 창 밖 앞 기간만으로 잰다", () => {
    const rows: Array<[number, number, number, number, number, number]> = [];
    for (let d = 1; d <= 6; d += 1) rows.push([d, 4800, 3700, bit("artillery"), 1, 1]); // 12/1~12/6 → 6건
    rows.push([10, 4800, 3700, bit("airstrike"), 1, 1]);
    const n = viinaNearby([shard("2026-12", rows)], { lat: 48, lng: 37, radiusKm: 5, centerDay: "2026-12-10" });
    expect(n.events).toBe(1);
    expect(n.baselinePerDay).toBe(0.2);
  });

  it("아무것도 없으면 자료 없음이지 사건 없음이 아니라고 적는다", () => {
    const n = viinaNearby([shard("2026-12", [])], { lat: 48, lng: 37, radiusKm: 10, centerDay: "2026-12-10" });
    const t = viinaEvidenceText(n);
    expect(n.events).toBe(0);
    expect(t.shows).toContain("보도된 사건이 없습니다");
    expect(t.limits).toContain("아무 일도 없었다는 뜻이 아니라");
  });

  it("보이는 문장에 개수·거리·평소 수준을 그대로 쓴다", () => {
    const s = shard("2026-12", [[10, 4802, 3700, bit("airstrike"), 4, 1]]);
    const t = viinaEvidenceText(viinaNearby([s], { lat: 48, lng: 37, radiusKm: 10, centerDay: "2026-12-10" }));
    expect(t.shows).toContain("사건 1건(기사 4건)");
    expect(t.shows).toContain("공습 1건");
    expect(t.shows).toContain("보도된 사건이 없었습니다");
    expect(t.limits).toContain("같은 보도를 다시 센 것");
  });
});
