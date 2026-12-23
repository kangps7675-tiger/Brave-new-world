import { afterEach, describe, expect, it, vi } from "vitest";
import { createD1HttpClient } from "@/db/d1Http";

/** 서버 fetch 데이터 캐시가 같은 질의의 옛 응답을 되돌려 주지 않게 (2026-12-23 12차 점검) */
describe("D1 REST 질의", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("데이터 캐시에 담지 않는다", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ success: true, result: [{ results: [], success: true, meta: {} }] })),
    );
    vi.stubGlobal("fetch", fetchMock);
    const client = createD1HttpClient({ accountId: "a", databaseId: "d", apiToken: "t" });
    await client.prepare("select 1").bind().all();
    const init = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(init.cache).toBe("no-store");
  });
});

describe("getDb — 프로덕션에서 REST로 붙은 인스턴스", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    delete (globalThis as Record<symbol, unknown>)[Symbol.for("__cloudflare-context__")];
  });

  it("바인딩이 보이면 바인딩으로 옮긴다", async () => {
    vi.resetModules();
    vi.stubEnv("D1_PREFER_HTTP", "0");
    vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", "a");
    vi.stubEnv("CLOUDFLARE_D1_DATABASE_ID", "d");
    vi.stubEnv("CLOUDFLARE_D1_API_TOKEN", "t");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ success: true, result: [{ results: [], success: true, meta: {} }] }))),
    );
    vi.doMock("@opennextjs/cloudflare", () => ({ getCloudflareContext: async () => ({ env: {} }) }));
    const { getDb, dbBackend, disposeDb } = await import("@/db");
    await getDb();
    expect(dbBackend()).toBe("http");

    const binding = { prepare: () => ({ run: async () => ({}), bind: () => ({}) }) };
    (globalThis as Record<symbol, unknown>)[Symbol.for("__cloudflare-context__")] = { env: { DB: binding } };
    await getDb();
    expect(dbBackend()).toBe("binding");
    await disposeDb();
  });
});
