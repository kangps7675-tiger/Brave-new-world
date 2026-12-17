import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  __setLlmResultStoreForTests,
  resetLlmResultCacheForTests,
  type LlmCacheRow,
  type LlmResultStore,
} from "@/lib/llm/llmResultCache";
import {
  dailyCharBudget,
  readSharedTranslation,
  reserveTranslateBudget,
  resetTranslateGuardForTests,
  usesPaidTranslation,
  writeSharedTranslation,
} from "@/lib/translateGuard";
import { __clearTranslationCacheForTests, translateText, translateTextsBatch } from "@/lib/koreanTranslate";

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

  it("상한까지만 잡고 넘으면 거절한다", async () => {
    const env = { TRANSLATE_DAILY_CHAR_BUDGET: "100" };
    const now = Date.parse("2026-12-17T03:00:00Z");
    expect(await reserveTranslateBudget(60, now, env)).toBe(true);
    expect(await reserveTranslateBudget(40, now, env)).toBe(true);
    expect(await reserveTranslateBudget(1, now, env)).toBe(false);
  });

  it("날짜가 바뀌면 사용량이 0으로 돌아온다", async () => {
    const env = { TRANSLATE_DAILY_CHAR_BUDGET: "50" };
    expect(await reserveTranslateBudget(50, Date.parse("2026-12-17T03:00:00Z"), env)).toBe(true);
    expect(await reserveTranslateBudget(1, Date.parse("2026-12-17T04:00:00Z"), env)).toBe(false);
    expect(await reserveTranslateBudget(50, Date.parse("2026-12-18T00:10:00Z"), env)).toBe(true);
  });

  it("다른 인스턴스가 D1에 남긴 사용량을 이어받는다", async () => {
    const { store } = fakeStore();
    __setLlmResultStoreForTests(store);
    const env = { TRANSLATE_DAILY_CHAR_BUDGET: "100" };
    const t0 = Date.parse("2026-12-17T03:00:00Z");
    expect(await reserveTranslateBudget(90, t0, env)).toBe(true);
    // 첫 호출이 동기화 시점이라 D1에 90이 적혔다. 새 인스턴스를 흉내 낸다.
    resetTranslateGuardForTests();
    expect(await reserveTranslateBudget(20, t0 + 1000, env)).toBe(false);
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
