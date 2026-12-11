"use client";

/**
 * 웹 심층 보고서를 여는 작은 사건 하나 — 어디서든 이 함수만 부르면 사이드바가 열린다.
 * 양피지 사건 파일 안, 상단 메뉴, 지구본 위 어디서든 같은 문을 쓴다.
 */

export const DEEP_REPORT_OPEN_EVENT = "cv:deep-report-open";

export type DeepReportOpenTarget = { kind: "case" | "doc" | "research"; id: string } | null;

export function openDeepReport(target: DeepReportOpenTarget): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<DeepReportOpenTarget>(DEEP_REPORT_OPEN_EVENT, { detail: target }));
}
