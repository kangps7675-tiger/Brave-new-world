import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  shouldAutoExpandBroadcast,
  zonedWallTimeToUtcMs,
  type OfficialBroadcastEvent,
} from "@/lib/broadcastAutoExpand";
import { ANNOUNCEMENT_CALENDAR } from "@/lib/announcementCalendar";
import { OFFICIAL_LIVE_BRIEFINGS } from "@/lib/officialLiveBriefings";

const read = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");

function event(over: Partial<OfficialBroadcastEvent> = {}): OfficialBroadcastEvent {
  return {
    id: "ev-1",
    sourceType: "central_bank",
    category: "monetary_policy_briefing",
    importance: "tier1",
    titleKo: "공식 브리핑",
    titleEn: "Official briefing",
    windowStartMs: 1_000,
    windowEndMs: 5_000,
    sourceUrl: "https://example.government/schedule",
    ...over,
  };
}

describe("방송 자동 확대 — 공식 생중계 시간 창 규칙(shouldAutoExpandBroadcast)", () => {
  it("방송이 꺼져 있거나 모바일이면 절대 확대하지 않는다", () => {
    const ev = event();
    expect(shouldAutoExpandBroadcast({ nowMs: 2_000, broadcastOn: false, blocked: false, events: [ev] })).toBeNull();
    expect(shouldAutoExpandBroadcast({ nowMs: 2_000, broadcastOn: true, blocked: true, events: [ev] })).toBeNull();
    expect(
      shouldAutoExpandBroadcast({
        nowMs: 2_000,
        broadcastOn: true,
        blocked: false,
        events: [ev],
        liveBroadcasts: [{ id: "live-1", sourceType: "central_bank", category: "official_live_stream", importance: "tier1", titleKo: "공식 라이브", titleEn: "Official live" }],
      }),
    ).not.toBeNull();
  });

  it("일반 속보/FLASH는 이 규칙에 들어오지 않는다 — 이벤트·라이브가 없으면 절대 null이 아니다를 못 한다", () => {
    expect(shouldAutoExpandBroadcast({ nowMs: 2_000, broadcastOn: true, blocked: false })).toBeNull();
    expect(shouldAutoExpandBroadcast({ nowMs: 2_000, broadcastOn: true, blocked: false, events: [], liveBroadcasts: [] })).toBeNull();
  });

  it("공식 일정의 실제 시간 창 안에서만 확대한다 — 전·후는 null, 시작 포함·종료 미포함", () => {
    const ev = event();
    const base = { broadcastOn: true, blocked: false, events: [ev] };
    expect(shouldAutoExpandBroadcast({ ...base, nowMs: 999 })).toBeNull();
    expect(shouldAutoExpandBroadcast({ ...base, nowMs: 1_000 })?.id).toBe("ev-1");
    expect(shouldAutoExpandBroadcast({ ...base, nowMs: 4_999 })?.id).toBe("ev-1");
    expect(shouldAutoExpandBroadcast({ ...base, nowMs: 5_000 })).toBeNull();
  });

  it("중요도가 낮은(low) 일정은 확대하지 않는다 — Tier-1·high-impact만", () => {
    const low = event({ importance: "low" });
    const high = event({ id: "ev-high", importance: "high" });
    expect(shouldAutoExpandBroadcast({ nowMs: 2_000, broadcastOn: true, blocked: false, events: [low] })).toBeNull();
    expect(shouldAutoExpandBroadcast({ nowMs: 2_000, broadcastOn: true, blocked: false, events: [low, high] })?.id).toBe("ev-high");
  });

  it("공식 출처 분류(중앙은행·정부·외교·국방·국제기구) 전부를 같은 규칙으로 받는다 — 기관 이름 하드코딩 없음", () => {
    for (const sourceType of ["central_bank", "government", "diplomacy", "defense", "international_org"] as const) {
      const ev = event({ id: `ev-${sourceType}`, sourceType, category: "press_briefing" });
      expect(shouldAutoExpandBroadcast({ nowMs: 2_000, broadcastOn: true, blocked: false, events: [ev] })?.sourceType).toBe(sourceType);
    }
    const src = read("./broadcastAutoExpand.ts");
    const lower = src.toLowerCase();
    for (const forbidden of ["fomc", "국무부", "국방부", "state department", "pentagon", "white house", "백악관"]) {
      expect(lower, forbidden).not.toContain(forbidden.toLowerCase());
    }
  });

  it("지금 실제 LIVE로 확인된 공식 방송(liveBroadcasts)은 시간 창 없이도 확대 대상 — 일정보다 우선한다", () => {
    const timed = event();
    const live = {
      id: "official-live-stream:bok-live",
      sourceType: "central_bank" as const,
      category: "official_live_stream",
      importance: "tier1" as const,
      titleKo: "한국은행 공식 라이브",
      titleEn: "Bank of Korea official live",
    };
    expect(
      shouldAutoExpandBroadcast({ nowMs: 9_999, broadcastOn: true, blocked: false, liveBroadcasts: [live] })?.id,
    ).toBe("official-live-stream:bok-live");
    expect(
      shouldAutoExpandBroadcast({
        nowMs: 2_000,
        broadcastOn: true,
        blocked: false,
        events: [timed],
        liveBroadcasts: [live],
      })?.id,
    ).toBe("official-live-stream:bok-live");
  });

  it("사용자가 축소를 누른 같은 일정은 다시 확대하지 않는다 — 다른 일정은 그대로 확대", () => {
    const ev = event();
    expect(
      shouldAutoExpandBroadcast({
        nowMs: 2_000,
        broadcastOn: true,
        blocked: false,
        events: [ev],
        suppressedEventId: "ev-1",
      }),
    ).toBeNull();
    expect(
      shouldAutoExpandBroadcast({
        nowMs: 2_000,
        broadcastOn: true,
        blocked: false,
        events: [ev],
        suppressedEventId: "other-event",
      })?.id,
    ).toBe("ev-1");
  });

  it("같은 시각에 여러 일정이 겹치면 Tier-1 → 늦게 시작한 순으로 고른다", () => {
    const a = event({ id: "a", importance: "high", windowStartMs: 1_000, windowEndMs: 5_000 });
    const b = event({ id: "b", importance: "tier1", windowStartMs: 1_500, windowEndMs: 5_000 });
    const c = event({ id: "c", importance: "tier1", windowStartMs: 2_000, windowEndMs: 5_000 });
    expect(shouldAutoExpandBroadcast({ nowMs: 3_000, broadcastOn: true, blocked: false, events: [a, b, c] })?.id).toBe("c");
  });
});

describe("검증된 공식 생중계 시간 창 — officialLiveBriefings", () => {
  it("현지 벽시계 → UTC 변환은 서머타임을 반영한다 (뉴욕 1월 14:00=19:00Z, 7월 14:00=18:00Z)", () => {
    expect(new Date(zonedWallTimeToUtcMs("2027-01-27", 14, 0, "America/New_York")).toISOString()).toBe(
      "2027-01-27T19:00:00.000Z",
    );
    expect(new Date(zonedWallTimeToUtcMs("2027-07-28", 14, 0, "America/New_York")).toISOString()).toBe(
      "2027-07-28T18:00:00.000Z",
    );
    // 베를린 2월 14:15 CET = 13:15Z
    expect(new Date(zonedWallTimeToUtcMs("2027-02-04", 14, 15, "Europe/Berlin")).toISOString()).toBe(
      "2027-02-04T13:15:00.000Z",
    );
  });

  it("announcementCalendar의 공식 날짜 중 시각이 확인된 중앙은행 일정만 Tier-1 창으로 들어간다", () => {
    expect(OFFICIAL_LIVE_BRIEFINGS.length).toBeGreaterThan(10);
    expect(new Set(OFFICIAL_LIVE_BRIEFINGS.map((e) => e.id)).size).toBe(OFFICIAL_LIVE_BRIEFINGS.length);
    for (const e of OFFICIAL_LIVE_BRIEFINGS) {
      expect(e.sourceType).toBe("central_bank");
      expect(e.importance).toBe("tier1");
      expect(e.windowEndMs).toBeGreaterThan(e.windowStartMs);
      expect(e.sourceUrl).toMatch(/^https:\/\//);
    }
    // 시각·생중계 창이 확인되지 않은 종류(지표 발표 등)는 넣지 않는다
    const kindsWithWindows = new Set(["fomc", "ecb"]);
    const expectedCount = ANNOUNCEMENT_CALENDAR.filter((ev) => kindsWithWindows.has(ev.kind)).length;
    expect(OFFICIAL_LIVE_BRIEFINGS.length).toBe(expectedCount);
    // 예: 2027-01-27 FOMC — 14:00~16:00 ET = 19:00~21:00Z
    const fomc = OFFICIAL_LIVE_BRIEFINGS.find((e) => e.id === "official-live:fomc-2027-01")!;
    expect(fomc).toBeTruthy();
    expect(new Date(fomc.windowStartMs).toISOString()).toBe("2027-01-27T19:00:00.000Z");
    expect(new Date(fomc.windowEndMs).toISOString()).toBe("2027-01-27T21:00:00.000Z");
    expect(
      shouldAutoExpandBroadcast({
        nowMs: Date.parse("2027-01-27T19:30:00Z"),
        broadcastOn: true,
        blocked: false,
        events: OFFICIAL_LIVE_BRIEFINGS,
      })?.id,
    ).toBe("official-live:fomc-2027-01");
    expect(
      shouldAutoExpandBroadcast({
        nowMs: Date.parse("2027-01-27T18:30:00Z"),
        broadcastOn: true,
        blocked: false,
        events: OFFICIAL_LIVE_BRIEFINGS,
      }),
    ).toBeNull();
  });
});
