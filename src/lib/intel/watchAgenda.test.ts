import { describe, expect, it } from "vitest";
import type { MajorSchedule } from "@/data/majorSchedules";
import type { MilitaryExercise } from "@/lib/militaryExercises";
import type { NavalActivityItem } from "@/lib/maritime/navalActivity";
import { buildWatchSignals, buildWeekAgenda, seoulDayStart } from "@/lib/intel/watchAgenda";

const H = 3_600_000;
/** 2026-12-11 12:00 서울 */
const NOW = Date.UTC(2026, 11, 11, 3);

function schedule(partial: Partial<MajorSchedule> & Pick<MajorSchedule, "id" | "start">): MajorSchedule {
  return {
    countryKo: "가상국",
    countryEn: "Testland",
    kind: "election",
    titleKo: "가상 선거",
    titleEn: "Test election",
    precision: "day",
    whenKo: "날짜",
    whenEn: "date",
    sourceUrl: "https://example.gov/notice",
    sourceNameKo: "선관위",
    sourceNameEn: "Election body",
    checkedOn: "2026-12-01",
    ...partial,
  };
}

function exercise(partial: Partial<MilitaryExercise> & Pick<MilitaryExercise, "id">): MilitaryExercise {
  return {
    title: "연합훈련",
    summary: null,
    actors: [],
    coalition: null,
    theater: "korea",
    lat: null,
    lng: null,
    geojson: null,
    startsAt: null,
    endsAt: null,
    announcedAt: null,
    confidence: "announced",
    sources: [{ name: "합참", url: "https://example.mil/a", official: true }],
    rfGapNote: null,
    active: true,
    ingestedAt: "2026-12-01T00:00:00Z",
    ...partial,
  } as MilitaryExercise;
}

function naval(partial: Partial<NavalActivityItem> & Pick<NavalActivityItem, "id">): NavalActivityItem {
  return {
    sourceType: "nga-warning",
    country: "UNKNOWN",
    ocean: "pacific",
    kind: "live-firing",
    lat: 34,
    lng: 128,
    precision: "warning-area",
    titleKo: "실사격 경보",
    titleEn: "Live firing warning",
    evidenceQuote: null,
    originalText: null,
    jurisdictionKo: null,
    jurisdictionEn: null,
    observedAt: new Date(NOW - 5 * H).toISOString(),
    sourceNameKo: "NGA 항행경보",
    sourceNameEn: "NGA warning",
    sourceUrl: "https://example.gov/navarea",
    ...partial,
  } as NavalActivityItem;
}

describe("서울 날짜 읽기", () => {
  it("YYYY-MM-DD를 서울 자정으로 읽는다", () => {
    expect(seoulDayStart("2026-12-12")).toBe(Date.UTC(2026, 11, 11, 15));
    expect(seoulDayStart("12/12")).toBeNull();
  });
});

describe("주시 신호", () => {
  it("48시간 안의 일정·훈련과 최근 항행경보·함대 이동만 담는다", () => {
    const signals = buildWatchSignals({
      now: NOW,
      schedules: [schedule({ id: "soon", start: "2026-12-12" }), schedule({ id: "late", start: "2026-12-20" })],
      exercises: [
        exercise({ id: "ongoing", startsAt: "2026-12-10", endsAt: "2026-12-14" }),
        exercise({ id: "nodate" }),
        exercise({ id: "far", startsAt: "2026-12-25" }),
      ],
      naval: [
        naval({ id: "fresh" }),
        naval({ id: "stale", observedAt: new Date(NOW - 100 * H).toISOString() }),
        naval({ id: "fleet", sourceType: "navy-report", kind: "fleet-movement" }),
        naval({ id: "other", sourceType: "navy-report", kind: "naval-exercise" }),
      ],
    });
    expect(signals.map((s) => s.id)).toEqual([
      "schedule:soon",
      "exercise:ongoing",
      "naval:fresh",
      "naval:fleet",
    ]);
    expect(signals[1].when.ko.startsWith("진행 중")).toBe(true);
    expect(signals[2].theater).toBe("korea");
    expect(signals.every((s) => s.sourceName.ko.length > 0)).toBe(true);
  });

  it("날짜가 정해지지 않은 일정은 넣지 않는다", () => {
    const signals = buildWatchSignals({
      now: NOW,
      schedules: [schedule({ id: "half", start: "2026-12-12", precision: "half" })],
    });
    expect(signals).toEqual([]);
  });
});

describe("이번 주 국제 일정", () => {
  it("7일 안의 일정과 훈련을 날짜순으로 놓고 같은 전장의 최근 사건을 잇는다", () => {
    const rows = buildWeekAgenda({
      now: NOW,
      schedules: [schedule({ id: "vote", start: "2026-12-16" })],
      exercises: [exercise({ id: "drill", startsAt: "2026-12-13", endsAt: "2026-12-15" })],
      cases: [
        { id: "case-old", theater: "korea", at: NOW - 100 * H, title: "오래된 사건" },
        { id: "case-new", theater: "korea", at: NOW - 3 * H, title: "최근 사건" },
      ],
    });
    expect(rows.map((r) => r.id)).toEqual(["exercise:drill", "schedule:vote"]);
    expect(rows[0].caseId).toBe("case-new");
    expect(rows[0].when.ko).toBe("12월 13일~12월 15일");
    expect(rows[1].caseId).toBeNull();
  });

  it("끝난 훈련과 7일 뒤 일정은 뺀다", () => {
    const rows = buildWeekAgenda({
      now: NOW,
      schedules: [schedule({ id: "later", start: "2026-12-30" })],
      exercises: [exercise({ id: "done", startsAt: "2026-12-01", endsAt: "2026-12-05" })],
    });
    expect(rows).toEqual([]);
  });
});

describe("항행경보 위치 표기", () => {
  it("대양 이름과 좌표를 함께 적고 날아갈 좌표를 그대로 둔다", () => {
    const [row] = buildWatchSignals({ now: NOW, naval: [naval({ id: "a", lat: 12.34, lng: 45.67, ocean: "indian" })] });
    expect(row.place?.ko).toBe("인도양 · 북위 12.3° 동경 45.7°");
    expect(row.place?.en).toBe("Indian Ocean · 12.3°N 45.7°E");
    expect([row.lat, row.lng]).toEqual([12.34, 45.67]);
  });

  it("남반구·서경은 남위·서경으로 적는다", () => {
    const [row] = buildWatchSignals({ now: NOW, naval: [naval({ id: "b", lat: -33.9, lng: -70.6, ocean: "pacific" })] });
    expect(row.place?.ko).toBe("태평양 · 남위 33.9° 서경 70.6°");
  });

  it("관할 구역 글이 있으면 앞에 붙인다", () => {
    const [row] = buildWatchSignals({
      now: NOW,
      naval: [naval({ id: "c", jurisdictionKo: "NAVAREA IV", jurisdictionEn: "NAVAREA IV" })],
    });
    expect(row.place?.ko.startsWith("NAVAREA IV · 태평양")).toBe(true);
  });

  it("좌표가 없으면 위치를 짓지 않는다", () => {
    const [row] = buildWatchSignals({ now: NOW, naval: [naval({ id: "d", lat: null, lng: null })] });
    expect(row.place).toBeNull();
    expect(row.lat).toBeNull();
  });
});
