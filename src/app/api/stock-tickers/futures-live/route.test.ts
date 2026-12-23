import { afterEach, describe, expect, it, vi } from "vitest";

/** 2026-12-23 5차 점검: Databento를 꺼 둔 것을 «키 없음»이라 적었다. 유료 원천은 켜지 않고 이유만 정직하게 낸다. */
describe("/api/stock-tickers/futures-live가 꺼진 유료 원천을 밝힌다", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  async function call() {
    const { GET } = await import("./route");
    const res = await GET(new Request("https://example.test/api/stock-tickers/futures-live", { headers: { "x-forwarded-for": "203.0.113.9" } }));
    return res.json();
  }

  it("DATABENTO_ENABLED가 없으면 키가 있어도 꺼짐으로 답하고 값을 비운다", async () => {
    vi.stubEnv("API_STUB_MODE", "false");
    vi.stubEnv("DATABENTO_API_KEY", "db-test-key");
    vi.stubEnv("DATABENTO_ENABLED", "");
    const body = await call();
    expect(body.available).toBe(false);
    expect(body.reason).toBe("disabled");
    expect(body.attribution).toMatch(/off/i);
    expect(body.tickers.every((t: { price: number | null }) => t.price === null)).toBe(true);
  });

  it("켜 두었는데 키가 없으면 키 없음으로 답한다", async () => {
    vi.stubEnv("API_STUB_MODE", "false");
    vi.stubEnv("DATABENTO_API_KEY", "");
    vi.stubEnv("DATABENTO_ENABLED", "1");
    const body = await call();
    expect(body.available).toBe(false);
    expect(body.reason).toBe("key_missing");
  });
});
