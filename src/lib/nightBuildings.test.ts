import { describe, expect, it } from "vitest";
import {
  DAY_BUILDING_COLOR,
  NIGHT_BUILDING_COLORS,
  mixHex,
  nightBuildingColor,
} from "@/lib/nightBuildings";

const rgbSum = (hex: string) => {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex)!;
  return parseInt(m[1], 16) + parseInt(m[2], 16) + parseInt(m[3], 16);
};

describe("nightBuildingColor — 밤 3D 건물 색", () => {
  it("낮(weight 0)이면 모드별 낮 건물 색 한 가지다", () => {
    expect(nightBuildingColor("intel", 0)).toBe(DAY_BUILDING_COLOR.intel);
    expect(nightBuildingColor("terrain", 0)).toBe(DAY_BUILDING_COLOR.terrain);
  });

  it("한밤(weight 1)이면 인텔·지형이 같은 여덟 가지 불빛 색을 쓴다 — 바탕 모드에 따라 건물 불빛이 달라지지 않는다", () => {
    const intel = JSON.stringify(nightBuildingColor("intel", 1));
    const terrain = JSON.stringify(nightBuildingColor("terrain", 1));
    expect(intel).toBe(terrain);
    for (const color of NIGHT_BUILDING_COLORS) expect(intel).toContain(color);
  });

  it("켜진 건물은 꺼진 건물보다 확실히 밝고, 꺼진 건물도 완전한 검정은 아니다(2026-12-19 확대 광도 상향)", () => {
    const off = NIGHT_BUILDING_COLORS.slice(0, 4);
    const lit = NIGHT_BUILDING_COLORS.slice(4);
    for (const c of off) {
      expect(rgbSum(c)).toBeGreaterThan(40);
      expect(rgbSum(c)).toBeLessThan(120);
    }
    for (const c of lit) expect(rgbSum(c)).toBeGreaterThan(220);
    // 예전 값(#0b1120=60, #5a3d1c=179)보다 올라갔다
    expect(rgbSum(off[0])).toBeGreaterThan(60);
    expect(rgbSum(lit[0])).toBeGreaterThan(179);
  });

  it("낮과 밤 사이(weight 0.5)는 두 색의 섞임이고 값이 0~1 밖이면 잘라 쓴다", () => {
    const mid = nightBuildingColor("intel", 0.5) as unknown[];
    expect(mid[0]).toBe("match");
    const mixed = mid[3] as string; // 인덱스 0 건물(0, mixed[0], 1, mixed[1], ...)
    expect(mixed).toBe(mixHex(DAY_BUILDING_COLOR.intel, NIGHT_BUILDING_COLORS[0], 0.5));
    expect(JSON.stringify(nightBuildingColor("intel", 2))).toBe(JSON.stringify(nightBuildingColor("intel", 1)));
    expect(JSON.stringify(nightBuildingColor("terrain", -1))).toBe(JSON.stringify(nightBuildingColor("terrain", 0)));
  });

  it("여덟 색은 `id % 8`로 고르게 나뉜다", () => {
    const expr = nightBuildingColor("terrain", 1) as unknown[];
    expect(expr[0]).toBe("match");
    expect(JSON.stringify(expr[1])).toContain('"id"');
    // 0~6 키마다 하나씩, 나머지는 마지막 색
    expect(expr[2]).toBe(0);
    expect(expr[4]).toBe(1);
    expect(expr[expr.length - 1]).toBe(NIGHT_BUILDING_COLORS[7]);
  });
});
