"use client";

import { useMemo } from "react";
import { DocBundle } from "@/components/globe/DocBundle";
import type { NewsStreamItem } from "@/lib/news/types";
import { issuerNameEn, issuerNameKo } from "@/lib/countryName";
import { KIND_KO } from "@/lib/officialDocs/classify";
import type { DocKind } from "@/data/officialDocs";
import { pickNewDocs } from "@/lib/officialDocs/newDocs";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import { localizedDoc } from "@/lib/officialDocs/translate";
import { usePolledOfficialDocs } from "@/hooks/usePolledOfficialDocs";

const NEW_MS = 48 * 3_600_000;

const KIND_EN: Record<string, string> = {
  "joint-statement": "Joint statement",
  treaty: "Treaty",
  factsheet: "Fact sheet",
  readout: "Readout",
  statement: "Statement",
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
      <p className="flex shrink-0 items-center gap-1 px-1 pt-1 text-micro font-semibold sm:sticky sm:top-0 sm:z-10 sm:bg-[#e9d9b4]">
        <span className="rounded-sm bg-[#2a1c0a] px-1 bg-emerald-500/25 text-emerald-100">{en ? "New official docs" : "신규 공식 문서"}</span>
        <span className="tabular-nums text-[#5c4020]/75">{docs.length}</span>
      </p>
      {docs.map((d) => {
        const shown = localizedDoc(d, en);
        const fresh = now - Date.parse(d.publishedAt ?? "") < NEW_MS;
        return (
          <button
            key={d.id}
            type="button"
            onClick={() => onSelect(d.id)}
            className={`w-44 shrink-0 rounded-sm border px-2 py-1 text-left text-micro leading-snug sm:w-full ${
              d.id === selectedId ? "border-[#6b4a22] bg-[#f7edd4]" : "border-[#6b4a22]/25 bg-[#efe0bc]/70 hover:bg-[#f3e6c8]"
            }`}
            aria-pressed={d.id === selectedId}
            aria-haspopup="dialog"
            title={en ? "Open this document full screen" : "전체 화면으로 열기"}
          >
            <span className="flex items-center gap-1 text-[#5c4020]/80">
              {issuerLabel(d.issuerId, en)} · {kindLabel(d.kind, en)}
              {fresh ? <span className="rounded-sm bg-rose-600 px-1 text-white">NEW</span> : null}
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
