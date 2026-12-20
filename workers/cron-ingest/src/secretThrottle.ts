/**
 * 워커 수동 트리거 시크릿의 브루트포스 완화.
 *
 * Cloudflare Worker 는 인메모리 Map 이 isolate 마다 따로라 근사치지만, 같은 isolate 로
 * 들어오는 연속 오답은 잠시 정답도 거부한다. 장기 비밀이라 추측 자체가 어렵고, 이
 * 가드는 오답 폭주로 요청 처리량을 소모하는 것도 줄인다.
 */

const MAX_FAILURES = 20;
const WINDOW_MS = 10 * 60 * 1000;
const LOCKOUT_MS = 15 * 60 * 1000;

type Row = { count: number; firstAt: number; lockedUntil: number };
const rows = new Map<string, Row>();

function safeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  const len = Math.max(ab.length, bb.length);
  let diff = ab.length ^ bb.length;
  for (let i = 0; i < len; i += 1) {
    diff |= (ab[i] ?? 0) ^ (bb[i] ?? 0);
  }
  return diff === 0;
}

function clientIp(request: Request): string {
  const cf = request.headers.get("cf-connecting-ip")?.trim();
  if (cf) return cf.slice(0, 64).toLowerCase();
  const real = request.headers.get("x-real-ip")?.trim();
  if (real) return real.slice(0, 64).toLowerCase();
  const vercel = request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
  if (vercel) return vercel.slice(0, 64).toLowerCase();
  return "unknown";
}

function sweep(now: number): void {
  if (rows.size < 512) return;
  for (const [key, row] of rows) {
    if (row.lockedUntil <= now && now - row.firstAt > WINDOW_MS) rows.delete(key);
  }
}

export function verifyWorkerSecret(
  request: Request,
  scope: string,
  supplied: string,
  expected: string,
  now: number = Date.now(),
): boolean {
  const key = `${scope}:${clientIp(request)}`;
  const row = rows.get(key);
  if (row && row.lockedUntil > now) return false;
  if (!supplied) return false;
  if (safeEqual(supplied, expected)) {
    rows.delete(key);
    return true;
  }
  sweep(now);
  if (!row || now - row.firstAt > WINDOW_MS || (row.lockedUntil > 0 && row.lockedUntil <= now)) {
    rows.set(key, { count: 1, firstAt: now, lockedUntil: 0 });
    return false;
  }
  row.count += 1;
  if (row.count >= MAX_FAILURES) {
    row.lockedUntil = now + LOCKOUT_MS;
    row.count = 0;
    row.firstAt = now;
  }
  return false;
}

/** 테스트용 */
export function __resetWorkerSecretThrottle(): void {
  rows.clear();
}

