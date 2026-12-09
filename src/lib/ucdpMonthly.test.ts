import { describe, expect, it } from "vitest";
import {
  aggregateGedMonthly,
  gedVersionForMonth,
  latestPublishedMonth,
  monthEnd,
  monthKeyOf,
  monthRange,
  monthStart,
  parseGedPage,
  shiftMonth,
  ucdpGedUrl,
} from "@/lib/ucdpMonthly";

describe("ucdpGedUrl", () => {
  it("버전을 갈아 끼우고 질의를 붙인다", () => {
    const url = ucdpGedUrl("26.0.10", {
      StartDate: "2026-10-01",
      EndDate: "2026-10-31",
      pagesize: "1000",
      page: "2",
    });
    expect(url.startsWith("https://ucdpapi.pcr.uu.se/api/gedevents/26.0.10?")).toBe(true);
    const params = new URL(url).searchParams;
    expect(params.get("page")).toBe("2");
    expect(params.get("StartDate")).toBe("2026-10-01");
  });
});

describe("monthKeyOf", () => {
  it("날짜에서 월을 뽑는다", () => {
    expect(monthKeyOf("2026-10-31")).toBe("2026-10");
    expect(monthKeyOf("2026-10")).toBe("2026-10");
  });
  it("날짜가 아니면 null", () => {
    expect(monthKeyOf(null)).toBeNull();
    expect(monthKeyOf("2026-13-01")).toBeNull();
  });
});

describe("parseGedPage", () => {
  const page = {
    TotalCount: 3,
    TotalPages: 1,
    Result: [
      {
        id: 1,
        country: "Ukraine",
        country_id: 369,
        date_start: "2026-10-02",
        date_end: "2026-10-02",
        best: 3,
        low: 2,
        high: 5,
        type_of_violence: 1,
      },
      {
        id: 2,
        country: "Sudan",
        country_id: 625,
        date_start: "2026-09-28",
        date_end: "2026-10-01",
        best: 0,
        high: 12,
        type_of_violence: 1,
      },
      { id: 3, country: "Nowhere", best: 4 },
    ],
  };

  it("사건을 월·사망자(best)로 정리한다", () => {
    const parsed = parseGedPage(page);
    expect(parsed.totalPages).toBe(1);
    expect(parsed.totalCount).toBe(3);
    expect(parsed.events).toHaveLength(2);
    expect(parsed.events[0]).toMatchObject({
      id: 1,
      month: "2026-10",
      day: "2026-10-02",
      deaths: 3,
      country: "Ukraine",
      countryId: 369,
    });
    // date_start가 없으면 date_end 월로 — best가 0이면 사망자는 0
    expect(parsed.events[1]).toMatchObject({ month: "2026-09", deaths: 0 });
  });

  it("망가진 응답은 빈 결과", () => {
    expect(parseGedPage(null).events).toEqual([]);
    expect(parseGedPage({ Result: "nope" }).events).toEqual([]);
  });

  it("high는 더하지 않는다 (best만)", () => {
    const total = parseGedPage(page).events.reduce((s, e) => s + e.deaths, 0);
    expect(total).toBe(3);
  });
});

describe("monthRange / shiftMonth", () => {
  it("끝 달부터 거꾸로 센 목록을 만든다", () => {
    expect(monthRange("2026-02", 4)).toEqual(["2025-11", "2025-12", "2026-01", "2026-02"]);
  });
  it("12월을 넘어가도 연도가 맞는다", () => {
    expect(monthRange("2026-01", 2)).toEqual(["2025-12", "2026-01"]);
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
  });
  it("월 첫날·마지막 날", () => {
    expect(monthStart("2026-02")).toBe("2026-02-01");
    expect(monthEnd("2026-02")).toBe("2026-02-28");
    expect(monthEnd("2026-10")).toBe("2026-10-31");
  });
});

describe("gedVersionForMonth", () => {
  it("확정판이 닫힌 달은 확정판 26.1", () => {
    expect(gedVersionForMonth("2025-12")).toEqual({ version: "26.1", dataset: "UCDP GED" });
    expect(gedVersionForMonth("2025-11")).toEqual({ version: "26.1", dataset: "UCDP GED" });
  });
  it("그 뒤 달은 후보판 월간 배포 YY.0.M", () => {
    expect(gedVersionForMonth("2026-01")).toEqual({
      version: "26.0.1",
      dataset: "UCDP GED Candidate",
    });
    expect(gedVersionForMonth("2026-10")).toEqual({
      version: "26.0.10",
      dataset: "UCDP GED Candidate",
    });
  });
});

describe("latestPublishedMonth", () => {
  it("21일 전에는 두 달 전까지, 21일부터는 한 달 전까지가 최신", () => {
    expect(latestPublishedMonth("2026-12-09")).toBe("2026-10");
    expect(latestPublishedMonth("2026-12-21")).toBe("2026-11");
    expect(latestPublishedMonth("2027-01-05")).toBe("2026-11");
  });
});

describe("aggregateGedMonthly", () => {
  const months = ["2026-08", "2026-09", "2026-10"];
  const covered = new Set(months);
  const events = [
    { id: 1, day: "2026-10-02", month: "2026-10", deaths: 10, country: "Ukraine", countryId: 369, typeOfViolence: 1 },
    { id: 2, day: "2026-10-03", month: "2026-10", deaths: 5, country: "Ukraine", countryId: 369, typeOfViolence: 1 },
    { id: 3, day: "2026-10-04", month: "2026-10", deaths: 40, country: "Sudan", countryId: 625, typeOfViolence: 1 },
    { id: 4, day: "2026-09-10", month: "2026-09", deaths: 2, country: "Sudan", countryId: 625, typeOfViolence: 1 },
    { id: 5, day: "2025-01-10", month: "2025-01", deaths: 99, country: "Old", countryId: 1, typeOfViolence: 1 },
  ];

  it("창 안의 달만 세고 사망자는 best 합", () => {
    const out = aggregateGedMonthly({ events, months, coveredMonths: covered });
    expect(out.months.map((m) => m.month)).toEqual(months);
    expect(out.months[2]).toEqual({ month: "2026-10", events: 3, deaths: 55, covered: true });
    expect(out.totals).toEqual({ events: 4, deaths: 57 });
    expect(out.latestMonth).toBe("2026-10");
  });

  it("사건이 가장 많은 달을 peak로 준다", () => {
    const out = aggregateGedMonthly({ events, months, coveredMonths: covered });
    expect(out.peakMonth).toMatchObject({ month: "2026-10", deaths: 55 });
  });

  it("마지막 달 국가 순위는 사망자 내림차순", () => {
    const out = aggregateGedMonthly({ events, months, coveredMonths: covered, topN: 2 });
    expect(out.topCountries).toEqual([
      { country: "Sudan", events: 1, deaths: 40 },
      { country: "Ukraine", events: 2, deaths: 15 },
    ]);
  });

  it("달마다 국가 순위를 따로 준다", () => {
    const out = aggregateGedMonthly({ events, months, coveredMonths: covered });
    expect(out.countriesByMonth["2026-09"]).toEqual([{ country: "Sudan", events: 1, deaths: 2 }]);
    expect(out.countriesByMonth["2026-10"][0]).toEqual({ country: "Sudan", events: 1, deaths: 40 });
  });

  it("같은 사건 id가 두 번 와도 한 번만 센다", () => {
    const out = aggregateGedMonthly({
      events: [...events, { ...events[0] }],
      months,
      coveredMonths: covered,
    });
    expect(out.months[2].events).toBe(3);
    expect(out.eventCount).toBe(4);
  });

  it("받지 못한 달은 0이 아니라 covered=false로 남긴다", () => {
    const partialCovered = new Set(["2026-09", "2026-10"]);
    const out = aggregateGedMonthly({ events, months, coveredMonths: partialCovered });
    expect(out.months[0]).toEqual({ month: "2026-08", events: 0, deaths: 0, covered: false });
    expect(out.months[2].covered).toBe(true);
    expect(out.totals.deaths).toBe(57);
  });

  it("자료가 없으면 빈 달과 null을 준다 (0을 지어내지 않는다)", () => {
    const out = aggregateGedMonthly({ events: [], months, coveredMonths: new Set() });
    expect(out.months.every((m) => !m.covered && m.events === 0)).toBe(true);
    expect(out.latestMonth).toBeNull();
    expect(out.peakMonth).toBeNull();
    expect(out.topCountries).toEqual([]);
    expect(out.totals).toEqual({ events: 0, deaths: 0 });
  });
});
