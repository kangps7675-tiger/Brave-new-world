import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { guardAiRoute, hasValidSessionCookie, isAiRouteAuthorized } from "@/lib/auth/sessionGuard";
import { SESSION_COOKIE_NAME, issueSessionToken } from "@/lib/auth/sessionToken";

const SAVED = { ...process.env };

const FALLBACK_KEYS = [
  "SESSION_SIGNING_SECRET",
  "INGEST_CRON_SECRET",
  "CASE_EDITOR_SECRET",
  "TELEGRAM_INGEST_SECRET",
  "NEWS_WARM_SECRET",
  "VIINA_RENDER_GATE_SECRET",
  "SHIP_MOVEMENT_ADMIN_SECRET",
  "ANTHROPIC_API_KEY",
];

function req(headers: Record<string, string> = {}): Request {
  return new Request("https://crosscheckglobe.com/api/translate-text", { method: "POST", headers });
}

describe("sessionGuard — 프로덕션 모드", () => {
  beforeEach(() => {
    for (const key of FALLBACK_KEYS) delete process.env[key];
    vi.stubEnv("NODE_ENV", "production");
    process.env.INGEST_CRON_SECRET = "prod-ingest-secret";
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    process.env = { ...SAVED };
  });

  it("쿠키도 Bearer 도 없으면 403 session_required", async () => {
    const res = await guardAiRoute(req());
    expect(res).not.toBeNull();
    expect(res!.status).toBe(403);
    expect(res!.headers.get("cache-control")).toBe("no-store");
    const json = (await res!.json()) as { error: string };
    expect(json.error).toBe("session_required");
  });

  it("유효한 vg_session 쿠키가 있으면 통과한다", async () => {
    const token = await issueSessionToken();
    const res = await guardAiRoute(req({ cookie: `${SESSION_COOKIE_NAME}=${token}` }));
    expect(res).toBeNull();
    expect(await hasValidSessionCookie(req({ cookie: `${SESSION_COOKIE_NAME}=${token}` }))).toBe(true);
  });

  it("위조·만료 쿠키는 403", async () => {
    const forged = await guardAiRoute(req({ cookie: `${SESSION_COOKIE_NAME}=v1.9999999999999.abc.def` }));
    expect(forged?.status).toBe(403);
    const expired = await issueSessionToken(Date.now() - 48 * 3600 * 1000);
    const res = await guardAiRoute(req({ cookie: `${SESSION_COOKIE_NAME}=${expired}` }));
    expect(res?.status).toBe(403);
  });

  it("INGEST_CRON_SECRET Bearer 는 서버·워커 호출로 통과한다", async () => {
    expect(await isAiRouteAuthorized(req({ authorization: "Bearer prod-ingest-secret" }))).toBe(true);
    const res = await guardAiRoute(req({ authorization: "Bearer prod-ingest-secret" }));
    expect(res).toBeNull();
    const wrong = await guardAiRoute(req({ authorization: "Bearer wrong-secret" }));
    expect(wrong?.status).toBe(403);
  });

  it("다른 사이트에서 온 요청은 유효한 쿠키가 있어도 403 cross_site_blocked", async () => {
    const token = await issueSessionToken();
    const res = await guardAiRoute(
      req({
        cookie: `${SESSION_COOKIE_NAME}=${token}`,
        origin: "https://evil.example",
        "sec-fetch-site": "cross-site",
      }),
    );
    expect(res?.status).toBe(403);
    expect(((await res!.json()) as { error: string }).error).toBe("cross_site_blocked");
  });

  it("프로덕션에서 서명 시크릿이 하나도 없으면 fail-closed(쿠키를 만들어도 검증 불가 → 403)", async () => {
    delete process.env.INGEST_CRON_SECRET;
    const res = await guardAiRoute(req({ cookie: `${SESSION_COOKIE_NAME}=v1.123.abc.def` }));
    expect(res?.status).toBe(403);
    expect(await issueSessionToken()).toBeNull();
  });
});

describe("sessionGuard — 테스트 환경 우회", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    process.env = { ...SAVED };
  });

  it("NODE_ENV=test 에서는 쿠키 없는 기존 단위 테스트 호출을 통과시킨다", async () => {
    vi.stubEnv("NODE_ENV", "test");
    expect(await guardAiRoute(req())).toBeNull();
  });

  it("VG_SESSION_GUARD_STRICT=1 이면 테스트에서도 가드를 강제한다", async () => {
    vi.stubEnv("NODE_ENV", "test");
    process.env.VG_SESSION_GUARD_STRICT = "1";
    process.env.INGEST_CRON_SECRET = "prod-ingest-secret";
    const res = await guardAiRoute(req());
    expect(res?.status).toBe(403);
  });
});
