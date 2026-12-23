import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CORE_SECTOR_COMPANIES } from "@/lib/companyNewsCore";

vi.mock("@/lib/apiRouteLog", () => ({ logApiRoute: vi.fn() }));

/**
 * GET /api/company-news/core
 *  - 핵심 섹터 상장사(방산·반도체·에너지·해운)의 무료 RSS 기사를 합쳐 200으로 돌려주고
 *    CDN 캐시(15분·30분) 헤더와 티커·섹터를 붙인다.
 *  - 같은 응답은 30분 메모리 캐시(cached:true)로 답하고 바깥 RSS를 다시 부르지 않는다.
 *  - 일부 회사 실패는 ok:true + failed 수 공개, 전부 실패는 ok:false + no-store(캐시 안 함).
 *  - IP 레이트리밋은 기존 기업 뉴스와 같은 RATE_PRESETS.companyNews(분당 30회).
 */

function googleItem(title: string, link: string, pubDate: string, source: string): string {
  return `<item><title>${title}</title><link>${link}</link><pubDate>${pubDate}</pubDate><description>${title}</description><source url="https://example.com">${source}</source></item>`;
}

function googleRss(items: string[]): string {
  return `<rss version="2.0"><channel><title>search</title>${items.join("")}</channel></rss>`;
}

const EMPTY_RSS = googleRss([]);

const LMT_XML = googleRss([
  googleItem(
    "Lockheed Martin wins Pentagon contract for missile defense sensors - Reuters",
    "https://news.google.com/rss/articles/CBMiL1",
    "Fri, 18 Dec 2026 14:05:00 GMT",
    "Reuters",
  ),
]);

const NVDA_XML = googleRss([
  googleItem(
    "NVIDIA raises data-center outlook on server demand - Bloomberg",
    "https://news.google.com/rss/articles/CBMiN1",
    "Sat, 19 Dec 2026 09:00:00 GMT",
    "Bloomberg",
  ),
]);

function request(ip = "203.0.113.60"): Request {
  return new Request("https://crosscheckglobe.com/api/company-news/core", {
    headers: { "x-forwarded-for": ip },
  });
}

async function freshRoute() {
  const rate = await import("@/lib/apiRateLimit");
  rate.__resetRateLimitBucketsForTests();
  const cache = await import("@/lib/apiCache");
  cache.deleteCached("company-news-core:v1:all");
  const { GET } = await import("./route");
  return GET;
}

function fakeFetch(overrides: { failQuery?: string } = {}) {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (!url.startsWith("https://news.google.com/rss/search") && !url.startsWith("https://www.bing.com/news/search")) {
      return new Response("unexpected", { status: 404 });
    }
    const decoded = decodeURIComponent(url);
    if (overrides.failQuery && decoded.includes(overrides.failQuery)) {
      throw new Error("rss down");
    }
    if (decoded.startsWith("https://news.google.com/rss/search")) {
      if (decoded.includes("Lockheed Martin")) return new Response(LMT_XML, { status: 200 });
      if (decoded.includes("NVIDIA")) return new Response(NVDA_XML, { status: 200 });
    }
    return new Response(EMPTY_RSS, { status: 200 });
  });
}

describe("GET /api/company-news/core", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it("핵심 섹터 기업 뉴스를 합쳐 200으로 답하고 CDN 캐시 15분·30분 헤더와 티커·섹터를 붙인다", async () => {
    const fn = fakeFetch();
    vi.stubGlobal("fetch", fn);
    const GET = await freshRoute();
    const res = await GET(request());
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("public");
    expect(res.headers.get("Cache-Control")).toContain("s-maxage=900");
    expect(res.headers.get("Cache-Control")).toContain("stale-while-revalidate=1800");

    const body = (await res.json()) as {
      ok: boolean;
      cached: boolean;
      fetchedAt: string;
      items: Array<{ ticker: string; sector: string; source: string; title: string; link: string }>;
      sectors: Array<{ id: string; companies: number; ok: number; failed: number; count: number }>;
      sources: Array<{ ticker: string; ok: boolean; count: number }>;
    };
    expect(body.ok).toBe(true);
    expect(body.cached).toBe(false);
    expect(Date.parse(body.fetchedAt)).toBeGreaterThan(0);
    // 최신순 — NVIDIA(12-19) → Lockheed(12-18)
    expect(body.items.map((item) => item.ticker)).toEqual(["NVDA", "LMT"]);
    expect(body.items[0]).toMatchObject({
      ticker: "NVDA",
      sector: "semis",
      source: "Bloomberg",
      title: "NVIDIA raises data-center outlook on server demand",
    });
    expect(body.items[1]).toMatchObject({ ticker: "LMT", sector: "defense", source: "Reuters" });

    const defenseCompanies = CORE_SECTOR_COMPANIES.filter((company) => company.sector === "defense").length;
    expect(body.sectors.find((sector) => sector.id === "defense")).toMatchObject({
      companies: defenseCompanies,
      ok: defenseCompanies,
      failed: 0,
      count: 1,
    });
    expect(body.sources).toHaveLength(CORE_SECTOR_COMPANIES.length);
    expect(body.sources.every((source) => source.ok)).toBe(true);

    // 회사마다 Google News RSS를 한 번씩만 부른다 (무료 RSS만)
    const googleCalls = fn.mock.calls.filter(([input]) =>
      String(input).startsWith("https://news.google.com/rss/search"),
    ).length;
    expect(googleCalls).toBe(CORE_SECTOR_COMPANIES.length);
  });

  it("같은 응답은 30분 메모리 캐시(cached:true)로 답하고 바깥 RSS를 다시 부르지 않는다", async () => {
    const fn = fakeFetch();
    vi.stubGlobal("fetch", fn);
    const GET = await freshRoute();
    const first = await GET(request());
    const firstBody = (await first.json()) as { items: unknown[]; cached: boolean };
    const callsAfterFirst = fn.mock.calls.length;

    const res = await GET(request());
    const body = (await res.json()) as { ok: boolean; cached: boolean; items: unknown[] };
    expect(body.ok).toBe(true);
    expect(body.cached).toBe(true);
    expect(body.items).toEqual(firstBody.items);
    expect(fn.mock.calls.length).toBe(callsAfterFirst);
  });

  it("일부 회사가 실패해도 나머지 기사를 싣고, 실패 사실을 sources·sectors에 남긴다", async () => {
    vi.stubGlobal("fetch", fakeFetch({ failQuery: "NVIDIA" }));
    const GET = await freshRoute();
    const res = await GET(request());
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      ok: boolean;
      items: Array<{ ticker: string }>;
      sectors: Array<{ id: string; failed: number }>;
      sources: Array<{ ticker: string; ok: boolean }>;
    };
    expect(body.ok).toBe(true);
    expect(body.items.map((item) => item.ticker)).toEqual(["LMT"]);
    expect(body.sources.find((source) => source.ticker === "NVDA")?.ok).toBe(false);
    expect(body.sectors.find((sector) => sector.id === "semis")?.failed).toBe(1);
  });

  it("모두 실패하면 ok:false + no-store로 답하고 실패를 캐시하지 않는다", async () => {
    const fn = vi.fn(async () => {
      throw new Error("network down");
    });
    vi.stubGlobal("fetch", fn);
    const GET = await freshRoute();
    const res = await GET(request());
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    const body = (await res.json()) as {
      ok: boolean;
      cached: boolean;
      items: unknown[];
      sources: Array<{ ok: boolean }>;
      error?: string;
    };
    expect(body.ok).toBe(false);
    expect(body.cached).toBe(false);
    expect(body.items).toEqual([]);
    expect(body.sources).toHaveLength(CORE_SECTOR_COMPANIES.length);
    expect(body.sources.every((source) => !source.ok)).toBe(true);
    expect(body.error).toBeTruthy();

    // 실패는 캐시하지 않는다 — 다음 요청은 바깥 RSS를 다시 부른다
    const callsAfterFirst = fn.mock.calls.length;
    await GET(request());
    expect(fn.mock.calls.length).toBeGreaterThan(callsAfterFirst);
  });

  it("IP 레이트리밋은 기존 기업 뉴스 프리셋(분당 30회)을 쓴다", async () => {
    vi.stubGlobal("fetch", fakeFetch());
    const GET = await freshRoute();
    for (let i = 0; i < 30; i += 1) {
      const res = await GET(request("198.51.100.7"));
      expect(res.status).toBe(200);
    }
    const blocked = await GET(request("198.51.100.7"));
    expect(blocked.status).toBe(429);
    const body = (await blocked.json()) as { error: string };
    expect(body.error).toBe("rate_limited");
  });
});
