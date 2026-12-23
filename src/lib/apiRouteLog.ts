/**
 * API 라우트 structured log — Sentry 도입 전 최소 관측성.
 * Cloudflare/Workers 로그·로컬 console에서 JSON으로 검색 가능.
 *
 * ── 반복 error 접기 ─────────────────────────────────────────────
 * 외부 사이트가 죽으면 라우트 하나가 5분에 수십 번 같은 이유로 실패한다. 그때마다
 * error 한 줄을 찍으면 배포 로그가 그 노이즈로 덮여서, 정말 봐야 할 새 오류가 묻힌다.
 * 그래서 **같은 라우트·같은 message의 error는 5분에 한 번만** 남기고, 그 사이 반복은
 * 세어 두었다가 다음 줄에 `suppressed`로 붙인다. warn·info는 그대로 통과시킨다
 * (그쪽은 호출부가 이미 한 번만 찍도록 정해 둔 자리다).
 */

export type ApiLogLevel = "info" | "warn" | "error";

/** 같은 error를 다시 찍지 않는 창 */
export const ERROR_DEDUPE_WINDOW_MS = 5 * 60_000;
/** 메모리 상한 — 넘으면 오래된 기억을 버린다 */
const MAX_TRACKED_KEYS = 500;

const recentErrors = new Map<string, { at: number; repeats: number }>();

function prune(now: number): void {
  if (recentErrors.size <= MAX_TRACKED_KEYS) return;
  for (const [key, entry] of recentErrors) {
    if (now - entry.at >= ERROR_DEDUPE_WINDOW_MS) recentErrors.delete(key);
  }
  if (recentErrors.size > MAX_TRACKED_KEYS) recentErrors.clear();
}

export function logApiRoute(
  route: string,
  level: ApiLogLevel,
  message: string,
  extra?: Record<string, unknown>,
): void {
  const record: Record<string, unknown> = {
    ts: new Date().toISOString(),
    route,
    level,
    message,
    ...extra,
  };

  if (level === "error") {
    const key = `${route}|${message}`;
    const now = Date.now();
    const previous = recentErrors.get(key);
    if (previous && now - previous.at < ERROR_DEDUPE_WINDOW_MS) {
      // 같은 실패 — 세기만 하고 로그는 찍지 않는다
      previous.repeats += 1;
      return;
    }
    // 창이 지나 다시 찍을 때는 그동안 몇 번 접었는지 함께 남긴다
    if (previous) record.suppressed = previous.repeats;
    recentErrors.set(key, { at: now, repeats: 0 });
    prune(now);
    console.error(JSON.stringify(record));
    return;
  }

  if (level === "warn") {
    console.warn(JSON.stringify(record));
    return;
  }
  console.info(JSON.stringify(record));
}

/** 테스트용 — 기억을 비운다 */
export function resetApiRouteLogForTests(): void {
  recentErrors.clear();
}
