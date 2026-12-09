import { describe, expect, it } from "vitest";
import { aggregateGedAnnual, tenYearWindow, type GedHistory } from "./ucdpAnnual";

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
  it("최근 10년 창은 올해와 10년 전 해를 모두 넣고 올해는 후보판 합계로 채운다", () => {
    const h: GedHistory = {
      generatedAt: null,
      version: "26.1",
      months: { "2016-03": { events: 1, deaths: 7 }, "2025-05": { events: 2, deaths: 9 } },
    };
    const w = tenYearWindow(aggregateGedAnnual(h), 2026, { year: 2026, events: 5, deaths: 50, throughMonth: 10 });
    expect(w[0]).toMatchObject({ year: 2016, deaths: 7, partial: false });
    expect(w.at(-1)).toMatchObject({ year: 2026, deaths: 50, partial: true, throughMonth: 10 });
    expect(w).toHaveLength(11);
  });
  it("올해 합계를 못 받으면 올해 점은 뺀다", () => {
    const w = tenYearWindow(aggregateGedAnnual(history), 2026);
    expect(w.some((y) => y.year === 2026)).toBe(false);
  });
});
