import type { OfficialRecord } from "@/lib/officialRecords";

/**
 * 1차 공시·FMS A4 원문 창 열기 상태 — 패널 줄과 시안 Flash 배너가 같은 창을 연다.
 *
 * 어디서 부르든(공시·FMS 패널 줄 클릭, 위쪽 시안 배너 클릭) 전역 `FilingA4Host` 하나가
 * 이 상태를 읽어 `OfficialRecordA4Modal`(양피지 A4 + 전보음)을 띄운다.
 */

export type FilingA4State = {
  records: OfficialRecord[];
  at: number;
} | null;

let state: FilingA4State = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

export function openFilingA4(
  recordOrRecords: OfficialRecord | readonly OfficialRecord[],
  now: number = Date.now(),
): void {
  const list = (Array.isArray(recordOrRecords) ? recordOrRecords : [recordOrRecords]).filter(
    (record): record is OfficialRecord =>
      Boolean(record) && typeof record.sourceUrl === "string" && record.sourceUrl.length > 0,
  );
  if (list.length === 0) return;
  state = { records: list.slice(), at: now };
  emit();
}

export function closeFilingA4(): void {
  if (state === null) return;
  state = null;
  emit();
}

export function getFilingA4State(): FilingA4State {
  return state;
}

export function subscribeFilingA4(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 테스트 전용 */
export function resetFilingA4(): void {
  state = null;
  listeners.clear();
}
