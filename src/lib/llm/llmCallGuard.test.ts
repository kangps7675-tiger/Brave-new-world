import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDb } from "@/db/client";
import {
  LLM_DEFAULT_DAILY_CALLS,
  __setLlmDailyStoreForTests,
  createLlmDailyStore,
  isLlmDailyGuardD1Enabled,
  llmDailyCallCap,
  reserveLlmDailyCall,
  resetLlmCallGuardForTests,
  usedLlmCalls,
  withLlmSingleFlight,
} from "./llmCallGuard";

/**
 * 서버 키 Claude 호출의 마지막 잠금장치.
 *
 * 핵심 계약
 *  - 하루 전체 호출 상한(기본 100회, LLM_DAILY_CAP)을 D1 에서 원자적으로 센다 — 동시에 몰려도 넘지 않는다.
 *  - 저장소를 못 쓰면 이 인스턴스 메모리로 막는다(fail-closed).
 *  - 같은 키의 생성 중 작업은 하나의 약속을 나눠 쓴다 — 500명이 같은 초에 눌러도 작업은 1번.
 */

/** 진짜 SQLite(node:sqlite)를 D1 바인딩 모양으로 감싼다 — drizzle 이 그대로 SQL 을 돌린다 */
function d1FromSqlite(sqlite: DatabaseSync): import("@cloudflare/workers-types").D1Database {
  const makeStmt = (query: string) => {
    let params: unknown[] = [];
    const stmt = {
      bind(...values: unknown[]) {
        params = values;
        return stmt;
      },
      async all<T>() {
        const results = sqlite.prepare(query).all(...(params as never[])) as T[];
        return { results, success: true, meta: {} };
      },
      async run() {
        const info = sqlite.prepare(query).run(...(params as never[]));
        return { success: true, meta: { changes: Number(info.changes) }, results: [] };
      },
      async raw<T>() {
        const rows = sqlite.prepare(query).all(...(params as never[])) as Array<Record<string, unknown>>;
        return rows.map((row) => Object.values(row)) as T[];
      },
      async first<T>(col?: string) {
        const row = sqlite.prepare(query).get(...(params as never[])) as Record<string, unknown> | undefined;
        if (!row) return null;
        return (col ? row[col] : row) as T;
      },
    };
    return stmt;
  };
  return {
    prepare: (query: string) => makeStmt(query),
    async batch(stmts: Array<{ all: () => Promise<unknown> }>) {
      const out: unknown[] = [];
      for (const s of stmts) out.push(await s.all());
      return out;
    },
    async exec(query: string) {
      sqlite.exec(query);
      return { count: 0, duration: 0 };
    },
  } as unknown as import("@cloudflare/workers-types").D1Database;
}

function sqliteStore() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(readFileSync("drizzle/0060_llm_daily_usage.sql", "utf8"));
  const store = createLlmDailyStore(createDb(d1FromSqlite(sqlite)));
  return { sqlite, store };
}

const DAY = Date.parse("2026-12-19T03:00:00Z");

beforeEach(() => {
  resetLlmCallGuardForTests();
  vi.unstubAllEnvs();
});

afterEach(() => {
  resetLlmCallGuardForTests();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("상한 기본값과 환경변수", () => {
  it("기본 상한은 하루 100회다", () => {
    expect(LLM_DEFAULT_DAILY_CALLS).toBe(100);
    expect(llmDailyCallCap({})).toBe(100);
    expect(llmDailyCallCap({ LLM_DAILY_CAP: "5" })).toBe(5);
    expect(llmDailyCallCap({ LLM_DAILY_CAP: "0" })).toBe(0);
    // 숫자가 아니거나 음수면 기본값
    expect(llmDailyCallCap({ LLM_DAILY_CAP: "abc" })).toBe(100);
    expect(llmDailyCallCap({ LLM_DAILY_CAP: "-3" })).toBe(100);
  });

  it("테스트 환경에서는 D1 카운터를 끄고, LLM_DAILY_GUARD_D1=on 이면 켠다", () => {
    expect(isLlmDailyGuardD1Enabled()).toBe(false);
    vi.stubEnv("LLM_DAILY_GUARD_D1", "on");
    expect(isLlmDailyGuardD1Enabled()).toBe(true);
    vi.stubEnv("LLM_DAILY_GUARD_D1", "off");
    expect(isLlmDailyGuardD1Enabled()).toBe(false);
  });
});

describe("메모리 폴백 (저장소 없이)", () => {
  it("상한까지 허용하고 그 다음은 막는다", async () => {
    const env = { LLM_DAILY_CAP: "3" };
    expect(await reserveLlmDailyCall(DAY, env)).toBe(true);
    expect(await reserveLlmDailyCall(DAY + 1000, env)).toBe(true);
    expect(await reserveLlmDailyCall(DAY + 2000, env)).toBe(true);
    expect(await reserveLlmDailyCall(DAY + 3000, env)).toBe(false);
    expect(usedLlmCalls()).toBe(3);
  });

  it("UTC 날짜가 바뀌면 다시 허용한다", async () => {
    const env = { LLM_DAILY_CAP: "1" };
    expect(await reserveLlmDailyCall(Date.parse("2026-12-19T23:59:00Z"), env)).toBe(true);
    expect(await reserveLlmDailyCall(Date.parse("2026-12-19T23:59:30Z"), env)).toBe(false);
    expect(await reserveLlmDailyCall(Date.parse("2026-12-20T00:00:01Z"), env)).toBe(true);
  });

  it("상한이 0이면 한 번도 허용하지 않는다", async () => {
    expect(await reserveLlmDailyCall(DAY, { LLM_DAILY_CAP: "0" })).toBe(false);
  });

  it("저장소가 던져도 메모리 카운터로 막고 경고를 한 번만 남긴다", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    __setLlmDailyStoreForTests({
      async reserve() {
        throw new Error("d1 down");
      },
    });
    const env = { LLM_DAILY_CAP: "2" };
    expect(await reserveLlmDailyCall(DAY, env)).toBe(true);
    expect(await reserveLlmDailyCall(DAY + 1, env)).toBe(true);
    expect(await reserveLlmDailyCall(DAY + 2, env)).toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]?.[0])).toContain("llm-call-guard");
  });
});

describe("D1 원자적 하루 상한 (llm_daily_usage)", () => {
  it("동시에 10건이 몰려도 상한 3을 넘겨 허용하지 않는다", async () => {
    const { sqlite, store } = sqliteStore();
    __setLlmDailyStoreForTests(store);
    const env = { LLM_DAILY_CAP: "3" };
    const results = await Promise.all(Array.from({ length: 10 }, () => reserveLlmDailyCall(DAY, env)));
    expect(results.filter(Boolean)).toHaveLength(3);
    const row = sqlite
      .prepare("SELECT calls, capped_at FROM llm_daily_usage WHERE day = ?")
      .get("2026-12-19") as { calls: number; capped_at: string | null };
    expect(row.calls).toBe(3);
    expect(row.capped_at).not.toBeNull();
    sqlite.close();
  });

  it("정확히 상한만큼 채운 호출은 허용하고 그 다음은 막는다", async () => {
    const { sqlite, store } = sqliteStore();
    __setLlmDailyStoreForTests(store);
    const env = { LLM_DAILY_CAP: "2" };
    expect(await reserveLlmDailyCall(DAY, env)).toBe(true);
    expect(await reserveLlmDailyCall(DAY + 1, env)).toBe(true);
    expect(await reserveLlmDailyCall(DAY + 2, env)).toBe(false);
    const row = sqlite.prepare("SELECT calls FROM llm_daily_usage WHERE day = ?").get("2026-12-19") as { calls: number };
    expect(row.calls).toBe(2);
    sqlite.close();
  });

  it("UTC 날짜가 바뀌면 새 일자 행에서 다시 센다", async () => {
    const { sqlite, store } = sqliteStore();
    __setLlmDailyStoreForTests(store);
    const env = { LLM_DAILY_CAP: "1" };
    expect(await reserveLlmDailyCall(Date.parse("2026-12-19T23:59:00Z"), env)).toBe(true);
    expect(await reserveLlmDailyCall(Date.parse("2026-12-19T23:59:30Z"), env)).toBe(false);
    expect(await reserveLlmDailyCall(Date.parse("2026-12-20T00:00:01Z"), env)).toBe(true);
    const rows = sqlite.prepare("SELECT day, calls FROM llm_daily_usage ORDER BY day").all() as Array<{ day: string; calls: number }>;
    expect(rows).toEqual([
      { day: "2026-12-19", calls: 1 },
      { day: "2026-12-20", calls: 1 },
    ]);
    sqlite.close();
  });

  it("상한이 0이면 행을 만들지 않고 거절한다", async () => {
    const { sqlite, store } = sqliteStore();
    __setLlmDailyStoreForTests(store);
    expect(await reserveLlmDailyCall(DAY, { LLM_DAILY_CAP: "0" })).toBe(false);
    const count = sqlite.prepare("SELECT COUNT(*) AS n FROM llm_daily_usage").get() as { n: number };
    expect(count.n).toBe(0);
    sqlite.close();
  });

  it("다른 인스턴스가 D1 에 남긴 사용량을 이어받는다", async () => {
    const { store } = sqliteStore();
    __setLlmDailyStoreForTests(store);
    const env = { LLM_DAILY_CAP: "2" };
    expect(await reserveLlmDailyCall(DAY, env)).toBe(true);
    // 새 인스턴스를 흉내 낸다 — 메모리는 비지만 같은 D1 저장소를 본다
    resetLlmCallGuardForTests();
    __setLlmDailyStoreForTests(store);
    expect(await reserveLlmDailyCall(DAY + 1, env)).toBe(true);
    expect(await reserveLlmDailyCall(DAY + 2, env)).toBe(false);
  });
});

describe("동시 요청 합치기 (single-flight)", () => {
  it("같은 키의 동시 요청 5개는 작업 하나를 나눠 쓴다", async () => {
    let calls = 0;
    const task = async () => {
      calls += 1;
      await new Promise((resolve) => setTimeout(resolve, 10));
      return `result-${calls}`;
    };
    const out = await Promise.all(Array.from({ length: 5 }, () => withLlmSingleFlight("k1", task)));
    expect(calls).toBe(1);
    expect(out).toEqual(Array.from({ length: 5 }, () => "result-1"));
  });

  it("작업이 끝나면 지도에서 지워 다음 요청은 새로 시작한다", async () => {
    let calls = 0;
    const task = async () => {
      calls += 1;
      return calls;
    };
    expect(await withLlmSingleFlight("k2", task)).toBe(1);
    expect(await withLlmSingleFlight("k2", task)).toBe(2);
  });

  it("키가 다르면 따로 돈다", async () => {
    let calls = 0;
    const task = async () => {
      calls += 1;
      await new Promise((resolve) => setTimeout(resolve, 5));
      return calls;
    };
    await Promise.all([withLlmSingleFlight("a", task), withLlmSingleFlight("b", task)]);
    expect(calls).toBe(2);
  });

  it("작업이 실패해도 약속은 정리된다", async () => {
    await expect(withLlmSingleFlight("k3", async () => Promise.reject(new Error("boom")))).rejects.toThrow("boom");
    expect(await withLlmSingleFlight("k3", async () => "ok")).toBe("ok");
  });
});
