/**
 * AI·번역 라우트의 세션 가드.
 *
 * 서버 키(ANTHROPIC_API_KEY·번역 API 키)로 과금되는 라우트는 다음 중 하나를 요구한다.
 *  1) 브라우저에 자동 발급된 서명 세션 쿠키 `vg_session` (미들웨어가 페이지 진입 시 발급)
 *  2) 서버·워커 호출의 `Authorization: Bearer <INGEST_CRON_SECRET>`
 *
 * 유저는 로그인 없이 사이트를 열면 100% 그대로 쓴다. 외부 curl·봇은 쿠키 없이
 * 바로 403 을 받는다.
 *
 * - vitest(NODE_ENV=test)에서는 기존 라우트 단위 테스트가 쿠키 없이 Request 를
 *   만들므로 우회한다. `VG_SESSION_GUARD_STRICT=1` 이면 테스트에서도 강제한다.
 * - 프로덕션에서 서명 시크릿이 하나도 없으면 fail-closed(403)다. 로컬·개발은 통과.
 */

import { authorizeCronRequest } from "@/lib/auth/cronAuth";
import { rejectCrossSiteApiRequest } from "@/lib/apiOriginGuard";
import {
  readSessionCookie,
  resolveSessionSigningSecret,
  verifySessionToken,
} from "@/lib/auth/sessionToken";

function sessionGuardTestBypass(): boolean {
  return process.env.NODE_ENV === "test" && process.env.VG_SESSION_GUARD_STRICT !== "1";
}

/** 유효한 vg_session 쿠키를 가지고 있는가 */
export async function hasValidSessionCookie(request: Request, now: number = Date.now()): Promise<boolean> {
  const token = readSessionCookie(request);
  if (!token) return false;
  if (await verifySessionToken(token, now)) return true;
  // 서명 시크릿이 하나도 없는 로컬·개발에서만 통과 — 프로덕션은 fail-closed
  if ((await resolveSessionSigningSecret()) === null) return process.env.NODE_ENV !== "production";
  return false;
}

/** AI 라우트 호출 자격: 세션 쿠키 또는 서버 시크릿 Bearer */
export async function isAiRouteAuthorized(request: Request, now: number = Date.now()): Promise<boolean> {
  if (authorizeCronRequest(request, ["INGEST_CRON_SECRET"])) return true;
  return hasValidSessionCookie(request, now);
}

/**
 * AI·번역 라우트 핸들러 맨 앞에서 부른다.
 * 통과하면 null, 아니면 그대로 return 할 403 Response.
 */
export async function guardAiRoute(request: Request): Promise<Response | null> {
  const crossSite = rejectCrossSiteApiRequest(request);
  if (crossSite) return crossSite;
  if (sessionGuardTestBypass()) return null;
  if (await isAiRouteAuthorized(request)) return null;
  return Response.json(
    {
      error: "session_required",
      message: "사이트 세션이 필요합니다. 브라우저에서 사이트를 먼저 열어 주세요.",
    },
    {
      status: 403,
      headers: {
        "Cache-Control": "no-store",
        "X-Session-Guard": "vg_session",
      },
    },
  );
}
