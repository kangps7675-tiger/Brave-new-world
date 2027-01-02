import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  CAPTURE_RUN_RETENTION_MS,
  EVENT_LOG_MAX_PER_RUN,
  EVENT_LOG_RETENTION_MS,
  __resetEventLogTablesReadyForTests,
  loadCaptureRuns,
  loadCaptureSince,
  loadLoggedEvents,
  recordCaptureRun,
  recordFollowupEvents,
} from "./convergenceEventLog";
import type { FollowupEventInput } from "./convergenceScoring";

/**
 * 후속 사건 기록장 — 가짜 D1로 «무엇을 쌓고 무엇을 읽는가»만 본다.
 *  - 표는 첫 쓰기에서 한 번만 만든다.
 *  - 같은 id 는 건너뛰고, 한 건이 깨져도 나머지는 쌓는다.
 *  - 오래된 사건(60일)·수집 기록(120일)은 쌓을 때 같이 지운다.
 *  - 읽기는 표를 못 읽으면 던지고(호출부가 정한다), 수집 시작 시각만 null 로 돌려준다.
 */

const NOW = Date.parse("2027-01-02T00:00:00Z");

const state = vi.hoisted(() => ({
  statements: [] as string[],
  seen: new Set<string>(),
  failOn: null as string | null,
  fail: false,
  eventRows: [] as Array<Record<string, unknown>>,
  runRows: [] as Array<Record<string, unknown>>,
  minAt: null as number | null,
}));

vi.mock("@/db", () => ({
  getDb: async () => {
    if (state.fail) throw new Error("D1 unavailable");
    return {
      run: async (query: unknown) => {
        const text = JSON.stringify(query);
        state.statements.push(text);
        if (state.failOn && text.includes(state.failOn)) throw new Error("boom");
        if (text.includes("INSERT OR IGNORE INTO convergence_followup_events")) {
          const id = (query as { queryChunks?: unknown[] }).queryChunks?.find(
            (chunk) => typeof chunk === "string" && chunk.startsWith("news:"),
          ) as string | undefined;
          const key = id ?? text;
          if (state.seen.has(key)) return { meta: { changes: 0 } };
          state.seen.add(key);
          return { meta: { changes: 1 } };
        }
        return { meta: { changes: 1 } };
      },
      all: async (query: unknown) => {
        const text = JSON.stringify(query);
        if (text.includes("MIN(at)")) return [{ at: state.minAt }];
        if (text.includes("FROM convergence_capture_runs")) return state.runRows;
        if (text.includes("FROM convergence_followup_events")) return state.eventRows;
        return [];
      },
    };
  },
}));

function event(id: string, over: Partial<FollowupEventInput> = {}): FollowupEventInput {
  return {
    id,
    timestamp: NOW - 3_600_000,
    lat: 24.6,
    lng: 119.4,
    title: "PLA conducts drills near Taiwan Strait",
    sourceTier: 1,
    verified: true,
    confirmed: false,
    source: "Wire",
    url: "https://example.com/a",
    kind: "show-of-force",
    topicText: "PLA conducts drills near Taiwan Strait",
    ...over,
  };
}

beforeEach(() => {
  __resetEventLogTablesReadyForTests();
  state.statements = [];
  state.seen = new Set();
  state.failOn = null;
  state.fail = false;
  state.eventRows = [];
  state.runRows = [];
  state.minAt = null;
});

describe("recordFollowupEvents", () => {
  it("표를 한 번만 만들고 사건을 쌓는다", async () => {
    const first = await recordFollowupEvents([event("news:a"), event("news:b")], NOW);
    const second = await recordFollowupEvents([event("news:c")], NOW);
    expect(first).toEqual({ inserted: 2, skipped: 0, failed: 0 });
    expect(second.inserted).toBe(1);
    const ddl = state.statements.filter((s) => s.includes("CREATE TABLE IF NOT EXISTS convergence_followup_events"));
    expect(ddl).toHaveLength(1);
    expect(state.statements.some((s) => s.includes("CREATE TABLE IF NOT EXISTS convergence_capture_runs"))).toBe(true);
  });

  it("같은 id 는 건너뛴다", async () => {
    await recordFollowupEvents([event("news:a")], NOW);
    const again = await recordFollowupEvents([event("news:a")], NOW);
    expect(again).toEqual({ inserted: 0, skipped: 1, failed: 0 });
  });

  it("id·시각·좌표가 빠진 건은 쌓지 않고 센다", async () => {
    const res = await recordFollowupEvents(
      [event(""), event("news:nan", { timestamp: Number.NaN }), event("news:ok")],
      NOW,
    );
    expect(res).toEqual({ inserted: 1, skipped: 2, failed: 0 });
  });

  it("한 건이 깨져도 나머지는 쌓고 실패 수를 돌려준다", async () => {
    state.failOn = "news:bad";
    const res = await recordFollowupEvents([event("news:bad"), event("news:good")], NOW);
    expect(res.failed).toBe(1);
    expect(res.inserted).toBe(1);
  });

  it("한 번에 200건까지만 쌓는다", async () => {
    const many = Array.from({ length: EVENT_LOG_MAX_PER_RUN + 25 }, (_, i) => event(`news:${i}`));
    const res = await recordFollowupEvents(many, NOW);
    expect(res.inserted + res.skipped + res.failed).toBe(EVENT_LOG_MAX_PER_RUN);
  });

  it("사건 60일·수집 기록 120일보다 오래된 줄은 같이 지운다", async () => {
    await recordFollowupEvents([event("news:a")], NOW);
    const deletes = state.statements.filter((s) => s.includes("DELETE FROM"));
    expect(deletes).toHaveLength(2);
    expect(deletes.some((s) => s.includes(String(NOW - EVENT_LOG_RETENTION_MS)))).toBe(true);
    expect(deletes.some((s) => s.includes(String(NOW - CAPTURE_RUN_RETENTION_MS)))).toBe(true);
  });

  it("D1 을 못 쓰면 예외 없이 전부 실패로 센다", async () => {
    state.fail = true;
    const res = await recordFollowupEvents([event("news:a"), event("news:b")], NOW);
    expect(res).toMatchObject({ inserted: 0, failed: 2 });
  });
});

describe("recordCaptureRun", () => {
  it("수집 시각을 쌓고 true", async () => {
    expect(await recordCaptureRun(NOW)).toBe(true);
    expect(state.statements.some((s) => s.includes("INSERT OR IGNORE INTO convergence_capture_runs"))).toBe(true);
  });

  it("D1 을 못 쓰면 false", async () => {
    state.fail = true;
    expect(await recordCaptureRun(NOW)).toBe(false);
  });
});

describe("읽기", () => {
  it("기록장 사건을 경보 입력 모양으로 바꾼다", async () => {
    state.eventRows = [
      {
        id: "news:a",
        at: NOW - 1000,
        lat: 24.6,
        lng: 119.4,
        title: "PLA drills",
        topic_text: "PLA drills 중국군 훈련",
        source_tier: 1,
        verified: 1,
        confirmed: 0,
        kind: "show-of-force",
        source_label: "Wire",
        url: "https://example.com/a",
      },
      { id: "news:broken", at: "x", lat: 1, lng: 1, title: "t", kind: "kinetic", verified: 0, confirmed: 0 },
    ];
    const events = await loadLoggedEvents(NOW - 86_400_000, NOW);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      id: "news:a",
      timestamp: NOW - 1000,
      kind: "show-of-force",
      verified: true,
      confirmed: false,
      sourceTier: 1,
      topicText: "PLA drills 중국군 훈련",
    });
  });

  it("알 수 없는 종류는 kinetic, 알 수 없는 등급은 null", async () => {
    state.eventRows = [
      {
        id: "news:k",
        at: NOW,
        lat: 1,
        lng: 2,
        title: "t",
        topic_text: null,
        source_tier: 9,
        verified: 1,
        confirmed: 1,
        kind: "weird",
        source_label: null,
        url: null,
      },
    ];
    const [e] = await loadLoggedEvents(0, NOW);
    expect(e).toMatchObject({ kind: "kinetic", sourceTier: null, confirmed: true });
  });

  it("수집 시각을 숫자 배열로 읽는다", async () => {
    state.runRows = [{ at: 1 }, { at: 2 }, { at: "bad" }];
    expect(await loadCaptureRuns(0)).toEqual([1, 2]);
  });

  it("표를 못 읽으면 읽기는 던지고, 수집 시작 시각은 null", async () => {
    state.fail = true;
    await expect(loadLoggedEvents(0, NOW)).rejects.toThrow();
    __resetEventLogTablesReadyForTests();
    await expect(loadCaptureRuns(0)).rejects.toThrow();
    __resetEventLogTablesReadyForTests();
    expect(await loadCaptureSince()).toBeNull();
  });

  it("수집 시작 시각은 가장 이른 기록, 없으면 null", async () => {
    state.minAt = NOW - 5 * 86_400_000;
    expect(await loadCaptureSince()).toBe(NOW - 5 * 86_400_000);
    state.minAt = null;
    expect(await loadCaptureSince()).toBeNull();
  });
});
