import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SOFR_API_URL, TGA_API_URL } from "@/lib/dollarLiquidity";

vi.mock("@/lib/apiRouteLog", () => ({ logApiRoute: vi.fn() }));

/**
 * GET /api/dollar-liquidity — 공개 캐시 헤더, 30분 메모리 캐시, 부분 실패, 전체 실패.
 */

const TGA_BODY = {
  data: [
    {
      record_date: "2026-12-16",
      account_type: "Treasury General Account (TGA) Closing Balance",
      close_today_bal: "null",
      open_today_bal: "924399",
    },
    {
      record_date: "2026-12-15",
      account_type: "Treasury General Account (TGA) Closing Balance",
      close_today_bal: "null",
      open_today_bal: "935705",
    },
    {
      record_date: "2026-12-09",
      account_type: "Treasury General Account (TGA) Closing Balance",
      close_today_bal: "null",
      open_today_bal: "823025",
    },
  ],
};

const RRP_BODY = {
  repo: {
    operations: [
      { operationDate: "2026-12-17", operationType: "Reverse Repo", totalAmtAccepted: 19_502_000_000 },
      { operationDate: "2026-12-16", operationType: "Reverse Repo", totalAmtAccepted: 9_871_000_000 },
      { operationDate: "2026-12-10", operationType: "Reverse Repo", totalAmtAccepted: 2_645_000_000 },
      { operationDate: "2026-12-09", operationType: "Reverse Repo", totalAmtAccepted: 2_000_000_000 },
    ],
  },
};

const SOFR_BODY = {
  refRates: [
    { effectiveDate: "2026-12-17", type: "SOFR", percentRate: 4.17 },
    { effectiveDate: "2026-12-16", type: "SOFR", percentRate: 4.18 },
    { effectiveDate: "2026-12-10", type: "SOFR", percentRate: 4.15 },
  ],
};

type Handler = (url: string) => Response | Promise<Response>;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function stubFetch(overrides: { tga?: Handler; rrp?: Handler; sofr?: Handler } = {}) {
  const fn = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url === TGA_API_URL) return overrides.tga ? overrides.tga(url) : json(TGA_BODY);
    if (url === SOFR_API_URL) return overrides.sofr ? overrides.sofr(url) : json(SOFR_BODY);
    if (url.startsWith("https://markets.newyorkfed.org/api/rp/reverserepo/")) {
      return overrides.rrp ? overrides.rrp(url) : json(RRP_BODY);
    }
    return new Response("not found", { status: 404 });
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

const REQUEST = new Request("https://conflict-view.vercel.app/api/dollar-liquidity", {
  headers: { "x-forwarded-for": "198.51.100.1" },
});

describe("GET /api/dollar-liquidity", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it("세 원천이 답하면 최신값·변화·순유동성 방향과 공개 캐시 헤더를 준다", async () => {
    stubFetch();
    const { GET } = await import("./route");
    const res = await GET(REQUEST);
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("public");
    expect(res.headers.get("Cache-Control")).toContain("s-maxage=600");
    const body = (await res.json()) as {
      ok: boolean;
      cached: boolean;
      tga: { value: number; change: number; weeklyChange: number };
      rrp: { value: number };
      sofr: { value: number };
      net: { direction: string; weeklyDrainBn: number; date?: string };
      sources: Array<{ id: string; ok: boolean }>;
    };
    expect(body.ok).toBe(true);
    expect(body.cached).toBe(false);
    expect(body.tga.value).toBe(924.399);
    expect(body.tga.change).toBe(-11.306);
    expect(body.tga.weeklyChange).toBe(101.374);
    expect(body.rrp.value).toBe(19.502);
    expect(body.sofr.value).toBe(4.17);
    // 공통 영업일 12-16 정렬: TGA(-11.306 + 101.374) · RRP(+7.226 + 7.871)
    expect(body.net.date).toBe("2026-12-16");
    expect(body.net.direction).toBe("drain");
    expect(body.net.weeklyDrainBn).toBe(109.245);
    expect(body.sources.every((s) => s.ok)).toBe(true);
  });

  it("30분 안의 다음 요청은 캐시에서 답하고 바깥으로 다시 나가지 않는다", async () => {
    const fetchMock = stubFetch();
    const { GET } = await import("./route");
    await GET(REQUEST);
    const afterFirst = fetchMock.mock.calls.length;
    expect(afterFirst).toBe(3);

    const res = await GET(REQUEST);
    const body = (await res.json()) as { ok: boolean; cached: boolean };
    expect(body.ok).toBe(true);
    expect(body.cached).toBe(true);
    expect(fetchMock.mock.calls.length).toBe(afterFirst);
  });

  it("한 원천이 실패하면 그 계열만 ok:false이고 공개 캐시 헤더는 그대로 준다", async () => {
    stubFetch({
      rrp: () => new Response("boom", { status: 502 }),
    });
    const { GET } = await import("./route");
    const res = await GET(REQUEST);
    expect(res.headers.get("Cache-Control")).toContain("public");
    const body = (await res.json()) as {
      ok: boolean;
      rrp: { ok: boolean; value: number | null };
      net: { ok: boolean; direction: string | null };
      sources: Array<{ id: string; ok: boolean }>;
    };
    expect(body.ok).toBe(true);
    expect(body.rrp.ok).toBe(false);
    expect(body.rrp.value).toBeNull();
    expect(body.net.ok).toBe(false);
    expect(body.net.direction).toBeNull();
    expect(body.sources.find((s) => s.id === "nyfed-rrp")?.ok).toBe(false);
  });

  it("셋 다 실패하면 ok:false이고 CDN에 붙이지 않는다(no-store)", async () => {
    stubFetch({
      tga: () => {
        throw new Error("network down");
      },
      rrp: () => {
        throw new Error("network down");
      },
      sofr: () => {
        throw new Error("network down");
      },
    });
    const { GET } = await import("./route");
    const res = await GET(REQUEST);
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    const body = (await res.json()) as {
      ok: boolean;
      tga: { ok: boolean; value: number | null };
      net: { ok: boolean };
    };
    expect(body.ok).toBe(false);
    expect(body.tga.ok).toBe(false);
    expect(body.tga.value).toBeNull();
    expect(body.net.ok).toBe(false);
  });
});
