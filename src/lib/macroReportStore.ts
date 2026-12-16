import type { MacroCountdownRow } from "@/lib/polymarket/macroMarkets";

/**
 * 매크로 양피지 리포트 열기 상태 — 카운트다운 그래프와 위쪽 배너가 같은 창을 연다.
 *
 * 어디서 부르든(수신함의 매크로 그래프, 위쪽 매크로 배너) 전역 `MacroReportHost` 하나가
 * 이 상태를 읽어 양피지 리포트를 띄운다. 그래서 두 곳의 «같은 리포트»가 모양·자료가 같다.
 */

export type MacroReportState = {
  row: MacroCountdownRow;
  at: number;
} | null;

let state: MacroReportState = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

export function openMacroReport(row: MacroCountdownRow, now: number = Date.now()): void {
  if (!row?.event?.id) return;
  state = { row, at: now };
  emit();
}

export function closeMacroReport(): void {
  if (state === null) return;
  state = null;
  emit();
}

export function getMacroReportState(): MacroReportState {
  return state;
}

export function subscribeMacroReport(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 테스트 전용 */
export function resetMacroReport(): void {
  state = null;
  listeners.clear();
}
