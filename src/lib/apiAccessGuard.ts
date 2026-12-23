/**
 * `/api/*` 읽기(GET·HEAD) 데이터 라우트 접근 가드.
 *
 * 사이트 화면에서 부르는 읽기 API 는 쿠키·같은 출처 Referer 가 붙는다.
 * 외부 스크립트가 JSON 만 그대로 긁어 가는 요청에는 둘 다 없으므로 403 으로 끊는다.
 *
 * 통과하는 경우는 정확히 이 목록뿐이다.
 *  1) 공개가 반드시 필요한 경로 — 헬스체크, OG 카드, 메일 이미지, 메일 해지 링크,
 *     사건 문서 파일(이메일 링크·열람 iframe·Vercel→Worker 폴백)
 *  2) 유효한 서명 쿠키 `vg_session` (페이지를 연 브라우저)
 *  3) 같은 출처 Referer·Origin (쿠키가 아직 없거나 막힌 브라우저)
 *  4) 유효한 서버 시크릿 헤더 (크론·워커·편집자 호출)
 *  5) 내부 서비스 UA (Cloudflare Workers 인제스트·Vercel Cron·자사 서비스)
 *  6) localhost (로컬 개발·Playwright E2E)
 *
 * `NODE_ENV === "test"` 에서는 기본으로 끈다. 미들웨어 단위 테스트가 쿠키 없이
 * Request 를 만들기 때문이다. 강제로 켜려면 `VG_API_GUARD_STRICT=1`.
 */

import { requestHost } from "@/lib/apiOriginGuard";
import { bearerToken, safeEqual } from "@/lib/auth/cronAuth";

/** 쿠키·Referer 없이도 열려야 하는 공개 API 경로. 끝에 `/` 가 있으면 접두사다. */
const PUBLIC_API_READ_PATHS: readonly string[] = [
  "/api/health",
  "/api/pipeline-health",
  "/api/cron",
  "/api/worker",
  // X·스레드·페북 카드 미리보기 이미지
  "/api/og/",
  // 메일 본문 이미지·문서 링크 (메일 클라이언트·이미지 프록시가 직접 부른다)
  "/api/official-docs/image/",
  "/api/official-docs/file/",
  "/api/ukraine-event-maps/",
  // 메일 원클릭 해지 링크 (브라우저 이동)
  "/api/conditional-alerts/unsubscribe",
];

/** 라우트가 Bearer 로 검증하는 서버 시크릿 환경변수들 */
const SERVER_SECRET_ENV_KEYS: readonly string[] = [
  "INGEST_CRON_SECRET",
  "CASE_EDITOR_SECRET",
  "TELEGRAM_INGEST_SECRET",
  "NEWS_WARM_SECRET",
  "NEWFEEDS_INGEST_SECRET",
  "LIVEUAMAP_INGEST_SECRET",
  "DEEPSTATE_SYNC_SECRET",
  "DATA_SYNC_SECRET",
  "SHIP_MOVEMENT_WARM_SECRET",
  "SHIP_MOVEMENT_ADMIN_SECRET",
  "VIINA_RENDER_GATE_SECRET",
];

/** 서버·워커·크론이 자기 사이트를 부를 때 쓰는 UA */
const INTERNAL_SERVICE_UA_PATTERNS: readonly RegExp[] = [
  /\bcloudflare-workers\b/i,
  /\bvercel-cron\b/i,
  /\bcrosscheckglobe\b/i,
  /\bverdictglobe\b/i,
  /\bstraitdesk\b/i,
  /\bconflictview(bot|app)?\b/i,
  /\bconflict-view\b/i,
];

function matchesPublicPath(pathname: string, entry: string): boolean {
  if (entry.endsWith("/")) return pathname.startsWith(entry);
  return pathname === entry || pathname.startsWith(`${entry}/`);
}

export function isPublicApiReadPath(pathname: string): boolean {
  return PUBLIC_API_READ_PATHS.some((entry) => matchesPublicPath(pathname, entry));
}

/**
 * 프로덕션에서만 켠다. 테스트(`NODE_ENV === "test"`)와 개발에서는 꺼 둔다.
 * `VG_API_GUARD_STRICT=1` 이면 테스트에서도 강제한다.
 */
export function isApiReadGuardEnforced(): boolean {
  if (process.env.VG_API_GUARD_STRICT === "1") return true;
  return process.env.NODE_ENV === "production";
}

export function isCrossSiteApiReadRequest(request: Request): boolean {
  return (request.headers.get("sec-fetch-site") || "").trim().toLowerCase() === "cross-site";
}

/** Referer(또는 Origin)의 호스트가 이 요청의 호스트와 같은가 */
export function hasSameOriginPageSignal(request: Request): boolean {
  const host = requestHost(request).toLowerCase();
  if (!host) return false;
  for (const name of ["referer", "origin"]) {
    const raw = request.headers.get(name);
    if (!raw) continue;
    try {
      const parsed = new URL(raw);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") continue;
      if (parsed.host.toLowerCase() === host) return true;
    } catch {
      // 해석할 수 없는 값은 무시
    }
  }
  return false;
}

/** Authorization Bearer · x-cron-secret · x-case-editor-secret 이 서버 시크릿과 일치하는가 */
export function hasValidServerSecretHeader(request: Request): boolean {
  const supplied = [
    bearerToken(request),
    (request.headers.get("x-cron-secret") || "").trim(),
    (request.headers.get("x-case-editor-secret") || "").trim(),
  ].filter((value) => value.length > 0);
  if (supplied.length === 0) return false;

  for (const key of SERVER_SECRET_ENV_KEYS) {
    const secret = process.env[key]?.trim();
    if (!secret) continue;
    if (supplied.some((value) => safeEqual(value, secret))) return true;
  }
  return false;
}

export function isInternalServiceApiRequest(request: Request): boolean {
  const ua = (request.headers.get("user-agent") || "").trim();
  if (!ua) return false;
  return INTERNAL_SERVICE_UA_PATTERNS.some((pattern) => pattern.test(ua));
}

export function isLocalApiRequestHost(request: Request): boolean {
  // 로컬 개발·Playwright E2E 전용 예외 — 프로덕션에서는 Host/X-Forwarded-Host 를
  // localhost 로 위조해 읽기 가드를 우회할 수 없게 막는다.
  if (process.env.NODE_ENV === "production") return false;
  const rawHost = requestHost(request).toLowerCase();
  if (!rawHost) return false;
  const hostname = rawHost.startsWith("[") ? rawHost.slice(0, rawHost.indexOf("]") + 1) : rawHost.split(":")[0]!;
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]" || hostname === "::1";
}

export type ApiReadAccessContext = {
  request: Request;
  pathname: string;
  /** `vg_session` 서명 쿠키가 유효한지 확인한다 */
  verifySession: () => Promise<boolean>;
};

/** 사이트가 부른 읽기 API 요청으로 볼 수 있는가 */
export async function isAllowedApiReadRequest(ctx: ApiReadAccessContext): Promise<boolean> {
  const { request, pathname } = ctx;
  if (isPublicApiReadPath(pathname)) return true;
  if (isCrossSiteApiReadRequest(request)) return false;
  if (hasSameOriginPageSignal(request)) return true;
  if (hasValidServerSecretHeader(request)) return true;
  if (isInternalServiceApiRequest(request)) return true;
  if (isLocalApiRequestHost(request)) return true;
  return ctx.verifySession();
}

/** 차단 응답 — 403 + no-store */
export function apiReadBlockedResponse(): Response {
  return Response.json(
    {
      error: "api_access_denied",
      message: "API reads are only available to the CrossCheckGlobe site.",
    },
    {
      status: 403,
      headers: {
        "Cache-Control": "no-store",
        "X-Api-Guard": "read-session",
      },
    },
  );
}
