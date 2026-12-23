import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SESSION_COOKIE_NAME, issueSessionToken } from "@/lib/auth/sessionToken";
import { __resetRateLimitBucketsForTests } from "@/lib/apiRateLimit";
import { __clearTranslationCacheForTests } from "@/lib/koreanTranslate";
import { resetLlmResultCacheForTests } from "@/lib/llm/llmResultCache";
import { resetTranslateGuardForTests } from "@/lib/translateGuard";

/**
 * AI·번역 라우트가 프로덕션 모드에서 세션 쿠키·서버 시크릿 없이 불릴 때 403 으로
 * 막히는지, 브라우저가 받은 vg_session 쿠키로는 그대로 통과하는지 확인한다.
 */

const SAVED = { ...process.env };

type AnyHandler = (request: never) => Promise<Response>;
type RouteModule = { POST?: AnyHandler; GET?: AnyHandler };

const GATED_ROUTES: Array<{ name: string; load: () => Promise<RouteModule>; method: "POST" | "GET"; url: string }> = [
  { name: "translate-text", load: () => import("./translate-text/route"), method: "POST", url: "/api/translate-text" },
  { name: "claude/why-matters", load: () => import("./claude/why-matters/route"), method: "POST", url: "/api/claude/why-matters" },
  { name: "claude/news-insight", load: () => import("./claude/news-insight/route"), method: "POST", url: "/api/claude/news-insight" },
  { name: "claude/user-analyze", load: () => import("./claude/user-analyze/route"), method: "POST", url: "/api/claude/user-analyze" },
  { name: "cases/investigate", load: () => import("./cases/investigate/route"), method: "POST", url: "/api/cases/investigate" },
  { name: "deep-report/brief", load: () => import("./deep-report/brief/route"), method: "POST", url: "/api/deep-report/brief" },
  { name: "official-docs/brief", load: () => import("./official-docs/brief/route"), method: "POST", url: "/api/official-docs/brief" },
  { name: "dossier-claims", load: () => import("./dossier-claims/route"), method: "POST", url: "/api/dossier-claims" },
  { name: "korea/ripple", load: () => import("./korea/ripple/route"), method: "POST", url: "/api/korea/ripple" },
  { name: "ask-layers", load: () => import("./ask-layers/route"), method: "POST", url: "/api/ask-layers" },
  { name: "air-raid-brief", load: () => import("./air-raid-brief/route"), method: "POST", url: "/api/air-raid-brief" },
  { name: "issues/summary", load: () => import("./issues/summary/route"), method: "GET", url: "/api/issues/summary?id=russia-ukraine" },
];

function buildRequest(method: "POST" | "GET", url: string, headers: Record<string, string> = {}): Request {
  return new Request(`https://crosscheckglobe.com${url}`, {
    method,
    headers: {
      ...(method === "POST" ? { "content-type": "application/json" } : {}),
      ...headers,
    },
    ...(method === "POST" ? { body: "{}" } : {}),
  });
}

describe("AI 라우트 세션 가드 — 프로덕션", () => {
  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "production");
    process.env.INGEST_CRON_SECRET = "prod-ingest-secret";
    process.env.API_STUB_MODE = "true";
    delete process.env.SESSION_SIGNING_SECRET;
    __resetRateLimitBucketsForTests();
    resetLlmResultCacheForTests();
    resetTranslateGuardForTests();
    __clearTranslationCacheForTests();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    process.env = { ...SAVED };
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  for (const route of GATED_ROUTES) {
    it(`${route.name} — 쿠키·Bearer 없이 직접 호출하면 403`, async () => {
      const mod = await route.load();
      const handler = (route.method === "POST" ? mod.POST! : mod.GET!) as AnyHandler;
      const res = await handler(buildRequest(route.method, route.url) as never);
      expect(res.status).toBe(403);
      const json = (await res.json()) as { error: string };
      expect(json.error).toBe("session_required");
    });
  }

  it("translate-text — 유효한 vg_session 쿠키가 있으면 통과(200)", async () => {
    const token = await issueSessionToken();
    const { POST } = await import("./translate-text/route");
    vi.spyOn(console, "log").mockImplementation(() => {});
    const res = await POST(
      buildRequest("POST", "/api/translate-text", {
        cookie: `${SESSION_COOKIE_NAME}=${token}`,
        "cf-connecting-ip": "203.0.113.50",
      }),
    );
    expect(res.status).toBe(200);
    expect(((await res.json()) as { translations: string[] }).translations).toEqual([]);
  });

  it("translate-text — INGEST_CRON_SECRET Bearer 는 통과(200)", async () => {
    const { POST } = await import("./translate-text/route");
    vi.spyOn(console, "log").mockImplementation(() => {});
    const res = await POST(
      buildRequest("POST", "/api/translate-text", {
        authorization: "Bearer prod-ingest-secret",
        "cf-connecting-ip": "203.0.113.51",
      }),
    );
    expect(res.status).toBe(200);
  });

  it("translate-text — 다른 사이트에서 온 요청은 유효한 쿠키가 있어도 403", async () => {
    const token = await issueSessionToken();
    const { POST } = await import("./translate-text/route");
    const res = await POST(
      buildRequest("POST", "/api/translate-text", {
        cookie: `${SESSION_COOKIE_NAME}=${token}`,
        origin: "https://evil.example",
        "sec-fetch-site": "cross-site",
      }),
    );
    expect(res.status).toBe(403);
    expect(((await res.json()) as { error: string }).error).toBe("cross_site_blocked");
  });

  it("ask-layers — 유효한 쿠키면 세션 게이트를 지난다", async () => {
    const token = await issueSessionToken();
    const { POST } = await import("./ask-layers/route");
    const res = await POST(
      buildRequest("POST", "/api/ask-layers", {
        cookie: `${SESSION_COOKIE_NAME}=${token}`,
        "cf-connecting-ip": "203.0.113.52",
      }) as never,
    );
    expect(res.status).not.toBe(403);
  });
});
