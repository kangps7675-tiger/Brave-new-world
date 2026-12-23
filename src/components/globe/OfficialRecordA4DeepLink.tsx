"use client";

import { useEffect, useState } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { useOfficialRecords } from "@/hooks/useOfficialRecords";
import { OfficialRecordA4Modal } from "@/components/globe/OfficialRecordA4Modal";
import { recordIdFromSearch } from "@/lib/officialRecordDeepLink";

/**
 * 메일의 「CrossCheckGlobe에서 A4로 열기」 링크(`/?enter=1&record=<id>`)를 받는 자리.
 *
 * 아침 메일의 1차 공식 원문 칸은 문서마다 이 주소를 단다. 지구본이 뜬 뒤 1등급 공식 원문 목록에서
 * 그 id의 문서를 찾으면 A4 전보 창을 바로 연다. 문서를 못 찾거나 목록을 못 받으면 아무것도 그리지 않는다
 * (빈 창·오류 창을 띄우지 않는다).
 *
 * 처음에는 주소를 읽지 않는다 — 서버가 그린 화면과 어긋나지 않게 마운트 뒤에 읽는다.
 */
export function OfficialRecordA4DeepLink({ lang }: { lang: LabelLanguage }) {
  const [recordId, setRecordId] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    setRecordId(recordIdFromSearch(window.location.search));
  }, []);

  const records = useOfficialRecords(recordId !== null);
  const record = recordId ? records.find((r) => r.id === recordId) ?? null : null;
  if (!record || dismissed) return null;
  return <OfficialRecordA4Modal en={lang === "en"} records={[record]} onClose={() => setDismissed(true)} />;
}

export default OfficialRecordA4DeepLink;
