import { describe, expect, it } from "vitest";
import {
  REPLAY_MS_PER_SECOND_AT_1X,
  REPLAY_SPEEDS,
  TIMELINE_REPLAY_DENSITY_BUCKETS,
  TIMELINE_REPLAY_FRESH_MS,
  TIMELINE_REPLAY_WINDOW_MS,
  advanceReplayCursor,
  clampReplayCursor,
  eventsFromArrivals,
  eventsFromConvergenceAlerts,
  eventsFromTravelAdvisories,
  eventsFromUkmto,
  filterEventsAtReplayCursor,
  isReplayAtLive,
  mergeReplayEvents,
  replayBucketEndMs,
  type ReplayTimelineEvent,
} from "@/lib/timelineReplay";

const HOUR = 3_600_000;
const NOW = Date.UTC(2026, 11, 26, 12, 0, 0);

function ev(id: string, timestampMs: number, extra: Partial<ReplayTimelineEvent> = {}): ReplayTimelineEvent {
  return { id, kind: "breaking", timestampMs, title: `event ${id}`, ...extra };
}

describe("timelineReplay — 72시간 창과 커서", () => {
  it("커서 이하에서 관측된 사건만 active, 커서 뒤 사건은 all에만 남는다", () => {
    const events = [
      ev("old", NOW - 60 * HOUR),
      ev("mid", NOW - 10 * HOUR),
      ev("recent", NOW - 2 * HOUR),
      ev("future", NOW - 0.5 * HOUR),
    ];
    const cursor = NOW - 5 * HOUR;
    const result = filterEventsAtReplayCursor(events, cursor, { nowMs: NOW });

    expect(result.cursorMs).toBe(cursor);
    expect(result.active.map((r) => r.event.id)).toEqual(["old", "mid"]);
    expect(result.all.map((r) => r.event.id)).toEqual(["old", "mid", "recent", "future"]);
    expect(result.activeCount).toBe(2);
    expect(result.totalInWindow).toBe(4);
    // 커서 뒤 사건은 active=false, ageMs는 음수
    const recent = result.all.find((r) => r.event.id === "recent")!;
    expect(recent.active).toBe(false);
    expect(recent.ageMs).toBe(-3 * HOUR);
  });

  it("isFresh는 활성 사건 중 커서 기준 6시간 이내만 true", () => {
    const events = [
      ev("just", NOW - 1 * HOUR), // 커서(NOW) 기준 1시간 전
      ev("edge", NOW - 6 * HOUR), // 정확히 6시간
      ev("past", NOW - 6 * HOUR - 1), // 6시간 + 1ms
      ev("after", NOW + 1 * HOUR),
    ];
    const result = filterEventsAtReplayCursor(events, NOW, { nowMs: NOW });
    const byId = Object.fromEntries(result.all.map((r) => [r.event.id, r]));
    expect(byId.just.isFresh).toBe(true);
    expect(byId.edge.isFresh).toBe(true);
    expect(byId.past.isFresh).toBe(false);
    expect(result.freshCount).toBe(2);
    expect(TIMELINE_REPLAY_FRESH_MS).toBe(6 * HOUR);
  });

  it("창 밖(72시간보다 오래됐거나 미래) 사건은 버리고 droppedOutsideWindow에 센다", () => {
    const events = [
      ev("edge-in", NOW - TIMELINE_REPLAY_WINDOW_MS),
      ev("edge-out", NOW - TIMELINE_REPLAY_WINDOW_MS - 1),
      ev("now", NOW),
      ev("future", NOW + 1),
    ];
    const result = filterEventsAtReplayCursor(events, NOW, { nowMs: NOW });
    expect(result.all.map((r) => r.event.id)).toEqual(["edge-in", "now"]);
    expect(result.droppedOutsideWindow).toBe(2);
    expect(result.totalInWindow).toBe(2);
  });

  it("타임스탬프가 없거나 깨진 입력은 채우지 않고 버린 수만 센다", () => {
    const events = [
      ev("ok", NOW - HOUR),
      ev("nan", Number.NaN),
      ev("inf", Number.POSITIVE_INFINITY),
      { id: "missing", kind: "breaking", title: "no ts" } as unknown as ReplayTimelineEvent,
      null as unknown as ReplayTimelineEvent,
    ];
    const result = filterEventsAtReplayCursor(events, NOW, { nowMs: NOW });
    expect(result.totalInWindow).toBe(1);
    expect(result.droppedNoTimestamp).toBe(3);
    expect(result.active.map((r) => r.event.id)).toEqual(["ok"]);
  });

  it("비어 있는 입력은 0건이다 — 가짜 사건을 만들지 않는다", () => {
    const result = filterEventsAtReplayCursor([], NOW, { nowMs: NOW });
    expect(result.all).toEqual([]);
    expect(result.activeCount).toBe(0);
    expect(result.totalInWindow).toBe(0);
    expect(result.freshCount).toBe(0);
    expect(result.maxDensity).toBe(0);
    expect(result.density).toHaveLength(TIMELINE_REPLAY_DENSITY_BUCKETS);
    expect(result.emptyBuckets).toBe(TIMELINE_REPLAY_DENSITY_BUCKETS);
    expect(result.density.every((n) => n === 0)).toBe(true);
  });

  it("커서는 창 안으로 가둔다 — 이전·이후 모두", () => {
    expect(clampReplayCursor(NOW - 100 * HOUR, NOW - 72 * HOUR, NOW)).toBe(NOW - 72 * HOUR);
    expect(clampReplayCursor(NOW + 5 * HOUR, NOW - 72 * HOUR, NOW)).toBe(NOW);
    const late = filterEventsAtReplayCursor([ev("a", NOW - HOUR)], NOW + 99 * HOUR, { nowMs: NOW });
    expect(late.cursorMs).toBe(NOW);
    expect(late.activeCount).toBe(1);
    const early = filterEventsAtReplayCursor([ev("a", NOW - HOUR)], 0, { nowMs: NOW });
    expect(early.cursorMs).toBe(NOW - 72 * HOUR);
    expect(early.activeCount).toBe(0);
  });

  it("kinds를 주면 그 종류만 남긴다", () => {
    const events = [
      ev("b", NOW - 2 * HOUR, { kind: "breaking" }),
      ev("c", NOW - 2 * HOUR, { kind: "convergence" }),
      ev("t", NOW - 2 * HOUR, { kind: "travel" }),
    ];
    const result = filterEventsAtReplayCursor(events, NOW, { nowMs: NOW, kinds: ["convergence", "ukmto"] });
    expect(result.all.map((r) => r.event.id)).toEqual(["c"]);
    expect(result.droppedNoTimestamp).toBe(0);
  });

  it("구간별 밀도는 관측된 것만 센다 — 합계가 창 안 사건 수와 같고 빈 구간은 0", () => {
    const events = [
      ev("a", NOW - 60 * HOUR), // 창 시작(72h 전)에서 12시간 → 구간 4
      ev("b", NOW - 59 * HOUR), // 13시간 → 구간 4
      ev("c", NOW - 1 * HOUR), // 마지막 구간(23)
    ];
    const result = filterEventsAtReplayCursor(events, NOW, { nowMs: NOW });
    expect(result.density).toHaveLength(24);
    expect(result.density[4]).toBe(2);
    expect(result.density[23]).toBe(1);
    expect(result.density.reduce((s, n) => s + n, 0)).toBe(3);
    expect(result.emptyBuckets).toBe(22);
    expect(result.maxDensity).toBe(2);
    // 각 상태의 bucket은 0..23 (NOW-60h → 창 시작에서 12시간 → 구간 4)
    expect(result.all.map((r) => r.bucket)).toEqual([4, 4, 23]);
  });

  it("정렬은 시간 오름차순 — 같은 시각은 id 순", () => {
    const events = [ev("z", NOW - HOUR), ev("b", NOW - HOUR), ev("a", NOW - 2 * HOUR)];
    const result = filterEventsAtReplayCursor(events, NOW, { nowMs: NOW });
    expect(result.all.map((r) => r.event.id)).toEqual(["a", "b", "z"]);
  });
});

describe("timelineReplay — 재생 속도", () => {
  it("속도는 1x·4x·12x 세 가지다", () => {
    expect([...REPLAY_SPEEDS]).toEqual([1, 4, 12]);
  });

  it("1x에서 실제 1초는 타임라인 1시간(72시간 창을 72초에)", () => {
    const from = NOW - TIMELINE_REPLAY_WINDOW_MS;
    expect(advanceReplayCursor(from, 1000, 1, NOW)).toBe(from + REPLAY_MS_PER_SECOND_AT_1X);
    expect(advanceReplayCursor(from, 1000, 4, NOW)).toBe(from + 4 * REPLAY_MS_PER_SECOND_AT_1X);
    expect(advanceReplayCursor(from, 1000, 12, NOW)).toBe(from + 12 * REPLAY_MS_PER_SECOND_AT_1X);
    // 72초 뒤 1x는 창 끝에 닿는다
    expect(advanceReplayCursor(from, 72_000, 1, NOW)).toBe(NOW);
  });

  it("창 끝을 넘기지 않고, 경과가 0 이하면 그대로 둔다", () => {
    expect(advanceReplayCursor(NOW - 1000, 10_000, 12, NOW)).toBe(NOW);
    expect(advanceReplayCursor(NOW - HOUR, 0, 4, NOW)).toBe(NOW - HOUR);
    expect(advanceReplayCursor(NOW - HOUR, -50, 4, NOW)).toBe(NOW - HOUR);
    expect(advanceReplayCursor(Number.NaN, 1000, 1, NOW)).toBe(NOW - TIMELINE_REPLAY_WINDOW_MS);
  });

  it("isReplayAtLive는 커서가 창 끝에 닿았을 때만 true", () => {
    expect(isReplayAtLive(NOW, NOW)).toBe(true);
    expect(isReplayAtLive(NOW - 1, NOW)).toBe(true);
    expect(isReplayAtLive(NOW - 60_000, NOW)).toBe(false);
    expect(isReplayAtLive(Number.NaN, NOW)).toBe(false);
  });

  it("구간 끝 시각 — 스파크바를 누르면 그 구간 끝으로 커서가 간다", () => {
    const start = NOW - TIMELINE_REPLAY_WINDOW_MS;
    expect(replayBucketEndMs(0, start, NOW, 24)).toBe(start + 3 * HOUR);
    expect(replayBucketEndMs(23, start, NOW, 24)).toBe(NOW);
    expect(replayBucketEndMs(99, start, NOW, 24)).toBe(NOW);
    expect(replayBucketEndMs(-5, start, NOW, 24)).toBe(start + 3 * HOUR);
  });
});

describe("timelineReplay — 실제 데이터 배열을 사건으로 옮긴다", () => {
  it("속보: 발행 시각(publishedAt)을 쓰고, 없으면 수신 시각(at)으로 떨어진다", () => {
    const out = eventsFromArrivals(
      [
        {
          id: "n1",
          title: "  Tanker   struck  ",
          publishedAt: new Date(NOW - 2 * HOUR).toISOString(),
          at: NOW - HOUR,
          lat: 24.5,
          lng: 119.5,
          source: "UKMTO",
        },
        { id: "n2", title: "desk only", publishedAt: null, at: NOW - 3 * HOUR, lat: null, lng: null },
        { id: "n3", title: "broken", publishedAt: "not-a-date", at: nowMinus(4) },
        { id: "n4", title: "no time at all", publishedAt: null, at: null },
        { id: "n5", title: "   " },
        { id: "n6", title: "future stamp", publishedAt: new Date(NOW + 2 * HOUR).toISOString() },
      ],
      NOW,
    );
    const byId = Object.fromEntries(out.map((e) => [e.id, e]));
    expect(byId["breaking:n1"].timestampMs).toBe(NOW - 2 * HOUR);
    expect(byId["breaking:n1"].title).toBe("Tanker struck");
    expect(byId["breaking:n1"].lat).toBe(24.5);
    expect(byId["breaking:n1"].lng).toBe(119.5);
    expect(byId["breaking:n1"].source).toBe("UKMTO");
    expect(byId["breaking:n1"].kind).toBe("breaking");
    expect(byId["breaking:n2"].timestampMs).toBe(NOW - 3 * HOUR);
    expect(byId["breaking:n3"].timestampMs).toBe(nowMinus(4));
    expect(byId["breaking:n4"]).toBeUndefined(); // 시각이 없으면 버린다
    expect(byId["breaking:n5"]).toBeUndefined(); // 제목이 비면 버린다
    expect(byId["breaking:n6"]).toBeUndefined(); // 먼 미래 시각은 깨진 값으로 본다
    expect(out).toHaveLength(3);
  });

  it("여행경보: publishedAtMs가 있는 항목만, 날짜만 확인되면 precision=day", () => {
    const out = eventsFromTravelAdvisories(
      [
        {
          id: "t1",
          agencyKo: "외교부",
          agencyEn: "MOFA",
          country: "이란",
          title: "여행경보 상향",
          publishedAtMs: NOW - 5 * HOUR,
          publishedPrecision: "datetime",
        },
        {
          id: "t2",
          agencyKo: "영국 FCDO",
          agencyEn: "UK FCDO",
          country: "레바논",
          title: "Advisory update",
          publishedAtMs: NOW - 30 * HOUR,
          publishedPrecision: "date",
        },
        {
          id: "t3",
          agencyKo: "미 국무부",
          agencyEn: "US State",
          country: "어딘가",
          title: "no time",
          publishedAtMs: null,
        },
      ],
      false,
    );
    expect(out).toHaveLength(2);
    expect(out[0].id).toBe("travel:t1");
    expect(out[0].kind).toBe("travel");
    expect(out[0].title).toBe("이란 · 여행경보 상향");
    expect(out[0].source).toBe("외교부");
    expect(out[0].precision).toBe("exact");
    expect(out[1].precision).toBe("day");

    const en = eventsFromTravelAdvisories(
      [
        {
          id: "t1",
          agencyKo: "외교부",
          agencyEn: "MOFA",
          country: "Iran",
          title: "Alert raised",
          publishedAtMs: NOW - 5 * HOUR,
        },
      ],
      true,
    );
    expect(en).toHaveLength(1);
    expect(en[0].source).toBe("MOFA");
    expect(en[0].title).toBe("Iran · Alert raised");
  });

  it("UKMTO: 사건 시각 우선, 없으면 게시 시각, 날짜만이면 precision=day", () => {
    const out = eventsFromUkmto(
      [
        {
          id: "u1",
          incidentTypeName: "Attack",
          lat: 26.44,
          lng: 56.63,
          place: "Hormuz",
          utcDateOfIncident: new Date(NOW - 4 * HOUR).toISOString(),
          utcDateCreated: new Date(NOW - 3 * HOUR).toISOString(),
        },
        {
          id: "u2",
          incidentTypeName: "Suspicious activity",
          lat: 12.1,
          lng: 45.2,
          region: "Gulf of Aden",
          utcDateOfIncident: null,
          utcDateCreated: new Date(NOW - 6 * HOUR).toISOString(),
        },
        {
          id: "u3",
          incidentTypeName: "Attack",
          lat: 1,
          lng: 2,
          utcDateOfIncident: "2026-12-25",
          utcDateCreated: null,
        },
        {
          id: "u4",
          incidentTypeName: "Attack",
          lat: 1,
          lng: 2,
          utcDateOfIncident: null,
          utcDateCreated: null,
        },
      ],
      NOW,
    );
    const byId = Object.fromEntries(out.map((e) => [e.id, e]));
    expect(byId["ukmto:u1"].timestampMs).toBe(NOW - 4 * HOUR);
    expect(byId["ukmto:u1"].title).toBe("Attack · Hormuz");
    expect(byId["ukmto:u1"].source).toBe("UKMTO");
    expect(byId["ukmto:u1"].precision).toBe("exact");
    expect(byId["ukmto:u2"].timestampMs).toBe(NOW - 6 * HOUR);
    expect(byId["ukmto:u2"].title).toBe("Suspicious activity · Gulf of Aden");
    expect(byId["ukmto:u3"].precision).toBe("day");
    expect(byId["ukmto:u3"].timestampMs).toBe(Date.UTC(2026, 11, 25));
    expect(byId["ukmto:u4"]).toBeUndefined();
  });

  it("수렴 경보: 독립 축 3개 이상만, 없는 경보는 넣지 않는다", () => {
    const tc = (axisCount: number) => ({
      flashpointNameKo: "대만해협",
      flashpointNameEn: "Taiwan Strait",
      axisCount,
      titleKo: "[대만해협 · 수렴 경보] 3개 독립 축 동시 이상",
      titleEn: "[Taiwan Strait · Convergence alert] 3 independent axes active",
    });
    const out = eventsFromConvergenceAlerts(
      [
        { id: "a1", at: NOW - 2 * HOUR, lat: 24.5, lng: 119.5, theaterConvergence: tc(3) },
        { id: "a2", at: NOW - 2 * HOUR, lat: 24.5, lng: 119.5, theaterConvergence: tc(2) },
        { id: "a3", at: NOW - 2 * HOUR, lat: 24.5, lng: 119.5, theaterConvergence: null },
        { id: "a4", at: Number.NaN, lat: 24.5, lng: 119.5, theaterConvergence: tc(4) },
      ],
      false,
    );
    expect(out).toHaveLength(1);
    expect(out[0].id).toBe("convergence:a1");
    expect(out[0].kind).toBe("convergence");
    expect(out[0].title).toContain("대만해협");
    expect(out[0].lat).toBe(24.5);
    expect(out[0].source).toBe("수렴 레이더");

    const en = eventsFromConvergenceAlerts(
      [{ id: "a1", at: NOW - 2 * HOUR, lat: 24.5, lng: 119.5, theaterConvergence: tc(4) }],
      true,
    );
    expect(en[0].title).toContain("Taiwan Strait");
    expect(en[0].source).toBe("Convergence radar");
  });

  it("mergeReplayEvents — id 중복은 하나만, 시간 오름차순", () => {
    const merged = mergeReplayEvents(
      [ev("b", NOW - HOUR), ev("a", NOW - 5 * HOUR)],
      [ev("b", NOW), ev("c", NOW - 2 * HOUR), { ...ev("x", Number.NaN) }],
    );
    expect(merged.map((e) => e.id)).toEqual(["a", "c", "b"]);
    // 먼저 들어온 항목이 이긴다
    expect(merged.find((e) => e.id === "b")!.timestampMs).toBe(NOW - HOUR);
  });
});

function nowMinus(hours: number): number {
  return NOW - hours * HOUR;
}
