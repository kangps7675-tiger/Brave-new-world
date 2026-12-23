import { describe, expect, it } from "vitest";
import {
  SPACE_WEATHER_STALE_AFTER_MS,
  buildSpaceWeatherSnapshot,
  classifyGpsJamContext,
  formatKpObservedUtc,
  kpToGScale,
  normalizeUtcTimestamp,
  parsePlanetaryKIndex,
  spaceWeatherUnavailable,
} from "@/lib/spaceWeather";

/** 2026-12-23 NOAA 실측 응답과 같은 꼴 — 3시간 행성 K 지수 */
const LIVE_FEED = [
  { time_tag: "2026-12-23T06:00:00", Kp: 1.33, a_running: 5, station_count: 8 },
  { time_tag: "2026-12-23T09:00:00", Kp: 5.67, a_running: 60, station_count: 8 },
  { time_tag: "2026-12-23T12:00:00", Kp: 5.67, a_running: 61, station_count: 8 },
];

const FETCHED_AT = "2026-12-23T16:43:29.000Z";

describe("parsePlanetaryKIndex", () => {
  it("실측 객체 배열 응답에서 최신 순으로 읽고 UTC 시각을 맞춘다", () => {
    const rows = parsePlanetaryKIndex(LIVE_FEED);
    expect(rows).toHaveLength(3);
    expect(rows[2]).toEqual({
      timeTag: "2026-12-23T12:00:00Z",
      kp: 5.67,
      aRunning: 61,
      stationCount: 8,
    });
  });

  it("예전 배열-행 응답(헤더 포함)도 같은 값으로 읽는다", () => {
    const rows = parsePlanetaryKIndex([
      ["time_tag", "Kp", "a_running", "station_count"],
      ["2026-12-23T09:00:00", "3.33", "18", "8"],
      ["2026-12-23T12:00:00", "6.00", "48", "8"],
    ]);
    expect(rows.map((r) => r.kp)).toEqual([3.33, 6]);
    expect(rows[1]!.timeTag).toBe("2026-12-23T12:00:00Z");
  });

  it("빈 응답·깨진 행·범위 밖 Kp 는 버린다", () => {
    expect(parsePlanetaryKIndex(null)).toEqual([]);
    expect(parsePlanetaryKIndex([])).toEqual([]);
    expect(
      parsePlanetaryKIndex([
        { time_tag: "not-a-date", Kp: 5 },
        { time_tag: "2026-12-23T12:00:00", Kp: "x" },
        { time_tag: "2026-12-23T12:00:00", Kp: 12 },
        { time_tag: "2026-12-23T12:00:00", Kp: 2.33, a_running: 9, station_count: 8 },
      ]),
    ).toEqual([
      { timeTag: "2026-12-23T12:00:00Z", kp: 2.33, aRunning: 9, stationCount: 8 },
    ]);
  });
});

describe("normalizeUtcTimestamp", () => {
  it("Z 없는 NOAA 시각에 Z 를 붙이고 오프셋 표기는 UTC 로 바꾼다", () => {
    expect(normalizeUtcTimestamp("2026-12-23T12:00:00")).toBe("2026-12-23T12:00:00Z");
    expect(normalizeUtcTimestamp("2026-12-23 12:00:00")).toBe("2026-12-23T12:00:00Z");
    expect(normalizeUtcTimestamp("2026-12-23T21:00:00+09:00")).toBe("2026-12-23T12:00:00Z");
    expect(normalizeUtcTimestamp("bad")).toBeNull();
  });
});

describe("kpToGScale", () => {
  it("NOAA G 등급 경계 — Kp 5=G1 … 9=G5, 그 아래는 G0", () => {
    expect(kpToGScale(0)).toBe(0);
    expect(kpToGScale(4.99)).toBe(0);
    expect(kpToGScale(5)).toBe(1);
    expect(kpToGScale(5.67)).toBe(1);
    expect(kpToGScale(6)).toBe(2);
    expect(kpToGScale(7)).toBe(3);
    expect(kpToGScale(8)).toBe(4);
    expect(kpToGScale(9)).toBe(5);
    expect(kpToGScale(9.33)).toBe(5);
    expect(kpToGScale(null)).toBe(0);
    expect(kpToGScale(Number.NaN)).toBe(0);
  });
});

describe("buildSpaceWeatherSnapshot", () => {
  it("최신 행에서 Kp·G 등급·관측 시각을 채운다", () => {
    const snap = buildSpaceWeatherSnapshot(LIVE_FEED, FETCHED_AT);
    expect(snap.available).toBe(true);
    if (!snap.available) return;
    expect(snap.kp).toBe(5.67);
    expect(snap.gScale).toBe(1);
    expect(snap.gLabel).toBe("G1");
    expect(snap.gText).toBe("minor");
    expect(snap.observedAt).toBe("2026-12-23T12:00:00Z");
    expect(snap.stale).toBe(false);
  });

  it("관측이 9시간 넘게 묵으면 stale 로 표시한다", () => {
    const late = new Date(
      Date.parse("2026-12-23T12:00:00Z") + SPACE_WEATHER_STALE_AFTER_MS + 60_000,
    ).toISOString();
    const snap = buildSpaceWeatherSnapshot(LIVE_FEED, late);
    expect(snap.available).toBe(true);
    if (snap.available) expect(snap.stale).toBe(true);
  });

  it("읽을 행이 없으면 수치를 지어내지 않고 available:false", () => {
    const snap = buildSpaceWeatherSnapshot([], FETCHED_AT);
    expect(snap.available).toBe(false);
    if (!snap.available) expect(snap.reason).toContain("no usable rows");
  });
});

describe("classifyGpsJamContext", () => {
  it("Kp 5.7(G1)이면 지자기 폭풍 활성 — 자연 요인 혼입 가능으로 적는다", () => {
    const ctx = classifyGpsJamContext(buildSpaceWeatherSnapshot(LIVE_FEED, FETCHED_AT));
    expect(ctx.kind).toBe("storm");
    expect(ctx.badgeKo).toBe("Kp 5.7 · G1");
    expect(ctx.warningKo).toBe("지자기 폭풍 활성(Kp 5.7 · G1) — 자연 요인 혼입 가능");
    expect(ctx.warningEn).toContain("natural causes may contribute");
    expect(ctx.warningKo).not.toContain("원인은");
  });

  it("Kp 2.0(G0)이면 지자기 평온 — 국지 이상 가능으로 적는다", () => {
    const ctx = classifyGpsJamContext(
      buildSpaceWeatherSnapshot(
        [{ time_tag: "2026-12-23T12:00:00", Kp: 2.0, a_running: 7, station_count: 8 }],
        FETCHED_AT,
      ),
    );
    expect(ctx.kind).toBe("quiet");
    expect(ctx.badgeKo).toBe("Kp 2.0 · G0");
    expect(ctx.warningKo).toBe("지자기 평온(Kp 2.0) — 국지 이상 가능");
    expect(ctx.gLabel).toBe("G0");
  });

  it("Kp 3~4 구간은 불안정·활동 증가로 나눠 적는다", () => {
    const unsettled = classifyGpsJamContext(
      buildSpaceWeatherSnapshot(
        [{ time_tag: "2026-12-23T12:00:00", Kp: 3.33, a_running: 18, station_count: 8 }],
        FETCHED_AT,
      ),
    );
    expect(unsettled.kind).toBe("unsettled");
    expect(unsettled.warningKo).toContain("지자기 불안정(Kp 3.3)");
    expect(unsettled.warningKo).toContain("국지 이상 가능");

    const active = classifyGpsJamContext(
      buildSpaceWeatherSnapshot(
        [{ time_tag: "2026-12-23T12:00:00", Kp: 4.33, a_running: 27, station_count: 8 }],
        FETCHED_AT,
      ),
    );
    expect(active.kind).toBe("active");
    expect(active.warningKo).toContain("지자기 활동 증가(Kp 4.3)");
    expect(active.gLabel).toBe("G0");
  });

  it("자료가 없으면 NOAA 미수신 — 자연 요인 여부 미확인", () => {
    for (const empty of [
      null,
      undefined,
      spaceWeatherUnavailable("upstream timeout"),
    ]) {
      const ctx = classifyGpsJamContext(empty);
      expect(ctx.kind).toBe("unavailable");
      expect(ctx.kp).toBeNull();
      expect(ctx.badgeKo).toBe("NOAA 미수신");
      expect(ctx.warningKo).toBe("NOAA 미수신 — 자연 요인 여부 미확인");
      expect(ctx.warningEn).toContain("geomagnetic contribution unknown");
    }
  });
});

describe("formatKpObservedUtc", () => {
  it("관측 시각을 HH:MM UTC 로 줄인다", () => {
    expect(formatKpObservedUtc("2026-12-23T12:00:00Z")).toBe("12:00 UTC");
    expect(formatKpObservedUtc(null)).toBeNull();
  });
});
