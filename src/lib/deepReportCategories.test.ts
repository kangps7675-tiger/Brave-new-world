import { describe, expect, it } from "vitest";
import {
  DEEP_REPORT_CATEGORIES,
  categoryForWeekday,
  isCategoryDueOn,
  normalizeDeepCategories,
  serializeDeepCategories,
} from "./deepReportCategories";

describe("심층 보고서 분야", () => {
  it("분야는 7개이고 요일이 하루씩 겹치지 않게 배정된다", () => {
    expect(DEEP_REPORT_CATEGORIES).toHaveLength(7);
    expect(new Set(DEEP_REPORT_CATEGORIES.map((c) => c.weekday)).size).toBe(7);
  });

  it("모르는 값과 중복은 버리고 정해진 순서로 돌려준다", () => {
    expect(normalizeDeepCategories(["nuclear", "x", "diplomacy", "nuclear"])).toEqual(["diplomacy", "nuclear"]);
    expect(normalizeDeepCategories("military, politics")).toEqual(["military", "politics"]);
    expect(normalizeDeepCategories(undefined)).toEqual([]);
    expect(serializeDeepCategories(["politics", "diplomacy"])).toBe("diplomacy,politics");
  });

  it("일곱 개를 다 고르면 어느 요일에도 한 통이 나가고, 하나만 고르면 그 요일에만 나간다", () => {
    const all = DEEP_REPORT_CATEGORIES.map((c) => c.id);
    for (let d = 0; d < 7; d += 1) expect(isCategoryDueOn(all, d)).toBe(true);
    const due = [0, 1, 2, 3, 4, 5, 6].filter((d) => isCategoryDueOn(["nuclear"], d));
    expect(due).toEqual([5]);
    expect(categoryForWeekday(5)).toBe("nuclear");
  });
});
