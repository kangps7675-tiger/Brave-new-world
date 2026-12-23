import { createHash } from "node:crypto";

/**
 * Pro 퍼널 고유 방문자 해시 — 서버(`/api/track`)에서만 쓴다.
 *
 * "몇 명이 눌렀는지"를 세려면 같은 방문자를 알아볼 수 있어야 하지만, 원문 IP·UA를 D1에
 * 남기면 개인식별 정보다. 그래서 요청마다 IP+UA에 서버 비밀 salt를 섞어 단방향 SHA-256으로
 * 접은 `visitorHash`만 남긴다. 원문 IP·UA는 어디에도 저장하지 않는다.
 *
 * salt는 환경변수에서 온다. `PRO_FUNNEL_HASH_SALT`가 전용이고, 없으면 이미 Vercel에
 * 등록된 서버 비밀(`INGEST_CRON_SECRET`, `CASE_EDITOR_SECRET`)을 순서대로 쓴다.
 * salt가 바뀌면 같은 사람이 다른 해시가 되므로 운영 중에는 salt를 회전하지 않는다.
 */

export const VISITOR_HASH_SALT_ENV_KEYS = [
  "PRO_FUNNEL_HASH_SALT",
  "INGEST_CRON_SECRET",
  "CASE_EDITOR_SECRET",
] as const;

const FALLBACK_VISITOR_HASH_SALT = "verdictglobe-pro-funnel-v1";

export function resolveVisitorHashSalt(
  env: Record<string, string | undefined> = process.env,
): string {
  for (const key of VISITOR_HASH_SALT_ENV_KEYS) {
    const value = env[key]?.trim();
    if (value) return value;
  }
  return FALLBACK_VISITOR_HASH_SALT;
}

/** `X-Forwarded-For: client, proxy...`에서 맨 앞 클라이언트 IP만 꺼낸다. */
export function normalizeClientIp(raw: string | null | undefined): string {
  const first = (raw ?? "").split(",")[0]?.trim() ?? "";
  return first.toLowerCase();
}

/** 요청 헤더에서 클라이언트 IP를 고른다(Vercel/Cloudflare 프록시 공통). */
export function clientIpFromHeaders(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded && forwarded.trim()) return normalizeClientIp(forwarded);
  const real = headers.get("x-real-ip");
  if (real && real.trim()) return normalizeClientIp(real);
  const cf = headers.get("cf-connecting-ip");
  if (cf && cf.trim()) return normalizeClientIp(cf);
  return "";
}

/**
 * IP+UA(+서버 salt)를 단방향 SHA-256 64자리 16진수로 접는다.
 * 같은 입력은 같은 값, IP나 UA가 하나라도 다르면 다른 값이 나온다.
 */
export function computeVisitorHash(input: {
  ip: string;
  userAgent: string;
  salt: string;
}): string {
  const ip = normalizeClientIp(input.ip);
  // UA는 길이만 상한 — 아주 긴 UA로 해시 비용이 커지지 않게
  const userAgent = (input.userAgent ?? "").trim().slice(0, 256);
  return createHash("sha256")
    .update(`${input.salt}\n${ip}\n${userAgent}`)
    .digest("hex");
}

/** 요청 하나를 곧바로 익명 해시로 */
export function visitorHashFromRequest(request: Request, salt: string): string {
  return computeVisitorHash({
    ip: clientIpFromHeaders(request.headers),
    userAgent: request.headers.get("user-agent") ?? "",
    salt,
  });
}
