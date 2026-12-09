import { describe, expect, it } from "vitest";
import { aggregateBrdAnnual, decadeLabel, parseBrdPage } from "./ucdpAnnual";

describe("parseBrdPage", () => {
  it("연도와 best 사망자만 뽑고 연도 없는 행은 버린다", () => {
    const out = parseBrdPage({
      TotalPages: 3,
      TotalCount: 2500,
      Result: [
        { year: 2022, bd_best: 1000, bd_high: 5000 },
        { year: "2022", bd_best: "50" },
        { bd_best: 7 },
      ],
    });
    expect(out.rows).toEqual([
      { year: 2022, deaths: 1000 },
      { year: 2022, deaths: 50 },
    ]);
    expect(out.totalPages).toBe(3);
  });
});

describe("aggregateBrdAnnual", () => {
  const rows = [
    { year: 1989, deaths: 10 },
    { year: 1990, deaths: 20 },
    { year: 1990, deaths: 5 },
    { year: 1999, deaths: 1 },
    { year: 2000, deaths: 100 },
    { year: 2002, deaths: 3 },
  ];
  it("같은 해 행을 합치고 사이 해는 0으로 채운다", () => {
    const out = aggregateBrdAnnual(rows);
    expect(out.years[0]).toEqual({ year: 1989, deaths: 10, covered: true });
    expect(out.years.find((y) => y.year === 1990)?.deaths).toBe(25);
    expect(out.years.find((y) => y.year === 1995)?.deaths).toBe(0);
    expect(out.lastYear).toBe(2002);
  });
  it("10년 묶음은 합계·해 수·부분 여부를 준다", () => {
    const out = aggregateBrdAnnual(rows);
    expect(out.decades.map((d) => [d.decade, d.deaths, d.years, d.partial])).toEqual([
      [1980, 10, 1, true],
      [1990, 26, 10, false],
      [2000, 103, 3, true],
    ]);
  });
  it("자료가 없으면 빈 결과", () => {
    expect(aggregateBrdAnnual([]).years).toEqual([]);
  });
  it("10년 이름표", () => {
    expect(decadeLabel(1990, false)).toBe("1990년대");
    expect(decadeLabel(1990, true)).toBe("1990s");
  });
});
