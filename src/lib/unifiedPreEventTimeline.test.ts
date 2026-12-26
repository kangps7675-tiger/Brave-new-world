import { describe, expect, it } from "vitest";
import {
  PRE_EVENT_AXES,
  UNIFIED_TIMELINE_DEFAULT_WINDOW_HOURS,
  buildUnifiedPreEventTimeline,
  formatRelativeDLabel,
  normalizePreEventUrl,
  preEventAxisLabel,
  preEventConfirmationLabel,
  resolvePreEventConfirmation,
  timelineBucketHoursBefore,
  type UnifiedPreEventInput,
} from "./unifiedPreEventTimeline";

/**
 * D-Day 역순 통합 징후 타임라인 — 순수 규칙.
 *  - 기준 시각(anchor) 앞 72시간 창, 1시간 버킷(D-52h·D-14h·D-0h), 시간 오름차순.
 *  - 창 밖·기준 뒤·날짜 오류 이벤트는 버리고 건수만 센다.
 *  - 확인 상태는 입력이 준 값 그대로, 없으면 미확인.
 *  - 이벤트가 없는 축은 비워 두고 axesWithoutEvents 로만 알린다.
 */

const HOUR = 3_600_000;
const ANCHOR = Date.parse("2026-12-26T12:00:00Z");

function event(over: Partial<UnifiedPreEventInput> = {}): UnifiedPreEventInput {
  return {
    id: "e1",
    axis: "travel_advisory",
    at: ANCHOR - 52.4 * HOUR,
    title: "미국 국무부, 레바논 여행경보 Level 4로 상향",
    source: "미국 국무부",
    confirmation: "confirmed",
    ...over,
  };
}

describe("buildUnifiedPreEventTimeline — D-라벨과 시간 순", () => {
  it("기준 시각 앞 이벤트를 D-72h → D-0h 시간 순으로 놓고 내림으로 라벨을 단다", () => {
    const tl = buildUnifiedPreEventTimeline(
      [
        event({ id: "c", axis: "market_fear", at: ANCHOR - 0.5 * HOUR, title: "VIX +16%", confirmation: "reported" }),
        event({ id: "a", axis: "travel_advisory", at: ANCHOR - 52.4 * HOUR }),
        event({ id: "b", axis: "racetrack", at: ANCHOR - 14 * HOUR, title: "원형 체공 2대", confirmation: "unconfirmed" }),
      ],
      ANCHOR,
    )!;
    expect(tl).not.toBeNull();
    expect(tl.anchorTimeMs).toBe(ANCHOR);
    expect(tl.anchorIso).toBe("2026-12-26T12:00:00.000Z");
    expect(tl.windowHours).toBe(UNIFIED_TIMELINE_DEFAULT_WINDOW_HOURS);
    expect(tl.bucketHours).toBe(1);
    expect(tl.entries.map((e) => e.id)).toEqual(["a", "b", "c"]);
    expect(tl.entries.map((e) => e.relativeLabel)).toEqual(["D-52h", "D-14h", "D-0h"]);
    expect(tl.entries.map((e) => e.hoursBefore)).toEqual([52.4, 14, 0.5]);
    expect(tl.entries.map((e) => e.bucketHoursBefore)).toEqual([52, 14, 0]);
    expect(tl.entries[0]!.atIso).toBe("2026-12-24T07:36:00.000Z");
    expect(tl.totalEvents).toBe(3);
    expect(tl.distinctAxesCount).toBe(3);
  });

  it("기준 시각과 같은 시각의 이벤트는 D-0h, 기준 시각 뒤 이벤트는 넣지 않고 센다", () => {
    const tl = buildUnifiedPreEventTimeline(
      [
        event({ id: "now", at: ANCHOR, title: "수렴 경보 발생", axis: "convergence_flash" }),
        event({ id: "after", at: ANCHOR + 1, title: "기준 뒤 이벤트" }),
      ],
      ANCHOR,
    )!;
    expect(tl.entries.map((e) => e.id)).toEqual(["now"]);
    expect(tl.entries[0]!.relativeLabel).toBe("D-0h");
    expect(tl.entries[0]!.hoursBefore).toBe(0);
    expect(tl.ignored.afterAnchor).toBe(1);
  });

  it("같은 1시간 버킷의 이벤트는 한 버킷에 묶이고 버킷은 이른 것부터 놓인다", () => {
    const tl = buildUnifiedPreEventTimeline(
      [
        event({ id: "t1", axis: "tanker_surge", at: ANCHOR - 14.8 * HOUR, title: "급유기 3대 집결" }),
        event({ id: "t2", axis: "official_tone", at: ANCHOR - 14.1 * HOUR, title: "외무부 성명 어조 급변" }),
        event({ id: "t0", axis: "travel_advisory", at: ANCHOR - 52.4 * HOUR }),
      ],
      ANCHOR,
    )!;
    expect(tl.buckets.map((b) => b.relativeLabel)).toEqual(["D-52h", "D-14h"]);
    const d14 = tl.buckets[1]!;
    expect(d14.entries.map((e) => e.id)).toEqual(["t1", "t2"]);
    expect(d14.axes).toEqual(["tanker_surge", "official_tone"]);
    expect(d14.bucketHoursBefore).toBe(14);
    expect(d14.fromMs).toBe(ANCHOR - 15 * HOUR);
    expect(d14.toMs).toBe(ANCHOR - 14 * HOUR);
    expect(d14.relativeLabel).toBe("D-14h");
  });

  it("창(기본 72시간) 경계는 포함하고 그 밖은 버린다", () => {
    const tl = buildUnifiedPreEventTimeline(
      [
        event({ id: "edge", at: ANCHOR - 72 * HOUR, title: "꼭 72시간 전" }),
        event({ id: "old", at: ANCHOR - 72 * HOUR - 1, title: "72시간 1ms 넘게 전" }),
      ],
      ANCHOR,
    )!;
    expect(tl.entries.map((e) => e.id)).toEqual(["edge"]);
    expect(tl.entries[0]!.relativeLabel).toBe("D-72h");
    expect(tl.ignored.beforeWindow).toBe(1);
  });

  it("날짜 오류·빈 축·빈 제목 이벤트는 버리고 건수만 센다", () => {
    const tl = buildUnifiedPreEventTimeline(
      [
        event({ id: "ok" }),
        event({ id: "bad-date", at: "not-a-date" }),
        event({ id: "no-axis", axis: "   " }),
        event({ id: "no-title", title: "   " }),
        null as unknown as UnifiedPreEventInput,
      ],
      ANCHOR,
    )!;
    expect(tl.entries.map((e) => e.id)).toEqual(["ok"]);
    expect(tl.ignored.invalidTimestamp).toBe(1);
    expect(tl.ignored.invalidEvent).toBe(3);
    expect(tl.ignored.afterAnchor).toBe(0);
    expect(tl.ignored.beforeWindow).toBe(0);
  });

  it("ISO 문자열·초 단위 epoch 도 같은 시각으로 읽는다", () => {
    const tl = buildUnifiedPreEventTimeline(
      [
        event({ id: "iso", at: "2026-12-24T07:36:00.000Z", title: "ISO 시각" }),
        event({ id: "sec", at: (ANCHOR - 14 * HOUR) / 1000, axis: "racetrack", title: "초 단위 epoch" }),
      ],
      ANCHOR,
    )!;
    expect(tl.entries.map((e) => e.id)).toEqual(["iso", "sec"]);
    expect(tl.entries.map((e) => e.relativeLabel)).toEqual(["D-52h", "D-14h"]);
  });

  it("기준 시각이 숫자가 아니면 null 을 돌려준다", () => {
    expect(buildUnifiedPreEventTimeline([event()], Number.NaN)).toBeNull();
    expect(buildUnifiedPreEventTimeline([event()], Infinity)).toBeNull();
    expect(buildUnifiedPreEventTimeline([event()], "2026-12-26" as unknown as number)).toBeNull();
  });

  it("windowHours·bucketHours 옵션을 바꾸면 창과 버킷이 바뀐다", () => {
    const tl = buildUnifiedPreEventTimeline(
      [
        event({ id: "a", at: ANCHOR - 20 * HOUR, title: "20시간 전" }),
        event({ id: "b", at: ANCHOR - 0.5 * HOUR, title: "30분 전" }),
        event({ id: "old", at: ANCHOR - 30 * HOUR, title: "30시간 전" }),
      ],
      ANCHOR,
      { windowHours: 24, bucketHours: 6 },
    )!;
    expect(tl.windowHours).toBe(24);
    expect(tl.bucketHours).toBe(6);
    expect(tl.entries.map((e) => e.id)).toEqual(["a", "b"]);
    expect(tl.entries.map((e) => e.relativeLabel)).toEqual(["D-18h", "D-0h"]);
    expect(tl.buckets.map((b) => b.relativeLabel)).toEqual(["D-18h", "D-0h"]);
    expect(tl.buckets[0]!.fromMs).toBe(ANCHOR - 24 * HOUR);
    expect(tl.buckets[0]!.toMs).toBe(ANCHOR - 18 * HOUR);
    expect(tl.ignored.beforeWindow).toBe(1);
  });

  it("이벤트가 없으면 빈 타임라인을 돌려주고 축을 지어내지 않는다", () => {
    const tl = buildUnifiedPreEventTimeline([], ANCHOR)!;
    expect(tl.totalEvents).toBe(0);
    expect(tl.distinctAxesCount).toBe(0);
    expect(tl.entries).toEqual([]);
    expect(tl.buckets).toEqual([]);
    expect(tl.axes).toEqual([]);
    expect(tl.axesWithoutEvents).toHaveLength(PRE_EVENT_AXES.length);
    expect(tl.summary.ko).toContain("관측된 이벤트가 없다");
    expect(tl.summary.en).toContain("No observed event");
  });
});

describe("축별 대표 사실과 확인 상태", () => {
  it("축마다 가장 최근 이벤트를 대표로 남기고 기준 시각에 가까운 축부터 놓는다", () => {
    const tl = buildUnifiedPreEventTimeline(
      [
        event({ id: "t-old", axis: "travel_advisory", at: ANCHOR - 50 * HOUR, source: "외교부", title: "여행경보 1차" }),
        event({
          id: "t-new",
          axis: "travel_advisory",
          at: ANCHOR - 12 * HOUR,
          source: "미국 국무부",
          title: "여행경보 Level 4",
          confirmation: "reported",
        }),
        event({ id: "m", axis: "market_fear", at: ANCHOR - 30 * HOUR, title: "VIX 급등", source: "Yahoo Finance", confirmation: "confirmed" }),
      ],
      ANCHOR,
    )!;
    expect(tl.axes.map((a) => a.axis)).toEqual(["travel_advisory", "market_fear"]);
    const travel = tl.axes[0]!;
    expect(travel.eventCount).toBe(2);
    expect(travel.representative.title).toBe("여행경보 Level 4");
    expect(travel.representative.source).toBe("미국 국무부");
    expect(travel.representative.confirmation).toBe("reported");
    expect(travel.representative.relativeLabel).toBe("D-12h");
    expect(travel.firstAt).toBe(ANCHOR - 50 * HOUR);
    expect(travel.lastAt).toBe(ANCHOR - 12 * HOUR);

    const entries = tl.entries;
    expect(entries.find((e) => e.id === "t-old")!.isAxisLatest).toBe(false);
    expect(entries.find((e) => e.id === "t-new")!.isAxisLatest).toBe(true);
    expect(entries.find((e) => e.id === "m")!.isAxisLatest).toBe(true);
    expect(tl.axesWithoutEvents).not.toContain("travel_advisory");
    expect(tl.axesWithoutEvents).not.toContain("market_fear");
    expect(tl.axesWithoutEvents).toContain("racetrack");
  });

  it("확인 상태는 명시 값 우선, 없으면 verified·sourceTier 1, 그래도 없으면 미확인이다", () => {
    expect(resolvePreEventConfirmation({})).toBe("unconfirmed");
    expect(resolvePreEventConfirmation({ confirmation: "confirmed" })).toBe("confirmed");
    expect(resolvePreEventConfirmation({ confirmation: "reported" })).toBe("reported");
    expect(resolvePreEventConfirmation({ verified: true })).toBe("confirmed");
    expect(resolvePreEventConfirmation({ sourceTier: 1 })).toBe("confirmed");
    expect(resolvePreEventConfirmation({ sourceTier: "tier1" })).toBe("confirmed");
    expect(resolvePreEventConfirmation({ sourceTier: 3, verified: false })).toBe("unconfirmed");
    expect(resolvePreEventConfirmation({ confirmation: "unconfirmed", verified: true })).toBe("unconfirmed");
    expect(preEventConfirmationLabel("confirmed", "ko")).toBe("확인");
    expect(preEventConfirmationLabel("unconfirmed", "en")).toBe("Unconfirmed");

    const tl = buildUnifiedPreEventTimeline(
      [
        event({ id: "a", confirmation: undefined, verified: undefined, sourceTier: undefined }),
        event({ id: "b", axis: "racetrack", confirmation: undefined, verified: true }),
        event({ id: "c", axis: "official_tone", confirmation: undefined, sourceTier: 1 }),
      ],
      ANCHOR,
    )!;
    expect(tl.entries.map((e) => e.confirmation)).toEqual(["unconfirmed", "confirmed", "confirmed"]);
    expect(tl.axes.find((a) => a.axis === "travel_advisory")!.representative.confirmation).toBe(
      "unconfirmed",
    );
  });

  it("정의 테이블에 없는 축 문자열도 버리지 않고 그대로 라벨로 쓴다", () => {
    const tl = buildUnifiedPreEventTimeline(
      [event({ axis: "custom_sensor", title: "새 감지 축 관측" })],
      ANCHOR,
    )!;
    expect(tl.entries[0]!.axisLabelKo).toBe("custom_sensor");
    expect(tl.entries[0]!.axisLabelEn).toBe("custom_sensor");
    expect(tl.distinctAxesCount).toBe(1);
    expect(tl.axesWithoutEvents).toHaveLength(PRE_EVENT_AXES.length);
    expect(preEventAxisLabel("travel_advisory")).toEqual({
      ko: "여행경보 급상향",
      en: "Travel advisory escalation",
    });
  });

  it("https 가 아닌 링크는 버리고 https 링크만 남긴다", () => {
    expect(normalizePreEventUrl("https://example.com/a")).toBe("https://example.com/a");
    expect(normalizePreEventUrl("http://example.com/a")).toBeNull();
    expect(normalizePreEventUrl("javascript:alert(1)")).toBeNull();
    expect(normalizePreEventUrl("  ")).toBeNull();
    expect(normalizePreEventUrl(null)).toBeNull();
    const tl = buildUnifiedPreEventTimeline(
      [event({ url: "javascript:alert(1)" }), event({ id: "e2", axis: "racetrack", url: "https://example.com/r" })],
      ANCHOR,
    )!;
    expect(tl.entries.find((e) => e.id === "e1")!.url).toBeNull();
    expect(tl.entries.find((e) => e.id === "e2")!.url).toBe("https://example.com/r");
  });

  it("요약은 실제 건수와 가장 이른/최근 라벨만 적는다", () => {
    const tl = buildUnifiedPreEventTimeline(
      [
        event({ id: "a", axis: "travel_advisory", at: ANCHOR - 52.4 * HOUR }),
        event({ id: "b", axis: "racetrack", at: ANCHOR - 14 * HOUR, title: "원형 체공" }),
        event({ id: "c", axis: "racetrack", at: ANCHOR - 2 * HOUR, title: "원형 체공 2차" }),
      ],
      ANCHOR,
    )!;
    expect(tl.summary.ko).toContain("독립 축 2개");
    expect(tl.summary.ko).toContain("관측 이벤트 3건");
    expect(tl.summary.ko).toContain("D-52h(여행경보 급상향)");
    expect(tl.summary.ko).toContain("D-2h(원형 체공)");
    expect(tl.summary.en).toContain("2 independent axes");
    expect(tl.summary.en).toContain("3 observed events");
    expect(tl.note.ko).toContain("인과나 예측을 뜻하지 않는다");
  });

  it("D-라벨 도우미는 내림과 0 하한을 지킨다", () => {
    expect(timelineBucketHoursBefore(52.4, 1)).toBe(52);
    expect(timelineBucketHoursBefore(52.4, 6)).toBe(48);
    expect(timelineBucketHoursBefore(0.4, 1)).toBe(0);
    expect(timelineBucketHoursBefore(72, 1)).toBe(72);
    expect(formatRelativeDLabel(52)).toBe("D-52h");
    expect(formatRelativeDLabel(0)).toBe("D-0h");
    expect(formatRelativeDLabel(-3)).toBe("D-0h");
  });
});
