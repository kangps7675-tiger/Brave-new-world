"use client";

import { useSyncExternalStore } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { OfficialRecordA4Modal } from "@/components/globe/OfficialRecordA4Modal";
import {
  closeFilingA4,
  getFilingA4State,
  subscribeFilingA4,
} from "@/lib/filingA4Store";

/**
 * 1차 공시·FMS A4 원문 창 자리 — `MacroReportHost`처럼 앱 전체에 하나만 둔다.
 * 상태가 있으면 양피지 `OfficialRecordA4Modal`을 띄운다(창이 열릴 때 전보음은 모달이 낸다).
 */
export function FilingA4Host({ lang }: { lang: LabelLanguage }) {
  const state = useSyncExternalStore(subscribeFilingA4, getFilingA4State, getFilingA4State);
  if (!state) return null;
  return <OfficialRecordA4Modal en={lang === "en"} records={state.records} onClose={closeFilingA4} />;
}
