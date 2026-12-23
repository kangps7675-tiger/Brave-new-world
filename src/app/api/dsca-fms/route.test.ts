import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DSCA_DIRECT_URL } from "@/lib/dscaFms";

vi.mock("@/lib/apiRouteLog", () => ({ logApiRoute: vi.fn() }));

/**
 * GET /api/dsca-fms — 공개 캐시 헤더, 10분 메모리 캐시, 실패 시 빈 배열(지어내지 않음).
 */

const RAW_URL = "https://www.federalregister.gov/documents/full_text/text/2026/11/20/2026-23656.txt";
const HTML_URL =
  "https://www.federalregister.gov/documents/2026/11/20/2026-23656/arms-sales-notification";

const RAW_TEXT = `<pre>
[Transmittal No. 26-103]

Notice of Proposed Issuance of Letter of Offer Pursuant to Section 
36(b)(1) of the Arms Export Control Act, as amended
    (i) Prospective Purchaser: Government of Australia
    (ii) Total Estimated Value:
  TOTAL.................................  $300 million

    (iii) Description and Quantity or Quantities of Articles or Services under Consideration for Purchase:
    (iv) Military Department: Navy (AT-P-FBT)
    (viii) Date Report Delivered to Congress: October 8, 2026

POLICY JUSTIFICATION

Australia--Tomahawk Capability Development
</pre>`;

function stubDscaFetch(options: { searchStatus?: number; directStatus?: number } = {}) {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url === DSCA_DIRECT_URL) {
      return new Response("Access Denied", { status: options.directStatus ?? 403 });
    }
    if (url.includes("federalregister.gov/api/v1/documents.json")) {
      if (options.searchStatus && options.searchStatus !== 200) {
        return new Response("upstream error", { status: options.searchStatus });
      }
      return new Response(
        JSON.stringify({
          results: [
            {
              document_number: "2026-23656",
              title: "Arms Sales Notification",
              publication_date: "2026-11-20",
              html_url: HTML_URL,
              raw_text_url: RAW_URL,
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    if (url === RAW_URL) return new Response(RAW_TEXT, { status: 200 });
    return new Response("not found", { status: 404 });
  });
}

describe("GET /api/dsca-fms", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.doUnmock("@/lib/dscaFms");
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it("연방관보 통보가 읽히면 ok:true, 항목, 공개 캐시 헤더를 주고 403을 sources에 남긴다", async () => {
    vi.stubGlobal("fetch", stubDscaFetch());
    const { GET } = await import("./route");
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("public");
    expect(res.headers.get("Cache-Control")).toContain("s-maxage=300");
    const body = (await res.json()) as {
      ok: boolean;
      cached: boolean;
      items: Array<{ id: string; country: string; valueUsd: number | null; sourceUrl: string }>;
      sources: Array<{ id: string; ok: boolean; httpStatus?: number }>;
    };
    expect(body.ok).toBe(true);
    expect(body.cached).toBe(false);
    expect(body.items).toHaveLength(1);
    expect(body.items[0]).toMatchObject({
      id: "2026-23656",
      country: "Australia",
      valueUsd: 300_000_000,
      sourceUrl: HTML_URL,
    });
    expect(body.sources.find((s) => s.id === "dsca-direct")).toMatchObject({ ok: false, httpStatus: 403 });
    expect(body.sources.find((s) => s.id === "federal-register")).toMatchObject({ ok: true, count: 1 });
  });

  it("10분 안의 다음 요청은 캐시에서 답하고 바깥으로 다시 나가지 않는다", async () => {
    const fn = stubDscaFetch();
    vi.stubGlobal("fetch", fn);
    const { GET } = await import("./route");
    await GET();
    const afterFirst = fn.mock.calls.length;
    expect(afterFirst).toBeGreaterThan(0);

    const res = await GET();
    const body = (await res.json()) as { ok: boolean; cached: boolean; items: unknown[] };
    expect(body.ok).toBe(true);
    expect(body.cached).toBe(true);
    expect(body.items).toHaveLength(1);
    expect(fn.mock.calls.length).toBe(afterFirst);
  });

  it("연방관보가 실패하면 ok:false와 빈 배열, no-store 헤더다 — 통보를 지어내지 않는다", async () => {
    const fn = stubDscaFetch({ searchStatus: 503 });
    vi.stubGlobal("fetch", fn);
    const { GET } = await import("./route");
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    const body = (await res.json()) as {
      ok: boolean;
      cached: boolean;
      items: unknown[];
      sources: Array<{ id: string; ok: boolean }>;
    };
    expect(body.ok).toBe(false);
    expect(body.cached).toBe(false);
    expect(body.items).toEqual([]);
    expect(body.sources.find((s) => s.id === "federal-register")?.ok).toBe(false);

    const callsAfterFirst = fn.mock.calls.length;
    const res2 = await GET();
    const body2 = (await res2.json()) as { ok: boolean; cached: boolean; items: unknown[] };
    expect(body2.cached).toBe(false);
    expect(body2.items).toEqual([]);
    expect(fn.mock.calls.length).toBeGreaterThan(callsAfterFirst);
  });

  it("예외가 나도 200 ok:false, 빈 배열, no-store로 답한다", async () => {
    vi.doMock("@/lib/dscaFms", () => ({
      loadDscaFmsFeed: vi.fn(async () => {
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
