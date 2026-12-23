import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __resetRateLimitBucketsForTests } from "@/lib/apiRateLimit";
import { clearGfwEventsCache } from "@/lib/globalFishingWatch";

/**
 * GET /api/dark-fleet — Global Fishing Watch 다크 선단 이벤트.
 *  - GFW_API_TOKEN 이 없으면 업스트림을 부르지 않고 token_missing.
 *  - 토큰은 Authorization 헤더로만 나가고 응답 본문에 남지 않는다.
 *  - 업스트림 실패 시 가짜 데이터 없이 available:false.
 *  - 유료 티어(비상업 전용 CC BY-NC 4.0)에서는 license_required.
 */

const SAVED = { ...process.env };

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

async function get(query = "", ip = "203.0.113.77"): Promise<{ status: number; body: Record<string, unknown>; text: string; cacheControl: string | null }> {
  const { GET } = await import("./route");
  const req = new Request(`http://localhost/api/dark-fleet${query}`, {
    headers: { "x-forwarded-for": ip },
  });
  const res = await GET(req);
  const text = await res.text();
  return {
    status: res.status,
    body: JSON.parse(text) as Record<string, unknown>,
    text,
    cacheControl: res.headers.get("Cache-Control"),
  };
}

describe("GET /api/dark-fleet", () => {
  beforeEach(() => {
    __resetRateLimitBucketsForTests();
    clearGfwEventsCache();
    delete process.env.GFW_API_TOKEN;
    delete process.env.COMMERCIAL_TIER_ENABLED;
    delete process.env.NEXT_PUBLIC_COMMERCIAL_TIER_ENABLED;
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    process.env = { ...SAVED };
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("토큰이 없으면 fetch 없이 available:false · token_missing", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const res = await get();
    expect(res.status).toBe(200);
    expect(res.body.available).toBe(false);
    expect(res.body.reason).toBe("token_missing");
    expect(res.body.events).toEqual([]);
    expect(res.body.count).toBe(0);
    expect(res.body.attribution).toBe("Powered by Global Fishing Watch.");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(res.cacheControl).toContain("no-store");
  });

  it("토큰이 있으면 Bearer 로 GFW 를 부르고, 응답에 토큰을 싣지 않는다", async () => {
    process.env.GFW_API_TOKEN = "gfw-route-secret";
    const calls: Array<{ url: string; auth: string | null }> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        calls.push({ url, auth: new Headers(init?.headers).get("Authorization") });
        return jsonResponse({
          entries: [
            {
              id: "g1",
              type: "gap",
              start: "2026-12-22T00:00:00.000Z",
              end: "2026-12-22T18:00:00.000Z",
              position: { lat: 15.2, lon: 114.3 },
              vessel: { id: "v1", name: "GAP SHIP", ssvid: "123456789", flag: "PAN" },
            },
          ],
        });
      }),
    );

    const res = await get("?kinds=gap&limit=10");
    expect(res.status).toBe(200);
    expect(res.body.available).toBe(true);
    expect(res.body.reason).toBeNull();
    expect(res.body.count).toBe(1);
    const events = res.body.events as Array<Record<string, unknown>>;
    expect(events[0]).toMatchObject({ id: "g1", kind: "ais_disabling", lat: 15.2, lng: 114.3 });
    expect(calls).toHaveLength(1);
    expect(calls[0].auth).toBe("Bearer gfw-route-secret");
    expect(new URL(calls[0].url).searchParams.get("gap-intentional-disabling")).toBe("true");
    expect(res.text).not.toContain("gfw-route-secret");
    expect(res.cacheControl).toContain("s-maxage=300");
  });

  it("업스트림이 500 이면 가짜 데이터 없이 upstream_error", async () => {
    process.env.GFW_API_TOKEN = "gfw-route-secret";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ error: "boom" }, 500)),
    );
    const res = await get("?kinds=encounter");
    expect(res.status).toBe(200);
    expect(res.body.available).toBe(false);
    expect(res.body.reason).toBe("upstream_error");
    expect(res.body.events).toEqual([]);
  });

  it("유료 티어에서는 GFW 비상업 약관 때문에 license_required 로 막는다", async () => {
    process.env.GFW_API_TOKEN = "gfw-route-secret";
    process.env.NEXT_PUBLIC_COMMERCIAL_TIER_ENABLED = "true";
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const res = await get();
    expect(res.body.available).toBe(false);
    expect(res.body.reason).toBe("license_required");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
