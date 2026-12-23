/**
 * 항모 스냅샷 신선도 판단 — 라우트에서 분리해 테스트한다.
 * 값이 없거나 읽을 수 없으면 갱신 대상으로 본다.
 */
export const DEFAULT_STALE_AFTER_HOURS = 12;

export function carrierStaleAfterMs(envValue?: string): number {
  const hours = Number(envValue);
  const safe = Number.isFinite(hours) && hours > 0 ? hours : DEFAULT_STALE_AFTER_HOURS;
  return safe * 3600_000;
}

export function isCarrierSnapshotStale(
  updatedAt: string | null | undefined,
  now: number = Date.now(),
  staleAfterMs: number = carrierStaleAfterMs(process.env.US_CARRIERS_STALE_HOURS),
): boolean {
  if (!updatedAt) return true;
  const time = Date.parse(updatedAt);
  if (!Number.isFinite(time)) return true;
  return now - time > staleAfterMs;
}
