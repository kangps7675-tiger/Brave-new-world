import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { treasuryAuctionsApiUrl } from "@/lib/treasuryAuctions";

vi.mock("@/lib/apiRouteLog", () => ({ logApiRoute: vi.fn() }));

/**
 * GET /api/treasury-auctions — 공개 캐시 헤더, 30분 메모리 캐시, 빈 응답, 상류 실패.
 */

function row(over: Record<string, unknown>): Record<string, unknown> {
  return {
    auction_date: "2026-09-23",
    issue_date: "2026-09-30",
    security_type: "Note",
    security_term: "5-Year",
    original_security_term: "5-Year",
    cusip: "91282CRN3",
    high_yield: "5.0330",
    bid_to_cover_ratio: "2.210000",
    offering_amt: "70000000000",
    total_accepted: "80538513000",
    primary_dealer_accepted: "10990000000",
    indirect_bidder_accepted: "37837082000",
    direct_bidder_accepted: "20841600000",
    reopening: "No",
    floating_rate: "No",
    inflation_index_security: "No",
    ...over,
  };
}

const BODY = {
  data: [
    row({}),
    row({ auction_date: "2026-09-22", security_term: "2-Year", original_security_term: "2-Year", bid_to_cover_ratio: "2.630000", high_yield: "4.7870" }),
    row({ auction_date: "2026-10-07", security_type: "Note", security_term: "9-Year 10-Month", original_security_term: "10-Year", bid_to_cover_ratio: "2.770000", high_yield: "5.3000", reopening: "Yes" }),
    row({ auction_date: "2026-10-08", security_type: "Bond", security_term: "29-Year 10-Month", original_security_term: "30-Year", bid_to_cover_ratio: "2.540000", high_yield: "5.6180", reopening: "Yes" }),
  ],
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function stubFetch(handler: () => Response = () => json(BODY)) {
  const fn = vi.fn(async (input: RequestInfo | URL) => {
    if (String(input) === treasuryAuctionsApiUrl()) return handler();
    return new Response("not found", { status: 404 });
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

const REQUEST = new Request("https://crosscheckglobe.com/api/treasury-auctions", {
  headers: { "x-forwarded-for": "198.51.100.22" },
});

describe("GET /api/treasury-auctions", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it("입찰 결과가 있으면 만기별 값과 공개 캐시 헤더를 준다", async () => {
    stubFetch();
    const { GET } = await import("./route");
    const res = await GET(REQUEST);
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("public, s-maxage=1800, stale-while-revalidate=3600");
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.available).toBe(true);
    expect(body.cached).toBe(false);
    expect(body.auctions.map((a: { termId: string }) => a.termId)).toEqual(["2Y", "5Y", "10Y", "30Y"]);
    expect(body.weakCount).toBe(1);
    const y5 = body.auctions.find((a: { termId: string }) => a.termId === "5Y");
    expect(y5.weakDemand).toBe(true);
  });

  it("30분 안의 다음 요청은 캐시에서 답하고 바깥으로 다시 나가지 않는다", async () => {
    const fn = stubFetch();
    const { GET } = await import("./route");
    await GET(REQUEST);
    expect(fn).toHaveBeenCalledTimes(1);
    const second = await GET(REQUEST);
    expect(fn).toHaveBeenCalledTimes(1);
    const body = await second.json();
    expect(body.cached).toBe(true);
  });

  it("입찰이 하나도 없으면 no-store와 ok:false를 준다", async () => {
    stubFetch(() => json({ data: [] }));
    const { GET } = await import("./route");
    const res = await GET(new Request("https://crosscheckglobe.com/api/treasury-auctions"));
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.available).toBe(false);
    expect(body.auctions).toEqual([]);
  });

  it("상류가 500이어도 예외 대신 빈 응답과 no-store를 준다", async () => {
    stubFetch(() => new Response("err", { status: 500 }));
    const { GET } = await import("./route");
    const res = await GET(new Request("https://crosscheckglobe.com/api/treasury-auctions"));
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.error).toBeTruthy();
  });
});
