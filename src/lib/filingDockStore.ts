/**
 * 「공시·FMS」 도크 칸 열기 요청 — 시안 Flash 배너에 원문 주소도 A4 레코드도 없을 때
 * 오른쪽 도크의 `filings` 칸을 연다. GlobeDashboard가 구독해 RightDock의 openRequest로 넘긴다.
 */

export type FilingDockRequest = { id: "filings"; nonce: number };

let request: FilingDockRequest | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

export function openFilingsDock(now: number = Date.now()): void {
  request = { id: "filings", nonce: now };
  emit();
}

export function getFilingsDockRequest(): FilingDockRequest | null {
  return request;
}

export function subscribeFilingsDock(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 테스트 전용 */
export function resetFilingsDock(): void {
  request = null;
  listeners.clear();
}
