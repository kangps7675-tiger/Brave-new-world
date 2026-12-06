"use client";

import { useMemo, useState } from "react";
import { AnalysisSection } from "@/components/globe/AnalysisSection";
import { ArticleThumb } from "@/components/globe/ArticleThumb";
import { OriginalLinks, PolledDocsSection } from "@/components/globe/PolledDocsSection";
import { useAnalysisItems } from "@/hooks/useAnalysisItems";
import { usePolledOfficialDocs } from "@/hooks/usePolledOfficialDocs";
import { issuerNameEn, issuerNameKo } from "@/lib/countryName";
import { KIND_KO } from "@/lib/officialDocs/classify";
import type { DocKind } from "@/data/officialDocs";
import { bundleCount, bundleForDoc } from "@/lib/officialDocs/bundle";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import { localizedDoc } from "@/lib/officialDocs/translate";
import type { NewsStreamItem } from "@/lib/news/types";

/** 웹페이지로 된 공식 문서를 우리가 찍어 둔 첫 화면 사진. 없으면(예전 문서 등) 자리를 비운다. */
function DocPagePhoto({ id, alt }: { id: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <a href={`/api/official-docs/image/${id}`} target="_blank" rel="noopener noreferrer" className="mt-2 block" data-doc-page-photo>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`/api/official-docs/image/${id}`}
        alt={alt}
        loading="lazy"
        onError={() => setFailed(true)}
        className="max-h-80 w-full rounded-sm border border-[#6b4a22]/25 bg-white object-cover object-top"
      />
      <span className="mt-0.5 block text-micro text-[#5c4020]/70">원문 화면을 찍은 사진(첫 장면) · 눌러서 크게 보기</span>
    </a>
  );
}

const KIND_EN: Record<string, string> = {
  "joint-statement": "Joint statement",
  treaty: "Treaty",
  factsheet: "Fact sheet",
  readout: "Readout",
  statement: "Statement",
};

/**
 * 공식 원문 하나를 한 묶음으로 보여 주는 창. 위에는 원문 자체(우리가 저장한 문서 화면, 없으면 발행처가 준 제목·요약),
 * 아래에는 그 원문과 같은 사안으로 묶인 기사·싱크탱크 분석·다른 공식 문서(맞서는 당사국 포함)가 같은 자리에 들어간다.
 * 묶인 다른 공식 문서를 누르면 그 문서의 묶음으로 옮겨 가고, 되돌아올 수 있다.
 */
export function DocBundle({
  doc: first,
  en,
  newsPool,
  onBack,
  backLabel,
}: {
  doc: PolledDoc;
  en: boolean;
  newsPool: readonly NewsStreamItem[];
  onBack: () => void;
  backLabel?: string;
}) {
  const [trail, setTrail] = useState<PolledDoc[]>([first]);
  const doc = trail[trail.length - 1]!;
  const polled = usePolledOfficialDocs();
  const analysisItems = useAnalysisItems();
  const bundle = useMemo(
    () => bundleForDoc(doc, { news: newsPool, analysis: analysisItems, polled }),
    [doc, newsPool, analysisItems, polled],
  );
  const total = bundleCount(bundle);
  const shown = localizedDoc(doc, en);
  const summary = shown.summary || doc.summary;
  const summaryIsOriginal = !shown.summary && Boolean(doc.summary);
  const issuer = en ? issuerNameEn(doc.issuerId) : issuerNameKo(doc.issuerId);
  const kind = en ? (KIND_EN[doc.kind] ?? doc.kind) : (KIND_KO[doc.kind as DocKind] ?? doc.kind);
  const back = () => (trail.length > 1 ? setTrail(trail.slice(0, -1)) : onBack());

  return (
    <div className="space-y-3" data-doc-bundle data-doc-id={doc.id}>
      <button
        type="button"
        onClick={back}
        className="rounded-sm border border-[#6b4a22]/40 bg-[#efe0bc]/95 px-2.5 py-0.5 text-micro text-[#3d2a12] hover:bg-[#e8d6a8]"
        data-doc-bundle-back
      >
        {trail.length > 1 ? (en ? "← Previous document" : "← 이전 문서") : (backLabel ?? (en ? "← Back" : "← 돌아가기"))}
      </button>

      {/* 1. 원문 자체 — 문서 한 장처럼 */}
      <article className="rounded-sm border border-[#6b4a22]/35 bg-[#fffdf6] px-3 py-3 text-[#2a1c0a] shadow-sm" data-doc-face>
        <p className="border-b border-[#6b4a22]/25 pb-1 text-micro font-semibold uppercase tracking-wide text-[#5c4020]">
          {issuer}
          {doc.agency ? ` · ${doc.agency}` : ""}
          <span className="ml-2 rounded-sm bg-[#6b4a22]/12 px-1 normal-case tracking-normal">{kind}</span>
          <span className="float-right font-normal normal-case tracking-normal tabular-nums">{doc.publishedAt ?? ""}</span>
        </p>
        <h3 className="mt-2 font-serif text-base font-semibold leading-snug">{shown.title}</h3>
        {shown.original ? <p className="mt-0.5 text-micro text-[#5c4020]/70">{en ? "Original title: " : "원문 제목: "}{shown.original}</p> : null}
        {doc.fileAvailable && doc.fileRendered ? <DocPagePhoto id={doc.id} alt={shown.title} /> : null}
        {doc.fileAvailable ? (
          <iframe
            title={shown.title}
            src={`/api/official-docs/file/${doc.id}`}
            loading="lazy"
            className="mt-2 h-[58vh] w-full rounded-sm border border-[#6b4a22]/25 bg-white"
            data-doc-capture
          />
        ) : summary ? (
          <div className="mt-2" data-doc-text>
            <p className="whitespace-pre-wrap font-serif text-meta leading-relaxed">{summary}</p>
            <p className="mt-1.5 text-micro text-[#5c4020]/75">
              {summaryIsOriginal ? (en ? "Original wording, not yet translated. " : "원문 그대로이며 번역 준비 중입니다. ") : ""}
              {en
                ? "This is the summary the issuer's feed gave, not the full text. We have no saved copy of the full page to show here."
                : "발행처 피드가 준 요약이며 전문이 아닙니다. 여기서 보여 드릴 수 있는 저장본(문서 화면)이 아직 없습니다."}
            </p>
          </div>
        ) : (
          <p className="mt-2 rounded-sm border border-dashed border-[#6b4a22]/40 px-2 py-1 text-micro text-[#5c4020]/80" data-doc-text>
            {en ? "The feed gave no text for this document and we have no saved copy. Use the original link." : "발행처 피드에 본문 요약이 없고 저장본도 없습니다. 원문 링크로 확인하세요."}
          </p>
        )}
        <OriginalLinks doc={doc} en={en} />
        <p className="mt-1 text-micro text-[#5c4020]/70">
          {en
            ? "Collected automatically, not reviewed. This records what the body said, not a verified fact."
            : "자동 수집이며 검수 전입니다. 사실로 확인된 것이 아니라 그 기관이 이렇게 말했다는 기록입니다."}
        </p>
      </article>

      {/* 2. 이 원문과 한 묶음인 자료 */}
      <div className="rounded-sm bg-[#6b4a22]/10 px-2 py-1" data-doc-bundle-head>
        <p className="text-meta font-semibold text-[#3d2a12]">
          {en ? "Bundled with this document" : "이 원문과 묶인 자료"} · {total}
          {total > 0 ? (
            <span className="ml-1 font-normal text-[#5c4020]/80">
              {[
                bundle.articles.length ? `${en ? "press" : "기사"} ${bundle.articles.length}` : null,
                bundle.analysis.length ? `${en ? "analysis" : "분석"} ${bundle.analysis.length}` : null,
                bundle.docs.length ? `${en ? "other official docs" : "다른 공식 문서"} ${bundle.docs.length}` : null,
              ].filter(Boolean).join(" · ")}
            </span>
          ) : null}
        </p>
        <p className="text-micro text-[#5c4020]/80">
          {en ? "Linked to this document by shared places, actors and wording within the same period." : "같은 시기에 같은 지명·당사국·표현이 겹쳐 이어 놓았습니다."}
        </p>
      </div>

      {total === 0 ? (
        <p className="px-0.5 text-micro text-[#5c4020]/70" data-doc-bundle-empty>
          {en ? "No press report, analysis or other official document is linked to this one yet." : "이 원문에 묶인 기사·분석·다른 공식 문서가 아직 없습니다."}
        </p>
      ) : null}

      {bundle.articles.length > 0 ? (
        <section data-doc-bundle-articles>
          <p className="px-0.5 text-micro font-semibold text-[#5c4020]">{en ? "Press reports on the same matter" : "같은 사안을 다룬 언론 기사"}</p>
          <ul className="mt-1 grid gap-1">
            {bundle.articles.map((row) => (
              <li key={row.url} className="flex gap-2 rounded-sm border border-[#6b4a22]/20 bg-[#f7edd4]/70 px-2 py-1">
                <ArticleThumb src={row.imageUrl} href={row.url} />
                <div className="min-w-0 flex-1">
                <p className="text-micro leading-snug">
                  <a href={row.url} target="_blank" rel="noopener noreferrer" className="underline">{row.title}</a>
                </p>
                <p className="mt-0.5 text-micro text-[#5c4020]">
                  {row.source}
                  {row.label ? <span className="ml-1 rounded-sm bg-[#6b4a22]/15 px-1">{row.label}</span> : null}
                </p>
                              </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <AnalysisSection matches={bundle.analysis} en={en} />

      <PolledDocsSection
        matches={bundle.docs}
        en={en}
        onOpen={(d) => setTrail((t) => [...t, d])}
      />
    </div>
  );
}
