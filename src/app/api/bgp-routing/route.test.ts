import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/apiRouteLog", () => ({ logApiRoute: vi.fn() }));

/**
 * GET /api/bgp-routing — 공개 캐시 헤더, 5분 메모리 캐시, 일부 국가 실패, 전체 실패 시 빈 countries.
 */

const HOUR = 3_600_000;
const NOW_ISO = "2026-12-18T17:00:00Z";

/** 지금(고정 시각)에서 거꾸로 48시간 시간별 집계 */
function statsFor(v4: number) {
  const end = Date.parse(NOW_ISO);
  const stats = [];
  for (let i = 47; i >= 0; i -= 1) {
    const t = new Date(end - i * HOUR).toISOString().slice(0, 19);
    stats.push({
      timeline: [{ starttime: t, endtime: t }],
      v4_prefixes_ris: v4,
      v6_prefixes_ris: 969,
      asns_ris: 1406,
    });
  }
  return { status: "ok", data: { stats } };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function stubFetch(handler?: (url: string) => Response | Promise<Response>) {
  const fn = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (handler) return handler(url);
    return jsonResponse(statsFor(11546));
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

describe("GET /api/bgp-routing", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it("여섯 국가가 답하면 ok:true, 국가별 집계, 공개 캐시 헤더를 준다", async () => {
    stubFetch();
    const { GET } = await import("./route");
    const res = await GET(new Request("http://localhost/api/bgp-routing"));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("public, s-maxage=300, stale-while-revalidate=600");
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.cached).toBe(false);
    expect(body.countries.map((c: { code: string }) => c.code)).toEqual(["UA", "IR", "TW", "IL", "RU", "PS"]);
    expect(body.countries[0].v4).toBe(11546);
    expect(body.alertCount).toBe(0);
    expect(body.attribution).toBe("RIPEstat · RIPE NCC");
  });

  it("두 번째 호출은 메모리 캐시로 답한다", async () => {
    const fn = stubFetch();
    const { GET } = await import("./route");
    await GET(new Request("http://localhost/api/bgp-routing"));
    const callsAfterFirst = fn.mock.calls.length;
    const res = await GET(new Request("http://localhost/api/bgp-routing"));
    const body = await res.json();
    expect(body.cached).toBe(true);
    expect(fn.mock.calls.length).toBe(callsAfterFirst);
  });

  it("일부 국가가 실패하면 나머지를 싣고 failures에 남긴다", async () => {
    stubFetch((url) => {
      if (url.includes("resource=PS")) return new Response("err", { status: 500 });
      return jsonResponse(statsFor(11546));
    });
    const { GET } = await import("./route");
    const res = await GET(new Request("http://localhost/api/bgp-routing"));
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.countries).toHaveLength(5);
    expect(body.failures).toEqual([{ code: "PS", error: "upstream_http_500" }]);
  });

  it("모두 실패하면 ok:false, 빈 countries, no-store로 답한다", async () => {
    stubFetch(() => {
      throw new Error("network down");
    });
    const { GET } = await import("./route");
    const res = await GET(new Request("http://localhost/api/bgp-routing"));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.countries).toEqual([]);
    expect(body.failures).toHaveLength(6);
    expect(body.error).toBe("network down");
  });

  it("같은 IP가 한도를 넘기면 429를 준다", async () => {
    stubFetch();
    const { GET } = await import("./route");
    const req = () =>
      new Request("http://localhost/api/bgp-routing", { headers: { "x-forwarded-for": "203.0.113.10" } });
    for (let i = 0; i < 20; i += 1) {
      const res = await GET(req());
      expect(res.status).toBe(200);
    }
    const limited = await GET(req());
    expect(limited.status).toBe(429);
  });
});
