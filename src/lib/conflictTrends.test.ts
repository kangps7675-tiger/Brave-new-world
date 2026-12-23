import { describe, expect, it } from "vitest";
import {
  WORLD_QUERY,
  buildTrendPayload,
  buildTrendSeries,
  changeOverWindows,
  gdeltDayOf,
  gdeltTimelineUrl,
  isTrendScope,
  parseGdeltTimeline,
  seriesForScope,
  seriesById,
  type RawPoint,
  type TrendDay,
} from "@/lib/conflictTrends";

const DAY = 86_400_000;

function iso(offsetFrom: string, delta: number): string {
  const t = Date.parse(`${offsetFrom}T00:00:00Z`) + delta * DAY;
  return new Date(t).toISOString().slice(0, 10);
}

describe("gdeltTimelineUrl", () => {
  it("질의·기간·형식을 DOC API 규격으로 만든다", () => {
    const url = gdeltTimelineUrl("(airstrike OR shelling) sourcecountry:UA", 30);
    expect(url.startsWith("https://api.gdeltproject.org/api/v2/doc/doc?")).toBe(true);
    const params = new URL(url).searchParams;
    expect(params.get("query")).toBe("(airstrike OR shelling) sourcecountry:UA");
    expect(params.get("mode")).toBe("timelinevolraw");
    expect(params.get("timespan")).toBe("30d");
    expect(params.get("format")).toBe("json");
  });
});

describe("gdeltDayOf", () => {
  it("GDELT의 두 가지 날짜 표기를 YYYY-MM-DD로 만든다", () => {
    expect(gdeltDayOf("20261208T000000Z")).toBe("2026-12-08");
    expect(gdeltDayOf("20261208000000")).toBe("2026-12-08");
  });

  it("날짜가 아니면 null", () => {
    expect(gdeltDayOf("")).toBeNull();
    expect(gdeltDayOf("hello")).toBeNull();
    expect(gdeltDayOf("20261301")).toBeNull();
  });
});

describe("parseGdeltTimeline", () => {
  it("timelinevolraw 응답의 value/norm을 그대로 읽는다", () => {
    const payload = {
      query_details: { date_resolution: "day" },
      timeline: [
        {
          series: "Article Count",
          data: [
            { date: "20261206T000000Z", value: 97, norm: 3299 },
            { date: "20261207T000000Z", value: 84, norm: 2896 },
          ],
        },
      ],
    };
    expect(parseGdeltTimeline(payload)).toEqual([
      { day: "2026-12-06", count: 97, total: 3299 },
      { day: "2026-12-07", count: 84, total: 2896 },
    ]);
  });

  it("한 시간 단위로 와도 하루로 더한다 (전체 기사 수는 그날 최대값)", () => {
    const payload = {
      timeline: [
        {
          data: [
            { date: "20261208T010000Z", value: 10, norm: 1000 },
            { date: "20261208T020000Z", value: 5, norm: 1200 },
            { date: "20261208T030000Z", value: 1, norm: 900 },
          ],
        },
      ],
    };
    expect(parseGdeltTimeline(payload)).toEqual([
      { day: "2026-12-08", count: 16, total: 1200 },
    ]);
  });

  it("오류 응답·빈 응답은 빈 배열 (가짜 값 금지)", () => {
    expect(parseGdeltTimeline({ error: "no results" })).toEqual([]);
    expect(parseGdeltTimeline({ timeline: [] })).toEqual([]);
    expect(parseGdeltTimeline(null)).toEqual([]);
    expect(parseGdeltTimeline("429")).toEqual([]);
  });

  it("값이 숫자가 아닌 행은 건너뛴다", () => {
    const payload = {
      timeline: [{ data: [{ date: "20261208T000000Z", value: "n/a", norm: 10 }] }],
    };
    expect(parseGdeltTimeline(payload)).toEqual([]);
  });
});

describe("buildTrendSeries", () => {
  const points: RawPoint[] = [
    { day: "2026-12-01", count: 100, total: 10_000 },
    { day: "2026-12-02", count: 150, total: 10_000 },
    { day: "2026-12-04", count: 50, total: 5_000 },
  ];

  it("30일 창을 채우고 비어 있는 날은 null로 둔다", () => {
    const series = buildTrendSeries({ id: "world", labelKo: "전 세계", labelEn: "World" }, points, {
      days: 30,
      todayIso: "2026-12-09",
    });
    expect(series.days).toHaveLength(30);
    expect(series.days[0].day).toBe("2026-11-05");
    expect(series.windowEnd).toBe("2026-12-04");
    const missing = series.days.find((d) => d.day === "2026-12-03");
    expect(missing?.count).toBeNull();
    expect(missing?.sharePct).toBeNull();
  });

  it("비중(%)은 전체 기사 수 대비로 계산한다", () => {
    const series = buildTrendSeries({ id: "world", labelKo: "전 세계", labelEn: "World" }, points, {
      days: 4,
      todayIso: "2026-12-09",
    });
    const dec1 = series.days.find((d) => d.day === "2026-12-01");
    expect(dec1?.sharePct).toBeCloseTo(1, 5);
    const dec4 = series.days.find((d) => d.day === "2026-12-04");
    expect(dec4?.sharePct).toBeCloseTo(1, 5);
    expect(series.totalCount).toBe(300);
    expect(series.observedDays).toBe(3);
  });

  it("집계된 날이 없으면 창을 오늘로 두고 값은 비운다", () => {
    const series = buildTrendSeries({ id: "x", labelKo: "엑스", labelEn: "X" }, [], {
      days: 7,
      todayIso: "2026-12-09",
    });
    expect(series.days).toHaveLength(7);
    expect(series.windowEnd).toBeNull();
    expect(series.totalCount).toBe(0);
    expect(series.avgSharePct).toBeNull();
    expect(series.change7dPct).toBeNull();
    expect(series.peak).toBeNull();
  });
});

function day(date: string, sharePct: number | null): TrendDay {
  return { day: date, count: sharePct == null ? null : 10, total: 1000, sharePct };
}

describe("changeOverWindows", () => {
  it("마지막 7일 평균 비중 vs 그 앞 7일", () => {
    const days: TrendDay[] = [];
    for (let i = 0; i < 14; i += 1) {
      days.push(day(iso("2026-11-01", i), i < 7 ? 2 : 3));
    }
    expect(changeOverWindows(days, 7)).toBe(50);
  });

  it("줄어들면 음수", () => {
    const days: TrendDay[] = [];
    for (let i = 0; i < 14; i += 1) {
      days.push(day(iso("2026-11-01", i), i < 7 ? 4 : 2));
    }
    expect(changeOverWindows(days, 7)).toBe(-50);
  });

  it("표본이 4일보다 적으면 계산하지 않는다", () => {
    const days: TrendDay[] = [day("2026-11-01", 2), day("2026-11-02", 3), day("2026-11-03", 4)];
    expect(changeOverWindows(days, 7)).toBeNull();
  });

  it("이전 창이 0이면 나눗셈을 하지 않는다", () => {
    const days: TrendDay[] = [];
    for (let i = 0; i < 14; i += 1) days.push(day(iso("2026-11-01", i), i < 7 ? 0 : 2));
    expect(changeOverWindows(days, 7)).toBeNull();
  });
});

describe("buildTrendSeries 통계", () => {
  it("가장 크게 뛴 날을 전날 대비로 찾는다", () => {
    const points: RawPoint[] = [
      { day: "2026-12-01", count: 10, total: 1000 },
      { day: "2026-12-02", count: 20, total: 1000 },
      { day: "2026-12-03", count: 60, total: 1000 },
      { day: "2026-12-04", count: 30, total: 1000 },
    ];
    const series = buildTrendSeries({ id: "w", labelKo: "전 세계", labelEn: "World" }, points, {
      days: 4,
      todayIso: "2026-12-09",
    });
    expect(series.peak?.day).toBe("2026-12-03");
    expect(series.peak?.deltaPct).toBeCloseTo(4, 5);
  });
});

describe("buildTrendPayload", () => {
  it("받은 시리즈만 담고 실패는 이유와 함께 남긴다", () => {
    const defs = seriesForScope("fronts");
    const points = new Map<string, RawPoint[] | { error: string }>();
    points.set(defs[0].id, [{ day: "2026-12-08", count: 5, total: 1000 }]);
    points.set(defs[1].id, { error: "rate_limited" });
    const payload = buildTrendPayload({
      scope: "fronts",
      defs,
      points,
      days: 7,
      todayIso: "2026-12-09",
      fetchedAt: "2026-12-09T04:00:00.000Z",
    });
    expect(payload.series).toHaveLength(1);
    expect(payload.series[0].id).toBe(defs[0].id);
    expect(payload.unavailable).toHaveLength(defs.length - 1);
    expect(payload.unavailable[0]).toEqual({ id: defs[1].id, reason: "rate_limited" });
  });
});

describe("정의 목록", () => {
  it("전선은 5개(우크라·중동·대만·한반도·북극), 국지전은 4개", () => {
    expect(seriesForScope("fronts").map((s) => s.id)).toEqual([
      "front-ru",
      "front-me",
      "front-tw",
      "front-kr",
      "front-arctic",
    ]);
    expect(seriesForScope("local").map((s) => s.id)).toEqual([
      "local-mm",
      "local-sd",
      "local-sahel",
      "local-cd",
    ]);
  });

  it("전 세계 질의는 전선·국지전 질의와 겹치지 않는다", () => {
    expect(seriesForScope("world")[0].query).toBe(WORLD_QUERY);
    expect(seriesById("front-ru")?.query).toContain("Ukraine");
    expect(seriesById("nope")).toBeNull();
  });

  it("scope 값 검증", () => {
    expect(isTrendScope("fronts")).toBe(true);
    expect(isTrendScope("monthly")).toBe(false);
    expect(isTrendScope(null)).toBe(false);
  });
});
