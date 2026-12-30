import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/apiRouteLog", () => ({ logApiRoute: vi.fn() }));

/**
 * GET /api/stock-tickers/history — 기간 10단 이력, 심볼 허용 목록, 봉 없음(ok:false),
 * 공개 캐시 헤더, 입력 검증(400).
 */

function yahooChart(timestamps: number[], closes: Array<number | null>) {
  return {
    chart: {
      result: [{ timestamp: timestamps, indicators: { quote: [{ close: closes }] } }],
      error: null,
    },
  };
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function request(query: string, ip = "198.51.100.7"): Request {
  return new Request(`https://conflict-view.vercel.app/api/stock-tickers/history?${query}`, {
    headers: { "x-forwarded-for": ip },
  });
}

describe("GET /api/stock-tickers/history", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("API_STUB_MODE", "false");
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it("Yahoo 이력을 기간·구간·간격과 함께 돌려주고 캐시 헤더를 붙인다", async () => {
    const last = Math.floor(Date.parse("2026-12-22T04:00:00Z") / 1000);
    const timestamps = Array.from({ length: 30 }, (_, i) => last - (29 - i) * 1800);
    const closes = timestamps.map((_, i) => 100 + i);
    const fetchMock = vi.fn(async () => json(yahooChart(timestamps, closes)));
    vi.stubGlobal("fetch", fetchMock);

    const { GET } = await import("./route");
    const res = await GET(request("symbol=ES%3DF&timeframe=1W"));
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      ok: boolean;
      symbol: string;
      timeframe: string;
      cadence: string;
      granularity: string;
      points: Array<{ t: number; c: number }>;
      source: string;
      cached: boolean;
    };
    expect(body.ok).toBe(true);
    expect(body.symbol).toBe("ES=F");
    expect(body.timeframe).toBe("1W");
    expect(body.cadence).toBe("intraday");
    expect(body.granularity).toBe("30m");
    expect(body.points.length).toBeGreaterThanOrEqual(2);
    expect(body.points[0]!.t).toBe(timestamps[0]! * 1000);
    expect(body.source).toBe("yahoo");
    expect(body.cached).toBe(false);
    const url = String((fetchMock.mock.calls[0] as unknown[])[0]);
    expect(url).toContain("range=1mo&interval=30m");
    expect(res.headers.get("cache-control")).toContain("s-maxage");
  });

  it("두 번째 요청은 메모리 캐시로 답하고 Yahoo를 다시 부르지 않는다", async () => {
    const last = Math.floor(Date.parse("2026-12-22T04:00:00Z") / 1000);
    const timestamps = Array.from({ length: 5 }, (_, i) => last - (4 - i) * 86_400);
    const closes = timestamps.map((_, i) => 50 + i);
    const fetchMock = vi.fn(async () => json(yahooChart(timestamps, closes)));
    vi.stubGlobal("fetch", fetchMock);

    const { GET } = await import("./route");
    const first = await GET(request("symbol=AAPL&timeframe=1Y", "198.51.100.8"));
    await first.json();
    const second = await GET(request("symbol=AAPL&timeframe=1Y", "198.51.100.8"));
    const body = (await second.json()) as { cached: boolean };
    expect(body.cached).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("봉이 2개 미만이면 ok:false로 비우고 CDN에 붙이지 않는다", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json(yahooChart([1_797_912_000], [7420]))));
    const { GET } = await import("./route");
    const res = await GET(request("symbol=ES%3DF&timeframe=6H", "198.51.100.9"));
    const body = (await res.json()) as { ok: boolean; points: unknown[]; error?: string };
    expect(body.ok).toBe(false);
    expect(body.points).toEqual([]);
    expect(body.error).toContain("2개 미만");
    expect(res.headers.get("cache-control")).toContain("no-store");
  });

  it("허용 목록 밖 심볼과 모르는 기간은 400으로 거절한다 — 임의 심볼 프록시 방지", async () => {
    const { GET } = await import("./route");
    const unknown = await GET(request("symbol=EVIL&timeframe=1Y", "198.51.100.10"));
    expect(unknown.status).toBe(400);
    expect(((await unknown.json()) as { error: string }).error).toBe("unknown_symbol");

    const badTf = await GET(request("symbol=ES%3DF&timeframe=2Y", "198.51.100.10"));
    expect(badTf.status).toBe(400);
  });
});
