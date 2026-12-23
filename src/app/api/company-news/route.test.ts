import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/apiRouteLog", () => ({ logApiRoute: vi.fn() }));

/**
 * GET /api/company-news?ticker=LMT&name=Lockheed%20Martin%20Corp
 *  - Google News RSS 결과를 확인 매체만 추려 200으로 돌려주고 CDN 캐시(15분·30분) 헤더를 붙인다
 *  - 같은 티커·이름 재요청은 30분 메모리 캐시로 답하고 RSS를 다시 부르지 않는다
 *  - 주식 형식이 아닌 기호(CL=F 등)는 바깥 요청 없이 빈 목록
 *  - 두 RSS 다 실패하면 200 ok:false + no-store (실패를 캐시하지 않는다)
 */

function googleItem(title: string, link: string, pubDate: string, source: string): string {
  return `<item><title>${title}</title><link>${link}</link><pubDate>${pubDate}</pubDate><description>${title}</description><source url="https://example.com">${source}</source></item>`;
}

function googleRss(items: string[]): string {
  return `<rss version="2.0"><channel><title>search</title>${items.join("")}</channel></rss>`;
}

const LMT_GOOGLE_XML = googleRss([
  googleItem(
    "Lockheed Martin wins Pentagon contract for missile defense sensors - Reuters",
    "https://news.google.com/rss/articles/CBMiA1",
    "Fri, 18 Dec 2026 14:05:00 GMT",
    "Reuters",
  ),
  googleItem(
    "Lockheed Martin F-35 backlog grows - Bloomberg",
    "https://news.google.com/rss/articles/CBMiA2",
    "Thu, 17 Dec 2026 09:00:00 GMT",
    "Bloomberg",
  ),
  googleItem(
    "Lockheed Martin raises outlook for defense unit - CNBC",
    "https://news.google.com/rss/articles/CBMiA3",
    "Thu, 17 Dec 2026 08:00:00 GMT",
    "CNBC",
  ),
  googleItem(
    "Why Lockheed Martin Stock Is a Buy Now - The Motley Fool",
    "https://news.google.com/rss/articles/CBMiA4",
    "Fri, 18 Dec 2026 13:00:00 GMT",
    "The Motley Fool",
  ),
]);

function request(ticker: string, name = "", ip = "203.0.113.50"): Request {
  const params = new URLSearchParams();
  if (ticker) params.set("ticker", ticker);
  if (name) params.set("name", name);
  const qs = params.toString();
  return new Request(`https://crosscheckglobe.com/api/company-news${qs ? `?${qs}` : ""}`, {
    headers: { "x-forwarded-for": ip },
  });
}

async function freshRoute() {
  const rate = await import("@/lib/apiRateLimit");
  rate.__resetRateLimitBucketsForTests();
  const cache = await import("@/lib/apiCache");
  cache.deleteCached("company-news:v1:LMT:lockheed martin corp");
  cache.deleteCached("company-news:v1:LMT:");
  const { GET } = await import("./route");
  return GET;
}

describe("GET /api/company-news", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it("확인 매체 기사만 추려 200으로 답하고 CDN 캐시 15분·30분 헤더와 provider를 붙인다", async () => {
    const fn = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith("https://news.google.com/rss/search")) return new Response(LMT_GOOGLE_XML, { status: 200 });
      return new Response("unexpected", { status: 404 });
    });
    vi.stubGlobal("fetch", fn);
    const GET = await freshRoute();
    const res = await GET(request("lmt", "Lockheed Martin Corp"));
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("public");
    expect(res.headers.get("Cache-Control")).toContain("s-maxage=900");
    expect(res.headers.get("Cache-Control")).toContain("stale-while-revalidate=1800");
    const body = (await res.json()) as {
      ok: boolean;
      ticker: string;
      companyName: string;
      cached: boolean;
      provider: string;
      items: Array<{ title: string; source: string; link: string; publishedAt: string }>;
    };
    expect(body.ok).toBe(true);
    expect(body.ticker).toBe("LMT");
    expect(body.companyName).toBe("Lockheed Martin Corp");
    expect(body.cached).toBe(false);
    expect(body.provider).toBe("google");
    expect(body.items.map((i) => i.source)).toEqual(["Reuters", "Bloomberg", "CNBC"]);
    expect(body.items[0]!.title).toBe("Lockheed Martin wins Pentagon contract for missile defense sensors");
    expect(body.items[0]!.link).toContain("news.google.com/rss/articles/");
    expect(body.items.every((i) => !/buy/i.test(i.title))).toBe(true);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("같은 티커·이름 재요청은 메모리 캐시(cached:true)로 답하고 RSS를 다시 부르지 않는다", async () => {
    const fn = vi.fn(async () => new Response(LMT_GOOGLE_XML, { status: 200 }));
    vi.stubGlobal("fetch", fn);
    const GET = await freshRoute();
    await GET(request("LMT", "Lockheed Martin Corp"));
    const res = await GET(request("LMT", "Lockheed Martin Corp"));
    const body = (await res.json()) as { ok: boolean; cached: boolean; items: unknown[] };
    expect(body.ok).toBe(true);
    expect(body.cached).toBe(true);
    expect(body.items).toHaveLength(3);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("주식 형식이 아닌 기호(CL=F·^VIX·한국 종목)와 빈 ticker는 바깥 요청 없이 빈 목록", async () => {
    const fn = vi.fn(async () => new Response("should not be called", { status: 500 }));
    vi.stubGlobal("fetch", fn);
    const GET = await freshRoute();
    for (const ticker of ["CL=F", "^VIX", "012450.KS", ""]) {
      const res = await GET(request(ticker, "Lockheed Martin", "203.0.113.60"));
      expect(res.status, ticker).toBe(200);
      expect(res.headers.get("Cache-Control"), ticker).toContain("no-store");
      const body = (await res.json()) as { ok: boolean; items: unknown[]; provider: unknown };
      expect(body.ok, ticker).toBe(true);
      expect(body.items, ticker).toEqual([]);
      expect(body.provider, ticker).toBeNull();
    }
    expect(fn).not.toHaveBeenCalled();
  });

  it("두 RSS 다 실패하면 200 ok:false + no-store — 실패를 캐시하지 않는다", async () => {
    const fn = vi.fn(async () => new Response("rate limited", { status: 429 }));
    vi.stubGlobal("fetch", fn);
    const GET = await freshRoute();
    const res = await GET(request("LMT", "Lockheed Martin Corp", "203.0.113.70"));
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    const body = (await res.json()) as { ok: boolean; items: unknown[]; error?: string; cached: boolean };
    expect(body.ok).toBe(false);
    expect(body.items).toEqual([]);
    expect(body.cached).toBe(false);
    expect(body.error).toBeTruthy();

    const res2 = await GET(request("LMT", "Lockheed Martin Corp", "203.0.113.71"));
    const body2 = (await res2.json()) as { ok: boolean; cached: boolean };
    expect(body2.ok).toBe(false);
    expect(body2.cached).toBe(false);
    // Google 실패 → Bing 시도까지 두 번, 다음 요청에서 다시 시도
    expect(fn.mock.calls.length).toBeGreaterThanOrEqual(4);
  });
});
