"use client";

import { useMemo, useState } from "react";
import type { StackItem } from "@/lib/incidentStack/build";
import { useOfficialRecords } from "@/hooks/useOfficialRecords";
import { matchOfficialRecordsForEvent, officialEventFromStackItem } from "@/lib/officialRecords";
import { OfficialRecordA4Modal } from "@/components/globe/OfficialRecordA4Modal";

// 양피지 사건 파일(ParchmentDossier)과 같은 색팔레트
const INK = "#141310";
const MUTED = "#5B4F3D";
const RULE = "#DDD4C3";
const WELL = "#E4DACA";

/**
 * 사건 파일 머리말의 「공식 원문 A4」 단추.
 *
 * 이 사건과 시간 창(±72시간)·국가·핵심 낱말이 맞는 1등급 공식 원문이 실제로 있을 때만 나온다.
 * 맞는 문서가 없으면 아무것도 그리지 않는다. 누르면 A4 원문 창이 위에 열린다.
 */
export function OfficialRecordA4Button({ en, item }: { en: boolean; item: StackItem }) {
  const records = useOfficialRecords(true);
  const event = useMemo(
    () => officialEventFromStackItem(item),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [item.id, item.title, item.titleEn, item.detail, item.detailEn, item.at, item.place],
  );
  const matched = useMemo(
    () => (records.length > 0 ? matchOfficialRecordsForEvent(event, records, { windowHours: 72 }) : []),
    [records, event],
  );
  const [open, setOpen] = useState(false);

  if (matched.length === 0) return null;

  return (
    <span className="inline-flex items-baseline" data-official-record-a4-wrap>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 border px-2 py-1 text-micro font-semibold leading-none"
        style={{ borderColor: RULE, background: WELL, color: INK }}
        aria-label={en ? "Open the original official record on A4" : "공식 원문 A4 창 열기"}
        data-official-record-a4-button
      >
        <span className="border px-1 font-mono text-micro font-bold leading-[1.35]" style={{ borderColor: MUTED, color: MUTED }}>
          A4
        </span>
        {en ? "Official record A4" : "공식 원문 A4"}
        <span className="font-mono text-micro tabular-nums" style={{ color: MUTED }}>
          {matched.length}
        </span>
      </button>
      {open ? <OfficialRecordA4Modal en={en} records={matched} onClose={() => setOpen(false)} /> : null}
    </span>
  );
}
