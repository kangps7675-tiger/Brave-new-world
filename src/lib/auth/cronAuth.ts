/**
 * Cron/워밍 라우트 공용 인증 게이트.
 *
 * 보안 원칙 (SECURITY-ASSESSMENT-2026-07-30 CRIT-01 / HIGH-02):
 * 1. **fail-closed** — 시크릿이 설정되지 않으면 프로덕션에서는 무조건 거부한다.
 *    (기존 `if (!secret) return true` 는 설정 실수 한 번으로 전면 개방되는 구조였다)
 * 2. **Authorization 헤더만 허용** — `?secret=` 쿼리는 CDN 액세스 로그·Referer·
 *    브라우저 히스토리에 평문으로 축적되므로 인증 수단으로 쓰지 않는다.
 * 3. **상수 시간 비교** — 타이밍 사이드채널 차단. Workers/Node 양쪽에서 도는
 *    순수 JS 구현이라 `node:crypto` 의존이 없다.
 * 4. **브루트포스 잠금** — 같은 IP에서 오답이 쌓이면 잠시 정답도 거부한다.
 */

import { clientIpFromRequest } from "@/lib/apiRateLimit";

/** 타이밍 세이프 문자열 비교. 길이 노출은 불가피하나 내용은 상수 시간. */
export function safeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  // 길이가 달라도 조기 반환하지 않도록 고정 길이 루프를 돈다.
  const len = Math.max(ab.length, bb.length);
  let diff = ab.length ^ bb.length;
  for (let i = 0; i < len; i += 1) {
    diff |= (ab[i] ?? 0) ^ (bb[i] ?? 0);
  }
  return diff === 0;
}

/** `Authorization: Bearer <token>` 에서 토큰만 뽑는다. */
export function bearerToken(request: Request): string {
  const header = request.headers.get("authorization") || "";
  return header.startsWith("Bearer ") ? header.slice(7).trim() : "";
}

/**
 * 브루트포스 완화 — 같은 IP·게이트에서 시크릿 오답이 쌓이면 잠시 더 시도해도
 * 정답이라도 통과시키지 않는다. 인메모리(인스턴스별)라 근사치지만, 401 라우트를
 * 두드려 시크릿을 추측하는 흔한 봇은 인스턴스마다 이 한도에 걸린다.
 * 성공하면 그 IP의 실패 기록을 지운다(정상 크론·워커는 영향 없음).
 */
const AUTH_FAIL_MAX = 20;
const AUTH_FAIL_WINDOW_MS = 10 * 60 * 1000;
const AUTH_LOCKOUT_MS = 15 * 60 * 1000;

type AuthFailureRow = { count: number; firstAt: number; lockedUntil: number };
const authFailures = new Map<string, AuthFailureRow>();

function sweepAuthFailures(now: number): void {
  if (authFailures.size < 512) return;
  for (const [key, row] of authFailures) {
    if (row.lockedUntil <= now && now - row.firstAt > AUTH_FAIL_WINDOW_MS) authFailures.delete(key);
  }
}

function authThrottleKey(request: Request, scope: string): string {
  return `${scope}:${clientIpFromRequest(request)}`;
}

export function isAuthThrottled(request: Request, scope: string, now: number = Date.now()): boolean {
  const row = authFailures.get(authThrottleKey(request, scope));
  return Boolean(row && row.lockedUntil > now);
}

export function recordAuthFailure(request: Request, scope: string, now: number = Date.now()): void {
  sweepAuthFailures(now);
  const key = authThrottleKey(request, scope);
  const row = authFailures.get(key);
  if (!row || now - row.firstAt > AUTH_FAIL_WINDOW_MS || (row.lockedUntil > 0 && row.lockedUntil <= now)) {
    authFailures.set(key, { count: 1, firstAt: now, lockedUntil: 0 });
    return;
  }
  row.count += 1;
  if (row.count >= AUTH_FAIL_MAX) {
    row.lockedUntil = now + AUTH_LOCKOUT_MS;
    row.count = 0;
    row.firstAt = now;
  }
}

export function clearAuthFailures(request: Request, scope: string): void {
  authFailures.delete(authThrottleKey(request, scope));
}

/**
 * 시크릿 문자열 하나를 상수 시간 비교 + 브루트포스 잠금과 함께 검사한다.
 * 커스텀 인증 게이트(텔레그램 수신·VIINA 크론)도 같은 규칙을 쓰도록 내보낸다.
 */
export function verifySecretAttempt(
  request: Request,
  scope: string,
  supplied: string,
  expected: string,
): boolean {
  if (isAuthThrottled(request, scope)) return false;
  if (!supplied) return false;
  if (safeEqual(supplied, expected)) {
    clearAuthFailures(request, scope);
    return true;
  }
  recordAuthFailure(request, scope);
  return false;
}

/** vitest 전용 */
export function __resetAuthThrottleForTests(): void {
  authFailures.clear();
}

function isProduction(): boolean {
  return process.env.NODE_ENV === "production";
}

/**
 * 시크릿 기반 게이트.
 *
 * @param request 들어온 요청
 * @param envKeys 우선순위대로 확인할 환경변수 이름들
 * @returns 통과 여부
 *
 * - 시크릿 있음 → Bearer 토큰이 상수 시간 비교로 일치해야 통과
 * - 시크릿 없음 + 프로덕션 → **거부** (fail-closed)
 * - 시크릿 없음 + 로컬/개발 → 통과 (dev 편의)
 */
export function authorizeCronRequest(
  request: Request,
  envKeys: readonly string[] = ["INGEST_CRON_SECRET"],
): boolean {
  let secret = "";
  let secretKey = envKeys[0] ?? "INGEST_CRON_SECRET";
  for (const key of envKeys) {
    const value = process.env[key]?.trim();
    if (value) {
      secret = value;
      secretKey = key;
      break;
    }
  }

  if (!secret) return !isProduction();

  return verifySecretAttempt(request, `cron:${secretKey}`, bearerToken(request), secret);
}

/** 401 응답 헬퍼 — 시크릿 미설정 사유는 클라이언트에 노출하지 않는다. */
export function unauthorizedResponse(): Response {
  return Response.json(
    { error: "unauthorized" },
    { status: 401, headers: { "Cache-Control": "no-store" } },
  );
}
