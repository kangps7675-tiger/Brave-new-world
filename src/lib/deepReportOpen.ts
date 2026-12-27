"use client";

/**
 * 웹 심층 보고서를 여는 작은 문 — 어디서든 이 함수만 부르면 사이드바가 열린다.
 * 상단 메뉴, 지구본 위 어디서든 같은 문을 쓴다.
 *
 * 2026-12-27 필성 님 지시(「사건심층까지 지워라」)로 사건·장기 사안을 바로 여는 대상(anchor)을 걷어냈다.
 * 이제 문은 하나 — 「실시간 논문」 지면으로 연다.
 */

export const DEEP_REPORT_OPEN_EVENT = "cv:deep-report-open";

export function openDeepReport(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(DEEP_REPORT_OPEN_EVENT));
}
