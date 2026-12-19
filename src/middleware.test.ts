import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { middleware } from "./middleware";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth/sessionToken";

const SAVED = { ...process.env };

function pageRequest(headers: Record<string, string> = {}): NextRequest {
  return new NextRequest("https://verdictglobe.com/", {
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
    const req = new NextRequest("https://verdictglobe.com/api/air-raid-brief", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-proto": "https" },
    });
    const res = await middleware(req);
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  it("다른 사이트에서 온 API 쓰기 요청은 403", async () => {
    const req = new NextRequest("https://verdictglobe.com/api/translate-text", {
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
    const req = new NextRequest("https://verdictglobe.com/api/translate-text", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "https://verdictglobe.com",
        "sec-fetch-site": "same-origin",
      },
    });
    const res = await middleware(req);
    expect(res.status).toBe(200);
    expect(res.headers.get("x-middleware-next")).toBe("1");
  });

  it("VIINA 공개 경로 선차단은 그대로 유지된다", async () => {
    const req = new NextRequest("https://verdictglobe.com/api/viina", { method: "GET" });
    const res = await middleware(req);
    expect(res.status).toBe(403);
    expect(res.headers.get("x-viina-policy")).toBe("rendering-only");
  });
});
