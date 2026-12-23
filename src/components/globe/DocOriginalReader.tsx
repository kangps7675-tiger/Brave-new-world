"use client";

import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { AnalysisSection } from "@/components/globe/AnalysisSection";
import { KoreaInsightCard } from "@/components/globe/KoreaInsightCard";
import { DocPdfFrame } from "@/components/globe/DocPdfFrame";
import { DocMediaPreview } from "@/components/globe/DocMediaPreview";
import { KR_BLOCKED_LABEL_EN, KR_BLOCKED_LABEL_KO } from "@/lib/dprkMedia";
import { DocOperationLocationButton } from "@/components/globe/DocOperationLocationButton";
import { PartyStatementBadge } from "@/components/globe/PartyStatementBadge";
import { OfficialDocBriefPanel } from "@/components/globe/OfficialDocBriefPanel";
import { OriginalLinks, PolledDocsSection } from "@/components/globe/PolledDocsSection";
import { useAnalysisItems } from "@/hooks/useAnalysisItems";
import { usePolledOfficialDocs } from "@/hooks/usePolledOfficialDocs";
import type { DocKind } from "@/data/officialDocs";
import { issuerNameEn, issuerNameKo } from "@/lib/countryName";
import { KIND_KO } from "@/lib/officialDocs/classify";
import { bundleCount, bundleForDoc, docBundleText } from "@/lib/officialDocs/bundle";
import { briefInputOfDoc } from "@/lib/officialDocs/docBrief";
import { isMilitaryDocSource, militaryDocLocation } from "@/lib/officialDocs/commandOps";
import { partyStatementOf } from "@/lib/officialDocs/partyStatements";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import { koreaCardFor } from "@/lib/insight/koreaCard";
import type { NewsStreamItem } from "@/lib/news/types";

const KIND_EN: Record<string, string> = {
  "joint-statement": "Joint statement",
  treaty: "Treaty",
  factsheet: "Fact sheet",
  readout: "Readout",
  statement: "Statement",
  "press-release": "Press release",
  remarks: "Remarks",
  report: "Report",
  briefing: "Briefing",
};

const MUTED = "#5B4F3D";
const FAINT = "#665E50";

function kindLabel(kind: string, en: boolean): string {
  return en ? (KIND_EN[kind] ?? kind.replace("-", " ")) : (KIND_KO[kind as DocKind] ?? kind);
}

/**
 * 원문 한 건. 큰 화면을 열면 이 칸이 가장 먼저 온다.
 *
 * 순서
 *  1. 발행처, 담당, 종류, 발행일
 *  2. 원문 제목 (발행처가 쓴 그대로)
 *  3. 원문 본문. 저장해 둔 원문 화면이 있으면 그것, 없으면 발행처가 준 요약문을 그대로 옮긴다.
 *  4. 번역. 원문과 다른 언어의 번역문이 있을 때만, 원문 아래에 "번역"이라고 밝혀 붙인다.
 *
 * 우리가 쓴 설명은 여기 들어오지 않는다. 이 칸은 원문만 보여 준다.
 */
export function DocOriginalBlock({ doc, en }: { doc: PolledDoc; en: boolean }) {
  const issuer = en ? issuerNameEn(doc.issuerId) : issuerNameKo(doc.issuerId);
  const kind = kindLabel(doc.kind, en);
  const title = doc.title?.trim() || "";
  const translationTitle = ((en ? doc.titleEn : doc.titleKo) ?? "").trim();
  const showTranslatedTitle = translationTitle.length > 0 && translationTitle !== title;
  const body = (doc.summary ?? "").trim();
  const translationBody = ((en ? doc.summaryEn : doc.summaryKo) ?? "").trim();
  const showTranslatedBody = translationBody.length > 0 && translationBody !== body;
  const hasBody = body.length > 0 || Boolean(doc.fileAvailable) || Boolean(doc.fileSaved);
  const opLocation = isMilitaryDocSource(doc) ? militaryDocLocation(doc) : null;
  const party = partyStatementOf(doc);

  return (
    <article
      className="rounded-sm border bg-[#fffdf6] px-3 py-3 text-[#2a1c0a] shadow-sm"
      style={{ borderColor: "rgba(107,74,34,0.35)" }}
      data-doc-original
      data-doc-id={doc.id}
    >
      <p className="flex flex-wrap items-baseline gap-x-2 border-b pb-1 text-micro" style={{ borderColor: "rgba(107,74,34,0.25)", color: MUTED }}>
        <span className="font-semibold">{issuer}</span>
        {doc.agency && doc.agency !== issuer ? <span>{doc.agency}</span> : null}
        <span className="rounded-sm bg-[#6b4a22]/12 px-1">{kind}</span>
        <span className="ml-auto tabular-nums">{doc.publishedAt ? doc.publishedAt.slice(0, 10) : ""}</span>
      </p>

      <p className="mt-2 font-mono text-micro uppercase tracking-[0.14em]" style={{ color: FAINT }}>
        {en ? "Original" : "원문"}
      </p>
      <h3 className="mt-0.5 font-serif text-base font-semibold leading-snug sm:text-lg">{title}</h3>
      {doc.krBlocked ? (
        // 북한 매체 — 국내 접속 차단. 본문·사진 없이 제목 번역과 원문 링크만 싣는다(`dprkMedia.ts`)
        <p className="mt-1.5 inline-block rounded-sm border border-[#8b2c2c]/40 px-1.5 py-0.5 text-micro font-semibold" style={{ color: "#8b2c2c" }}>
          {en ? KR_BLOCKED_LABEL_EN : KR_BLOCKED_LABEL_KO}
        </p>
      ) : null}
      {party ? (
        <div className="mt-1.5">
          <PartyStatementBadge doc={doc} en={en} withSource />
        </div>
      ) : null}
      <DocMediaPreview url={doc.mediaUrl} type={doc.mediaType} thumbUrl={doc.mediaThumbUrl} en={en} />
      {opLocation ? <DocOperationLocationButton location={opLocation} en={en} /> : null}
      {showTranslatedTitle ? (
        <p className="mt-1 text-micro leading-snug" style={{ color: MUTED }}>
          <span className="mr-1 rounded-sm bg-[#6b4a22]/15 px-1 font-semibold">
            {en ? "Translation" : "번역"}
          </span>
          {translationTitle}
        </p>
      ) : null}

      {doc.fileAvailable ? (
        <DocPdfFrame doc={doc} title={title || doc.id} en={en} />
      ) : doc.fileSaved ? (
        <p
          className="mt-2 rounded-sm border border-dashed px-2 py-1 text-micro leading-snug"
          style={{ borderColor: "rgba(107,74,34,0.4)", color: MUTED }}
          data-doc-saved-only
        >
          {en
            ? "We keep a saved copy of this document. This issuer's terms for showing the file on our site are not confirmed yet, so the original opens on their page below."
            : "이 문서의 사본은 우리가 보관하고 있습니다. 발행처 파일을 사이트에 그대로 띄우려면 이용 조건을 먼저 확인해야 해서, 원문은 아래에서 발행처 페이지로 엽니다."}
        </p>
      ) : null}

      {body ? (
        <div className="mt-2" data-doc-original-text>
          <p className="text-micro" style={{ color: FAINT }}>
            {en ? "Excerpt the issuer published" : "발행처가 공개한 글 (원문 그대로)"}
          </p>
          <p className="mt-1 whitespace-pre-wrap font-serif text-meta leading-relaxed">{body}</p>
        </div>
      ) : null}

      {!hasBody ? (
        <p className="mt-2 rounded-sm border border-dashed px-2 py-1 text-micro" style={{ borderColor: "rgba(107,74,34,0.4)", color: MUTED }}>
          {en
            ? "The feed carried no text and we hold no saved copy. The link below opens the issuer's page."
            : "발행처가 본문을 실어 보내지 않았고, 우리가 보관한 사본도 없습니다. 아래 링크에서 발행처 페이지를 그대로 열 수 있습니다."}
        </p>
      ) : null}

      {showTranslatedBody ? (
        <div className="mt-2 border-t pt-2" style={{ borderColor: "rgba(107,74,34,0.25)" }} data-doc-translation>
          <p className="text-micro" style={{ color: FAINT }}>
            <span className="mr-1 rounded-sm bg-[#6b4a22]/15 px-1 font-semibold">
              {en ? "Translation" : "번역"}
            </span>
            {en ? "Machine translation, not the original wording" : "기계 번역입니다. 원문과 다를 수 있습니다"}
          </p>
          <p className="mt-1 whitespace-pre-wrap font-serif text-meta leading-relaxed">{translationBody}</p>
        </div>
      ) : null}

      <OriginalLinks doc={doc} en={en} />
      <p className="mt-1 text-micro" style={{ color: FAINT }}>
        {en
          ? "Collected automatically, not reviewed. This records what the issuer said, not a verified fact."
          : "자동 수집이며 검수 전입니다. 확인된 사실이 아니라 그 기관이 이렇게 밝혔다는 기록입니다."}
      </p>
    </article>
  );
}

/**
 * 우리 정리가 시작되는 자리. 원문 아래에만 놓고, 여기서부터는 우리가 쓴 글이라고 밝힌다.
 */
export function OurReadingSection({ en, children }: { en: boolean; children: ReactNode }) {
  return (
    <section className="space-y-2" data-doc-explainer>
      <div className="border-t pt-3" style={{ borderColor: "rgba(20,19,16,0.45)" }}>
        <p className="font-mono text-micro uppercase tracking-[0.16em]" style={{ color: FAINT }}>
          {en ? "Our reading" : "우리 정리"}
        </p>
        <p className="mt-0.5 text-micro leading-snug" style={{ color: MUTED }}>
          {en
            ? "Written here, not by the issuer. Read it next to the original above."
            : "원문이 아니라 이 사이트가 쓴 설명입니다. 위 원문과 함께 봐야 합니다."}
        </p>
      </div>
      {children}
    </section>
  );
}

/**
 * 큰 화면에서 여는 공식 문서 하나.
 *
 * 위에서부터 원문, 번역, 우리 정리, 이 원문과 묶인 자료 순이다.
 * 우리가 쓴 요약과 전망은 원문 아래에만 놓고, 원문보다 먼저 나오지 않는다.
 * 원문에 본문이 없으면 우리 정리를 만들지 않는다. 빈칸을 지어내지 않는다.
 */
export function DocOriginalReader({
  doc: first,
  en,
  newsPool,
}: {
  doc: PolledDoc;
  en: boolean;
  newsPool: readonly NewsStreamItem[];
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
  const koreaCard = en ? null : koreaCardFor(docBundleText(doc));
  const briefInput = useMemo(() => briefInputOfDoc(doc, en), [doc, en]);
  const hasOriginalText = Boolean((doc.summary ?? "").trim());

  return (
    <div className="space-y-4 text-[#2a1c0a]" data-doc-reader>
      {trail.length > 1 ? (
        <button
          type="button"
          onClick={() => setTrail((t) => t.slice(0, -1))}
          className="rounded-sm border px-2.5 py-0.5 text-micro"
          style={{ borderColor: "rgba(107,74,34,0.4)", background: "rgba(239,224,188,0.95)", color: "#3d2a12" }}
        >
          {en ? "← Previous document" : "← 이전 문서"}
        </button>
      ) : null}

      <DocOriginalBlock doc={doc} en={en} />

      <OurReadingSection en={en}>
        {hasOriginalText ? (
          <OfficialDocBriefPanel input={briefInput} en={en} />
        ) : (
          <p className="text-micro leading-snug" style={{ color: MUTED }}>
            {en
              ? "There is no text in the original to read, so no reading was written. Use the original link above."
              : "원문에 실린 본문이 없어 우리 정리를 만들지 않았습니다. 위 원문 링크에서 확인하세요."}
          </p>
        )}
      </OurReadingSection>

      {koreaCard ? <KoreaInsightCard card={koreaCard} /> : null}

      <div className="rounded-sm px-2 py-1" style={{ background: "rgba(107,74,34,0.1)" }}>
        <p className="text-meta font-semibold" style={{ color: "#3d2a12" }}>
          {en ? "Bundled with this document" : "이 원문과 묶인 자료"} · {total}
          {total > 0 ? (
            <span className="ml-1 font-normal" style={{ color: MUTED }}>
              {[
                bundle.articles.length ? `${en ? "press" : "기사"} ${bundle.articles.length}` : null,
                bundle.analysis.length ? `${en ? "analysis" : "분석"} ${bundle.analysis.length}` : null,
                bundle.docs.length ? `${en ? "other official docs" : "다른 공식 문서"} ${bundle.docs.length}` : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          ) : null}
        </p>
        <p className="text-micro" style={{ color: MUTED }}>
          {en
            ? "Linked by shared places, actors and wording in the same period."
            : "같은 시기에 같은 지명·당사국·표현이 겹쳐 이어 놓았습니다."}
        </p>
      </div>

      {total === 0 ? (
        <p className="px-0.5 text-micro" style={{ color: FAINT }}>
          {en
            ? "No press report, analysis or other official document is linked to this one yet."
            : "이 원문에 묶인 기사·분석·다른 공식 문서가 아직 없습니다."}
        </p>
      ) : null}

      {bundle.articles.length > 0 ? (
        <section>
          <p className="px-0.5 text-micro font-semibold" style={{ color: MUTED }}>
            {en ? "Press reports on the same matter" : "같은 사안을 다룬 언론 기사"}
          </p>
          <ul className="mt-1 grid gap-1">
            {bundle.articles.map((row) => (
              <li key={row.url} className="rounded-sm border px-2 py-1" style={{ borderColor: "rgba(107,74,34,0.2)", background: "rgba(247,237,212,0.7)" }}>
                <p className="text-micro leading-snug">
                  <a href={row.url} target="_blank" rel="noopener noreferrer" className="text-[#4a2e10] underline decoration-[#6b4a22]/50 hover:text-[#2a1c0a]">
                    {row.title}
                  </a>
                </p>
                <p className="mt-0.5 text-micro" style={{ color: MUTED }}>
                  {row.source}
                  {row.label ? <span className="ml-1 rounded-sm bg-[#6b4a22]/15 px-1">{row.label}</span> : null}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <AnalysisSection matches={bundle.analysis} en={en} />

      <PolledDocsSection matches={bundle.docs} en={en} onOpen={(next) => setTrail((t) => [...t, next])} />
    </div>
  );
}
