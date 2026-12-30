import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isForbiddenViinaApiPath } from "@/lib/licensing/viinaPolicy";
import { rejectCrossSiteApiRequest } from "@/lib/apiOriginGuard";
import { rejectBlockedBot } from "@/lib/botBlockGuard";
import { legacyRedirectTarget } from "@/lib/legacyHostRedirect";
import { HTML_LANG_HEADER, htmlLangForRequest } from "@/lib/htmlLang";
import {
  apiReadBlockedResponse,
  isAllowedApiReadRequest,
  isApiReadGuardEnforced,
} from "@/lib/apiAccessGuard";
import {
  isApiWriteBodyTooLarge,
  isScannerProbePath,
  payloadTooLargeResponse,
  scannerBlockedResponse,
} from "@/lib/securityShield";
import {
  SESSION_COOKIE_NAME,
  issueSessionToken,
  sessionCookieOptions,
  verifySessionToken,
} from "@/lib/auth/sessionToken";

/**
 * Edge 미들웨어
 *
 * 0. (맨 앞) 옛 주소 conflict-view.vercel.app 의 페이지 요청은 새 주소로 308 (`legacyHostRedirect.ts`).
 * 1. 민감 파일·스캐너·경로 탐색 프로브(`/.env`, `/.git`, `/wp-login.php`, `..`) 선차단.
 * 2. LLM 크롤러·스크래퍼 UA 차단 — `/robots.txt` 는 봇이 Disallow 를 읽어야 하므로 통과.
 * 3. VIINA 공개 export 경로 선차단(기존). 실제 렌더 게이트(쿠키·origin)는 Node 라우트에서 처리.
 * 4. `/api` 쓰기 요청 — 과대 본문(1 MiB 초과) 413, 다른 사이트에서 온 cross-site 요청 403.
 * 5. `/api` 읽기(GET·HEAD) — 서명 세션 쿠키·같은 출처 Referer·서버 시크릿·내부 워커 UA 가
 *    아니면 403. 공개 헬스·OG 카드·메일 이미지·문서 링크·해지 링크는 예외.
 * 6. 페이지 문서 요청(GET, text/html)에 서명 세션 쿠키 `vg_session` 자동 발급.
 *    로그인 없이 사이트를 열면 AI·번역 라우트가 그대로 동작하고, 쿠키 없이 API만
 *    두드리는 외부 스크립트는 라우트의 세션 가드(sessionGuard)에서 403 을 받는다.
 * 7. 문서 언어(`<html lang>`)를 경로로 판정해 요청 헤더 `x-cv-html-lang` 으로
 *    루트 레이아웃에 전달한다(`src/lib/htmlLang.ts`) — `/`·`/en`·초크포인트는 en,
 *    `/ko`·`/korea` 등은 ko. Accept-Language 로 리디렉트하지 않는다.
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

  // 옛 주소(conflict-view.vercel.app)의 페이지 요청은 새 주소로 308. /api는 그대로 둔다.
  const legacyTarget = legacyRedirectTarget({
    method: request.method,
    hostname: request.nextUrl.hostname,
    pathname,
    search: request.nextUrl.search,
  });
  if (legacyTarget) return NextResponse.redirect(legacyTarget, 308);

  if (isScannerProbePath(pathname)) {
    return scannerBlockedResponse();
  }

  const botBlocked = rejectBlockedBot(pathname, request.headers.get("user-agent"));
  if (botBlocked) return botBlocked;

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

  // API 경로 — 쓰기는 본문 상한·cross-site 출처를 막고, 읽기는 사이트 브라우저·서버만 연다
  if (pathname === "/api" || pathname.startsWith("/api/")) {
    if (MUTATING_METHODS.has(request.method)) {
      if (isApiWriteBodyTooLarge(pathname, request.method, request.headers.get("content-length"))) {
        return payloadTooLargeResponse();
      }
      const blocked = rejectCrossSiteApiRequest(request);
      if (blocked) return blocked;
      return NextResponse.next();
    }

    if ((request.method === "GET" || request.method === "HEAD") && isApiReadGuardEnforced()) {
      const allowed = await isAllowedApiReadRequest({
        request,
        pathname,
        verifySession: async () => {
          const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
          return verifySessionToken(token);
        },
      });
      if (!allowed) return apiReadBlockedResponse();
    }

    return NextResponse.next();
  }

  // 페이지 문서 — 경로로 판정한 문서 언어를 요청 헤더에 실어 루트 레이아웃에 넘긴다.
  // (Accept-Language 같은 클라이언트 힌트는 보지 않는다 — 크롤러·공유 링크가 같은 HTML을 받아야 한다.)
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(
    HTML_LANG_HEADER,
    htmlLangForRequest(pathname, request.nextUrl.searchParams),
  );
  const response = NextResponse.next({ request: { headers: requestHeaders } });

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
