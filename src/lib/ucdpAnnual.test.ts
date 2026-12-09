import { describe, expect, it } from "vitest";
import { aggregateGedAnnual, decadeLabel, type GedHistory } from "./ucdpAnnual";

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
  it("10년 묶음은 합계·해 수·부분 여부를 준다", () => {
    const out = aggregateGedAnnual(history);
    expect(out.decades.map((d) => [d.decade, d.deaths, d.years, d.partial])).toEqual([
      [1980, 10, 1, true],
      [1990, 26, 10, false],
      [2000, 103, 3, true],
    ]);
  });
  it("달 합이 해 합과 같다", () => {
    const out = aggregateGedAnnual(history);
    const monthSum = Object.values(history.months).reduce((a, m) => a + m.deaths, 0);
    expect(out.years.reduce((a, y) => a + y.deaths, 0)).toBe(monthSum);
  });
  it("자료가 없으면 빈 결과", () => {
    expect(aggregateGedAnnual({ generatedAt: null, version: null, months: {} }).years).toEqual([]);
  });
  it("10년 이름표", () => {
    expect(decadeLabel(1990, false)).toBe("1990년대");
    expect(decadeLabel(1990, true)).toBe("1990s");
  });
});
