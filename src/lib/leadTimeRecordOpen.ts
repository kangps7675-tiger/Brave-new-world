"use client";

/**
 * 「선행 적중 기록」 창을 여는 작은 사건.
 * 시차 레이더 띠(`LeadLagRadarStrip`)의 「적중 기록」 단추가 이 이벤트를 쏘고,
 * DashboardTopChrome 이 듣고 LeadTimeTrackRecordModal 을 연다.
 */

export const LEAD_TIME_RECORD_OPEN_EVENT = "cv:lead-time-record-open";

export function openLeadTimeRecord(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(LEAD_TIME_RECORD_OPEN_EVENT));
}
