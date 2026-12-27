import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearRobotsCacheForTests } from "@/lib/news/robotsTxt";
import { resetUpstreamCooldowns } from "@/lib/upstreamCooldown";
import {
  ARTICLE_CITATIONS_MAX_HTML_BYTES,
  __resetArticleCitationsCacheForTests,
  fetchArticleCitationsCached,
} from "./fetchArticleCitations";

const TARGET = "https://www.reuters.com/world/europe/russia-says-ukraine-drone-attack-2026-12-26/";
const ARTICLE_HTML = `<!doctype html><html><body><article>
  <p>The Treasury briefing <a href="https://www.state.gov/briefings/department-press-briefing-december-26-2026">State Department briefing</a> lists the entities.</p>
  <p>Foreign Affairs <a href="https://www.foreignaffairs.com/united-states/america-china-competition-2026">analysis</a> and AP <a href="https://apnews.com/article/russia-ukraine-war-sanctions-2026">report</a>.</p>
</article></body></html>`;

function htmlResponse(body: string, status = 200): Response {
  return new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8" } });
}

function stubFetch(handler: (url: string, init?: RequestInit) => Response | Promise<Response>) {
  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    return handler(url, init);
  });
  vi.stubGlobal("fetch", fn as unknown as typeof fetch);
  return fn;
}

describe("fetchArticleCitationsCached — 안전한 단건 추출", () => {
  beforeEach(() => {
    __resetArticleCitationsCacheForTests();
    clearRobotsCacheForTests();
    resetUpstreamCooldowns();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("HTML 에서 인용을 뽑고 정직한 User-Agent 로 한 번만 요청한다", async () => {
    const fn = stubFetch(() => htmlResponse(ARTICLE_HTML));
    const result = await fetchArticleCitationsCached(TARGET, { respectRobots: false });
    expect(result.status).toBe("ok");
    expect(result.finalUrl).toBe(TARGET);
    expect(result.citations.map((c) => c.kind)).toEqual(["primary", "analysis", "reporting"]);
    expect(fn).toHaveBeenCalledTimes(1);
    const [, init] = fn.mock.calls[0] as [string, RequestInit];
    expect(String((init.headers as Record<string, string>)["User-Agent"])).toMatch(/CrossCheckGlobeBot\/1\.0/);
    expect(init.redirect).toBe("manual");
  });

  it("같은 URL 동시 요청은 single-flight 로 상류 한 번만 부른다 (그 뒤엔 캐시)", async () => {
    let release!: (res: Response) => void;
    const gate = new Promise<Response>((resolve) => {
      release = resolve;
    });
    const fn = stubFetch(() => gate);

    const p1 = fetchArticleCitationsCached(TARGET, { respectRobots: false });
    const p2 = fetchArticleCitationsCached(TARGET, { respectRobots: false });
    release(htmlResponse(ARTICLE_HTML));
    const [a, b] = await Promise.all([p1, p2]);
    expect(a.status).toBe("ok");
    expect(b.status).toBe("ok");
    expect(fn).toHaveBeenCalledTimes(1);

    const c = await fetchArticleCitationsCached(TARGET, { respectRobots: false });
    expect(c.status).toBe("ok");
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("403 은 blocked — 쿨다운 동안은 상류를 다시 부르지 않는다", async () => {
    const fn = stubFetch(() => new Response("forbidden", { status: 403 }));
    const first = await fetchArticleCitationsCached(TARGET, { respectRobots: false });
    expect(first.status).toBe("blocked");
    expect(first.reason).toBe("http-403");
    expect(first.citations).toEqual([]);
    expect(fn).toHaveBeenCalledTimes(1);

    // 실패 캐시를 비워도 호스트 쿨다운이 남아 있다
    __resetArticleCitationsCacheForTests();
    const second = await fetchArticleCitationsCached(TARGET, { respectRobots: false });
    expect(second.status).toBe("blocked");
    expect(second.reason).toBe("cooldown");
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("401·429 도 blocked", async () => {
    for (const status of [401, 429]) {
      __resetArticleCitationsCacheForTests();
      resetUpstreamCooldowns();
      stubFetch(() => new Response("no", { status }));
      const out = await fetchArticleCitationsCached(TARGET, { respectRobots: false });
      expect(out.status).toBe("blocked");
      expect(out.reason).toBe(`http-${status}`);
    }
  });

  it("타임아웃은 unavailable — 재시도하지 않는다", async () => {
    const fn = stubFetch(() => {
      const err = new Error("The operation was aborted due to timeout");
      err.name = "TimeoutError";
      throw err;
    });
    const out = await fetchArticleCitationsCached(TARGET, { respectRobots: false });
    expect(out.status).toBe("unavailable");
    expect(out.reason).toBe("timeout");
    expect(out.citations).toEqual([]);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("비HTML(application/pdf)은 unavailable not-html", async () => {
    stubFetch(() => new Response("%PDF-1.7", { status: 200, headers: { "content-type": "application/pdf" } }));
    const out = await fetchArticleCitationsCached(TARGET, { respectRobots: false });
    expect(out).toMatchObject({ status: "unavailable", reason: "not-html", citations: [] });
  });

  it("최대 크기를 넘는 응답은 unavailable too-large", async () => {
    stubFetch(
      () =>
        new Response(ARTICLE_HTML, {
          status: 200,
          headers: { "content-type": "text/html", "content-length": String(ARTICLE_CITATIONS_MAX_HTML_BYTES + 1) },
        }),
    );
    const out = await fetchArticleCitationsCached(TARGET, { respectRobots: false });
    expect(out).toMatchObject({ status: "unavailable", reason: "too-large", citations: [] });
  });

  it("공개 사이트 리다이렉트는 따라가고 finalUrl 기준으로 해석한다", async () => {
    const finalUrl = "https://www.state.gov/briefings/sanctions-package-2026";
    const fn = stubFetch((url) => {
      if (url === TARGET) return new Response(null, { status: 302, headers: { location: finalUrl } });
      return htmlResponse(
        `<article><p>See <a href="https://apnews.com/article/russia-ukraine-war-sanctions-2026">AP</a>.</p></article>`,
      );
    });
    const out = await fetchArticleCitationsCached(TARGET, { respectRobots: false });
    expect(out.status).toBe("ok");
    expect(out.finalUrl).toBe(finalUrl);
    expect(out.citations).toHaveLength(1);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("리다이렉트가 사설 주소로 향하면 그 홉에서 끊는다", async () => {
    const fn = stubFetch((url) => {
      if (url === TARGET) return new Response(null, { status: 302, headers: { location: "http://127.0.0.1/secret" } });
      return htmlResponse(ARTICLE_HTML);
    });
    const out = await fetchArticleCitationsCached(TARGET, { respectRobots: false });
    expect(out.status).toBe("blocked");
    expect(out.reason).toBe("redirect-host-blocked");
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("리다이렉트가 3홉을 넘으면 unavailable too-many-redirects", async () => {
    let n = 0;
    const fn = stubFetch(() => {
      n += 1;
      return new Response(null, { status: 302, headers: { location: `https://example.com/hop-${n}` } });
    });
    const out = await fetchArticleCitationsCached(TARGET, { respectRobots: false });
    expect(out).toMatchObject({ status: "unavailable", reason: "too-many-redirects", citations: [] });
    expect(fn).toHaveBeenCalledTimes(4); // 첫 요청 + 3홉
  });

  it("robots.txt 가 Disallow 면 페이지를 부르지 않고 blocked robots-disallowed", async () => {
    const fn = stubFetch((url) => {
      if (url.endsWith("/robots.txt")) {
        return new Response("User-agent: *\nDisallow: /\n", { status: 200, headers: { "content-type": "text/plain" } });
      }
      return htmlResponse(ARTICLE_HTML);
    });
    const out = await fetchArticleCitationsCached(TARGET);
    expect(out).toMatchObject({ status: "blocked", reason: "robots-disallowed", citations: [] });
    expect(fn).toHaveBeenCalledTimes(1);
    expect(String(fn.mock.calls[0]![0])).toBe("https://www.reuters.com/robots.txt");
  });

  it("네트워크 실패는 unavailable fetch-failed", async () => {
    const fn = stubFetch(() => {
      throw new TypeError("fetch failed");
    });
    const out = await fetchArticleCitationsCached(TARGET, { respectRobots: false });
    expect(out).toMatchObject({ status: "unavailable", reason: "fetch-failed", citations: [] });
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("허용되지 않는 주소는 상류를 부르지 않는다", async () => {
    const fn = stubFetch(() => htmlResponse(ARTICLE_HTML));
    const out = await fetchArticleCitationsCached("http://127.0.0.1/admin", { respectRobots: false });
    expect(out.status).toBe("blocked");
    expect(out.citations).toEqual([]);
    expect(fn).not.toHaveBeenCalled();
  });
});
