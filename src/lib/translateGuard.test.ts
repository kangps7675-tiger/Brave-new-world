import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDb } from "@/db/client";
import {
  __setLlmResultStoreForTests,
  resetLlmResultCacheForTests,
  type LlmCacheRow,
  type LlmResultStore,
} from "@/lib/llm/llmResultCache";
import {
  __setTranslateBudgetStoreForTests,
  createTranslateBudgetStore,
  dailyCharBudget,
  HELD_FOR_FLIP_TTL_MS,
  isTranslateBudgetD1Enabled,
  readSharedTranslation,
  reserveTranslateBudget,
  resetTranslateGuardForTests,
  translateGuardStats,
  translateWithGuard,
  usedTranslateChars,
  usesPaidTranslation,
  writeSharedTranslation,
  type TranslateBudgetStore,
  isTranslationHeldForFlip,
} from "@/lib/translateGuard";
import {
  __clearTranslationCacheForTests,
  __resetTranslationMemoryOnlyForTests,
  translateText,
  translateTextsBatch,
} from "@/lib/koreanTranslate";

function fakeStore() {
  const rows = new Map<string, LlmCacheRow>();
  const store: LlmResultStore = {
    async get(key) {
      const r = rows.get(key);
      return r ? { payloadJson: r.payloadJson, model: r.model, createdAt: r.createdAt, expiresAt: r.expiresAt } : null;
    },
    async set(row) {
      rows.set(row.key, row);
    },
    async prune() {},
  };
  return { store, rows };
}

/** D1 없이 쓰는 가짜 저장소 — 예약을 원자적으로 처리한다고 본다 */
function fakeBudgetStore() {
  const rows = new Map<string, { usedChars: number; cappedAt: string | null }>();
  const store: TranslateBudgetStore = {
    async reserve({ day, chars, cap, nowIso }) {
      const row = rows.get(day) ?? { usedChars: 0, cappedAt: null };
      if (cap <= 0 || row.usedChars + chars > cap) {
        row.cappedAt = row.cappedAt ?? nowIso;
        rows.set(day, row);
        return { allowed: false, usedChars: row.usedChars, cappedAt: row.cappedAt };
      }
      row.usedChars += chars;
      if (row.usedChars >= cap) row.cappedAt = row.cappedAt ?? nowIso;
      rows.set(day, row);
      return { allowed: true, usedChars: row.usedChars, cappedAt: row.cappedAt };
    },
  };
  return { store, rows };
}

/**
 * 진짜 SQLite(node:sqlite)를 D1 바인딩 모양으로 감싼다.
 * `createTranslateBudgetStore`의 INSERT … ON CONFLICT … WHERE 문을 그대로 돌려
 * 동시 요청에서 상한을 넘지 않는지 본다.
 */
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

function sqliteBudgetStore() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(readFileSync("drizzle/0059_translate_daily_usage.sql", "utf8"));
  const store = createTranslateBudgetStore(createDb(d1FromSqlite(sqlite)));
  return { sqlite, store };
}

const SAVED = { ...process.env };

describe("번역 비용 방어선", () => {
  beforeEach(() => {
    resetLlmResultCacheForTests();
    resetTranslateGuardForTests();
    __clearTranslationCacheForTests();
  });
  afterEach(() => {
    process.env = { ...SAVED };
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("하루 상한은 환경 변수로 바꾸고, 잘못된 값이면 기본값", () => {
    expect(dailyCharBudget({ TRANSLATE_DAILY_CHAR_BUDGET: "5000" })).toBe(5000);
    expect(dailyCharBudget({ TRANSLATE_DAILY_CHAR_BUDGET: "abc" })).toBe(200_000);
    expect(dailyCharBudget({})).toBe(200_000);
  });

  it("공식 키가 없으면 요금 대상이 아니다", () => {
    expect(usesPaidTranslation({})).toBe(false);
    expect(usesPaidTranslation({ DEEPL_API_KEY: "k:fx" })).toBe(true);
    expect(usesPaidTranslation({ GOOGLE_TRANSLATE_API_KEY: "g" })).toBe(true);
  });

  it("하루 상한에 막힌 번역은 집계에 따로 남는다", async () => {
    const env = { TRANSLATE_DAILY_CHAR_BUDGET: "0", DEEPL_API_KEY: "k:fx" };
    const fetchImpl = vi.fn();
    const out = await translateWithGuard({ text: "Oil slides after Trump rules out Iran strike", target: "ko", userAgent: "test", env, fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(out).toBeNull();
    expect(fetchImpl).not.toHaveBeenCalled();
    const stats = translateGuardStats(env);
    expect(stats.budgetDenied).toBe(1);
    expect(stats.providerFailed).toBe(0);
    expect(stats).toMatchObject({ cap: 0, paid: true });
  });

  it("상한까지만 잡고 넘으면 거절한다", async () => {
    const env = { TRANSLATE_DAILY_CHAR_BUDGET: "100" };
    const now = Date.parse("2026-12-17T03:00:00Z");
    expect(await reserveTranslateBudget(60, now, env)).toBe(true);
    expect(await reserveTranslateBudget(40, now, env)).toBe(true);
    expect(await reserveTranslateBudget(1, now, env)).toBe(false);
    expect(usedTranslateChars()).toBe(100);
  });

  it("날짜가 바뀌면 사용량이 0으로 돌아온다", async () => {
    const env = { TRANSLATE_DAILY_CHAR_BUDGET: "50" };
    expect(await reserveTranslateBudget(50, Date.parse("2026-12-17T03:00:00Z"), env)).toBe(true);
    expect(await reserveTranslateBudget(1, Date.parse("2026-12-17T04:00:00Z"), env)).toBe(false);
    expect(await reserveTranslateBudget(50, Date.parse("2026-12-18T00:10:00Z"), env)).toBe(true);
  });

  it("다른 인스턴스가 D1에 남긴 사용량을 이어받는다", async () => {
    const { store } = fakeBudgetStore();
    __setTranslateBudgetStoreForTests(store);
    const env = { TRANSLATE_DAILY_CHAR_BUDGET: "100" };
    const t0 = Date.parse("2026-12-17T03:00:00Z");
    expect(await reserveTranslateBudget(90, t0, env)).toBe(true);
    // 새 인스턴스를 흉내 낸다 — 메모리는 비지만 같은 D1 저장소를 본다
    resetTranslateGuardForTests();
    __setTranslateBudgetStoreForTests(store);
    expect(await reserveTranslateBudget(20, t0 + 1000, env)).toBe(false);
    expect(await reserveTranslateBudget(10, t0 + 2000, env)).toBe(true);
  });

  it("D1 예약이 실패하면 메모리 카운터로 막고 경고를 한 번만 남긴다", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    __setTranslateBudgetStoreForTests({
      async reserve() {
        throw new Error("d1 down");
      },
    });
    const env = { TRANSLATE_DAILY_CHAR_BUDGET: "50" };
    const t0 = Date.parse("2026-12-17T03:00:00Z");
    expect(await reserveTranslateBudget(30, t0, env)).toBe(true);
    expect(await reserveTranslateBudget(30, t0, env)).toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]?.[0])).toContain("translate-guard");
  });

  it("테스트 환경에서는 D1 카운터를 끄고, TRANSLATE_BUDGET_D1=on 이면 켠다", () => {
    expect(isTranslateBudgetD1Enabled()).toBe(false);
    vi.stubEnv("TRANSLATE_BUDGET_D1", "on");
    expect(isTranslateBudgetD1Enabled()).toBe(true);
    vi.stubEnv("TRANSLATE_BUDGET_D1", "off");
    expect(isTranslateBudgetD1Enabled()).toBe(false);
  });

  it("번역 결과를 D1에 남기고 다시 읽는다", async () => {
    const { store } = fakeStore();
    __setLlmResultStoreForTests(store);
    expect(await readSharedTranslation("ko", "Hello")).toBeNull();
    await writeSharedTranslation("ko", "Hello", "안녕");
    expect(await readSharedTranslation("ko", "Hello")).toBe("안녕");
    // 언어가 다르면 다른 글이다
    expect(await readSharedTranslation("en", "Hello")).toBeNull();
  });

  it("서버 번역: D1에 있으면 공급자를 부르지 않는다", async () => {
    const { store } = fakeStore();
    __setLlmResultStoreForTests(store);
    process.env.DEEPL_API_KEY = "k:fx";
    await writeSharedTranslation("ko", "Missile strike on port", "항구에 미사일 공격");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(await translateText("Missile strike on port", "ko")).toBe("항구에 미사일 공격");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("서버 번역: 하루 상한을 넘으면 원문을 돌려주고 공급자를 부르지 않는다", async () => {
    process.env.DEEPL_API_KEY = "k:fx";
    process.env.TRANSLATE_DAILY_CHAR_BUDGET = "10";
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const text = "This sentence is longer than ten characters";
    expect(await translateText(text, "ko")).toBe(text);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("서버 번역: 공식 키가 없으면(gtx만) 하루 상한이 0이어도 막지 않는다", async () => {
    delete process.env.DEEPL_API_KEY;
    delete process.env.GOOGLE_TRANSLATE_API_KEY;
    process.env.TRANSLATE_DAILY_CHAR_BUDGET = "0";
    const fetchMock = vi.fn(
      async () =>
        ({ ok: true, json: async () => [[["안녕 세상", "Hello world", null, null, 10]]] }) as unknown as Response,
    );
    vi.stubGlobal("fetch", fetchMock);
    expect(await translateText("Hello world", "ko")).toBe("안녕 세상");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("서버 번역: 뜻이 뒤집힌 번역은 내주지 않고 「번역 보류」로 기억한다(19차 점검)", async () => {
    delete process.env.DEEPL_API_KEY;
    delete process.env.GOOGLE_TRANSLATE_API_KEY;
    const src = "Oil retreats from high as Trump rules out Iran strike";
    const fetchMock = vi.fn(
      async () =>
        ({ ok: true, json: async () => [[["트럼프가 이란 공격을 명령하면서 유가가 최고치 경신", src, null, null, 10]]] }) as unknown as Response,
    );
    vi.stubGlobal("fetch", fetchMock);
    expect(await translateText(src, "ko")).toBe(src);
    expect(isTranslationHeldForFlip(src)).toBe(true);
    expect(isTranslationHeldForFlip("Oil rises")).toBe(false);
  });

  it("뜻이 뒤집혀 보류한 번역은 D1에 남겨 다른 인스턴스도 공급자·예산을 다시 쓰지 않는다", async () => {
    const { store, rows } = fakeStore();
    __setLlmResultStoreForTests(store);
    const budget = fakeBudgetStore();
    const reserve = vi.fn(budget.store.reserve);
    __setTranslateBudgetStoreForTests({ reserve });

    const env = { DEEPL_API_KEY: "k:fx", TRANSLATE_DAILY_CHAR_BUDGET: "100000" };
    process.env.DEEPL_API_KEY = "k:fx";
    process.env.TRANSLATE_DAILY_CHAR_BUDGET = "100000";
    const src = "Oil retreats from high as Trump rules out Iran strike";
    const flipKo = "트럼프가 이란 공격을 명령하면서 유가가 최고치 경신";
    const fetchMock = vi.fn(
      async () => ({ ok: true, json: async () => ({ translations: [{ text: flipKo }] }) }) as unknown as Response,
    );
    vi.stubGlobal("fetch", fetchMock);
    const call = () =>
      translateWithGuard({ text: src, target: "ko", userAgent: "test", env, fetchImpl: fetchMock as unknown as typeof fetch });

    // 1회차: 유료 공급자가 뜻이 뒤집힌 번역을 내주면 내주지 않고, 번역문은 저장하지 않으며 보류만 D1에 남긴다
    expect(await call()).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(reserve).toHaveBeenCalledTimes(1);
    expect(isTranslationHeldForFlip(src)).toBe(true);
    const heldKey = [...rows.keys()].find((k) => k.startsWith("translation-held:ko:"));
    expect(heldKey).toBeDefined();
    expect([...rows.keys()].some((k) => k.startsWith("translation:ko:"))).toBe(false);
    const heldRow = rows.get(heldKey!)!;
    expect(heldRow.kind).toBe("translation");
    expect(heldRow.expiresAt - Date.parse(heldRow.createdAt)).toBe(HELD_FOR_FLIP_TTL_MS);

    // 같은 인스턴스 2회차: 공급자 0회 · 예산 0자
    expect(await call()).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(reserve).toHaveBeenCalledTimes(1);

    // 새 인스턴스 시뮬레이션: 인메모리 기억(reset)과 예산 카운터를 비우고 같은 D1 저장소만 남긴다
    resetTranslateGuardForTests();
    __setLlmResultStoreForTests(store);
    __setTranslateBudgetStoreForTests({ reserve });
    expect(isTranslationHeldForFlip(src)).toBe(false);
    expect(await call()).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(reserve).toHaveBeenCalledTimes(1);
    expect(isTranslationHeldForFlip(src)).toBe(true);

    // 보류 기억이 지나면(24시간) 다시 시도한다
    rows.set(heldKey!, { ...heldRow, expiresAt: Date.now() - 1 });
    resetTranslateGuardForTests();
    __setLlmResultStoreForTests(store);
    __setTranslateBudgetStoreForTests({ reserve });
    expect(await call()).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(reserve).toHaveBeenCalledTimes(2);
  });

  it("gtx가 뜻이 뒤집힌 번역을 내줘도 D1에는 남기지 않는다(gtx 결과 비저장 원칙)", async () => {
    const { store, rows } = fakeStore();
    __setLlmResultStoreForTests(store);
    delete process.env.DEEPL_API_KEY;
    delete process.env.GOOGLE_TRANSLATE_API_KEY;
    const src = "Oil retreats from high as Trump rules out Iran strike";
    const flipKo = "트럼프가 이란 공격을 명령하면서 유가가 최고치 경신";
    const fetchMock = vi.fn(
      async () => ({ ok: true, json: async () => [[[flipKo, src, null, null, 10]]] }) as unknown as Response,
    );
    vi.stubGlobal("fetch", fetchMock);
    expect(await translateWithGuard({ text: src, target: "ko", userAgent: "test", fetchImpl: fetchMock as unknown as typeof fetch })).toBeNull();
    expect(isTranslationHeldForFlip(src)).toBe(true);
    expect(rows.size).toBe(0);
  });

  it("알려진 오역으로 남은 D1 캐시는 쓰지 않고 다시 번역한다", async () => {
    const { store } = fakeStore();
    __setLlmResultStoreForTests(store);
    const src = "Gold hits IDR 2.479 million per gram";
    await writeSharedTranslation("ko", src, "금, 그램당 IDR 2479백만 기록");
    const env = { DEEPL_API_KEY: "k:fx" };
    const goodKo = "금, 그램당 IDR 247.9만 기록";
    const fetchMock = vi.fn(
      async () => ({ ok: true, json: async () => ({ translations: [{ text: goodKo }] }) }) as unknown as Response,
    );
    const out = await translateWithGuard({ text: src, target: "ko", userAgent: "test", env, fetchImpl: fetchMock as unknown as typeof fetch });
    expect(out).toEqual({ text: goodKo, provider: "deepl" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("서버 번역: 같은 문장을 동시에 5곳에서 불러도 공급자와 예산 예약은 한 번만 한다", async () => {
    process.env.DEEPL_API_KEY = "k:fx";
    const fetchMock = vi.fn(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
      return { ok: true, json: async () => ({ translations: [{ text: "항구 공격" }] }) } as unknown as Response;
    });
    vi.stubGlobal("fetch", fetchMock);
    const text = "Attack on the harbour";
    const out = await Promise.all(Array.from({ length: 5 }, () => translateText(text, "ko")));
    expect(out).toEqual(Array.from({ length: 5 }, () => "항구 공격"));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(usedTranslateChars()).toBe(text.length);
  });

  it("서버 번역: 실패한 동시 요청은 캐시하지 않고, 약속이 끝나면 다음 요청은 다시 시도한다", async () => {
    delete process.env.DEEPL_API_KEY;
    delete process.env.GOOGLE_TRANSLATE_API_KEY;
    const fetchMock = vi.fn(async () => ({ ok: false, json: async () => ({}) }) as unknown as Response);
    vi.stubGlobal("fetch", fetchMock);
    const out = await Promise.all(Array.from({ length: 3 }, () => translateText("Failing sentence here", "ko")));
    expect(out).toEqual(Array.from({ length: 3 }, () => "Failing sentence here"));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await translateText("Failing sentence here", "ko");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("서버 번역: 공식 API 결과는 D1에 남긴다", async () => {
    const { store, rows } = fakeStore();
    __setLlmResultStoreForTests(store);
    process.env.DEEPL_API_KEY = "k:fx";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: true, json: async () => ({ translations: [{ text: "항구 공격" }] }) }) as unknown as Response),
    );
    expect(await translateText("Attack on the harbour", "ko")).toContain("항구");
    expect([...rows.keys()].some((k) => k.startsWith("translation:ko:"))).toBe(true);
  });
});

describe("D1 원자적 글자 수 상한 (translate_daily_usage)", () => {
  beforeEach(() => {
    resetLlmResultCacheForTests();
    resetTranslateGuardForTests();
    __clearTranslationCacheForTests();
  });
  afterEach(() => {
    process.env = { ...SAVED };
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("동시에 10건이 들어와도 상한 100을 넘겨 허용하지 않는다 — 정확히 3건(90자)만 통과", async () => {
    const { sqlite, store } = sqliteBudgetStore();
    __setTranslateBudgetStoreForTests(store);
    const env = { TRANSLATE_DAILY_CHAR_BUDGET: "100" };
    const now = Date.parse("2026-12-19T03:00:00Z");
    const results = await Promise.all(Array.from({ length: 10 }, () => reserveTranslateBudget(30, now, env)));
    expect(results.filter(Boolean)).toHaveLength(3);
    const row = sqlite
      .prepare("SELECT used_chars, capped_at FROM translate_daily_usage WHERE day = ?")
      .get("2026-12-19") as { used_chars: number; capped_at: string | null };
    expect(row.used_chars).toBe(90);
    expect(row.capped_at).not.toBeNull();
    sqlite.close();
  });

  it("정확히 상한만큼 채운 요청은 허용하고 그 다음은 막는다", async () => {
    const { sqlite, store } = sqliteBudgetStore();
    __setTranslateBudgetStoreForTests(store);
    const env = { TRANSLATE_DAILY_CHAR_BUDGET: "100" };
    const now = Date.parse("2026-12-19T03:00:00Z");
    expect(await reserveTranslateBudget(60, now, env)).toBe(true);
    expect(await reserveTranslateBudget(40, now, env)).toBe(true);
    expect(await reserveTranslateBudget(1, now, env)).toBe(false);
    const row = sqlite
      .prepare("SELECT used_chars, capped_at FROM translate_daily_usage WHERE day = ?")
      .get("2026-12-19") as { used_chars: number; capped_at: string | null };
    expect(row.used_chars).toBe(100);
    expect(row.capped_at).toBe(new Date(now).toISOString());
    sqlite.close();
  });

  it("UTC 날짜가 바뀌면 새 일자 행에서 다시 센다", async () => {
    const { sqlite, store } = sqliteBudgetStore();
    __setTranslateBudgetStoreForTests(store);
    const env = { TRANSLATE_DAILY_CHAR_BUDGET: "50" };
    expect(await reserveTranslateBudget(50, Date.parse("2026-12-19T23:59:00Z"), env)).toBe(true);
    expect(await reserveTranslateBudget(1, Date.parse("2026-12-19T23:59:30Z"), env)).toBe(false);
    expect(await reserveTranslateBudget(50, Date.parse("2026-12-20T00:00:01Z"), env)).toBe(true);
    const rows = sqlite
      .prepare("SELECT day, used_chars FROM translate_daily_usage ORDER BY day")
      .all() as Array<{ day: string; used_chars: number }>;
    expect(rows).toEqual([
      { day: "2026-12-19", used_chars: 50 },
      { day: "2026-12-20", used_chars: 50 },
    ]);
    sqlite.close();
  });

  it("글 하나가 하루 상한보다 크면 행을 만들지 않고 거절한다", async () => {
    const { sqlite, store } = sqliteBudgetStore();
    __setTranslateBudgetStoreForTests(store);
    const env = { TRANSLATE_DAILY_CHAR_BUDGET: "20" };
    expect(await reserveTranslateBudget(21, Date.parse("2026-12-19T03:00:00Z"), env)).toBe(false);
    const count = sqlite.prepare("SELECT COUNT(*) AS n FROM translate_daily_usage").get() as { n: number };
    expect(count.n).toBe(0);
    sqlite.close();
  });

  it("상한이 0이면 아무것도 허용하지 않는다", async () => {
    const { store } = sqliteBudgetStore();
    __setTranslateBudgetStoreForTests(store);
    expect(await reserveTranslateBudget(1, Date.parse("2026-12-19T03:00:00Z"), { TRANSLATE_DAILY_CHAR_BUDGET: "0" })).toBe(false);
  });
});

describe("브라우저 배치 번역 캐시", () => {
  beforeEach(() => {
    __clearTranslationCacheForTests();
    vi.stubGlobal("window", {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("같은 글은 한 번만 보내고, 두 번째 호출은 요청 없이 캐시로 답한다", async () => {
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as { texts: string[] };
      return { ok: true, json: async () => ({ translations: body.texts.map((t) => `번역:${t}`) }) } as unknown as Response;
    });
    vi.stubGlobal("fetch", fetchMock);

    const first = await translateTextsBatch(["Alpha", "Beta", "Alpha"], "ko");
    expect(first).toEqual(["번역:Alpha", "번역:Beta", "번역:Alpha"]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(fetchMock.mock.calls[0]![1]!.body)).texts).toEqual(["Alpha", "Beta"]);

    const second = await translateTextsBatch(["Beta", "Alpha"], "ko");
    expect(second).toEqual(["번역:Beta", "번역:Alpha"]);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // 새 글이 섞이면 새 글만 보낸다
    await translateTextsBatch(["Alpha", "Gamma"], "ko");
    expect(JSON.parse(String(fetchMock.mock.calls[1]![1]!.body)).texts).toEqual(["Gamma"]);
  });

  it("이미 목표 언어인 글은 서버로 보내지 않는다", async () => {
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as { texts: string[] };
      return { ok: true, json: async () => ({ translations: body.texts.map((t) => `번역:${t}`) }) } as unknown as Response;
    });
    vi.stubGlobal("fetch", fetchMock);
    const ko = await translateTextsBatch(["이미 한국어인 문장입니다", "Alpha"], "ko");
    expect(ko).toEqual(["이미 한국어인 문장입니다", "번역:Alpha"]);
    expect(JSON.parse(String(fetchMock.mock.calls[0]![1]!.body)).texts).toEqual(["Alpha"]);
    const en = await translateTextsBatch(["Already English sentence", "여기는 한국어"], "en");
    expect(en[0]).toBe("Already English sentence");
    expect(JSON.parse(String(fetchMock.mock.calls[1]![1]!.body)).texts).toEqual(["여기는 한국어"]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("다른 호출이 같은 글을 번역 중이면 그 약속을 기다리고, 같은 순간 다른 글은 한 요청으로 합친다", async () => {
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      await new Promise((resolve) => setTimeout(resolve, 10));
      const body = JSON.parse(String(init.body)) as { texts: string[] };
      return { ok: true, json: async () => ({ translations: body.texts.map((t) => `번역:${t}`) }) } as unknown as Response;
    });
    vi.stubGlobal("fetch", fetchMock);
    const [a, b] = await Promise.all([translateTextsBatch(["Alpha"], "ko"), translateTextsBatch(["Alpha", "Beta"], "ko")]);
    expect(a).toEqual(["번역:Alpha"]);
    expect(b).toEqual(["번역:Alpha", "번역:Beta"]);
    const sent = fetchMock.mock.calls.map((call) => JSON.parse(String((call[1] as RequestInit).body)).texts);
    // 40ms 창 안에 들어온 두 호출의 글을 한 요청으로 합친다 — 중복 Alpha 는 한 번만
    expect(sent).toEqual([["Alpha", "Beta"]]);
  });

  it("단건 translateText 와 배치 요청이 같은 글을 동시에 불러도 한 번만 보낸다", async () => {
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as { texts: string[] };
      return { ok: true, json: async () => ({ translations: body.texts.map((t) => `번역:${t}`) }) } as unknown as Response;
    });
    vi.stubGlobal("fetch", fetchMock);
    const [single, batch] = await Promise.all([
      translateText("Alpha", "ko"),
      translateTextsBatch(["Alpha", "Beta"], "ko"),
    ]);
    expect(single).toBe("번역:Alpha");
    expect(batch).toEqual(["번역:Alpha", "번역:Beta"]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(fetchMock.mock.calls[0]![1]!.body)).texts).toEqual(["Alpha", "Beta"]);
  });

  it("번역 결과를 세션 캐시에 남겨 새로고침 뒤에도 같은 글을 다시 보내지 않는다", async () => {
    const store = new Map<string, string>();
    vi.stubGlobal("sessionStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    });
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as { texts: string[] };
      return { ok: true, json: async () => ({ translations: body.texts.map((t) => `번역:${t}`) }) } as unknown as Response;
    });
    vi.stubGlobal("fetch", fetchMock);
    expect(await translateTextsBatch(["Alpha"], "ko")).toEqual(["번역:Alpha"]);
    // 세션 저장은 150ms 한 번으로 묶어 쓴다
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(store.size).toBeGreaterThan(0);

    // 페이지를 새로 연 것처럼 메모리만 비우고 다시 부른다 — 세션 캐시가 답한다
    __resetTranslationMemoryOnlyForTests();
    expect(await translateTextsBatch(["Alpha"], "ko")).toEqual(["번역:Alpha"]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("번역이 실패해 원문이 돌아온 글은 캐시하지 않는다", async () => {
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as { texts: string[] };
      return { ok: true, json: async () => ({ translations: body.texts }) } as unknown as Response;
    });
    vi.stubGlobal("fetch", fetchMock);
    await translateTextsBatch(["Same"], "ko");
    await translateTextsBatch(["Same"], "ko");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe("서버 배치 번역", () => {
  beforeEach(() => {
    resetLlmResultCacheForTests();
    resetTranslateGuardForTests();
    __clearTranslationCacheForTests();
  });
  afterEach(() => {
    process.env = { ...SAVED };
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("중복 글은 한 번만, 이미 목표 언어인 글은 translateText 없이 돌려준다", async () => {
    process.env.DEEPL_API_KEY = "k:fx";
    const fetchMock = vi.fn(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
      return { ok: true, json: async () => ({ translations: [{ text: "항구 공격" }] }) } as unknown as Response;
    });
    vi.stubGlobal("fetch", fetchMock);
    const out = await translateTextsBatch(["Attack on the harbour", "Attack on the harbour", "이미 한국어 문장입니다"], "ko");
    expect(out).toEqual(["항구 공격", "항구 공격", "이미 한국어 문장입니다"]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
