import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SEC_COMPANIES } from "@/lib/secFilings";

vi.mock("@/lib/apiRouteLog", () => ({ logApiRoute: vi.fn() }));

/**
 * GET /api/sec-filings — 공개 캐시 헤더, 10분 메모리 캐시, 부분 실패, 전체 실패 시 빈 배열.
 */

function submissions(cik: string): Response {
  const company = SEC_COMPANIES.find((c) => c.cik === cik);
  const form = company?.ticker === "TSM" ? "6-K" : "8-K";
  return new Response(
    JSON.stringify({
      filings: {
        recent: {
          accessionNumber: [`0000000000-26-0000${String(SEC_COMPANIES.findIndex((c) => c.cik === cik) + 10)}`],
          filingDate: ["2026-12-01"],
          reportDate: ["2026-12-01"],
          acceptanceDateTime: ["2026-12-01T12:00:00.000Z"],
          form: [form],
          items: [form === "8-K" ? "2.02,9.01" : ""],
          primaryDocument: ["doc.htm"],
        },
      },
    }),
    { status: 200, headers: { "content-type": "application/json" } },
  );
}

function stubSecFetch(options: { fail?: (cik: string) => boolean } = {}) {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    const match = url.match(/data\.sec\.gov\/submissions\/CIK(\d{10})\.json$/);
    if (!match) return new Response("not found", { status: 404 });
    if (options.fail?.(match[1]!)) return new Response("rate limited", { status: 429 });
    return submissions(match[1]!);
  });
}

describe("GET /api/sec-filings", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.doUnmock("@/lib/secFilings");
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it("8개 회사가 답하면 ok:true, 항목, 공개 캐시 헤더를 준다", async () => {
    vi.stubGlobal("fetch", stubSecFetch());
    const { GET } = await import("./route");
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("public");
    expect(res.headers.get("Cache-Control")).toContain("s-maxage=300");
    const body = (await res.json()) as {
      ok: boolean;
      cached: boolean;
      items: Array<{ ticker: string; form: string }>;
      sources: Array<{ ticker: string; ok: boolean; count: number }>;
    };
    expect(body.ok).toBe(true);
    expect(body.cached).toBe(false);
    expect(body.items).toHaveLength(SEC_COMPANIES.length);
    expect(new Set(body.items.map((item) => item.ticker))).toEqual(
      new Set(SEC_COMPANIES.map((c) => c.ticker)),
    );
    expect(body.items.find((item) => item.ticker === "TSM")?.form).toBe("6-K");
    expect(body.sources.every((source) => source.ok && source.count === 1)).toBe(true);
  });

  it("10분 안의 다음 요청은 캐시에서 답하고 바깥으로 다시 나가지 않는다", async () => {
    const fn = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      const match = url.match(/CIK(\d{10})\.json$/);
      if (!match) return new Response("not found", { status: 404 });
      return submissions(match[1]!);
    });
    vi.stubGlobal("fetch", fn);
    const { GET } = await import("./route");
    await GET();
    const afterFirst = fn.mock.calls.length;
    expect(afterFirst).toBe(SEC_COMPANIES.length);

    const res = await GET();
    const body = (await res.json()) as { ok: boolean; cached: boolean; items: unknown[] };
    expect(body.ok).toBe(true);
    expect(body.cached).toBe(true);
    expect(body.items).toHaveLength(SEC_COMPANIES.length);
    expect(fn.mock.calls.length).toBe(afterFirst);
  });

  it("한 회사가 실패해도 나머지를 싣고 공개 캐시 헤더를 준다", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        const match = url.match(/CIK(\d{10})\.json$/);
        if (!match) return new Response("not found", { status: 404 });
        if (match[1] === "0000050863") return new Response("rate limited", { status: 429 });
        return submissions(match[1]!);
      }),
    );
    const { GET } = await import("./route");
    const res = await GET();
    expect(res.headers.get("Cache-Control")).toContain("public");
    const body = (await res.json()) as {
      ok: boolean;
      items: Array<{ ticker: string }>;
      sources: Array<{ ticker: string; ok: boolean; count: number; error?: string }>;
    };
    expect(body.ok).toBe(true);
    expect(body.items.map((item) => item.ticker)).not.toContain("INTC");
    expect(body.items.some((item) => item.ticker === "LMT")).toBe(true);
    expect(body.sources.find((source) => source.ticker === "INTC")).toMatchObject({
      ok: false,
      count: 0,
      error: "http_429",
    });
  });

  it("전부 실패하면 ok:false와 빈 배열, no-store 헤더다 — 성공을 캐시하지도 않는다", async () => {
    const fn = vi.fn(async () => new Response("down", { status: 503 }));
    vi.stubGlobal("fetch", fn);
    const { GET } = await import("./route");
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    const body = (await res.json()) as {
      ok: boolean;
      cached: boolean;
      items: unknown[];
      sources: Array<{ ok: boolean; count: number }>;
    };
    expect(body.ok).toBe(false);
    expect(body.cached).toBe(false);
    expect(body.items).toEqual([]);
    expect(body.sources).toHaveLength(SEC_COMPANIES.length);
    expect(body.sources.every((source) => !source.ok && source.count === 0)).toBe(true);

    const callsAfterFirst = fn.mock.calls.length;
    const res2 = await GET();
    const body2 = (await res2.json()) as { ok: boolean; cached: boolean; items: unknown[] };
    expect(body2.cached).toBe(false);
    expect(body2.items).toEqual([]);
    expect(fn.mock.calls.length).toBeGreaterThan(callsAfterFirst);
  });

  it("예외가 나도 200 ok:false, 빈 배열, no-store로 답한다", async () => {
    vi.doMock("@/lib/secFilings", () => ({
      loadSecFilingsFeed: vi.fn(async () => {
        throw new Error("boom");
      }),
    }));
    const { GET } = await import("./route");
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    const body = (await res.json()) as { ok: boolean; items: unknown[]; error?: string; cached: boolean };
    expect(body.ok).toBe(false);
    expect(body.items).toEqual([]);
    expect(body.cached).toBe(false);
    expect(body.error).toBeTruthy();
  });
});
