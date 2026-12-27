import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __resetRateLimitBucketsForTests } from "@/lib/apiRateLimit";
import { clearRobotsCacheForTests } from "@/lib/news/robotsTxt";
import { resetUpstreamCooldowns } from "@/lib/upstreamCooldown";
import { __resetArticleCitationsCacheForTests } from "@/lib/citations/fetchArticleCitations";

const SAVED = { ...process.env };
const TARGET = "https://www.reuters.com/world/europe/russia-says-ukraine-drone-attack-2026-12-26/";
const HTML = `<!doctype html><html><body><article>
  <p>The <a href="https://www.state.gov/briefings/department-press-briefing-december-26-2026">State Department briefing</a> lists entities.</p>
  <p><a href="https://www.foreignaffairs.com/united-states/america-china-competition-2026">Foreign Affairs</a> and <a href="https://apnews.com/article/russia-ukraine-war-sanctions-2026">AP</a> also reported.</p>
</article></body></html>`;

function stubFetch(handler: (url: string, init?: RequestInit) => Response | Promise<Response>) {
  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    if (url.endsWith("/robots.txt")) return new Response("not found", { status: 404 });
    return handler(url, init);
  });
  vi.stubGlobal("fetch", fn as unknown as typeof fetch);
  return fn;
}

async function get(query: string): Promise<{ res: Response; json: Record<string, unknown> }> {
  const { GET } = await import("./route");
  const res = await GET(new Request(`http://localhost/api/article-citations?${query}`));
  return { res, json: (await res.json()) as Record<string, unknown> };
}

describe("GET /api/article-citations", () => {
  beforeEach(() => {
    process.env = { ...SAVED, API_STUB_MODE: "false" };
    __resetRateLimitBucketsForTests();
    __resetArticleCitationsCacheForTests();
    clearRobotsCacheForTests();
    resetUpstreamCooldowns();
  });

  afterEach(() => {
    process.env = { ...SAVED };
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("기사 본문의 1차 원문·기관지·인용 보도를 정렬해 돌려주고 캐시 헤더를 붙인다", async () => {
    stubFetch(() => new Response(HTML, { status: 200, headers: { "content-type": "text/html; charset=utf-8" } }));
    const { res, json } = await get(`url=${encodeURIComponent(TARGET)}`);
    expect(res.status).toBe(200);
    expect(json.status).toBe("ok");
    expect(json.url).toBe(TARGET);
    const citations = json.citations as Array<{ kind: string; host: string; url: string }>;
    expect(citations.map((c) => c.kind)).toEqual(["primary", "analysis", "reporting"]);
    expect(citations.map((c) => c.host)).toEqual(["state.gov", "foreignaffairs.com", "apnews.com"]);
    expect(res.headers.get("Cache-Control")).toBe("public, s-maxage=1800, stale-while-revalidate=3600");
  });

  it("주소가 없거나 SSRF 대상이면 상류를 부르지 않고 400 blocked", async () => {
    const fn = stubFetch(() => new Response(HTML, { status: 200, headers: { "content-type": "text/html" } }));
    const missing = await get("");
    expect(missing.res.status).toBe(400);
    expect(missing.json).toMatchObject({ status: "blocked", reason: "missing", citations: [] });
    expect(missing.res.headers.get("Cache-Control")).toBe("no-store");

    for (const url of ["http://localhost/x", "http://127.0.0.1/x", "http://169.254.169.254/latest/meta-data/", "ftp://example.com/x"]) {
      const out = await get(`url=${encodeURIComponent(url)}`);
      expect(out.res.status, url).toBe(400);
      expect(out.json.status, url).toBe("blocked");
      expect(out.json.citations, url).toEqual([]);
    }
    expect(fn).not.toHaveBeenCalled();
  });

  it("403(유료벽·봇 차단)은 200 blocked 로 정직하게 답한다", async () => {
    stubFetch(() => new Response("forbidden", { status: 403 }));
    const { res, json } = await get(`url=${encodeURIComponent(TARGET)}`);
    expect(res.status).toBe(200);
    expect(json).toMatchObject({ status: "blocked", reason: "http-403", citations: [] });
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });

  it("타임아웃은 200 unavailable", async () => {
    stubFetch(() => {
      const err = new Error("timed out");
      err.name = "TimeoutError";
      throw err;
    });
    const { res, json } = await get(`url=${encodeURIComponent(TARGET)}`);
    expect(res.status).toBe(200);
    expect(json).toMatchObject({ status: "unavailable", reason: "timeout", citations: [] });
  });

  it("스텁 모드에서는 상류를 부르지 않는다", async () => {
    process.env = { ...SAVED, API_STUB_MODE: "true" };
    const fn = stubFetch(() => new Response(HTML, { status: 200, headers: { "content-type": "text/html" } }));
    const { res, json } = await get(`url=${encodeURIComponent(TARGET)}`);
    expect(res.status).toBe(200);
    expect(json).toMatchObject({ status: "unavailable", reason: "stub", citations: [] });
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(fn).not.toHaveBeenCalled();
  });
});
