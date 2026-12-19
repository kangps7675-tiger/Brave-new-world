import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isForbiddenViinaApiPath } from "@/lib/licensing/viinaPolicy";
import { rejectCrossSiteApiRequest } from "@/lib/apiOriginGuard";
import {
  SESSION_COOKIE_NAME,
  issueSessionToken,
  sessionCookieOptions,
  verifySessionToken,
} from "@/lib/auth/sessionToken";

/**
 * Edge 미들웨어
 *
 * 1. VIINA 공개 export 경로 선차단(기존). 실제 렌더 게이트(쿠키·origin)는 Node 라우트에서 처리.
 * 2. /api 쓰기 요청의 cross-site 출처 차단 — 다른 사이트에서 온 POST/PUT/PATCH/DELETE 는 403.
 * 3. 페이지 문서 요청(GET, text/html)에 서명 세션 쿠키 `vg_session` 자동 발급.
 *    로그인 없이 사이트를 열면 AI·번역 라우트가 그대로 동작하고, 쿠키 없이 API만
 *    두드리는 외부 스크립트는 라우트의 세션 가드(sessionGuard)에서 403 을 받는다.
 */

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function isHttpsRequest(request: NextRequest): boolean {
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (forwardedProto) return forwardedProto === "https";
  return request.nextUrl.protocol === "https:";
}

function wantsHtmlDocument(request: NextRequest): boolean {
  if (request.method !== "GET" && request.method !== "HEAD") return false;
  // RSC 조각 요청(클라이언트 라우팅 프리페치)에는 쿠키를 새로 붙이지 않는다
  if (request.headers.get("rsc") || request.nextUrl.searchParams.has("_rsc")) return false;
  return (request.headers.get("accept") || "").includes("text/html");
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (isForbiddenViinaApiPath(pathname)) {
    return NextResponse.json(
      {
        error: "VIINA data is not available via public API (rendering-only policy).",
        policy: "viina-rendering-only",
      },
      {
        status: 403,
        headers: {
          "Cache-Control": "no-store",
          "X-Viina-Policy": "rendering-only",
        },
      },
    );
  }

  // API 경로 — 쓰기 요청의 cross-site 출처만 막고 쿠키는 굳이 발급하지 않는다
  if (pathname === "/api" || pathname.startsWith("/api/")) {
    if (MUTATING_METHODS.has(request.method)) {
      const blocked = rejectCrossSiteApiRequest(request);
      if (blocked) return blocked;
    }
    return NextResponse.next();
  }

  const response = NextResponse.next();

  if (wantsHtmlDocument(request)) {
    const existing = request.cookies.get(SESSION_COOKIE_NAME)?.value;
    if (!(await verifySessionToken(existing))) {
      const token = await issueSessionToken();
      if (token) {
        response.cookies.set(SESSION_COOKIE_NAME, token, sessionCookieOptions(isHttpsRequest(request)));
      }
    }
  }

  return response;
}

export const config = {
  matcher: [
    // 페이지·API 전부 — 정적 자원 디렉터리만 뺀다.
    "/((?!_next/static|_next/image|favicon.ico|sw.js|robots.txt|sitemap.xml|manifest.webmanifest|tiles/|maplibre-gl/|textures/|audio/|data/).*)",
  ],
};
