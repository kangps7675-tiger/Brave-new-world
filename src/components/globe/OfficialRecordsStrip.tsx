"use client";

import { useMemo, useState } from "react";
import { useOfficialRecords } from "@/hooks/useOfficialRecords";
import { OfficialRecordA4Modal, resolveAgencyDirectBadge } from "@/components/globe/OfficialRecordA4Modal";
import { BisExportControlBadge } from "@/components/globe/BisExportControlBadge";
import { DefenseCompanyLinks } from "@/components/globe/DefenseCompanyLinks";
import { PrimaryRecordBadge } from "@/components/ui/PrimaryRecordBadge";
import { classifyPrimaryRecordUrl } from "@/lib/primaryRecordSource";
import { defenseLinksForOfficialRecord } from "@/lib/defenseCompanyLinks";
import type { OfficialRecord } from "@/lib/officialRecords";

// 터미널 수신함(흑요석) 팔레트 — 종이색은 A4 공식 원문 창 안에만 남긴다
const INK = "#f1f5f9";
const AMBER = "#f59e0b";
const MUTED = "#64748b";
const FAINT = "#64748b";
const RULE = "#334155";
const WELL = "#0f172a";

/**
 * 속보 데스크 「공식 문서」 탭 맨 위의 1등급 공식 원문 줄.
 *
 * 최근 1등급 문서를 바로 보여 주고, 한 번 누르면 화면 가운데 A4 전보 창이 바로 열린다.
 * 자동으로 뜨지 않는다 — 사용자가 누를 때만 연다. 받은 문서가 없으면 아무것도 그리지 않는다.
 */
export const OFFICIAL_STRIP_LIMIT = 8;
const NEW_OFFICIAL_SOURCE_IDS = new Set(["dod-contracts", "unsc", "iaea"]);

/**
 * 「1등급 공식 원문」 줄에 세울 순서를 고른다.
 * BIS 수출통제(Entity List·EAR·반도체·AI) → 급한 항목(국방부 무기·탄약 계약, 안보리 제재·휴전, IAEA 핵시설)
 * → 국방부 계약·UN·IAEA 나머지 → 일반 관보 순으로 세워 묻히지 않게 한다.
 */
export function selectOfficialRecordsForStrip(records: readonly OfficialRecord[]): OfficialRecord[] {
  const rank = (r: OfficialRecord): number => {
    if (r.bisExportControl?.matched) return 0;
    if (r.urgent) return 1;
    if (NEW_OFFICIAL_SOURCE_IDS.has(r.sourceId)) return 2;
    return 3;
  };
  return records
    .filter((r) => r.tier === 1)
    .map((r, idx) => ({ r, idx }))
    .sort((a, b) => rank(a.r) - rank(b.r) || b.r.publishedAt.localeCompare(a.r.publishedAt) || a.idx - b.idx)
    .slice(0, OFFICIAL_STRIP_LIMIT)
    .map((x) => x.r);
}

export function OfficialRecordsStrip({ en }: { en: boolean }) {
  const records = useOfficialRecords(true);
  const tier1 = useMemo(() => selectOfficialRecordsForStrip(records), [records]);
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  if (tier1.length === 0) return null;

  return (
    <section className="border-b px-3 py-2" style={{ borderColor: RULE }} data-official-records-strip>
      <p className="flex items-baseline gap-1.5 font-mono text-micro uppercase tracking-[0.14em]" style={{ color: FAINT }}>
        <span style={{ color: AMBER }}>{en ? "TIER-1 OFFICIAL RECORDS · A4" : "1등급 공식 원문 · A4"}</span>
        <span className="tabular-nums">{tier1.length}</span>
      </p>
      <div className="mt-1.5 flex flex-col gap-1">
        {tier1.map((record, i) => {
          const direct = NEW_OFFICIAL_SOURCE_IDS.has(record.sourceId)
            ? resolveAgencyDirectBadge({ sourceId: record.sourceId, source: record.source, agency: record.agency })
            : null;
          const companyLinks = defenseLinksForOfficialRecord(record);
          return (
            <div key={record.id} data-official-record-strip-item className="rounded-[2px] border" style={{ borderColor: RULE, background: WELL }}>
              <button
                type="button"
                onClick={() => setOpenIndex(i)}
                className="w-full rounded-[2px] px-2 py-1.5 text-left transition-colors hover:border-cv-amber/45"
                style={{ color: INK }}
                title={en ? "Open the A4 official record" : "A4 공식 원문으로 열기"}
              >
                <PrimaryRecordBadge
                  en={en}
                  issuer={record.agency}
                  tone="dark"
                  size="sm"
                  authority={classifyPrimaryRecordUrl(record.sourceUrl)?.authority}
                  className="mb-1"
                />
                <span className="flex flex-wrap items-center gap-1.5 font-mono text-micro leading-none" style={{ color: FAINT }}>
                  <span className="border px-1 font-bold" style={{ borderColor: "rgba(245,158,11,0.5)", color: AMBER }}>
                    A4
                  </span>
                  {record.bisExportControl?.matched ? (
                    <BisExportControlBadge signal={record.bisExportControl} en={en} />
                  ) : null}
                  {direct ? (
                    <span className="border px-1 font-bold" style={{ borderColor: direct.ink, color: direct.ink }} data-strip-direct={direct.kind}>
                      {en ? direct.en : direct.ko}
                    </span>
                  ) : null}
                  <span className="min-w-0 truncate" style={{ color: MUTED }}>
                    {record.source}
                  </span>
                  <span className="ml-auto shrink-0 tabular-nums">{record.publishedAt.slice(5, 10)}</span>
                </span>
                <span className="mt-1 line-clamp-2 block text-meta font-semibold leading-snug" style={{ color: INK }}>{record.title}</span>
              </button>
              {companyLinks.length > 0 ? (
                <div className="px-2 pb-1.5">
                  <DefenseCompanyLinks links={companyLinks} en={en} tone="dark" />
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
      {openIndex != null ? (
        <OfficialRecordA4Modal en={en} records={tier1} initialIndex={openIndex} onClose={() => setOpenIndex(null)} />
      ) : null}
    </section>
  );
}
