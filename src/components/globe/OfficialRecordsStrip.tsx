"use client";

import { useMemo, useState } from "react";
import { useOfficialRecords } from "@/hooks/useOfficialRecords";
import { OfficialRecordA4Modal } from "@/components/globe/OfficialRecordA4Modal";

// 양피지 사건 파일(ParchmentDossier)과 같은 색팔레트
const INK = "#141310";
const MUTED = "#5B4F3D";
const FAINT = "#665E50";
const RULE = "#DDD4C3";
const WELL = "#E4DACA";

/**
 * 속보 데스크 「공식 문서」 탭 맨 위의 1등급 공식 원문 줄.
 *
 * 최근 1등급 문서를 바로 보여 주고, 한 번 누르면 화면 가운데 A4 전보 창이 바로 열린다.
 * 자동으로 뜨지 않는다 — 사용자가 누를 때만 연다. 받은 문서가 없으면 아무것도 그리지 않는다.
 */
export function OfficialRecordsStrip({ en }: { en: boolean }) {
  const records = useOfficialRecords(true);
  const tier1 = useMemo(() => records.filter((r) => r.tier === 1).slice(0, 6), [records]);
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  if (tier1.length === 0) return null;

  return (
    <section className="border-b px-3 py-2" style={{ borderColor: RULE }} data-official-records-strip>
      <p className="flex items-baseline gap-1.5 font-mono text-micro uppercase tracking-[0.12em]" style={{ color: FAINT }}>
        <span style={{ color: INK }}>{en ? "TIER-1 OFFICIAL RECORDS · A4" : "1등급 공식 원문 · A4"}</span>
        <span className="tabular-nums">{tier1.length}</span>
      </p>
      <div className="mt-1.5 flex flex-col gap-1">
        {tier1.map((record, i) => (
          <button
            key={record.id}
            type="button"
            onClick={() => setOpenIndex(i)}
            className="border px-2 py-1.5 text-left transition-colors hover:brightness-95"
            style={{ borderColor: RULE, background: WELL, color: INK }}
            title={en ? "Open the A4 official record" : "A4 공식 원문으로 열기"}
            data-official-record-strip-item
          >
            <span className="flex items-baseline gap-1.5 font-mono text-micro leading-none" style={{ color: FAINT }}>
              <span className="border px-1 font-bold" style={{ borderColor: MUTED, color: MUTED }}>
                A4
              </span>
              <span className="truncate" style={{ color: MUTED }}>
                {record.source}
              </span>
              <span className="ml-auto shrink-0 tabular-nums">{record.publishedAt.slice(5, 10)}</span>
            </span>
            <span className="mt-1 line-clamp-2 block text-meta font-semibold leading-snug">{record.title}</span>
          </button>
        ))}
      </div>
      {openIndex != null ? (
        <OfficialRecordA4Modal en={en} records={tier1} initialIndex={openIndex} onClose={() => setOpenIndex(null)} />
      ) : null}
    </section>
  );
}
