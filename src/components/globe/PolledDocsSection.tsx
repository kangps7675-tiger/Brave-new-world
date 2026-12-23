"use client";

import { docFileLinks } from "@/lib/officialDocs/docFile";
import { issuerNameEn, issuerNameKo } from "@/lib/countryName";
import { KIND_KO } from "@/lib/officialDocs/classify";
import type { DocKind } from "@/data/officialDocs";
import { groupBySide, splitRivalSides, type PolledDocMatch } from "@/lib/officialDocs/matchPolled";
import { EVENT_FAMILY_LABELS } from "@/lib/officialDocs/relevance";
import { localizedDoc } from "@/lib/officialDocs/translate";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import { partyStatementOf } from "@/lib/officialDocs/partyStatements";
import { safeFeedMediaUrl } from "@/lib/officialDocs/media";
import { PartyStatementBadge } from "@/components/globe/PartyStatementBadge";
import { DefenseCompanyLinks } from "@/components/globe/DefenseCompanyLinks";
import { defenseLinksForPolledDoc } from "@/lib/defenseCompanyLinks";

export const TOPIC_KO: Record<string, string> = {
  semiconductor: "반도체", "ai-compute": "AI 연산", "defense-industry": "방산", "export-control": "수출통제", sanctions: "제재",
  "investment-screening": "투자심사", "critical-minerals": "핵심광물", "tech-supply-chain": "기술 공급망", "biotech-quantum": "바이오·양자",
  macro: "거시", "monetary-policy": "통화정책", rates: "금리", inflation: "물가", "labor-market": "고용", growth: "경기", tariff: "관세", fiscal: "재정", energy: "에너지",
};
export const TOPIC_EN: Record<string, string> = {
  semiconductor: "semiconductors", "ai-compute": "AI compute", "defense-industry": "defense", "export-control": "export controls", sanctions: "sanctions",
  "investment-screening": "investment screening", "critical-minerals": "critical minerals", "tech-supply-chain": "tech supply chain", "biotech-quantum": "biotech/quantum",
  macro: "macro", "monetary-policy": "monetary policy", rates: "rates", inflation: "inflation", "labor-market": "labor market", growth: "growth", tariff: "tariffs", fiscal: "fiscal", energy: "energy",
};

/**
 * 원본을 확인하는 길. 우리 서버가 보관한 원본 PDF(이용 조건을 확인한 나라만), 발행 기관의 원본 링크, 시각이 찍힌 웹 아카이브 보관본.
 * 보관본이 있으면 받은 시각과 SHA-256 앞자리를 같이 적는다 — 나중에 기관이 파일을 바꿨는지 가릴 때 쓴다.
 *
 * 우리 보관본을 띄울 수 없는 문서(이용 조건 확인 전 나라)는 링크를 숨기지 않고
 * 「새 탭에서 원문 열기」·「아카이브 보기」 버튼으로 내놓는다. 원문이 없는 것처럼 보이면 안 된다.
 */
export function OriginalLinks({ doc, en }: { doc: PolledDocMatch["doc"]; en: boolean }) {
  const links = docFileLinks(doc);
  // 열 수 있는 주소가 하나도 없으면 링크만 비우지 않고, 무엇이 있는지(제목·기관·날짜)는 그대로 보이게 한다
  if (!links.savedFile && !links.publisherPage && !links.publisherPdf) {
    return (
      <p className="mt-0.5 text-micro text-[#5c4020]/80">
        {en ? "No link to the original is available. Title, issuer and date above are all we have." : "원문 링크가 없습니다. 위의 제목·발행 기관·날짜만 확인할 수 있습니다."}
      </p>
    );
  }
  const kb = doc.fileBytes ? `${Math.max(1, Math.round(doc.fileBytes / 1024))} KB` : "";
  const others: Array<{ href: string; label: string }> = [];
  if (links.savedFile && links.publisherPage) others.push({ href: links.publisherPage, label: en ? "Publisher's page" : "발행 기관 페이지" });
  if (links.archive) others.push({ href: links.archive, label: en ? "Web Archive snapshot" : "웹 아카이브 보관본" });
  const hasMore = others.length > 0 || doc.fileSha256;
  const chip =
    "rounded-sm border border-[#6b4a22]/45 bg-[#efe0bc]/95 px-2 py-0.5 text-micro font-semibold text-[#3d2a12] hover:bg-[#e8d6a8]";
  return (
    <>
      {links.savedFile ? (
        <p className="mt-0.5 text-micro text-[#5c4020]">
          <a href={links.savedFile} target="_blank" rel="noopener noreferrer" className="font-semibold underline">
            {doc.fileRendered
              ? en ? "View the saved page (PDF)" : "저장해 둔 원문 화면 보기 (PDF)"
              : en ? "Read the original (PDF)" : "원문 보기 (PDF)"}
          </a>
          {" · "}
          <a href={links.savedFile} target="_blank" rel="noopener noreferrer" className="text-[#4a2e10] underline decoration-[#6b4a22]/50 hover:text-[#2a1c0a]">{en ? "Open in a new tab" : "새 탭에서 열기"}</a>
          {links.publisherPdf ? (
            <>
              {" · "}
              <a href={links.publisherPdf} target="_blank" rel="noopener noreferrer" className="text-[#4a2e10] underline decoration-[#6b4a22]/50 hover:text-[#2a1c0a]">
                {en ? "Publisher's PDF" : "발행처 원문 PDF"}
              </a>
            </>
          ) : null}
        </p>
      ) : (
        <p className="mt-1 flex flex-wrap items-center gap-1.5" data-doc-original-links>
          {links.publisherPage ? (
            <a href={links.publisherPage} target="_blank" rel="noopener noreferrer" className={chip} data-doc-open-original>
              {en ? "Open the original in a new tab ↗" : "새 탭에서 원문 열기 ↗"}
            </a>
          ) : null}
          {links.publisherPdf ? (
            <a href={links.publisherPdf} target="_blank" rel="noopener noreferrer" className={chip}>
              {en ? "Publisher's PDF ↗" : "발행처 원문 PDF ↗"}
            </a>
          ) : null}
          {links.archive ? (
            <a href={links.archive} target="_blank" rel="noopener noreferrer" className={chip} data-doc-open-archive>
              {en ? "View the Web Archive copy ↗" : "아카이브 보기 ↗"}
            </a>
          ) : null}
        </p>
      )}
      {hasMore ? (
        <details className="mt-0.5 text-micro text-[#5c4020]/80">
          <summary className="cursor-pointer select-none">{en ? "Other copies · archive info" : "다른 보관본 · 보관 정보"}</summary>
          <p className="mt-0.5 flex flex-wrap gap-x-2">
            {others.map((l) => (
              <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer" className="text-[#4a2e10] underline decoration-[#6b4a22]/50 hover:text-[#2a1c0a]">
                {l.label}
              </a>
            ))}
          </p>
          {doc.fileSha256 ? (
            <p className="mt-0.5">
              {en ? "Saved " : "보관 "}
              {doc.fileFetchedAt ? doc.fileFetchedAt.slice(0, 16).replace("T", " ") + " UTC" : ""}
              {kb ? ` · ${kb}` : ""} · SHA-256 {doc.fileSha256.slice(0, 8)}…
              {en ? " (a fingerprint to check the file was not altered)" : " (파일이 바뀌지 않았는지 확인하는 지문값)"}
            </p>
          ) : null}
        </details>
      ) : null}
      {doc.fileAvailable && doc.fileRendered ? (
        <p className="mt-0.5 text-micro text-[#5c4020]/70">
          {en
            ? "We saved the publisher's web page as a PDF on the date shown. It is our copy of the page, not a file the publisher posted."
            : "발행 기관의 웹페이지를 위 시각에 우리가 PDF로 저장해 둔 사본입니다. 기관이 올린 파일 자체는 아닙니다."}
        </p>
      ) : null}
      {doc.fileAvailable && doc.issuerId === "gb" ? (
        <p className="mt-0.5 text-micro text-[#5c4020]/70">
          <a href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/" target="_blank" rel="noopener noreferrer" className="text-[#4a2e10] underline decoration-[#6b4a22]/50 hover:text-[#2a1c0a]">
            Contains public sector information licensed under the Open Government Licence v3.0.
          </a>
        </p>
      ) : null}
    </>
  );
}

export function DocItem({ match, en, onOpen }: { match: PolledDocMatch; en: boolean; onOpen?: (doc: PolledDoc) => void }) {
  const { doc, reasons } = match;
  const issuer = en ? issuerNameEn(doc.issuerId) : issuerNameKo(doc.issuerId);
  const kind = en ? doc.kind.replace("-", " ") : (KIND_KO[doc.kind as DocKind] ?? doc.kind);
  const why = [
    ...reasons.places,
    ...reasons.families.map((id) => (en ? EVENT_FAMILY_LABELS[id].en : EVENT_FAMILY_LABELS[id].ko)),
    ...reasons.topics.map((t) => (en ? TOPIC_EN[t] : TOPIC_KO[t]) ?? t),
    ...reasons.terms,
    ...(reasons.rival ? [en ? "other party named in the report" : "속보에 나온 상대 당사국"] : []),
  ].join(", ");
  const shown = localizedDoc(doc, en);
  const party = partyStatementOf(doc);
  const mediaImage = safeFeedMediaUrl(doc.mediaUrl ?? "");
  const companyLinks = defenseLinksForPolledDoc(doc);
  return (
    <li className="rounded-sm border border-[#6b4a22]/20 bg-[#f7edd4]/70 px-2 py-1" data-party-only={party ? "1" : undefined} data-verdict={party ? party.verdict : undefined}>
      {party ? (
        <div className="mb-0.5">
          <PartyStatementBadge doc={doc} en={en} withSource />
        </div>
      ) : null}
      <p className="text-micro leading-snug">
        {doc.url ? (
          <a href={doc.url} target="_blank" rel="noopener noreferrer" className="text-[#4a2e10] underline decoration-[#6b4a22]/50 hover:text-[#2a1c0a]">
            {shown.title}
          </a>
        ) : (
          shown.title
        )}
        {shown.translated ? <span className="ml-1 text-[#5c4020]/70">{en ? "(auto-translated)" : "(자동 번역)"}</span> : null}
      </p>
      {shown.summary ? <p className="mt-0.5 line-clamp-2 text-micro leading-snug text-[#5c4020]">{shown.summary}</p> : null}
      {companyLinks.length > 0 ? (
        <DefenseCompanyLinks links={companyLinks} en={en} tone="paper" />
      ) : null}
      {mediaImage && doc.mediaType !== "video" ? (
        <a href={mediaImage} target="_blank" rel="noopener noreferrer" className="mt-1 block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={mediaImage} alt="" loading="lazy" referrerPolicy="no-referrer" className="max-h-28 w-full rounded-sm bg-black/80 object-contain" />
        </a>
      ) : null}
      {shown.original ? <p className="mt-0.5 text-micro text-[#5c4020]/70">{en ? "Original: " : "원문 제목: "}{shown.original}</p> : null}
      {onOpen ? (
        <button
          type="button"
          onClick={() => onOpen(doc)}
          className="mt-1 rounded-sm border border-[#6b4a22]/50 bg-[#efe0bc] px-2 py-0.5 text-micro font-semibold text-[#3d2a12] hover:bg-[#e8d6a8]"
          data-doc-open
        >
          {en ? "Open the document and what is bundled with it →" : "원문과 묶인 자료 한 번에 보기 →"}
        </button>
      ) : null}
      <OriginalLinks doc={doc} en={en} />
      <p className="mt-0.5 text-micro text-[#5c4020]">
        {doc.agency ? `${issuer} · ${doc.agency}` : issuer} · {kind} · {doc.publishedAt ?? ""}
        {party ? <span className="ml-1">{en ? `· ${party.sourceEn}` : `· ${party.sourceKo}`}</span> : null}
        {/국영/.test(doc.feed) && !party ? <span className="ml-1">{en ? "· state media report" : "· 국영 매체 보도"}</span> : null}
        {why ? <span className="ml-1 text-[#5c4020]/70">{en ? `matched: ${why}` : `맞은 단서: ${why}`}</span> : null}
      </p>
    </li>
  );
}

/**
 * 속보와 맞아 보여 자동으로 붙은 공식 문서. 사람이 읽고 승인한 "근거 문서"와 구분해, 검수 전이라는 것과 왜 붙었는지를 같이 적는다.
 * 판정(확인·유력)에는 쓰지 않는다 — 검수 전 자료로 판정을 바꾸지 않기 위해서다.
 *
 * 문서를 낸 나라가 둘 이상이면 나라별로 묶어 "당사국별 공식 입장"으로 나란히 보여 준다. 어느 쪽 말이 맞는지는 가리지 않는다 —
 * 각자 이렇게 말했다는 것만 있는 그대로 놓는다.
 */
export function PolledDocsSection({ matches, en, onOpen }: { matches: readonly PolledDocMatch[]; en: boolean; onOpen?: (doc: PolledDoc) => void }) {
  if (matches.length === 0) return null;
  const groups = groupBySide(matches);
  const { pair, rest } = splitRivalSides(groups);
  const sides = groups.length >= 2;
  const sideName = (id: string) => (en ? `${issuerNameEn(id)} side` : `${issuerNameKo(id)} 측`);
  const column = (g: (typeof groups)[number], showName: boolean) => (
    <div key={g.issuerId} data-side={g.issuerId}>
      {showName ? <p className="px-0.5 text-micro font-semibold text-[#5c4020]">{sideName(g.issuerId)}</p> : null}
      <ul className="mt-0.5 grid gap-1">
        {g.matches.map((m) => (
          <DocItem key={m.doc.id} match={m} en={en} onOpen={onOpen} />
        ))}
      </ul>
    </div>
  );
  return (
    <section className="text-[#2a1c0a]" data-polled-docs data-sides={groups.length} data-rival={pair ? `${pair[0].issuerId}-${pair[1].issuerId}` : undefined}>
      <p className="px-0.5 text-micro font-semibold text-[#5c4020]">
        {pair
          ? en ? "Each side's official statements" : "양측의 공식 입장"
          : sides ? (en ? "What each side's officials said" : "당사국별 공식 입장") : en ? "New official documents" : "새로 나온 공식 문서"}
        <span className="ml-1 font-normal text-[#5c4020]/70">{en ? "auto-collected, not reviewed" : "자동 수집 · 검수 전"}</span>
        <span className="block font-normal text-[#5c4020]/70">
          {pair
            ? en
              ? "Each side's own words, side by side. Which side is right is not judged here, and neither is verified fact. Linked to this report by shared clues only."
              : "양측이 각자 낸 말을 나란히 놓았을 뿐, 어느 쪽이 맞는지는 가리지 않으며 사실로 확인된 것도 아닙니다. 이 속보와는 겹치는 단서만으로 이어 놓았습니다."
            : en
              ? "What each body says, not verified fact. Linked to this report by shared clues only."
              : "각 기관이 낸 주장·입장이며 사실로 확인된 것이 아닙니다. 이 속보와는 겹치는 단서만으로 이어 놓았습니다."}
        </span>
      </p>
      {pair ? (
        <div className="mt-1 grid grid-cols-1 gap-1.5 sm:grid-cols-2" data-rival-columns>
          {pair.map((g) => column(g, true))}
        </div>
      ) : null}
      {(pair ? rest : groups).length > 0 ? (
        <div className={pair || sides ? "mt-1.5 grid gap-1.5" : "mt-1"}>{(pair ? rest : groups).map((g) => column(g, sides))}</div>
      ) : null}
    </section>
  );
}
