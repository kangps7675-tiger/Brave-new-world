"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { MacroBriefingParchment } from "@/components/globe/polymarket/MacroBriefingParchment";
import type { LabelLanguage } from "@/lib/layerPrefs";
import {
  closeMacroReport,
  getMacroReportState,
  subscribeMacroReport,
} from "@/lib/macroReportStore";
import type { NewsStreamItem } from "@/lib/news/types";

/**
 * 매크로 양피지 리포트 창 하나 — 화면 어디서 열든(수신함 그래프·위쪽 배너) 이 자리에서 뜬다.
 * 본문으로 포털을 열어 좌우 독의 transform에 fixed가 어긋나지 않게 한다.
 */
export function MacroReportHost({
  lang,
  newsPool,
}: {
  lang: LabelLanguage;
  /** 지금 화면의 소식 창(라이브 풀). 없으면 리포트가 열 때 직접 받는다 */
  newsPool?: readonly NewsStreamItem[] | null;
}) {
  const state = useSyncExternalStore(subscribeMacroReport, getMacroReportState, getMacroReportState);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  if (!mounted || typeof document === "undefined" || !state) return null;

  return createPortal(
    <MacroBriefingParchment
      key={`${state.row.event.id}:${state.at}`}
      lang={lang}
      row={state.row}
      newsPool={newsPool}
      onClose={closeMacroReport}
    />,
    document.body,
  );
}
