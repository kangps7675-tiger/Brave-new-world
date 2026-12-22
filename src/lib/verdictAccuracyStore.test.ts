import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { NewsStreamPayload } from "@/lib/news/types";
import { newsClusterKey } from "@/lib/news/clusterKey";
import { VERDICT_ACCURACY_ALGO_VERSION } from "@/lib/verdictAccuracy";
import {
  __resetVerdictAccuracyCacheForTests,
  __resetVerdictAccuracyTableReadyForTests,
  loadVerdictAccuracy,
  recordNewsVerdicts,
} from "./verdictAccuracyStore";

/**
 * 사건 배지 판정 적중률 저장소 — 가짜 D1로 «무엇을 쓰고, 실패에 어떻게 돌아가는가»만 본다.
 *
 * 핵심 계약
 *  - 처음 보는 사건은 한 번만 저장하고, 이미 있는 사건은 다시 저장하지 않는다.
 *  - 창이 지난 뒤 같은 배지·다른 배지·철회 문구가 오면 그 대기 기록을 채점한다.
 *  - D1이 없거나 죽어도 예외를 던지지 않고 ok:false로 돌아간다(best-effort).
 *  - 읽기는 60초 기억하고, 못 읽으면 unavailable(ok:false)로 답한다(0건과 구분).
 */

type DbRow = {
  id: string;
  clusterId: string;
  algoVersion: string;
  verdict: string;
  independentCount: number;
  sourcesJson: string;
  title: string;
  link: string | null;
  theater: string | null;
  firstSeenAt: number;
  recordedAt: string;
  outcome: string | null;
  outcomeReason: string | null;
  observedVerdict: string | null;
  observedAt: number | null;
  evaluatedAt: string | null;
};

const NOW = Date.parse("2026-12-21T00:00:00Z");
const NOW_SEC = Math.floor(NOW / 1000);
const TITLE = "Iran seizes tanker near Strait of Hormuz";
const CLUSTER = newsClusterKey(TITLE);
const AGO_8H = NOW_SEC - 8 * 3600;

const state = vi.hoisted(() => ({
  selectRows: [] as DbRow[],
  inserted: [] as Array<Record<string, unknown>>,
  updates: [] as Array<Record<string, unknown>>,
  fail: false,
  selectCalls: 0,
}));

vi.mock("@/db", () => ({
  getDb: async () => {
    if (state.fail) {
      throw Object.assign(new Error("D1 unavailable"), { code: "D1_UNAVAILABLE" });
    }
    return {
      run: async () => ({}),
      select: () => {
        state.selectCalls += 1;
        return {
          from: () => ({
            where: () => ({
              orderBy: () => ({
                limit: async () => state.selectRows,
              }),
            }),
          }),
        };
      },
      insert: () => ({
        values: (vals: unknown) => {
          const rows = Array.isArray(vals) ? vals : [vals];
          state.inserted.push(...(rows as Array<Record<string, unknown>>));
          return { onConflictDoNothing: async () => ({}) };
        },
      }),
      update: () => ({
        set: (vals: Record<string, unknown>) => ({
          where: async () => {
            state.updates.push(vals);
            return { rowsAffected: 1 };
          },
        }),
      }),
    };
  },
  isD1Unavailable: (error: unknown) =>
    (error as { code?: string } | null | undefined)?.code === "D1_UNAVAILABLE",
}));

function dbRow(over: Partial<DbRow> = {}): DbRow {
  return {
    id: `${VERDICT_ACCURACY_ALGO_VERSION}:${CLUSTER}`,
    clusterId: CLUSTER,
    algoVersion: VERDICT_ACCURACY_ALGO_VERSION,
    verdict: "likely",
    independentCount: 1,
    sourcesJson: JSON.stringify(["Reuters"]),
    title: TITLE,
    link: "https://example.com/news/1",
    theater: "middle-east",
    firstSeenAt: AGO_8H,
    recordedAt: new Date(AGO_8H * 1000).toISOString(),
    outcome: null,
    outcomeReason: null,
    observedVerdict: null,
    observedAt: null,
    evaluatedAt: null,
    ...over,
  };
}

function payload(over: Partial<NewsStreamPayload> = {}): NewsStreamPayload {
  return {
    fetchedAt: new Date(NOW).toISOString(),
    hero: {
      id: "news-1",
      title: TITLE,
      link: "https://example.com/news/1",
      source: "Reuters",
      publisher: "Reuters",
      pubDate: new Date(NOW).toISOString(),
      theater: "middle-east",
      trustTier: 1,
      heroStatus: "confirmed",
      urgencyScore: 80,
      breakingGrade: 8,
      breakingRank: "A",
      ageMinutes: 5,
      clusterId: CLUSTER,
      verdict: {
        verdict: "likely",
        independentCount: 1,
        sources: ["Reuters"],
        partyOnly: false,
        tier1Confirmed: true,
      },
    },
    flashHeroes: [],
    verified: [],
    stateMedia: [],
    stats: { total: 1, tier1: 1, tier2: 0, tier3: 0, theaters: {} as never },
    ...over,
  };
}

beforeEach(() => {
  state.selectRows = [];
  state.inserted = [];
  state.updates = [];
  state.fail = false;
  state.selectCalls = 0;
  __resetVerdictAccuracyCacheForTests();
  __resetVerdictAccuracyTableReadyForTests();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("recordNewsVerdicts — 기록과 사후 채점", () => {
  it("처음 보는 사건은 초기 판정·시각·규칙 판·출처·제목을 저장한다", async () => {
    const result = await recordNewsVerdicts(payload(), NOW);
    expect(result).toEqual({ ok: true, inserted: 1, updated: 0 });
    expect(state.inserted).toHaveLength(1);
    expect(state.inserted[0]).toMatchObject({
      id: `${VERDICT_ACCURACY_ALGO_VERSION}:${CLUSTER}`,
      clusterId: CLUSTER,
      algoVersion: VERDICT_ACCURACY_ALGO_VERSION,
      verdict: "likely",
      independentCount: 1,
      sourcesJson: JSON.stringify(["Reuters"]),
      title: TITLE,
      firstSeenAt: NOW_SEC,
      outcome: null,
      outcomeReason: null,
    });
    expect(state.updates).toEqual([]);
  });

  it("이미 저장된 사건은 다시 저장하지 않는다 — 창 전에는 채점도 하지 않는다", async () => {
    state.selectRows = [dbRow({ firstSeenAt: NOW_SEC - 3600 })];
    const result = await recordNewsVerdicts(payload(), NOW);
    expect(result).toEqual({ ok: true, inserted: 0, updated: 0 });
    expect(state.inserted).toEqual([]);
    expect(state.updates).toEqual([]);
  });

  it("창(6시간)이 지나 같은 배지가 다시 보이면 유지 적중으로 채점한다", async () => {
    state.selectRows = [dbRow()];
    const result = await recordNewsVerdicts(payload(), NOW);
    expect(result).toEqual({ ok: true, inserted: 0, updated: 1 });
    expect(state.updates).toEqual([
      expect.objectContaining({
        outcome: "held",
        outcomeReason: "same_verdict",
        observedVerdict: "likely",
        observedAt: NOW_SEC,
      }),
    ]);
  });

  it("배지가 상향되면 상향 확정으로 채점한다", async () => {
    state.selectRows = [dbRow({ verdict: "solo" })];
    const confirmed = payload();
    confirmed.hero!.verdict = {
      verdict: "confirmed",
      independentCount: 2,
      sources: ["Reuters", "AP"],
      partyOnly: false,
      tier1Confirmed: true,
    };
    await recordNewsVerdicts(confirmed, NOW);
    expect(state.updates[0]).toMatchObject({
      outcome: "upgraded",
      outcomeReason: "verdict_upgraded",
      observedVerdict: "confirmed",
    });
  });

  it("철회·반박 기사가 들어오면 배지 없이도 대기 기록을 오보·철회로 채점한다", async () => {
    state.selectRows = [dbRow({ verdict: "confirmed" })];
    const retracted = payload({
      hero: null,
      verified: [
        {
          id: "news-9",
          title: "Iran denies report it seized tanker near Strait of Hormuz",
          link: "https://example.com/news/9",
          source: "AP",
          publisher: "AP",
          pubDate: new Date(NOW).toISOString(),
          theater: "middle-east",
          trustTier: 1,
        },
      ],
    });
    const result = await recordNewsVerdicts(retracted, NOW);
    expect(result).toEqual({ ok: true, inserted: 0, updated: 1 });
    expect(state.updates[0]).toMatchObject({
      outcome: "retracted",
      outcomeReason: "retraction_text",
    });
  });

  it("D1이 없으면 던지지 않고 ok:false · db_unavailable로 돌아간다", async () => {
    state.fail = true;
    const result = await recordNewsVerdicts(payload(), NOW);
    expect(result).toEqual({ ok: false, inserted: 0, updated: 0, reason: "db_unavailable" });
  });

  it("빈 페이로드는 아무것도 쓰지 않는다", async () => {
    const result = await recordNewsVerdicts(payload({ hero: null }), NOW);
    expect(result).toEqual({ ok: true, inserted: 0, updated: 0 });
    expect(state.selectCalls).toBe(0);
  });
});

describe("loadVerdictAccuracy — 공개 읽기", () => {
  it("기록이 0건이면 collecting · hitRate null 로 답한다", async () => {
    state.selectRows = [];
    const result = await loadVerdictAccuracy({ now: NOW, limit: 5 });
    expect(result.ok).toBe(true);
    expect(result.status).toBe("collecting");
    expect(result.summary.totalRecords).toBe(0);
    expect(result.summary.hitRate).toBeNull();
  });

  it("채점이 끝난 기록을 판정별로 세고 60초 기억한다", async () => {
    state.selectRows = [
      dbRow({
        outcome: "held",
        outcomeReason: "same_verdict",
        observedVerdict: "likely",
        observedAt: AGO_8H + 8 * 3600,
        evaluatedAt: new Date(AGO_8H * 1000 + 8 * 3600 * 1000).toISOString(),
      }),
    ];
    const first = await loadVerdictAccuracy({ now: NOW, limit: 5 });
    expect(first.ok).toBe(true);
    expect(first.status).toBe("live");
    expect(first.summary.totalRecords).toBe(1);
    expect(first.summary.scoredRecords).toBe(1);
    expect(first.summary.hitRate).toBeNull(); // 표본 5건 미만 — 비율을 말하지 않는다
    expect(first.recent).toHaveLength(1);
    expect(first.recent[0]).toMatchObject({ verdict: "likely", outcome: "held" });

    const second = await loadVerdictAccuracy({ now: NOW + 1000, limit: 5 });
    expect(second).toEqual(first);
    expect(state.selectCalls).toBe(1);
  });

  it("D1을 못 읽으면 ok:false · unavailable로 답한다 — 0건과 섞지 않는다", async () => {
    state.fail = true;
    const result = await loadVerdictAccuracy({ now: NOW, limit: 5 });
    expect(result.ok).toBe(false);
    expect(result.status).toBe("unavailable");
    expect(result.summary.hitRate).toBeNull();
  });
});
