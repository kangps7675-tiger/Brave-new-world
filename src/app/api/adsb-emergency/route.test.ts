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

  it("상류 실패를 「0대 정상」으로 캐시하지 않는다 — ok:false · no-store · 실패 뒤 재시도", async () => {
    let calls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        calls += 1;
        const url = String(input);
        if (url.endsWith("/7500")) return new Response("nope", { status: 500 });
        return jsonResponse({ ac: [] });
      }),
    );
    const { GET } = await import("./route");
    const res = await GET();
    const body = (await res.json()) as {
      ok: boolean;
      failedSquawks?: string[];
      count: number;
    };
    expect(body.ok).toBe(false);
    expect(body.failedSquawks?.[0]).toContain("7500");
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    // 실패 결과를 메모리에 남기지 않는다 — 다음 호출은 상류를 다시 부른다
    expect(calls).toBe(3);
    const again = await GET();
    expect(calls).toBe(6);
    expect(((await again.json()) as { ok: boolean }).ok).toBe(false);
  });

  it("셋 다 실패하면 ok:false · no-store", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new Error("network down");
    }));
    const { GET } = await import("./route");
    const res = await GET();
    const body = (await res.json()) as { ok: boolean; failedSquawks?: string[] };
    expect(res.status).toBe(200);
    expect(body.ok).toBe(false);
    expect(body.failedSquawks).toHaveLength(3);
    expect(res.headers.get("Cache-Control")).toContain("no-store");
  });
});
