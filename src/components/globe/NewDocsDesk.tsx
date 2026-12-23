"use client";

import { useMemo } from "react";
import { DocBundle } from "@/components/globe/DocBundle";
import type { NewsStreamItem } from "@/lib/news/types";
import { issuerNameEn, issuerNameKo } from "@/lib/countryName";
import { KIND_KO } from "@/lib/officialDocs/classify";
import type { DocKind } from "@/data/officialDocs";
import { isFreshDoc, pickNewDocs } from "@/lib/officialDocs/newDocs";
import { partyStatementOf } from "@/lib/officialDocs/partyStatements";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import { localizedDoc } from "@/lib/officialDocs/translate";
import { usePolledOfficialDocs } from "@/hooks/usePolledOfficialDocs";

const KIND_EN: Record<string, string> = {
  "joint-statement": "Joint statement",
  treaty: "Treaty",
  factsheet: "Fact sheet",
  readout: "Readout",
  statement: "Statement",
  report: "Report",
  briefing: "Briefing",
};

export function useNewOfficialDocs(): PolledDoc[] {
  const docs = usePolledOfficialDocs();
  return useMemo(() => pickNewDocs(docs, Date.now()), [docs]);
}

function kindLabel(kind: string, en: boolean): string {
  return en ? (KIND_EN[kind] ?? kind) : (KIND_KO[kind as DocKind] ?? kind);
}

function issuerLabel(id: string, en: boolean): string {
  return en ? issuerNameEn(id) : issuerNameKo(id);
}

/** 속보 창 왼쪽 목록의 "신규 공식 문서" 묶음. 문서가 없으면 아무것도 그리지 않는다. */
export function NewDocsNavGroup({
  docs,
  en,
  selectedId,
  onSelect,
}: {
  docs: readonly PolledDoc[];
  en: boolean;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  if (docs.length === 0) return null;
  const now = Date.now();
  return (
    <div className="flex shrink-0 gap-1 sm:flex-col" data-new-docs-nav>
      <p className="flex shrink-0 items-center gap-1 px-1 pt-1 font-mono text-micro font-semibold uppercase tracking-[0.08em] sm:sticky sm:top-0 sm:z-10 sm:bg-[#0f172a]">
        <span className="rounded-[2px] bg-emerald-500/15 px-1 text-emerald-300">{en ? "New official docs" : "신규 공식 문서"}</span>
        <span className="tabular-nums text-cv-termMuted">{docs.length}</span>
      </p>
      {docs.map((d) => {
        const shown = localizedDoc(d, en);
        const fresh = isFreshDoc(d, now);
        const party = partyStatementOf(d);
        return (
          <button
            key={d.id}
            type="button"
            onClick={() => onSelect(d.id)}
            className={`w-44 shrink-0 rounded-[2px] border px-2 py-1 text-left text-micro leading-snug transition-colors sm:w-full ${
              d.id === selectedId
                ? "border-cv-amber/60 bg-cv-amber/10 text-cv-amberText"
                : "border-cv-termLine bg-cv-termBg text-cv-termText hover:border-cv-amber/40 hover:bg-[#1e293b]"
            }`}
            aria-pressed={d.id === selectedId}
            aria-haspopup="dialog"
            title={en ? "Open this document full screen" : "전체 화면으로 열기"}
            data-party-only={party ? "1" : undefined}
            data-verdict={party ? party.verdict : undefined}
          >
            <span className="flex items-center gap-1 font-mono text-cv-termMuted">
              {issuerLabel(d.issuerId, en)} · {kindLabel(d.kind, en)}
              {fresh ? <span className="rounded-[2px] bg-cv-down px-1 text-white">NEW</span> : null}
              {party ? (
                <span className="rounded-[2px] bg-[#dc2626]/20 px-1 text-[#fecaca]" title={en ? party.label.en : party.label.ko}>
                  {en ? "PARTY" : "당사자"}
                </span>
              ) : null}
              <span className="ml-auto tabular-nums">{(d.publishedAt ?? "").slice(5, 10)}</span>
            </span>
            <span className="line-clamp-2 block font-medium">{shown.title}</span>
          </button>
        );
      })}
    </div>
  );
}

/** 신규 공식 문서 하나. 원문 화면과, 그 원문과 같은 사안으로 묶인 기사·분석·다른 공식 문서를 한 묶음으로 보여 준다. */
export function NewDocView({
  doc,
  en,
  newsPool,
  onBack,
}: {
  doc: PolledDoc;
  en: boolean;
  newsPool: readonly NewsStreamItem[];
  onBack: () => void;
}) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3" data-new-doc-view>
      <DocBundle key={doc.id} doc={doc} en={en} newsPool={newsPool} onBack={onBack} backLabel={en ? "← Back to flashes" : "← 속보로 돌아가기"} />
    </div>
  );
}
