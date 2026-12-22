/**
 * 「7일 OSINT 카니우 보고서」 모달 열기 상태 — CRINK 기지 3D 블록과 해협 마커가 같은 창을 연다.
 *
 * 어디서 부르든 전역 `CrinkOsintReportModal` 하나가 이 상태를 읽어 양피지 창을 띄운다.
 * 값은 id 두 가지뿐이다(baseId | chokepoint 포인트 id). 실제 제원·집계는 모달이 해석한다.
 */

export type CrinkOsintReportTargetRef =
  | { kind: "base"; id: string }
  | { kind: "chokepoint"; id: string };

export type CrinkOsintReportState = {
  target: CrinkOsintReportTargetRef;
  at: number;
} | null;

let state: CrinkOsintReportState = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

/** 보고서 창을 연다. id가 비면 열지 않고 false를 돌려준다. */
export function openCrinkOsintReport(
  target: CrinkOsintReportTargetRef,
  now: number = Date.now(),
): boolean {
  const id = (target?.id ?? "").trim();
  if (!id) return false;
  state = { target: { kind: target.kind, id }, at: now };
  emit();
  return true;
}

export function closeCrinkOsintReport(): void {
  if (state === null) return;
  state = null;
  emit();
}

export function getCrinkOsintReportState(): CrinkOsintReportState {
  return state;
}

export function subscribeCrinkOsintReport(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 테스트 전용 */
export function resetCrinkOsintReport(): void {
  state = null;
  listeners.clear();
}
