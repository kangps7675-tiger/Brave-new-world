"use client";

import { useEffect } from "react";
import { ANNUAL_REPORTS } from "@/data/annualReports";
import { markReportSeen, pickReleaseToOpen, readSeenReportIds } from "@/lib/annualReportRelease";
import { getAnnualReportState, openAnnualReport } from "@/lib/annualReportStore";

/** 지구본이 자리 잡고 한가해진 뒤 이 시간만큼 기다렸다가 연다(시작값) */
export const RELEASE_OPEN_DELAY_MS = 6000;

/** 다른 창이 떠 있는지. 속보 배너와 모달 대화상자가 있으면 열지 않는다 */
function anotherWindowOpen(): boolean {
  if (typeof document === "undefined") return true;
  return Boolean(document.querySelector('[data-flash-banner], [role="dialog"][aria-modal="true"]'));
}

/**
 * 새로 나온 보고서 노트를 한 번만 자동으로 연다. 화면에는 아무것도 그리지 않는다.
 * `enabled`가 거짓이면(랜딩 막·로딩·모바일·다른 양피지 창) 타이머를 걸지 않고, 걸린 뒤에도 다시 확인한다.
 */
export function AnnualReportReleaseWatcher({ enabled }: { enabled: boolean }) {
  useEffect(() => {
    if (!enabled) return undefined;
    const timer = window.setTimeout(() => {
      if (getAnnualReportState() !== null || anotherWindowOpen()) return;
      const report = pickReleaseToOpen(ANNUAL_REPORTS, Date.now(), readSeenReportIds());
      if (!report) return;
      markReportSeen(report.id);
      openAnnualReport(report.id);
    }, RELEASE_OPEN_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [enabled]);
  return null;
}
