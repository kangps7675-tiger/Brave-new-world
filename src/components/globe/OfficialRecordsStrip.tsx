"use client";

import { useMemo, useState } from "react";
import { useOfficialRecords } from "@/hooks/useOfficialRecords";
import { OfficialRecordA4Modal } from "@/components/globe/OfficialRecordA4Modal";
import { BisExportControlBadge } from "@/components/globe/BisExportControlBadge";

// 터미널 수신함(흑요석) 팔레트 — 종이색은 A4 공식 원문 창 안에만 남긴다
const INK = "#e6edf3";
const AMBER = "#fbbf24";
const MUTED = "#8b949e";
const FAINT = "#8b949e";
const RULE = "#1e2633";
const WELL = "#0d1117";

/**
 * 속보 데스크 「공식 문서」 탭 맨 위의 1등급 공식 원문 줄.
 *
 * 최근 1등급 문서를 바로 보여 주고, 한 번 누르면 화면 가운데 A4 전보 창이 바로 열린다.
 * 자동으로 뜨지 않는다 — 사용자가 누를 때만 연다. 받은 문서가 없으면 아무것도 그리지 않는다.
 */
export function OfficialRecordsStrip({ en }: { en: boolean }) {
  const records = useOfficialRecords(true);
  const tier1 = useMemo(() => {
    // BIS 수출통제(Entity List·EAR·반도체·AI) 문서를 먼저 세워 일반 관보에 묻히지 않게 한다.
    return records
      .filter((r) => r.tier === 1)
      .map((r, idx) => ({ r, idx }))
      .sort((a, b) => {
        const ab = a.r.bisExportControl?.matched ? 1 : 0;
        const bb = b.r.bisExportControl?.matched ? 1 : 0;
        if (ab !== bb) return bb - ab;
        return b.r.publishedAt.localeCompare(a.r.publishedAt) || a.idx - b.idx;
      })
      .slice(0, 6)
      .map((x) => x.r);
  }, [records]);
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  if (tier1.length === 0) return null;

  return (
    <section className="border-b px-3 py-2" style={{ borderColor: RULE }} data-official-records-strip>
      <p className="flex items-baseline gap-1.5 font-mono text-micro uppercase tracking-[0.14em]" style={{ color: FAINT }}>
        <span style={{ color: AMBER }}>{en ? "TIER-1 OFFICIAL RECORDS · A4" : "1등급 공식 원문 · A4"}</span>
        <span className="tabular-nums">{tier1.length}</span>
      </p>
      <div className="mt-1.5 flex flex-col gap-1">
        {tier1.map((record, i) => (
          <button
            key={record.id}
            type="button"
            onClick={() => setOpenIndex(i)}
            className="rounded-[2px] border px-2 py-1.5 text-left transition-colors hover:border-cv-amber/45"
            style={{ borderColor: RULE, background: WELL, color: INK }}
            title={en ? "Open the A4 official record" : "A4 공식 원문으로 열기"}
            data-official-record-strip-item
          >
            <span className="flex flex-wrap items-center gap-1.5 font-mono text-micro leading-none" style={{ color: FAINT }}>
              <span className="border px-1 font-bold" style={{ borderColor: "rgba(245,158,11,0.5)", color: AMBER }}>
                A4
              </span>
              {record.bisExportControl?.matched ? (
                <BisExportControlBadge signal={record.bisExportControl} en={en} />
              ) : null}
              <span className="min-w-0 truncate" style={{ color: MUTED }}>
                {record.source}
              </span>
              <span className="ml-auto shrink-0 tabular-nums">{record.publishedAt.slice(5, 10)}</span>
            </span>
            <span className="mt-1 line-clamp-2 block text-meta font-semibold leading-snug" style={{ color: INK }}>{record.title}</span>
          </button>
        ))}
      </div>
      {openIndex != null ? (
        <OfficialRecordA4Modal en={en} records={tier1} initialIndex={openIndex} onClose={() => setOpenIndex(null)} />
      ) : null}
    </section>
  );
}
