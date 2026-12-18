import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildLegacyCotApiUrl, buildLeveragedCotApiUrl } from "@/lib/cftcCot";

vi.mock("@/lib/apiRouteLog", () => ({ logApiRoute: vi.fn() }));

/**
 * GET /api/cftc-cot — 공개 캐시 헤더, 6시간 메모리 캐시, 부분 실패, 전체 실패.
 */

function rows(
  code: string,
  nets: number[],
  keys: { long: string; short: string },
  extra: Record<string, string> = {},
): Record<string, string>[] {
  const short = 50_000;
  return nets.map((net, index) => {
    const day = new Date(Date.UTC(2026, 11, 14) - (nets.length - 1 - index) * 7 * 86_400_000);
    return {
      report_date_as_yyyy_mm_dd: `${day.toISOString().slice(0, 10)}T00:00:00.000`,
      cftc_contract_market_code: code,
      [keys.long]: String(short + net),
      [keys.short]: String(short),
      ...extra,
    };
  });
}

const LEGACY_BODY = [
  ...rows("067651", Array.from({ length: 30 }, (_, i) => i - 15), {
    long: "noncomm_positions_long_all",
    short: "noncomm_positions_short_all",
  }, { open_interest_all: "1846367" }),
  ...rows("088691", Array.from({ length: 30 }, (_, i) => 20 - i), {
    long: "noncomm_positions_long_all",
    short: "noncomm_positions_short_all",
  }, { open_interest_all: "364820" }),
];

const LEVERAGED_BODY = [
  ...rows("067651", Array.from({ length: 30 }, (_, i) => i - 15), {
    long: "m_money_positions_long_all",
    short: "m_money_positions_short_all",
  }),
];

type Handler = () => Response;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function stubFetch(overrides: { legacy?: Handler; leveraged?: Handler } = {}) {
  const fn = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url === buildLegacyCotApiUrl()) return overrides.legacy ? overrides.legacy() : json(LEGACY_BODY);
    if (url === buildLeveragedCotApiUrl()) return overrides.leveraged ? overrides.leveraged() : json(LEVERAGED_BODY);
    return new Response("not found", { status: 404 });
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

const REQUEST = new Request("https://conflict-view.vercel.app/api/cftc-cot", {
  headers: { "x-forwarded-for": "198.51.100.2" },
});

describe("GET /api/cftc-cot", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it("두 보고서가 답하면 시장별 순포지션·백분위와 공개 캐시 헤더를 준다", async () => {
    stubFetch();
    const { GET } = await import("./route");
    const res = await GET(REQUEST);
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("public");
    expect(res.headers.get("Cache-Control")).toContain("s-maxage=3600");
    const body = (await res.json()) as {
      ok: boolean;
      cached: boolean;
      reportDate: string;
      markets: Array<{
        id: string;
        nonCommercial: { net: number; percentile: number; zone: string };
        leveraged: { net: number } | null;
      }>;
      sources: Array<{ id: string; ok: boolean }>;
    };
    expect(body.ok).toBe(true);
    expect(body.cached).toBe(false);
    expect(body.reportDate).toBe("2026-12-14");
    expect(body.markets.map((m) => m.id)).toEqual(["wti", "gold"]);
    const gold = body.markets.find((m) => m.id === "gold")!;
    expect(gold.nonCommercial.zone).toBe("short-extreme");
    expect(body.markets.find((m) => m.id === "wti")!.leveraged?.net).toBe(14);
    expect(body.sources.every((s) => s.ok)).toBe(true);
  });

  it("6시간 안의 다음 요청은 캐시에서 답하고 바깥으로 다시 나가지 않는다", async () => {
    const fetchMock = stubFetch();
    const { GET } = await import("./route");
    await GET(REQUEST);
    const afterFirst = fetchMock.mock.calls.length;
    expect(afterFirst).toBe(2);

    const res = await GET(REQUEST);
    const body = (await res.json()) as { ok: boolean; cached: boolean };
    expect(body.ok).toBe(true);
    expect(body.cached).toBe(true);
    expect(fetchMock.mock.calls.length).toBe(afterFirst);
  });

  it("관리형 머니 보고서만 실패하면 시장 목록은 싣고 그 원천만 ok:false다", async () => {
    stubFetch({ leveraged: () => new Response("boom", { status: 503 }) });
    const { GET } = await import("./route");
    const res = await GET(REQUEST);
    expect(res.headers.get("Cache-Control")).toContain("public");
    const body = (await res.json()) as {
      ok: boolean;
      markets: Array<{ leveraged: unknown }>;
      sources: Array<{ id: string; ok: boolean }>;
    };
    expect(body.ok).toBe(true);
    expect(body.markets).toHaveLength(2);
    expect(body.markets.every((m) => m.leveraged == null)).toBe(true);
    expect(body.sources.find((s) => s.id === "cftc-disaggregated")?.ok).toBe(false);
  });

  it("비상업 보고서가 실패하면 ok:false·빈 목록이고 CDN에 붙이지 않는다(no-store)", async () => {
    stubFetch({
      legacy: () => {
        throw new Error("network down");
      },
    });
    const { GET } = await import("./route");
    const res = await GET(REQUEST);
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    const body = (await res.json()) as { ok: boolean; markets: unknown[] };
    expect(body.ok).toBe(false);
    expect(body.markets).toEqual([]);
  });
});
