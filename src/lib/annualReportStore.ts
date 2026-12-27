/**
 * 연례 보고서 노트 창 열기 상태. 도크 선반 카드가 `openAnnualReport`를 부르고,
 * 전역 `AnnualReportNoteModal` 하나가 이 상태를 읽어 창을 띄운다(싱크탱크 리더와 같은 방식).
 */
import { getAnnualReport } from "@/data/annualReports";

export type AnnualReportState = { id: string; at: number } | null;

let state: AnnualReportState = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

/** 노트가 있는 보고서 id만 연다. 없으면 false */
export function openAnnualReport(id: string, now: number = Date.now()): boolean {
  if (!getAnnualReport(id)) return false;
  state = { id, at: now };
  emit();
  return true;
}

export function closeAnnualReport(): void {
  if (state === null) return;
  state = null;
  emit();
}

export function getAnnualReportState(): AnnualReportState {
  return state;
}

export function subscribeAnnualReport(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 테스트 전용 */
export function resetAnnualReport(): void {
  state = null;
  listeners.clear();
}
