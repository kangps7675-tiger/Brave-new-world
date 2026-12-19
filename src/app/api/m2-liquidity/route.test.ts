import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/apiRouteLog", () => ({ logApiRoute: vi.fn() }));

/**
 * GET /api/m2-liquidity — 공개 캐시 헤더, 6시간 메모리 캐시, 부분 실패(주간만 없음), 전체 실패.
 */

const MONTHS = [
  "2025-01-01",
  "2025-02-01",
  "2025-03-01",
  "2025-04-01",
  "2025-05-01",
  "2025-06-01",
  "2025-07-01",
  "2025-08-01",
  "2025-09-01",
  "2025-10-01",
  "2025-11-01",
  "2025-12-01",
  "2026-01-01",
  "2026-02-01",
  "2026-03-01",
];
const VALUES = [19000, 19500, 21000, 20000, 20100, 20200, 20300, 20400, 20500, 20600, 20700, 22000, 22500, 23000, 23100];

const M2SL_CSV = ["observation_date,M2SL", ...MONTHS.map((date, i) => `${date},${VALUES[i]}.0`)].join("\n");
const WM2NS_CSV = ["observation_date,WM2NS", "2026-02-09,22950.5", "2026-02-16,23012.5"].join("\n");

function csv(text: string, status = 200): Response {
  return new Response(text, { status, headers: { "content-type": "text/csv; charset=utf-8" } });
}

function stubFetch(handlers: { m2sl?: () => Response; wm2ns?: () => Response } = {}) {
  const fn = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("id=M2SL")) return handlers.m2sl ? handlers.m2sl() : csv(M2SL_CSV);
    if (url.includes("id=WM2NS")) return handlers.wm2ns ? handlers.wm2ns() : csv(WM2NS_CSV);
    return new Response("not found", { status: 404 });
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

const REQUEST = new Request("https://conflict-view.vercel.app/api/m2-liquidity", {
  headers: { "x-forwarded-for": "198.51.100.1" },
});

function freshRequest(ip: string): Request {
  return new Request("https://conflict-view.vercel.app/api/m2-liquidity", {
    headers: { "x-forwarded-for": ip },
  });
}

describe("GET /api/m2-liquidity", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("FRED_API_KEY", "");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it("M2SL·WM2NS CSV를 읽어 최신값·YoY·3개월 연환산·24점 이하 시리즈와 공개 캐시 헤더를 준다", async () => {
    stubFetch();
    const { GET } = await import("./route");
    const res = await GET(REQUEST);
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("public");
    expect(res.headers.get("Cache-Control")).toContain("s-maxage=3600");

    const body = (await res.json()) as {
      ok: boolean;
      cached: boolean;
      source: string;
      latest: { valueTrillion: number; valueBn: number; date: string };
      yoyPct: number;
      impulse3mAnnualizedPct: number;
      series: Array<{ date: string; valueTrillion: number }>;
      sparkline: number[];
      weekly: { ok: boolean; latestTrillion: number | null };
      sources: Array<{ id: string; ok: boolean; via: string }>;
    };
    expect(body.ok).toBe(true);
    expect(body.cached).toBe(false);
    expect(body.source).toBe("fred-csv");
    expect(body.latest).toEqual({ valueTrillion: 23.1, valueBn: 23100, date: "2026-03-01" });
    expect(body.yoyPct).toBe(10);
    expect(body.impulse3mAnnualizedPct).toBe(21.55);
    expect(body.series).toHaveLength(15);
    expect(body.series[body.series.length - 1]!.valueTrillion).toBe(23.1);
    expect(body.sparkline.length).toBe(15);
    expect(body.weekly.ok).toBe(true);
    expect(body.weekly.latestTrillion).toBe(23.013);
    expect(body.sources).toEqual([
      { id: "m2sl", ok: true, via: "fred-csv" },
      { id: "wm2ns", ok: true, via: "fred-csv" },
    ]);
  });

  it("6시간 안의 다음 요청은 캐시에서 답하고 바깥으로 다시 나가지 않는다", async () => {
    const fetchMock = stubFetch();
    const { GET } = await import("./route");
    await GET(freshRequest("198.51.100.2"));
    const afterFirst = fetchMock.mock.calls.length;
    expect(afterFirst).toBe(2);

    const res = await GET(freshRequest("198.51.100.3"));
    const body = (await res.json()) as { ok: boolean; cached: boolean };
    expect(body.ok).toBe(true);
    expect(body.cached).toBe(true);
    expect(fetchMock.mock.calls.length).toBe(afterFirst);
    expect(res.headers.get("Cache-Control")).toContain("s-maxage=3600");
  });

  it("주간(WM2NS)만 실패하면 월간은 그대로 ok이고 주간만 ok:false다", async () => {
    stubFetch({ wm2ns: () => new Response("denied", { status: 403 }) });
    const { GET } = await import("./route");
    const res = await GET(freshRequest("198.51.100.4"));
    expect(res.headers.get("Cache-Control")).toContain("public");
    const body = (await res.json()) as {
      ok: boolean;
      latest: { valueTrillion: number };
      weekly: { ok: boolean; latestTrillion: number | null };
      sources: Array<{ id: string; ok: boolean }>;
    };
    expect(body.ok).toBe(true);
    expect(body.latest.valueTrillion).toBe(23.1);
    expect(body.weekly.ok).toBe(false);
    expect(body.weekly.latestTrillion).toBeNull();
    expect(body.sources.find((source) => source.id === "wm2ns")?.ok).toBe(false);
  });

  it("M2SL을 못 받으면 ok:false이고 CDN에 붙이지 않는다(no-store)", async () => {
    stubFetch({
      m2sl: () => new Response("boom", { status: 503 }),
      wm2ns: () => new Response("boom", { status: 503 }),
    });
    const { GET } = await import("./route");
    const res = await GET(freshRequest("198.51.100.5"));
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    const body = (await res.json()) as {
      ok: boolean;
      latest: unknown;
      yoyPct: unknown;
      series: unknown[];
      sources: Array<{ id: string; ok: boolean }>;
      error?: string;
    };
    expect(body.ok).toBe(false);
    expect(body.latest).toBeNull();
    expect(body.yoyPct).toBeNull();
    expect(body.series).toEqual([]);
    expect(body.sources.every((source) => !source.ok)).toBe(true);
    expect(body.error).toBeTruthy();
  });
});
