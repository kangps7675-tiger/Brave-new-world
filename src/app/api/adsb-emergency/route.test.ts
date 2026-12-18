import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * GET /api/adsb-emergency — 무료 원천(adsb.lol 스쿼크)이라 유료 상한 가드는 걸지 않는다.
 * 대신 응답 캐시 헤더(s-maxage=45)와 45초 메모리 캐시로 트래픽을 흡수하는지만 본다.
 */

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

beforeEach(() => {
  vi.resetModules();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("GET /api/adsb-emergency 캐시", () => {
  it("세 스쿼크를 한 번만 부르고 CDN 캐시 헤더(s-maxage=45)를 준다", async () => {
    const urls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        urls.push(String(input));
        return jsonResponse({
          ac: [{ hex: "ae0001", flight: "TEST1", lat: 36.5, lon: 127, alt_baro: 10000, squawk: "7700" }],
        });
      }),
    );
    const { GET } = await import("./route");
    const res = await GET();
    const body = (await res.json()) as { cached: boolean; count: number };
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("public, s-maxage=45, stale-while-revalidate=90");
    expect(urls).toHaveLength(3);
    expect(body.cached).toBe(false);
    expect(body.count).toBeGreaterThan(0);

    // 45초 메모리 캐시 — 두 번째 호출은 상류를 다시 부르지 않는다
    const again = await GET();
    const againBody = (await again.json()) as { cached: boolean };
    expect(urls).toHaveLength(3);
    expect(againBody.cached).toBe(true);
  });
});
