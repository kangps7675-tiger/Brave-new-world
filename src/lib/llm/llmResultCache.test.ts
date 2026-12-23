import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  __setLlmResultStoreForTests,
  isLlmResultCacheEnabled,
  readLlmCache,
  resetLlmResultCacheForTests,
  writeLlmCache,
  type LlmCacheRow,
  type LlmResultStore,
} from "./llmResultCache";

/** 메모리 저장소 — 실제 D1 없이 캐시 규칙만 본다 */
function fakeStore(rows = new Map<string, LlmCacheRow>()) {
  const set = vi.fn(async (row: LlmCacheRow) => {
    rows.set(row.key, row);
  });
  const prune = vi.fn(async () => {});
  const store: LlmResultStore = {
    async get(key) {
      const row = rows.get(key);
      if (!row) return null;
      return { payloadJson: row.payloadJson, model: row.model, createdAt: row.createdAt, expiresAt: row.expiresAt };
    },
    set,
    prune,
  };
  return { store, rows, set, prune };
}

describe("LLM 결과 캐시 (D1)", () => {
  const before = {
    flag: process.env.LLM_RESULT_CACHE_D1,
  };

  beforeEach(() => {
    resetLlmResultCacheForTests();
    delete process.env.LLM_RESULT_CACHE_D1;
  });

  afterEach(() => {
    __setLlmResultStoreForTests(null);
    resetLlmResultCacheForTests();
    if (before.flag === undefined) delete process.env.LLM_RESULT_CACHE_D1;
    else process.env.LLM_RESULT_CACHE_D1 = before.flag;
    // NODE_ENV 는 읽기 전용이라 vi.stubEnv 로 바꾸고 여기서 되돌린다
    vi.unstubAllEnvs();
  });

  it("저장한 값을 그대로 돌려준다", async () => {
    const { store } = fakeStore();
    __setLlmResultStoreForTests(store);
    const value = { thesis: "요지", sections: [{ id: "what", paragraphs: ["본문"] }] };
    const wrote = await writeLlmCache("deep-report-brief", "webbrief:abc:12", value, {
      model: "claude-sonnet-4-6",
      ttlMs: 86_400_000,
    });
    expect(wrote).toBe(true);
    const hit = await readLlmCache<typeof value>("deep-report-brief", "webbrief:abc:12");
    expect(hit?.value).toEqual(value);
    expect(hit?.model).toBe("claude-sonnet-4-6");
  });

  it("키가 다르면 다른 값이다", async () => {
    const { store } = fakeStore();
    __setLlmResultStoreForTests(store);
    await writeLlmCache("dossier-claims", "ko|evt-1", { rows: 1 }, { ttlMs: 60_000 });
    expect(await readLlmCache("dossier-claims", "ko|evt-2")).toBeNull();
  });

  it("지난 값은 돌려주지 않는다", async () => {
    const { store } = fakeStore();
    __setLlmResultStoreForTests(store);
    const old = Date.now() - 120_000;
    await writeLlmCache("official-doc-brief", "ko|doc-1|1", { what: "요약" }, { ttlMs: 60_000, now: old });
    // 만료 시각(옛 시각 + 60초)이 이미 지났다
    expect(await readLlmCache("official-doc-brief", "ko|doc-1|1")).toBeNull();
  });

  it("TTL 은 최소 60초로 잡는다 — 실수로 0을 넘겨도 바로 사라지지 않는다", async () => {
    const { store, rows } = fakeStore();
    __setLlmResultStoreForTests(store);
    const now = Date.now();
    await writeLlmCache("dossier-claims", "ko|evt-ttl", { ok: true }, { ttlMs: 0, now });
    expect(rows.get("ko|evt-ttl")!.expiresAt).toBe(now + 60_000);
  });

  it("저장소가 던져도 요청을 깨뜨리지 않는다", async () => {
    __setLlmResultStoreForTests({
      async get() {
        throw new Error("D1 down");
      },
      async set() {
        throw new Error("D1 down");
      },
      async prune() {},
    });
    expect(await readLlmCache("dossier-claims", "ko|boom")).toBeNull();
    expect(await writeLlmCache("dossier-claims", "ko|boom", { a: 1 }, { ttlMs: 60_000 })).toBe(false);
  });

  it("D1 이 꺼져 있으면 읽지도 쓰지도 않는다", async () => {
    vi.stubEnv("NODE_ENV", "test");
    process.env.LLM_RESULT_CACHE_D1 = "off";
    expect(isLlmResultCacheEnabled()).toBe(false);
    expect(await readLlmCache("dossier-claims", "ko|off")).toBeNull();
    expect(await writeLlmCache("dossier-claims", "ko|off", { a: 1 }, { ttlMs: 60_000 })).toBe(false);
  });

  it("환경 게이트 — 프로덕션이면 켜고, 테스트에서는 강제하지 않으면 꺼진다", () => {
    vi.stubEnv("NODE_ENV", "production");
    delete process.env.LLM_RESULT_CACHE_D1;
    expect(isLlmResultCacheEnabled()).toBe(true);

    vi.stubEnv("NODE_ENV", "test");
    delete process.env.LLM_RESULT_CACHE_D1;
    expect(isLlmResultCacheEnabled()).toBe(false);

    process.env.LLM_RESULT_CACHE_D1 = "on";
    expect(isLlmResultCacheEnabled()).toBe(true);
  });

  it("큰 값은 저장하지 않는다", async () => {
    const { store } = fakeStore();
    __setLlmResultStoreForTests(store);
    const huge = "가".repeat(500_000);
    expect(await writeLlmCache("deep-report-brief", "webbrief:huge:1", { text: huge }, { ttlMs: 60_000 })).toBe(false);
  });
});
