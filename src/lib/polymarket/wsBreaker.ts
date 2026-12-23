/**
 * Polymarket 실시간 소켓 차단기.
 *
 * 소켓이 한 번도 안 열리는 네트워크(방화벽·VPN·회사망)에서는 훅이 목록을 바꿀 때마다 재접속을
 * 처음부터 다시 시도해서, 콘솔에 실패가 수십 줄 쌓이고 연결 시도가 메모리를 먹는다(2026-12-16 로그).
 * 열린 적 없이 연속으로 3번 실패하면 10분 동안은 소켓을 시도하지 않고 폴링으로만 받는다.
 * 한 번이라도 열리면 실패 횟수는 0으로 돌아간다. 상태는 탭 하나 안에서만 산다.
 */

export const WS_FAIL_LIMIT = 3;
export const WS_BLOCK_MS = 10 * 60_000;

let failures = 0;
let blockedUntil = 0;

/** 지금 소켓을 시도해도 되는가 */
export function wsAllowed(now: number = Date.now()): boolean {
  return now >= blockedUntil;
}

/** 소켓이 열렸다 — 이 네트워크는 소켓이 된다 */
export function recordWsOpened(): void {
  failures = 0;
  blockedUntil = 0;
}

/** 소켓이 열리지 못하고 닫혔다 */
export function recordWsFailed(now: number = Date.now()): void {
  failures += 1;
  if (failures >= WS_FAIL_LIMIT) {
    blockedUntil = now + WS_BLOCK_MS;
    failures = 0;
  }
}

/** 테스트 전용 */
export function __resetWsBreaker(): void {
  failures = 0;
  blockedUntil = 0;
}
