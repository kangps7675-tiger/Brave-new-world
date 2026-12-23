import { describe, expect, it } from "vitest";
import { aggregateGedAnnual, sumMonthsByYear, tenYearWindow, type GedHistory } from "./ucdpAnnual";

const history: GedHistory = {
  generatedAt: "2026-12-09",
  version: "26.1",
  months: {
    "1989-12": { events: 2, deaths: 10 },
    "1990-01": { events: 3, deaths: 20 },
    "1990-02": { events: 1, deaths: 5 },
    "1999-06": { events: 1, deaths: 1 },
    "2000-01": { events: 4, deaths: 100 },
    "2002-05": { events: 1, deaths: 3 },
  },
};

describe("aggregateGedAnnual", () => {
  it("달을 해로 합치고 사이 해는 0으로 채운다", () => {
    const out = aggregateGedAnnual(history);
    expect(out.years[0]).toEqual({ year: 1989, events: 2, deaths: 10 });
    expect(out.years.find((y) => y.year === 1990)).toEqual({ year: 1990, events: 4, deaths: 25 });
    expect(out.years.find((y) => y.year === 1995)?.deaths).toBe(0);
    expect(out.lastYear).toBe(2002);
  });
  it("달 합이 해 합과 같다", () => {
    const out = aggregateGedAnnual(history);
    const monthSum = Object.values(history.months).reduce((a, m) => a + m.deaths, 0);
    expect(out.years.reduce((a, y) => a + y.deaths, 0)).toBe(monthSum);
  });
  it("자료가 없으면 빈 결과", () => {
    expect(aggregateGedAnnual({ generatedAt: null, version: null, months: {} }).years).toEqual([]);
  });
  it("확정판에 없는 해는 월 단위 누적으로 채우고 달이 늘면 합계도 는다", () => {
    const h: GedHistory = {
      generatedAt: null,
      version: "26.1",
      months: { "2016-03": { events: 1, deaths: 7 }, "2025-05": { events: 2, deaths: 9 } },
    };
    const monthly = [
      { month: "2025-12", events: 9, deaths: 99, covered: true },
      { month: "2026-01", events: 2, deaths: 20, covered: true },
      { month: "2026-02", events: 3, deaths: 30, covered: true },
      { month: "2026-03", events: 0, deaths: 0, covered: false },
    ];
    const annual = aggregateGedAnnual(h);
    const sums = sumMonthsByYear(monthly, annual.lastYear ?? 0);
    expect(sums).toEqual([{ year: 2026, events: 5, deaths: 50, throughMonth: 2 }]);
    const w = tenYearWindow(annual, 2026, sums);
    expect(w[0]).toMatchObject({ year: 2016, deaths: 7, fromMonthly: false });
    expect(w.at(-1)).toMatchObject({ year: 2026, deaths: 50, fromMonthly: true, throughMonth: 2 });
    const later = sumMonthsByYear([...monthly, { month: "2026-03", events: 1, deaths: 5, covered: true }].filter((m) => m.covered), 2025);
    expect(later[0]).toMatchObject({ deaths: 55, throughMonth: 3 });
  });
  it("월 누적도 없으면 그 해 점은 뺀다", () => {
    const w = tenYearWindow(aggregateGedAnnual(history), 2026);
    expect(w.some((y) => y.year === 2026)).toBe(false);
  });
});
