import { describe, expect, it } from "vitest";
import {
  UCDP_CANDIDATE_VERSION,
  aggregateGedMonthly,
  monthKeyOf,
  monthRange,
  parseGedPage,
  previousMonth,
  ucdpGedUrl,
} from "@/lib/ucdpMonthly";

describe("ucdpGedUrl", () => {
  it("버전을 갈아 끼우고 질의를 붙인다", () => {
    const url = ucdpGedUrl(UCDP_CANDIDATE_VERSION, {
      StartDate: "2025-11-01",
      EndDate: "2026-10-31",
      pagesize: "1000",
      page: "2",
    });
    expect(url.startsWith("https://ucdpapi.pcr.uu.se/api/gedevents/26.0.10?")).toBe(true);
    const params = new URL(url).searchParams;
    expect(params.get("page")).toBe("2");
    expect(params.get("StartDate")).toBe("2025-11-01");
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
      // 날짜가 없으면 버린다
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
    const parsed = parseGedPage(page);
    const total = parsed.events.reduce((s, e) => s + e.deaths, 0);
    expect(total).toBe(3);
  });
});

describe("monthRange", () => {
  it("끝 달부터 거꾸로 센 목록을 만든다", () => {
    expect(monthRange("2026-02", 4)).toEqual(["2025-11", "2025-12", "2026-01", "2026-02"]);
  });
  it("12월을 넘어가도 연도가 맞는다", () => {
    expect(monthRange("2026-01", 2)).toEqual(["2025-12", "2026-01"]);
  });
});

describe("previousMonth", () => {
  it("이번 달은 아직 집계 중이라 지난달을 쓴다", () => {
    expect(previousMonth("2026-12-09")).toBe("2026-11");
    expect(previousMonth("2026-01-15")).toBe("2025-12");
  });
});

describe("aggregateGedMonthly", () => {
  const events = [
    { id: 1, day: "2026-10-02", month: "2026-10", deaths: 10, country: "Ukraine", countryId: 369, typeOfViolence: 1 },
    { id: 2, day: "2026-10-03", month: "2026-10", deaths: 5, country: "Ukraine", countryId: 369, typeOfViolence: 1 },
    { id: 3, day: "2026-10-04", month: "2026-10", deaths: 40, country: "Sudan", countryId: 625, typeOfViolence: 1 },
    { id: 4, day: "2026-09-10", month: "2026-09", deaths: 2, country: "Sudan", countryId: 625, typeOfViolence: 1 },
    { id: 5, day: "2025-01-10", month: "2025-01", deaths: 99, country: "Old", countryId: 1, typeOfViolence: 1 },
  ];

  it("창 안의 달만 세고 사망자는 best 합", () => {
    const out = aggregateGedMonthly({ events, months: 3, endMonth: "2026-10" });
    expect(out.months.map((m) => m.month)).toEqual(["2026-08", "2026-09", "2026-10"]);
    expect(out.months[2]).toEqual({ month: "2026-10", events: 3, deaths: 55 });
    expect(out.totals).toEqual({ events: 4, deaths: 57 });
  });

  it("사건이 가장 많은 달을 peak로 준다", () => {
    const out = aggregateGedMonthly({ events, months: 3, endMonth: "2026-10" });
    expect(out.peakMonth).toMatchObject({ month: "2026-10", deaths: 55 });
  });

  it("마지막 달 국가 순위는 사망자 내림차순", () => {
    const out = aggregateGedMonthly({ events, months: 3, endMonth: "2026-10", topN: 2 });
    expect(out.topCountries).toEqual([
      { country: "Sudan", events: 1, deaths: 40 },
      { country: "Ukraine", events: 2, deaths: 15 },
    ]);
  });

  it("자료가 없으면 빈 달과 null을 준다 (0을 지어내지 않는다)", () => {
    const out = aggregateGedMonthly({ events: [], months: 3, endMonth: "2026-10" });
    expect(out.months).toEqual([
      { month: "2026-08", events: 0, deaths: 0 },
      { month: "2026-09", events: 0, deaths: 0 },
      { month: "2026-10", events: 0, deaths: 0 },
    ]);
    expect(out.latestMonth).toBeNull();
    expect(out.peakMonth).toBeNull();
    expect(out.topCountries).toEqual([]);
  });
});
