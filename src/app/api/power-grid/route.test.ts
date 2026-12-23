import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/apiRouteLog", () => ({ logApiRoute: vi.fn() }));

/**
 * GET /api/power-grid — 공개 캐시 헤더, 2분 메모리 캐시, 한 시장 실패, 전체 실패 시 빈 markets,
 * 쿼리로 조정하는 경보 기준.
 */

type Handler = (url: string) => Response | Promise<Response>;

const ELEXON_BODY = {
  data: [
    { startTime: "2026-12-17T16:30:00Z", dataProvider: "APXMIDP", settlementPeriod: 34, price: 163.58, volume: 3533.8 },
    { startTime: "2026-12-18T16:30:00Z", dataProvider: "APXMIDP", settlementPeriod: 34, price: 160.79, volume: 4403.35 },
    { startTime: "2026-12-18T16:30:00Z", dataProvider: "N2EXMIDP", settlementPeriod: 34, price: 0, volume: 0 },
  ],
};

const SMARD_INDEX = { timestamps: [1797202800000] };
const SMARD_CHUNK = {
  series: [
    [Date.parse("2026-12-17T16:00:00Z"), 200],
    [Date.parse("2026-12-18T16:00:00Z"), 183.32],
  ],
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function stubFetch(overrides: { elexon?: Handler; smardIndex?: Handler; smardChunk?: Handler } = {}) {
  const fn = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.startsWith("https://data.elexon.co.uk/bmrs/api/v1/balancing/pricing/market-index")) {
      return overrides.elexon ? overrides.elexon(url) : jsonResponse(ELEXON_BODY);
    }
    if (url.endsWith("/chart_data/4169/DE/index_hour.json")) {
      return overrides.smardIndex ? overrides.smardIndex(url) : jsonResponse(SMARD_INDEX);
    }
    if (url.includes("/chart_data/4169/DE/4169_DE_hour_1797202800000.json")) {
      return overrides.smardChunk ? overrides.smardChunk(url) : jsonResponse(SMARD_CHUNK);
    }
    return new Response("not found", { status: 404 });
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

describe("GET /api/power-grid", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it("두 시장이 답하면 ok:true, 가격, 공개 캐시 헤더를 준다", async () => {
    stubFetch();
    const { GET } = await import("./route");
    const res = await GET(new Request("http://localhost/api/power-grid"));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("public, s-maxage=120, stale-while-revalidate=300");
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.cached).toBe(false);
    expect(body.markets.map((m: { id: string }) => m.id)).toEqual(["uk", "de"]);
    expect(body.markets[0].price).toBe(160.79);
    expect(body.markets[1].price).toBe(183.32);
    expect(body.markets[0].alerts).toContain("spike");
  });

  it("두 번째 호출은 메모리 캐시로 답한다", async () => {
    const fn = stubFetch();
    const { GET } = await import("./route");
    await GET(new Request("http://localhost/api/power-grid"));
    const callsAfterFirst = fn.mock.calls.length;
    const res = await GET(new Request("http://localhost/api/power-grid"));
    const body = await res.json();
    expect(body.cached).toBe(true);
    expect(fn.mock.calls.length).toBe(callsAfterFirst);
  });

  it("쿼리로 조정한 경보 기준을 응답에 적고 캐시를 따로 둔다", async () => {
    stubFetch();
    const { GET } = await import("./route");
    const res = await GET(new Request("http://localhost/api/power-grid?ukSpike=200&deSpike=250&changePct=30"));
    const body = await res.json();
    expect(body.thresholds).toEqual({ ukSpikeGbp: 200, deSpikeEur: 250, change24hPct: 30 });
    expect(body.markets.find((m: { id: string }) => m.id === "uk").alerts).not.toContain("spike");
  });

  it("한 시장이 실패해도 나머지를 싣고 ok:true를 준다", async () => {
    stubFetch({ elexon: () => new Response("err", { status: 500 }) });
    const { GET } = await import("./route");
    const res = await GET(new Request("http://localhost/api/power-grid"));
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.markets.map((m: { id: string }) => m.id)).toEqual(["de"]);
    expect(body.failures).toEqual([{ id: "uk", error: "upstream_http_500" }]);
  });

  it("둘 다 실패하면 ok:false, 빈 markets, no-store로 답한다", async () => {
    stubFetch({
      elexon: () => {
        throw new Error("network down");
      },
      smardIndex: () => new Response("err", { status: 503 }),
    });
    const { GET } = await import("./route");
    const res = await GET(new Request("http://localhost/api/power-grid"));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.markets).toEqual([]);
    expect(body.failures.map((f: { id: string }) => f.id).sort()).toEqual(["de", "uk"]);
  });

  it("같은 IP가 한도를 넘기면 429를 준다", async () => {
    stubFetch();
    const { GET } = await import("./route");
    const req = () =>
      new Request("http://localhost/api/power-grid", { headers: { "x-forwarded-for": "203.0.113.9" } });
    for (let i = 0; i < 30; i += 1) {
      const res = await GET(req());
      expect(res.status).toBe(200);
    }
    const limited = await GET(req());
    expect(limited.status).toBe(429);
  });
});
