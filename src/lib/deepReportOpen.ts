"use client";

/**
 * 웹 심층 보고서를 여는 작은 사건 하나 — 어디서든 이 함수만 부르면 사이드바가 열린다.
 * 양피지 사건 파일 안, 상단 메뉴, 지구본 위 어디서든 같은 문을 쓴다.
 */

export const DEEP_REPORT_OPEN_EVENT = "cv:deep-report-open";

/**
 * 여는 대상. issue는 장기 사안(이슈 레지스트리 id)으로 사이드바를 연다 — 자산 상세 카드의
 * 「심층 보고서 열기」가 자산에 걸린 지역(이란·호르무즈, 러·우크라, 대만해협 …)으로 연다.
 */
export type DeepReportOpenTarget =
  | { kind: "case" | "doc" | "research" | "issue"; id: string }
  | null;

export function openDeepReport(target: DeepReportOpenTarget): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<DeepReportOpenTarget>(DEEP_REPORT_OPEN_EVENT, { detail: target }));
}
