/**
 * 서명 세션 쿠키(`vg_session`) — 로그인 없는 방문자에게 발급하는 짧은 서명 토큰.
 *
 * 목적: 사이트 화면을 거치지 않은 외부 스크립트(curl·파이썬 봇)가 서버 키로
 * 과금되는 AI·번역 API 를 무차별 호출하지 못하게 한다. 브라우저가 페이지를 열면
 * 미들웨어가 자동으로 쿠키를 내려주고, 같은 출처 fetch 가 쿠키를 그대로 실어 보낸다.
 *
 * - 서명: HMAC-SHA256 (Web Crypto — 미들웨어 edge 런타임과 Node 라우트 양쪽에서 돈다)
 * - 형식: `v1.<expiresAtMs>.<nonceBase64Url>.<signatureBase64Url>`
 * - 시크릿: `SESSION_SIGNING_SECRET` 이 있으면 그것, 없으면 기존 서버 시크릿에서
 *   도메인 분리 접두사를 붙여 SHA-256 으로 파생한다 — Vercel 에 새 환경변수를 넣지
 *   않아도 배포된다. 프로덕션에서 파생할 시크릿이 하나도 없으면 null 이고,
 *   세션 가드(sessionGuard)는 이때 fail-closed 로 거부한다.
 */

export const SESSION_COOKIE_NAME = "vg_session";
export const SESSION_TTL_SECONDS = 24 * 60 * 60;
/** 정상 토큰은 60여 자다. 이보다 긴 쿠키는 HMAC 계산 전에 끊어 CPU 소진을 막는다. */
const MAX_SESSION_TOKEN_LENGTH = 256;
const SESSION_NONCE_RE = /^[A-Za-z0-9_-]{8,32}$/;
const SESSION_SIG_RE = /^[A-Za-z0-9_-]{43}$/;
const SESSION_EXP_RE = /^\d{10,16}$/;

/** 있으면 최우선으로 쓰는 전용 시크릿 */
const SESSION_SECRET_PRIMARY = "SESSION_SIGNING_SECRET";

/**
 * 전용 시크릿이 없을 때 파생 원본으로 쓰는 기존 서버 시크릿(우선순위 순).
 * 모두 서버에만 있는 값이고, 값이 바뀌면 기존 세션은 만료된다(최대 24시간).
 */
const SESSION_SECRET_FALLBACK_KEYS = [
  "INGEST_CRON_SECRET",
  "CASE_EDITOR_SECRET",
  "TELEGRAM_INGEST_SECRET",
  "NEWS_WARM_SECRET",
  "VIINA_RENDER_GATE_SECRET",
  "SHIP_MOVEMENT_ADMIN_SECRET",
  "ANTHROPIC_API_KEY",
] as const;

const encoder = new TextEncoder();

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]!);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(text: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(text)) return null;
  try {
    const padded =
      text.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (text.length % 4)) % 4);
    const binary = atob(padded);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a[i]! ^ b[i]!;
  return diff === 0;
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * 세션 서명 시크릿을 정한다.
 * 전용 SESSION_SIGNING_SECRET → 기존 서버 시크릿에서 파생 → 없으면 null.
 */
export async function resolveSessionSigningSecret(
  env: Record<string, string | undefined> = process.env as Record<string, string | undefined>,
): Promise<string | null> {
  const explicit = env[SESSION_SECRET_PRIMARY]?.trim();
  if (explicit) return explicit;
  for (const key of SESSION_SECRET_FALLBACK_KEYS) {
    const value = env[key]?.trim();
    if (value) return sha256Hex(`vg-session-v1:${key}:${value}`);
  }
  return null;
}

async function hmacSign(secret: string, data: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(data));
  return new Uint8Array(signature);
}

/** 새 세션 토큰을 만든다. 서명 시크릿이 없으면 null. */
export async function issueSessionToken(
  now: number = Date.now(),
  secret?: string | null,
): Promise<string | null> {
  const signingSecret = secret === undefined ? await resolveSessionSigningSecret() : secret;
  if (!signingSecret) return null;
  const expiresAt = now + SESSION_TTL_SECONDS * 1000;
  const nonce = new Uint8Array(12);
  crypto.getRandomValues(nonce);
  const payload = `v1.${expiresAt}.${toBase64Url(nonce)}`;
  const signature = await hmacSign(signingSecret, payload);
  return `${payload}.${toBase64Url(signature)}`;
}

/** 토큰의 형식·만료·서명을 모두 확인한다. */
export async function verifySessionToken(
  token: string | null | undefined,
  now: number = Date.now(),
  secret?: string | null,
): Promise<boolean> {
  if (!token || typeof token !== "string") return false;
  if (token.length > MAX_SESSION_TOKEN_LENGTH) return false;
  const signingSecret = secret === undefined ? await resolveSessionSigningSecret() : secret;
  if (!signingSecret) return false;

  const parts = token.split(".");
  if (parts.length !== 4 || parts[0] !== "v1") return false;
  if (!SESSION_EXP_RE.test(parts[1]!) || !SESSION_NONCE_RE.test(parts[2]!) || !SESSION_SIG_RE.test(parts[3]!)) {
    return false;
  }
  const expiresAt = Number(parts[1]);
  if (!Number.isFinite(expiresAt) || expiresAt <= now) return false;
  // 서명 시각보다 과도하게 먼 미래 만료는 받지 않는다(서명된 값이지만 형식 방어)
  if (expiresAt > now + SESSION_TTL_SECONDS * 1000 + 60_000) return false;

  const payload = `${parts[0]}.${parts[1]}.${parts[2]}`;
  const expected = await hmacSign(signingSecret, payload);
  const actual = fromBase64Url(parts[3]!);
  if (!actual) return false;
  return constantTimeEqual(expected, actual);
}

/** 요청 헤더의 Cookie 에서 vg_session 값만 꺼낸다. */
export function readSessionCookie(request: Request): string | null {
  const raw = request.headers.get("cookie") || "";
  for (const part of raw.split(";")) {
    const trimmed = part.trim();
    if (trimmed.startsWith(`${SESSION_COOKIE_NAME}=`)) {
      const value = trimmed.slice(SESSION_COOKIE_NAME.length + 1);
      try {
        return decodeURIComponent(value);
      } catch {
        return value;
      }
    }
  }
  return null;
}

/** Set-Cookie 헤더 값(미들웨어·라우트 공용) */
export function sessionCookieOptions(secure: boolean): {
  httpOnly: true;
  sameSite: "lax";
  secure: boolean;
  path: string;
  maxAge: number;
} {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  };
}
