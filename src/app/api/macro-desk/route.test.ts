import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/apiRouteLog", () => ({ logApiRoute: vi.fn() }));

/**
 * GET /api/macro-desk — 공개 캐시 헤더, 30분 메모리 캐시, 부분 실패, 전체 실패.
 */

const WALCL: Array<[string, number]> = [
  ["2026-12-02", 6_600_000],
  ["2026-12-09", 6_580_000],
  ["2026-12-16", 6_600_000],
];
const HY_OAS: Array<[string, number]> = [
  ["2026-12-15", 3.91],
  ["2026-12-16", 3.89],
  ["2026-12-17", 3.71],
];
const T10Y2Y: Array<[string, number]> = [
  ["2026-12-16", 0.19],
  ["2026-12-17", 0.18],
  ["2026-12-18", 0.17],
];
const DFII10: Array<[string, number]> = [
  ["2026-12-15", 2.77],
  ["2026-12-16", 2.81],
  ["2026-12-17", 2.86],
];
const T10YIE: Array<[string, number]> = [
  ["2026-12-16", 2.09],
  ["2026-12-17", 2.13],
  ["2026-12-18", 2.14],
];
const MOVE: Array<[string, number]> = [
  ["2026-12-15", 88.3],
  ["2026-12-16", 86.2],
  ["2026-12-17", 87.04],
];
const COPPER: Array<[string, number]> = [
  ["2026-11-10", 5.3],
  ["2026-12-16", 5.47],
  ["2026-12-17", 5.466],
];
const GOLD: Array<[string, number]> = [
  ["2026-11-10", 3620.0],
  ["2026-12-16", 3672.9],
  ["2026-12-17", 3675.1],
];
const TGA: Array<[string, number]> = [
  ["2026-12-10", 920_000],
  ["2026-12-16", 910_000],
  ["2026-12-17", 900_000],
];
const RRP: Array<[string, number]> = [
  ["2026-12-10", 1.8],
  ["2026-12-17", 0.6],
  ["2026-12-18", 0.5],
];

type Handler = (url: string) => Response | Promise<Response>;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function csv(id: string, rows: Array<[string, number]>): Response {
  const text = `observation_date,${id}\n${rows.map(([d, v]) => `${d},${v}`).join("\n")}`;
  return new Response(text, { status: 200, headers: { "content-type": "text/csv" } });
}

function yahoo(rows: Array<[string, number]>): Response {
  return json({
    chart: {
      result: [
        {
          meta: {},
          timestamp: rows.map(([d]) => Math.floor(Date.parse(`${d}T00:00:00Z`) / 1000)),
          indicators: { quote: [{ close: rows.map(([, v]) => v) }] },
        },
      ],
      error: null,
    },
  });
}

function stubFetch(overrides: { failAll?: boolean; failMove?: boolean } = {}) {
  const handler: Handler = (url) => {
    if (overrides.failAll) return new Response("down", { status: 500 });
    if (url.startsWith("https://fred.stlouisfed.org/graph/fredgraph.csv")) {
      const id = new URL(url).searchParams.get("id");
      if (id === "WALCL") return csv("WALCL", WALCL);
      if (id === "BAMLH0A0HYM2") return csv("BAMLH0A0HYM2", HY_OAS);
      if (id === "T10Y2Y") return csv("T10Y2Y", T10Y2Y);
      if (id === "DFII10") return csv("DFII10", DFII10);
      if (id === "T10YIE") return csv("T10YIE", T10YIE);
      return new Response("not found", { status: 404 });
    }
    if (url.startsWith("https://query1.finance.yahoo.com/v8/finance/chart/")) {
      const symbol = decodeURIComponent(url.split("/chart/")[1]!.split("?")[0]!);
      if (symbol === "^MOVE") {
        return overrides.failMove ? new Response("down", { status: 502 }) : yahoo(MOVE);
      }
      if (symbol === "HG=F") return yahoo(COPPER);
      if (symbol === "GC=F") return yahoo(GOLD);
      return new Response("not found", { status: 404 });
    }
    if (url.includes("api.fiscaldata.treasury.gov")) {
      return json({
        data: TGA.map(([date, value]) => ({
          record_date: date,
          account_type: "Treasury General Account (TGA) Closing Balance",
          close_today_bal: "null",
          open_today_bal: String(value),
        })),
      });
    }
    if (url.includes("markets.newyorkfed.org")) {
      return json({
        repo: {
          operations: RRP.map(([date, bn]) => ({
            operationDate: date,
            operationType: "Reverse Repo",
            totalAmtAccepted: bn * 1_000_000_000,
          })),
        },
      });
    }
    return new Response("not found", { status: 404 });
  };
  const fn = vi.fn(async (input: RequestInfo | URL) => handler(String(input)));
  vi.stubGlobal("fetch", fn);
  return fn;
}

const REQUEST = new Request("https://conflict-view.vercel.app/api/macro-desk", {
  headers: { "x-forwarded-for": "198.51.100.7" },
});

type RouteBody = {
  ok: boolean;
  cached: boolean;
  indicators: Array<{
    id: string;
    ok: boolean;
    series: Array<{ sourceId: string; ok: boolean; value: number | null; unit: string }>;
    ladders: unknown[];
    regime: { id: string } | null;
    secondaryRegime: { id: string } | null;
  }>;
  sources: Array<{ id: string; ok: boolean; error?: string }>;
  error?: string;
};

describe("GET /api/macro-desk", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it("열 개 원천이 답하면 네 지표와 공개 캐시 헤더를 준다", async () => {
    stubFetch();
    const { GET } = await import("./route");
    const res = await GET(REQUEST);
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("public");
    expect(res.headers.get("Cache-Control")).toContain("s-maxage=600");

    const body = (await res.json()) as RouteBody;
    expect(body.ok).toBe(true);
    expect(body.cached).toBe(false);
    expect(body.indicators.map((i) => i.id)).toEqual(["liquidity", "risk", "curve", "inflation"]);
    expect(body.indicators.every((i) => i.ok)).toBe(true);
    expect(body.sources).toHaveLength(10);
    expect(body.sources.every((s) => s.ok)).toBe(true);

    const liquidity = body.indicators[0]!;
    const net = liquidity.series.find((s) => s.sourceId === "derived-net-liquidity")!;
    expect(net.ok).toBe(true);
    // 2026-12-18 기준: WALCL 6.60T − TGA 0.900T − RRP 0.0005T = 5.6995 → 5.70
    expect(net.value).toBe(5.7);
    expect(net.unit).toBe("usd_tn");
    expect(liquidity.ladders).toHaveLength(1);

    expect(body.indicators[1]!.regime?.id).toBe("calm");
    expect(body.indicators[2]!.regime?.id).toBe("normal");
    expect(body.indicators[2]!.secondaryRegime?.id).toBe("restrictive");
    expect(body.indicators[3]!.regime?.id).toBe("contained");
  });

  it("30분 안의 다음 요청은 캐시에서 답하고 바깥으로 다시 나가지 않는다", async () => {
    const fetchMock = stubFetch();
    const { GET } = await import("./route");
    await GET(REQUEST);
    const afterFirst = fetchMock.mock.calls.length;
    expect(afterFirst).toBe(10);

    const res = await GET(REQUEST);
    const body = (await res.json()) as RouteBody;
    expect(body.ok).toBe(true);
    expect(body.cached).toBe(true);
    expect(fetchMock.mock.calls.length).toBe(afterFirst);
  });

  it("한 원천이 실패하면 그 계열만 ok:false이고 공개 캐시 헤더는 그대로 준다", async () => {
    stubFetch({ failMove: true });
    const { GET } = await import("./route");
    const res = await GET(REQUEST);
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("public");

    const body = (await res.json()) as RouteBody;
    expect(body.ok).toBe(true);
    const risk = body.indicators[1]!;
    expect(risk.series.find((s) => s.sourceId === "yahoo-move")!.ok).toBe(false);
    expect(risk.series.find((s) => s.sourceId === "fred-hy-oas")!.ok).toBe(true);
    expect(body.sources.find((s) => s.id === "yahoo-move")?.ok).toBe(false);
    expect(body.sources.find((s) => s.id === "yahoo-move")?.error).toBeTruthy();
  });

  it("timeframe=3Y는 그 구간 이력을 따로 받아 캐시하고, 기본 캐시와 섞지 않는다", async () => {
    const fetchMock = stubFetch();
    const { GET } = await import("./route");
    const baseRes = await GET(REQUEST);
    const baseBody = (await baseRes.json()) as RouteBody & { timeframe?: string };
    expect(baseBody.timeframe).toBeUndefined();
    const afterBase = fetchMock.mock.calls.length;
    expect(afterBase).toBe(10);

    const longRequest = new Request("https://conflict-view.vercel.app/api/macro-desk?timeframe=3Y", {
      headers: { "x-forwarded-for": "198.51.100.7" },
    });
    const longRes = await GET(longRequest);
    expect(longRes.status).toBe(200);
    const longBody = (await longRes.json()) as RouteBody & { timeframe?: string };
    expect(longBody.ok).toBe(true);
    expect(longBody.timeframe).toBe("3Y");
    expect(longBody.cached).toBe(false);
    expect(fetchMock.mock.calls.length).toBeGreaterThan(afterBase);
    const calledUrls = fetchMock.mock.calls.map((call) => String((call as unknown[])[0]));
    expect(calledUrls.some((u) => u.includes("cosd=2023-"))).toBe(true);
    expect(calledUrls.some((u) => u.includes("page%5Bsize%5D=5000"))).toBe(true);
    expect(calledUrls.some((u) => u.includes("period1="))).toBe(true);

    const cachedRes = await GET(longRequest);
    const cachedBody = (await cachedRes.json()) as RouteBody & { cached: boolean };
    expect(cachedBody.cached).toBe(true);
  });

  it("모르는 기간(2Y)은 400으로 거절한다", async () => {
    stubFetch();
    const { GET } = await import("./route");
    const res = await GET(
      new Request("https://conflict-view.vercel.app/api/macro-desk?timeframe=2Y", {
        headers: { "x-forwarded-for": "198.51.100.7" },
      }),
    );
    expect(res.status).toBe(400);
  });

  it("전부 실패하면 ok:false이고 CDN에 붙이지 않는다(no-store)", async () => {
    stubFetch({ failAll: true });
    const { GET } = await import("./route");
    const res = await GET(REQUEST);
    expect(res.headers.get("Cache-Control")).toContain("no-store");

    const body = (await res.json()) as RouteBody;
    expect(body.ok).toBe(false);
    expect(body.indicators.every((i) => !i.ok)).toBe(true);
    expect(body.indicators.every((i) => i.ladders.length === 0)).toBe(true);
    expect(body.sources.every((s) => !s.ok)).toBe(true);
  });
});
