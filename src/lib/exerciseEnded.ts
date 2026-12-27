import type { MilitaryExercise } from "@/lib/militaryExercises";
import type { MilitaryWarningZone } from "@/lib/militaryZonePolygons";

/**
 * 이미 끝난 훈련을 지구본에서 내리는 판별.
 *
 * 끝나는 날이 적힌 것만 내린다. 끝나는 날을 모르는 훈련은 끝났다고 짐작하지 않고 그대로 둔다
 * (일정이 없다는 것이 끝났다는 뜻은 아니다).
 * 날짜만 적힌 끝(YYYY-MM-DD)은 그 날 끝(UTC 23:59:59)까지를 진행 중으로 본다.
 */

const DAY_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

/** 끝나는 시각(ms). 못 읽으면 null */
export function exerciseEndMs(endsAt: string | null | undefined): number | null {
  if (!endsAt) return null;
  const ms = Date.parse(endsAt);
  if (!Number.isFinite(ms)) return null;
  return DAY_ONLY.test(endsAt.trim()) ? ms + DAY_MS - 1 : ms;
}

export function isExerciseEnded(ex: Pick<MilitaryExercise, "endsAt">, nowMs: number): boolean {
  const end = exerciseEndMs(ex.endsAt);
  return end != null && nowMs > end;
}

/** 끝난 훈련을 뺀다. 아무것도 안 빠지면 같은 배열을 돌려준다. */
export function dropEndedExercises<T extends Pick<MilitaryExercise, "endsAt">>(
  list: readonly T[],
  nowMs: number,
): T[] {
  const kept = list.filter((ex) => !isExerciseEnded(ex, nowMs));
  return kept.length === list.length ? (list as T[]) : kept;
}

/**
 * 군사훈련 통제구역(항행경보)이 끝났는지.
 * 취소 시각이 지났으면 끝난 것이다. 종료 시각이 지난 것은 날마다 반복하는 일정(note)이 없을 때만 끝난 것으로 본다.
 * 반복 일정은 종료 시각이 첫날 끝인지 전체 기간 끝인지 원문만으로 가릴 수 없어 그대로 둔다.
 */
export function isWarningZoneEnded(zone: Pick<MilitaryWarningZone, "schedule">, nowMs: number): boolean {
  const { cancelIso, toIso, note } = zone.schedule;
  const cancel = cancelIso ? Date.parse(cancelIso) : NaN;
  if (Number.isFinite(cancel) && nowMs > cancel) return true;
  const to = toIso ? Date.parse(toIso) : NaN;
  return !note && Number.isFinite(to) && nowMs > to;
}

export function dropEndedWarningZones(
  zones: readonly MilitaryWarningZone[],
  nowMs: number,
): MilitaryWarningZone[] {
  const kept = zones.filter((z) => !isWarningZoneEnded(z, nowMs));
  return kept.length === zones.length ? (zones as MilitaryWarningZone[]) : kept;
}
