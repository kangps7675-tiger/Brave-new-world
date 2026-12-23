import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DOD_CONTRACTS_RSS_URL, USASPENDING_SEARCH_URL } from "@/lib/dodContracts";

vi.mock("@/lib/apiRouteLog", () => ({ logApiRoute: vi.fn() }));

/**
 * GET /api/dod-contracts — 공개 캐시 헤더, 10분 메모리 캐시, 본문 403이면 일자 공고만, RSS 실패면 ok:false.
 */

const ARTICLE_URL =
  "https://www.war.gov/News/Contracts/Contract/Article/4681998/contracts-for-dec-18-2026/";

const RSS_XML = `<rss version="2.0"><channel>
  <item>
    <title>Contracts for Dec. 18, 2026</title>
    <link>${ARTICLE_URL}</link>
    <description>Today's Department of War contracts valued at $7.5 million or more are now live on War.gov.</description>
    <pubDate>Fri, 18 Dec 2026 22:00:09 GMT</pubDate>
  </item>
</channel></rss>`;

const ARTICLE_HTML = `<div class="body">
  <p style="text-align: center;"><strong>NAVY</strong></p>
  <p>Bechtel Plant Machinery Inc., Monroeville, Pennsylvania, was awarded a $279,575,125 cost-plus-fixed-fee modification to previously awarded contract (N0002416C2106) for Naval Nuclear Propulsion Components.</p>
</div>`;

const USA_RESPONSE = {
  results: [
    {
      internal_id: 190376998,
      "Award ID": "N0001926F1211",
      "Recipient Name": "BAE SYSTEMS INFORMATION & ELECTRONIC SYSTEMS INTEGRATION INC",
      "Award Amount": 336_919_000,
      "Awarding Sub Agency": "Department of the Navy",
      "Contract Award Type": "DELIVERY ORDER",
      "Start Date": "2026-09-23",
      "End Date": "2028-11-30",
      "Base Obligation Date": "2026-09-23",
      Description: "REFERENCE SECTION A, FRP-15 SUMMARY",
      generated_internal_id: "CONT_AWD_N0001926F1211_9700_N0001925D0018_9700",
      PSC: { code: "1420", description: "GUIDED MISSILE COMPONENTS" },
    },
  ],
};

function stubFetch(options: { rssStatus?: number; articleStatus?: number; usa?: boolean } = {}) {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url === USASPENDING_SEARCH_URL) {
      if (!options.usa) return new Response("not found", { status: 404 });
      return new Response(JSON.stringify(USA_RESPONSE), { status: 200, headers: { "content-type": "application/json" } });
    }
    if (url === DOD_CONTRACTS_RSS_URL) {
      if (options.rssStatus && options.rssStatus !== 200) {
        return new Response("upstream error", { status: options.rssStatus });
      }
      return new Response(RSS_XML, { status: 200, headers: { "content-type": "text/xml" } });
    }
    if (url === ARTICLE_URL) {
      if (options.articleStatus && options.articleStatus !== 200) {
        return new Response("Access Denied", { status: options.articleStatus });
      }
      return new Response(ARTICLE_HTML, { status: 200, headers: { "content-type": "text/html" } });
    }
    return new Response("not found", { status: 404 });
  });
}

function req(ip = "203.0.113.10"): Request {
  return new Request("http://localhost/api/dod-contracts", { headers: { "x-real-ip": ip } });
}

describe("GET /api/dod-contracts", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it("RSS와 본문이 읽히면 계약 항목과 공개 캐시 헤더를 준다", async () => {
    vi.stubGlobal("fetch", stubFetch());
    const { GET } = await import("./route");
    const res = await GET(req("203.0.113.1"));
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("public");
    expect(res.headers.get("Cache-Control")).toContain("s-maxage=300");
    const body = (await res.json()) as {
      ok: boolean;
      cached: boolean;
      articleStatus: string;
      items: Array<{ articleId: string; contractor: string; amountUsd: number | null; systemKeywords: string[] }>;
      days: Array<{ articleId: string }>;
      sources: Array<{ id: string; ok: boolean }>;
    };
    expect(body.ok).toBe(true);
    expect(body.cached).toBe(false);
    expect(body.articleStatus).toBe("ok");
    expect(body.items).toHaveLength(1);
    expect(body.items[0]).toMatchObject({
      articleId: "4681998",
      contractor: "Bechtel Plant Machinery Inc.",
      amountUsd: 279_575_125,
    });
    expect(body.items[0]!.systemKeywords).toContain("nuclear propulsion");
    expect(body.days).toHaveLength(1);
    expect(body.sources.find((s) => s.id === "war-contracts-rss")).toMatchObject({ ok: true, count: 1 });
  });

  it("10분 안의 다음 요청은 캐시에서 답한다", async () => {
    const fn = stubFetch();
    vi.stubGlobal("fetch", fn);
    const { GET } = await import("./route");
    await GET(req("203.0.113.2"));
    const callsAfterFirst = fn.mock.calls.length;
    const res = await GET(req("203.0.113.3"));
    const body = (await res.json()) as { cached: boolean; items: unknown[] };
    expect(body.cached).toBe(true);
    expect(body.items).toHaveLength(1);
    expect(fn.mock.calls.length).toBe(callsAfterFirst);
  });

  it("본문이 403이면 ok:true지만 items는 비고 일자 공고만 남긴다 — 없는 계약을 지어내지 않는다", async () => {
    vi.stubGlobal("fetch", stubFetch({ articleStatus: 403 }));
    const { GET } = await import("./route");
    const res = await GET(req("203.0.113.4"));
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("public");
    const body = (await res.json()) as {
      ok: boolean;
      articleStatus: string;
      items: unknown[];
      days: Array<{ title: string }>;
      sources: Array<{ id: string; ok: boolean; httpStatus?: number }>;
    };
    expect(body.ok).toBe(true);
    expect(body.articleStatus).toBe("blocked");
    expect(body.items).toEqual([]);
    expect(body.days[0]!.title).toBe("Contracts for Dec. 18, 2026");
    expect(body.sources.find((s) => s.id === "war-contracts-article")).toMatchObject({ ok: false, httpStatus: 403 });
  });

  it("RSS가 실패하면 ok:false·빈 목록·no-store다", async () => {
    const fn = stubFetch({ rssStatus: 503 });
    vi.stubGlobal("fetch", fn);
    const { GET } = await import("./route");
    const res = await GET(req("203.0.113.5"));
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    const body = (await res.json()) as { ok: boolean; cached: boolean; items: unknown[]; days: unknown[] };
    expect(body.ok).toBe(false);
    expect(body.cached).toBe(false);
    expect(body.items).toEqual([]);
    expect(body.days).toEqual([]);

    const callsAfterFirst = fn.mock.calls.length;
    const res2 = await GET(req("203.0.113.6"));
    const body2 = (await res2.json()) as { cached: boolean };
    expect(body2.cached).toBe(false);
    expect(fn.mock.calls.length).toBeGreaterThan(callsAfterFirst);
  });

  it("USAspending이 열리면 usaspending 창·samGov api_key_missing·가드 문구를 함께 싣고, RSS가 죽어도 ok:true다", async () => {
    const prevKey = process.env.SAM_GOV_API_KEY;
    delete process.env.SAM_GOV_API_KEY;
    try {
      vi.stubGlobal("fetch", stubFetch({ rssStatus: 503, usa: true }));
      const { GET } = await import("./route");
      const res = await GET(req("203.0.113.7"));
      expect(res.status).toBe(200);
      expect(res.headers.get("Cache-Control")).toContain("public");
      const body = (await res.json()) as {
        ok: boolean;
        items: Array<{ sourceKind?: string; articleUrl: string; amountText: string; tickers?: string[] }>;
        usaspending: { available: boolean; ok: boolean; count: number; windowDays: number; widened: boolean };
        samGov: { available: boolean; ok: boolean; reason?: string; count: number; items: unknown[] };
        guardNote: { ko: string; en: string };
      };
      expect(body.ok).toBe(true);
      expect(body.items).toHaveLength(1);
      expect(body.items[0]).toMatchObject({
        sourceKind: "usaspending",
        articleUrl: "https://www.usaspending.gov/award/CONT_AWD_N0001926F1211_9700_N0001925D0018_9700",
        amountText: "$336,919,000",
        tickers: ["BAESY"],
      });
      expect(body.usaspending).toMatchObject({ available: true, ok: true, count: 1, windowDays: 30, widened: false });
      expect(body.samGov).toMatchObject({ available: false, ok: false, reason: "api_key_missing", count: 0, items: [] });
      expect(body.guardNote.ko).toBe("동시간대 확인된 계약 공시 · 원인 단정 아님");
    } finally {
      if (prevKey === undefined) delete process.env.SAM_GOV_API_KEY;
      else process.env.SAM_GOV_API_KEY = prevKey;
    }
  });

  it("한 IP에서 분당 30회를 넘기면 429로 막는다", async () => {
    vi.stubGlobal("fetch", stubFetch({ usa: true }));
    const { GET } = await import("./route");
    const req = () =>
      new Request("http://localhost/api/dod-contracts", { headers: { "x-real-ip": "203.0.113.77" } });
    let last: Response | null = null;
    for (let i = 0; i < 31; i += 1) {
      last = await GET(req());
      if (i < 30) expect(last.status).toBe(200);
    }
    expect(last!.status).toBe(429);
    const body = (await last!.json()) as { error: string };
    expect(body.error).toBe("rate_limited");
    expect(last!.headers.get("Retry-After")).toBeTruthy();
  });
});
