import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { middleware } from "./middleware";
import {
  SESSION_COOKIE_NAME,
  issueSessionToken,
  verifySessionToken,
} from "@/lib/auth/sessionToken";
import { HTML_LANG_HEADER } from "@/lib/htmlLang";

const SAVED = { ...process.env };

function pageRequest(headers: Record<string, string> = {}): NextRequest {
  return new NextRequest("https://crosscheckglobe.com/", {
    method: "GET",
    headers: { accept: "text/html,application/xhtml+xml", "x-forwarded-proto": "https", ...headers },
  });
}

describe("middleware — vg_session 발급과 cross-site 차단", () => {
  beforeEach(() => {
    process.env.INGEST_CRON_SECRET = "middleware-test-secret";
  });
  afterEach(() => {
    process.env = { ...SAVED };
  });

  it("페이지 문서 요청(GET text/html)에 서명된 HttpOnly 세션 쿠키를 자동 발급한다", async () => {
    const res = await middleware(pageRequest());
    const setCookie = res.headers.get("set-cookie") || "";
    expect(setCookie).toContain(`${SESSION_COOKIE_NAME}=`);
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie.toLowerCase()).toContain("samesite=lax");
    expect(setCookie).toContain("Path=/");
    expect(setCookie).toMatch(/Max-Age=86400/i);
    expect(setCookie).toContain("Secure");

    const value = decodeURIComponent(setCookie.split(`${SESSION_COOKIE_NAME}=`)[1]!.split(";")[0]!);
    expect(await verifySessionToken(value)).toBe(true);
  });

  it("이미 유효한 쿠키가 있으면 새로 내려주지 않는다", async () => {
    const first = await middleware(pageRequest());
    const setCookie = first.headers.get("set-cookie")!;
    const value = decodeURIComponent(setCookie.split(`${SESSION_COOKIE_NAME}=`)[1]!.split(";")[0]!);
    const second = await middleware(pageRequest({ cookie: `${SESSION_COOKIE_NAME}=${value}` }));
    expect(second.headers.get("set-cookie")).toBeNull();
  });

  it("RSC 조각 요청에는 쿠키를 발급하지 않는다", async () => {
    const res = await middleware(pageRequest({ rsc: "1" }));
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  it("API 요청에는 페이지 쿠키를 새로 발급하지 않는다", async () => {
    const req = new NextRequest("https://crosscheckglobe.com/api/air-raid-brief", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-proto": "https" },
    });
    const res = await middleware(req);
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  it("다른 사이트에서 온 API 쓰기 요청은 403", async () => {
    const req = new NextRequest("https://crosscheckglobe.com/api/translate-text", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "https://evil.example",
        "sec-fetch-site": "cross-site",
      },
    });
    const res = await middleware(req);
    expect(res.status).toBe(403);
    const json = (await res.json()) as { error: string };
    expect(json.error).toBe("cross_site_blocked");
  });

  it("같은 출처의 API 쓰기 요청은 통과", async () => {
    const req = new NextRequest("https://crosscheckglobe.com/api/translate-text", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "https://crosscheckglobe.com",
        "sec-fetch-site": "same-origin",
      },
    });
    const res = await middleware(req);
    expect(res.status).toBe(200);
    expect(res.headers.get("x-middleware-next")).toBe("1");
  });

  it("VIINA 공개 경로 선차단은 그대로 유지된다", async () => {
    const req = new NextRequest("https://crosscheckglobe.com/api/viina", { method: "GET" });
    const res = await middleware(req);
    expect(res.status).toBe(403);
    expect(res.headers.get("x-viina-policy")).toBe("rendering-only");
  });

  it("테스트 환경에서는 /api 읽기 가드를 끈다 — 쿠키 없는 GET 도 통과", async () => {
    const req = new NextRequest("https://crosscheckglobe.com/api/news-stream", { method: "GET" });
    const res = await middleware(req);
    expect(res.status).toBe(200);
    expect(res.headers.get("x-middleware-next")).toBe("1");
  });
});

describe("middleware — LLM 크롤러·스크래퍼 차단", () => {
  const SAVED = { ...process.env };

  afterEach(() => {
    process.env = { ...SAVED };
  });

  function request(path: string, headers: Record<string, string> = {}): NextRequest {
    return new NextRequest(`https://crosscheckglobe.com${path}`, {
      method: "GET",
      headers: { accept: "text/html,application/xhtml+xml", ...headers },
    });
  }

  it.each([
    "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; GPTBot/1.2; +https://openai.com/gptbot",
    "Mozilla/5.0 (compatible; ClaudeBot/1.0; +claudebot@anthropic.com)",
    "Claude-Web/1.0",
    "anthropic-ai/1.0",
    "cohere-ai/1.0",
    "CCBot/2.0 (https://commoncrawl.org/faq/)",
    "Mozilla/5.0 (Linux; Android 5.0) AppleWebKit/537.36 (KHTML, like Gecko) Mobile Safari/537.36 (compatible; Bytespider)",
    "Diffbot/1.0",
    "python-requests/2.31.0",
    "Scrapy/2.11.0 (+https://scrapy.org)",
    "aiohttp/3.9.1",
    "httpx/0.27.0",
    "Go-http-client/1.1",
  ])("차단 UA %s → 페이지 403", async (userAgent) => {
    const res = await middleware(request("/", { "user-agent": userAgent }));
    expect(res.status).toBe(403);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("차단 UA 가 /api 를 직접 부르면 403", async () => {
    const res = await middleware(
      request("/api/news-stream", { "user-agent": "GPTBot/1.2", accept: "application/json" }),
    );
    expect(res.status).toBe(403);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it.each([
    "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    "OAI-SearchBot/1.0",
    "ChatGPT-User/1.0",
    "Mozilla/5.0 (compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)",
    "Perplexity-User/1.0",
    "Claude-SearchBot/1.0",
    "Claude-User/1.0",
    "Twitterbot/1.0",
    "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
    "Threads/0.1",
    "LinkedInBot/1.0",
    "Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)",
    "Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)",
    "TelegramBot (like TwitterBot)",
    "vercel-cron/1.0",
    "Cloudflare-Workers",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 ConflictViewApp/1",
  ])("허용 UA %s → 통과", async (userAgent) => {
    const res = await middleware(request("/", { "user-agent": userAgent }));
    expect(res.status).toBe(200);
  });

  it("GPTBot 도 /robots.txt 는 200 으로 읽는다", async () => {
    const req = new NextRequest("https://crosscheckglobe.com/robots.txt", {
      method: "GET",
      headers: { "user-agent": "GPTBot/1.2", accept: "text/plain" },
    });
    const res = await middleware(req);
    expect(res.status).toBe(200);
    expect(res.headers.get("x-middleware-next")).toBe("1");
  });
});

describe("middleware — 스캐너 프로브·과대 본문 차단", () => {
  it.each([
    "/.env",
    "/.env.production",
    "/.git/config",
    "/.aws/credentials",
    "/wp-admin",
    "/wp-login.php",
    "/xmlrpc.php",
    "/phpinfo.php",
    "/actuator/env",
    "/cgi-bin/luci",
    "/%2e%2e%2fetc/passwd",
    "/api/..%2f..%2fetc/passwd",
    "/..%5c..%5cwindows%5cwin.ini",
  ])("스캐너 경로 %s → 403", async (path) => {
    const req = new NextRequest(`https://crosscheckglobe.com${path}`, {
      method: "GET",
      headers: { "user-agent": "Mozilla/5.0" },
    });
    const res = await middleware(req);
    expect(res.status).toBe(403);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("일반 경로는 스캐너 차단에 걸리지 않는다", async () => {
    const res = await middleware(
      new NextRequest("https://crosscheckglobe.com/chokepoints/hormuz", {
        method: "GET",
        headers: { accept: "text/html", "user-agent": "Mozilla/5.0" },
      }),
    );
    expect(res.status).toBe(200);
  });

  it("1 MiB 를 넘는 API 쓰기 본문은 413", async () => {
    const req = new NextRequest("https://crosscheckglobe.com/api/translate-text", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "https://crosscheckglobe.com",
        "sec-fetch-site": "same-origin",
        "content-length": String(1024 * 1024 + 1),
      },
    });
    const res = await middleware(req);
    expect(res.status).toBe(413);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("상한 이하 쓰기 본문은 통과", async () => {
    const req = new NextRequest("https://crosscheckglobe.com/api/translate-text", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "https://crosscheckglobe.com",
        "sec-fetch-site": "same-origin",
        "content-length": "1200",
      },
    });
    const res = await middleware(req);
    expect(res.status).toBe(200);
    expect(res.headers.get("x-middleware-next")).toBe("1");
  });

  it("사건 증거 이미지 업로드는 본문 상한 예외", async () => {
    const req = new NextRequest("https://crosscheckglobe.com/api/cases/case-1/evidence-image", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "https://crosscheckglobe.com",
        "sec-fetch-site": "same-origin",
        authorization: "Bearer editor-secret",
        "content-length": String(4 * 1024 * 1024),
      },
    });
    const res = await middleware(req);
    expect(res.status).toBe(200);
    expect(res.headers.get("x-middleware-next")).toBe("1");
  });
});

describe("middleware — /api 읽기 가드 (프로덕션)", () => {
  const SAVED = { ...process.env };

  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "production");
    process.env.INGEST_CRON_SECRET = "middleware-test-secret";
    process.env.CASE_EDITOR_SECRET = "editor-secret";
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    process.env = { ...SAVED };
  });

  function apiGet(path: string, headers: Record<string, string> = {}): NextRequest {
    return new NextRequest(`https://crosscheckglobe.com${path}`, {
      method: "GET",
      headers: { accept: "application/json", ...headers },
    });
  }

  it("cross-site GET /api 는 403", async () => {
    const res = await middleware(
      apiGet("/api/news-stream", {
        "user-agent": "Mozilla/5.0",
        "sec-fetch-site": "cross-site",
        origin: "https://evil.example",
        referer: "https://evil.example/page",
      }),
    );
    expect(res.status).toBe(403);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const json = (await res.json()) as { error: string };
    expect(json.error).toBe("api_access_denied");
  });

  it("쿠키·출처 없는 스크래퍼 GET /api 는 403", async () => {
    const res = await middleware(apiGet("/api/news-stream", { "user-agent": "curl/8.5.0" }));
    expect(res.status).toBe(403);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("브라우저처럼 보이는 UA 도 쿠키·Referer 가 없으면 403", async () => {
    const res = await middleware(
      apiGet("/api/polymarket", {
        "user-agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      }),
    );
    expect(res.status).toBe(403);
  });

  it("프로덕션에서는 Host/X-Forwarded-Host: localhost 위조로 읽기 가드를 우회할 수 없다", async () => {
    const res = await middleware(
      apiGet("/api/news-stream", { "user-agent": "curl/8.5.0", "x-forwarded-host": "localhost" }),
    );
    expect(res.status).toBe(403);
    const hostHeader = await middleware(
      apiGet("/api/news-stream", { "user-agent": "curl/8.5.0", host: "127.0.0.1:3000" }),
    );
    expect(hostHeader.status).toBe(403);
  });

  it("유효한 vg_session 쿠키가 있는 브라우저 GET /api 는 통과", async () => {
    const token = await issueSessionToken();
    expect(token).toBeTruthy();
    const res = await middleware(
      apiGet("/api/news-stream", {
        "user-agent": "Mozilla/5.0 (Windows NT 10.0) Chrome/131.0.0.0 Safari/537.36",
        cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(token!)}`,
      }),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("x-middleware-next")).toBe("1");
  });

  it("서명이 틀린 vg_session 쿠키는 403", async () => {
    const token = await issueSessionToken();
    const res = await middleware(
      apiGet("/api/news-stream", {
        cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(`${token!}x`)}`,
      }),
    );
    expect(res.status).toBe(403);
  });

  it("같은 출처 Referer 가 있으면 쿠키 없이도 통과", async () => {
    const res = await middleware(
      apiGet("/api/news-stream", {
        "user-agent": "Mozilla/5.0",
        referer: "https://crosscheckglobe.com/globe",
      }),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("x-middleware-next")).toBe("1");
  });

  it("크론 시크릿 Authorization Bearer 요청은 통과", async () => {
    const res = await middleware(
      apiGet("/api/news-stream", {
        "user-agent": "node",
        authorization: "Bearer middleware-test-secret",
      }),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("x-middleware-next")).toBe("1");
  });

  it("x-cron-secret·x-case-editor-secret 헤더도 통과", async () => {
    const cron = await middleware(
      apiGet("/api/news-stream", { "user-agent": "node", "x-cron-secret": "middleware-test-secret" }),
    );
    expect(cron.status).toBe(200);
    const editor = await middleware(
      apiGet("/api/cases/public", { "user-agent": "node", "x-case-editor-secret": "editor-secret" }),
    );
    expect(editor.status).toBe(200);
  });

  it("틀린 시크릿 헤더는 403", async () => {
    const res = await middleware(
      apiGet("/api/news-stream", { "user-agent": "node", authorization: "Bearer wrong-secret" }),
    );
    expect(res.status).toBe(403);
  });

  it.each([
    "/api/news-stream?lang=ko",
    "/api/official-docs?days=90",
    "/api/official-docs?standing=1&kinds=treaty,joint-statement&limit=200",
    "/api/country-brief?country=KR&lang=ko",
    "/api/stock-tickers",
    "/api/polymarket?topic=all&limit=20",
    "/api/kalshi?topic=all&limit=20",
    "/api/layers/energy-anomalies",
    "/api/gps-jam",
    "/api/official-records?tier=1",
    "/api/deep-report-sources?category=nuclear&days=7&cluster=1&minOrgs=2",
  ])("브리핑·트레이더 API %s 는 시크릿이 없거나 틀리면 403, Bearer 시크릿이 일치하면 통과", async (path) => {
    // Cloudflare Workers fetch 처럼 User-Agent 도 쿠키도 없는 요청
    const noHeader = await middleware(apiGet(path));
    expect(noHeader.status).toBe(403);
    expect(noHeader.headers.get("x-api-guard")).toBe("read-session");

    const wrong = await middleware(apiGet(path, { authorization: "Bearer wrong-secret" }));
    expect(wrong.status).toBe(403);

    const allowed = await middleware(apiGet(path, { authorization: "Bearer middleware-test-secret" }));
    expect(allowed.status).toBe(200);
    expect(allowed.headers.get("x-middleware-next")).toBe("1");
  });

  it("Cloudflare Workers 인제스트 요청은 통과", async () => {
    const res = await middleware(
      apiGet("/api/polymarket?topic=all&limit=20", { "user-agent": "Cloudflare-Workers" }),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("x-middleware-next")).toBe("1");
  });

  it.each([
    "/api/health",
    "/api/pipeline-health",
    "/api/cron/ping",
    "/api/worker/status",
    "/api/og/event?t=test",
    "/api/official-docs/image/doc-1",
    "/api/official-docs/file/doc-1",
    "/api/ukraine-event-maps/7d.png",
    "/api/conditional-alerts/unsubscribe?token=abc",
  ])("공개 허용 경로 %s 는 쿠키 없이 통과", async (path) => {
    const res = await middleware(apiGet(path, { "user-agent": "Mozilla/5.0" }));
    expect(res.status).toBe(200);
    expect(res.headers.get("x-middleware-next")).toBe("1");
  });
});

describe("middleware — 옛 주소 리다이렉트", () => {
  afterEach(() => {
    process.env = { ...SAVED };
  });

  it("conflict-view.vercel.app 페이지 요청은 같은 경로의 새 주소로 308", async () => {
    const req = new NextRequest("https://conflict-view.vercel.app/korea?tab=1", {
      method: "GET",
      headers: { accept: "text/html", "x-forwarded-proto": "https" },
    });
    const res = await middleware(req);
    expect(res.status).toBe(308);
    expect(res.headers.get("location")).toBe("https://www.crosscheckglobe.com/korea?tab=1");
  });

  it("옛 주소의 /api 요청은 넘기지 않는다", async () => {
    const req = new NextRequest("https://conflict-view.vercel.app/api/air-raid-brief", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-proto": "https", origin: "https://conflict-view.vercel.app" },
    });
    const res = await middleware(req);
    expect(res.status).not.toBe(308);
    expect(res.headers.get("location")).toBeNull();
  });
});

describe("middleware — 문서 언어(<html lang>) 헤더 · 언어 리디렉트 금지 · 크롤러 통과", () => {
  afterEach(() => {
    process.env = { ...SAVED };
  });

  function pageGet(path: string, headers: Record<string, string> = {}): NextRequest {
    return new NextRequest(`https://www.crosscheckglobe.com${path}`, {
      method: "GET",
      headers: { accept: "text/html,application/xhtml+xml", "x-forwarded-proto": "https", ...headers },
    });
  }

  /** NextResponse.next({ request: { headers } })가 실어 보내는 요청 헤더를 꺼낸다 */
  function forwardedLang(res: Response): string | null {
    return res.headers.get(`x-middleware-request-${HTML_LANG_HEADER}`);
  }

  it.each([
    ["/", "en"],
    ["/en", "en"],
    ["/ko", "ko"],
    ["/korea", "ko"],
    ["/chokepoints", "en"],
    ["/chokepoints/strait-of-malacca", "en"],
    ["/leadership", "ko"],
    ["/sources", "ko"],
    ["/sources?lang=en", "en"],
    ["/?lang=ko", "ko"],
  ])("%s 요청에 x-cv-html-lang=%s 를 실어 루트 레이아웃에 넘긴다", async (path, lang) => {
    const res = await middleware(pageGet(path));
    expect(res.status).toBe(200);
    expect(res.headers.get("x-middleware-next")).toBe("1");
    expect(res.headers.get("location")).toBeNull();
    expect(forwardedLang(res)).toBe(lang);
    expect(res.headers.get("x-middleware-override-headers") || "").toContain(HTML_LANG_HEADER);
  });

  it("Accept-Language 는 문서 언어도, 리디렉트도 바꾸지 않는다", async () => {
    const rootKo = await middleware(pageGet("/", { "accept-language": "ko-KR,ko;q=0.9" }));
    expect(rootKo.status).toBe(200);
    expect(rootKo.headers.get("location")).toBeNull();
    expect(forwardedLang(rootKo)).toBe("en");

    const koreaEn = await middleware(pageGet("/korea", { "accept-language": "en-US,en;q=0.9" }));
    expect(koreaEn.status).toBe(200);
    expect(koreaEn.headers.get("location")).toBeNull();
    expect(forwardedLang(koreaEn)).toBe("ko");
  });

  it.each([
    ["Googlebot", "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"],
    ["Bingbot", "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)"],
    ["OAI-SearchBot", "Mozilla/5.0 (compatible; OAI-SearchBot/1.0; +https://openai.com/searchbot)"],
    ["ChatGPT-User", "Mozilla/5.0 (compatible; ChatGPT-User/1.0; +https://openai.com/bot)"],
    ["PerplexityBot", "Mozilla/5.0 (compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)"],
    ["Perplexity-User", "Mozilla/5.0 (compatible; Perplexity-User/1.0; +https://perplexity.ai/perplexity-user)"],
    ["Claude-SearchBot", "Mozilla/5.0 (compatible; Claude-SearchBot/1.0; +https://www.anthropic.com/claude-searchbot)"],
    ["Claude-User", "Mozilla/5.0 (compatible; Claude-User/1.0; +https://www.anthropic.com/claude-user)"],
  ])("%s 는 /en·/ko·/ 를 403 없이 읽는다(리디렉트 없음)", async (_name, ua) => {
    for (const path of ["/", "/en", "/ko", "/chokepoints/strait-of-malacca"]) {
      const res = await middleware(pageGet(path, { "user-agent": ua }));
      expect(res.status).toBe(200);
      expect(res.headers.get("x-middleware-next")).toBe("1");
      expect(res.headers.get("location")).toBeNull();
    }
  });
});
