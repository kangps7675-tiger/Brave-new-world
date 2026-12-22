/**
 * `/api/data-sync` 상태 파일(`public/data/sync-status.json`)의 `running: true` 판정.
 *
 * 상태 파일은 오래되어도 `running: true` 가 그대로 남는다(커밋된 파일이 2026-07 값).
 * 그걸 살아 있는 실행으로 읽으면 모든 방문자의 `useDataSync` 가 `/api/data-sync` 를
 * 8초마다 40번까지 다시 부른다(입장 구간 4~7회 중복) — 최신 상태 갱신 시각이 있을 때만 running 으로 친다.
 */

/** 실행 상태 파일의 `running: true` 를 살아 있는 실행으로 볼 최대 나이 */
export const RUN_STATUS_MAX_AGE_MS = 20 * 60 * 1000;

export function isSyncStatusRunning(status: Record<string, unknown>, now = Date.now()): boolean {
  if (status.running !== true) return false;
  const stamp =
    typeof status.updatedAt === "string"
      ? status.updatedAt
      : typeof status.lastStartAt === "string"
        ? status.lastStartAt
        : null;
  if (!stamp) return false;
  const at = new Date(stamp).getTime();
  if (!Number.isFinite(at)) return false;
  const age = now - at;
  return age >= -60_000 && age < RUN_STATUS_MAX_AGE_MS;
}
