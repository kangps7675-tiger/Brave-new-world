"use client";

import { useMemo } from "react";
import type { StackItem } from "@/lib/incidentStack/build";
import { stackSourceName } from "@/lib/incidentStack/build";
import { CLAIM_ACTOR_BASIS_LABEL, type ClaimActor } from "@/lib/dossierClaims";
import { buildRelatedDocs, buildRelatedEvents } from "@/lib/dossierContext";
import { usePolledOfficialDocs } from "@/hooks/usePolledOfficialDocs";
import { useTr } from "@/hooks/useTr";

/**
 * 사건 파일 아래에 붙는 심층 맥락 3종.
 *
 *  - 당사자 의중·동향: 쟁점 표와 같은 호출(`/api/dossier-claims`)이 만든 actors를 그대로 받는다.
 *    왜 지금 움직였는지, 다음에 어디를 노리는지, 그 문장이 무엇에 기대는지(basis)를 함께 적는다.
 *  - 연관 사건: 대시보드가 들고 있는 다른 사건 중 같은 전선·해역·지명·당사자이거나 7일 안에 붙은 것.
 *    누르면 그 사건의 사건 파일로 넘어간다(onSelect).
 *  - 연관 공식 문서: 같은 지명·주제·낱말이 겹치는 조약·성명·관보. 붙인 이유를 한 줄로 남긴다.
 *
 * 양피지 규칙은 사건 파일과 같다. 둥근 상자·이중 테두리를 쓰지 않고, 얇은 가로선과 여백으로만 나눈다.
 * 없는 자료는 그리지 않는다. 세 칸이 모두 비면 이 컴포넌트는 아무것도 그리지 않는다.
 */

const INK = "#141310";
const BODY = "#3A362E";
const MUTED = "#5B4F3D";
const FAINT = "#665E50";
const RULE = "#DDD4C3";
const RULE_ROW = "#E8E0D1";

function shortStamp(at: number): string {
  if (!Number.isFinite(at)) return "";
  return new Date(at).toISOString().slice(5, 16).replace("T", " ");
}

function Heading({ label, count }: { label: string; count?: number }) {
  return (
    <div className="flex items-baseline justify-between gap-2 border-t pt-2.5" style={{ borderColor: RULE }}>
      <h3 className="font-mono text-micro uppercase tracking-[0.13em]" style={{ color: FAINT }}>
        {label}
      </h3>
      {count != null ? (
        <span className="font-mono text-micro tabular-nums" style={{ color: FAINT }}>
          {count}
        </span>
      ) : null}
    </div>
  );
}

function ActorsBlock({ actors, en }: { actors: readonly ClaimActor[]; en: boolean }) {
  return (
    <section aria-label={en ? "What each side wants and what comes next" : "당사자 의중과 동향"} data-dossier-actors className="mt-5">
      <Heading label={en ? "Each side: intent, next move" : "당사자 의중·동향"} count={actors.length} />
      <ul className="mt-1">
        {actors.map((actor) => (
          <li
            key={`${actor.name}-${actor.why.slice(0, 12)}`}
            className="border-b py-2 first:pt-1"
            style={{ borderColor: RULE_ROW }}
            data-dossier-actor
          >
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <p className="text-meta font-semibold leading-snug" style={{ color: INK }}>
                {actor.name}
              </p>
              <span className="font-mono text-micro" style={{ color: FAINT }} data-actor-basis={actor.basis}>
                {CLAIM_ACTOR_BASIS_LABEL[actor.basis][en ? "en" : "ko"]}
              </span>
            </div>
            <p className="mt-1 text-micro leading-relaxed" style={{ color: BODY }}>
              <span className="font-mono text-micro uppercase tracking-[0.08em]" style={{ color: FAINT }}>
                {en ? "Why now · " : "왜 지금 · "}
              </span>
              {actor.why}
            </p>
            <p className="mt-0.5 text-micro leading-relaxed" style={{ color: MUTED }}>
              <span className="font-mono text-micro uppercase tracking-[0.08em]" style={{ color: FAINT }}>
                {en ? "Next · " : "다음 선 · "}
              </span>
              {actor.moves}
            </p>
          </li>
        ))}
      </ul>
      <p className="mt-1 text-micro leading-relaxed" style={{ color: FAINT }}>
        {en
          ? "Intent is written as a reading of public material, and the tag says what each sentence rests on. We do not fill a motive the record does not show."
          : "의중은 공개 자료를 읽은 문장이고, 옆의 표시가 그 문장이 무엇에 기대는지 밝힙니다. 기록에 없는 동기를 채우지 않습니다."}
      </p>
    </section>
  );
}

function RelatedEventsBlock({
  events,
  en,
  onSelect,
}: {
  events: ReturnType<typeof buildRelatedEvents>;
  en: boolean;
  onSelect?: (id: string) => void;
}) {
  const lang = en ? "en" : "ko";
  const tr = useTr(
    events.map((row) => row.item.title),
    lang,
  );
  return (
    <section aria-label={en ? "Related events" : "연관 사건"} data-dossier-related-events className="mt-5">
      <Heading label={en ? "Related events: same front, nearby days" : "연관 사건 · 같은 전선, 앞뒤 시기"} count={events.length} />
      <ul>
        {events.map((row) => {
          const body = (
            <>
              <span className="flex flex-wrap items-baseline gap-x-1.5 font-mono text-micro leading-snug" style={{ color: FAINT }}>
                <span className="tabular-nums">{shortStamp(row.item.at)}</span>
                <span aria-hidden>·</span>
                <span>{row.reason[lang]}</span>
              </span>
              <span className="mt-0.5 line-clamp-2 block text-micro leading-snug" style={{ color: INK }}>
                {tr(row.item.title)}
              </span>
              <span className="mt-0.5 block font-mono text-micro" style={{ color: FAINT }}>
                {stackSourceName(row.item)} · {row.item.place}
              </span>
            </>
          );
          return (
            <li key={row.item.id} className="border-b" style={{ borderColor: RULE_ROW }} data-dossier-related-event>
              {onSelect ? (
                <button type="button" onClick={() => onSelect(row.item.id)} className="w-full py-1.5 text-left">
                  {body}
                </button>
              ) : (
                <div className="py-1.5">{body}</div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function RelatedDocsBlock({ docs, en }: { docs: ReturnType<typeof buildRelatedDocs>; en: boolean }) {
  const lang = en ? "en" : "ko";
  return (
    <section aria-label={en ? "Related official documents" : "연관 공식 문서"} data-dossier-related-docs className="mt-5">
      <Heading label={en ? "Related official documents" : "연관 공식 문서 · 조약·성명·관보"} count={docs.length} />
      <ul>
        {docs.map((doc) => (
          <li key={doc.id} className="border-b py-2 first:pt-1" style={{ borderColor: RULE_ROW }} data-dossier-related-doc>
            <p className="font-mono text-micro tabular-nums leading-snug" style={{ color: FAINT }}>
              {[doc.issuer, doc.date, doc.kindLabel, doc.reviewed ? (en ? "reviewed" : "사람 확인") : null]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {doc.href ? (
              <a
                href={doc.href}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-0.5 block text-meta font-semibold leading-snug underline decoration-1 underline-offset-2"
                style={{ color: INK }}
              >
                {doc.title}
              </a>
            ) : (
              <p className="mt-0.5 text-meta font-semibold leading-snug" style={{ color: INK }}>
                {doc.title}
              </p>
            )}
            {doc.original ? (
              <p className="mt-0.5 text-micro leading-snug" style={{ color: FAINT }}>
                {doc.original}
              </p>
            ) : null}
            <p className="mt-0.5 text-micro leading-relaxed" style={{ color: BODY }}>
              {doc.why[lang]}
            </p>
            {doc.pdfHref ? (
              <a
                href={doc.pdfHref}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-0.5 inline-block text-micro font-semibold underline decoration-1 underline-offset-2"
                style={{ color: MUTED }}
              >
                {en ? "Original PDF ↗" : "원문 PDF 열기 ↗"}
              </a>
            ) : null}
          </li>
        ))}
      </ul>
      <p className="mt-1 text-micro leading-relaxed" style={{ color: FAINT }}>
        {en
          ? "A document is listed only when we can name what it shares with this event. Country alone is not enough."
          : "이 사건과 맞물린 단서를 말할 수 있는 문서만 올립니다. 나라 이름 하나로는 붙이지 않습니다."}
      </p>
    </section>
  );
}

export type DossierContextSectionProps = {
  en: boolean;
  item: StackItem;
  /** 쟁점 표와 함께 온 당사자 칸 */
  actors: readonly ClaimActor[];
  /** 대시보드가 들고 있는 사건 목록 */
  pool?: readonly StackItem[];
  /** 250km 안 최근 7일 — pool이 비었을 때만 쓴다 */
  nearby?: readonly StackItem[];
  onSelect?: (id: string) => void;
};

export function DossierContextSection({
  en,
  item,
  actors,
  pool = [],
  nearby = [],
  onSelect,
}: DossierContextSectionProps) {
  const polled = usePolledOfficialDocs();
  const events = useMemo(() => buildRelatedEvents({ item, pool, nearby, en }), [item, pool, nearby, en]);
  const docs = useMemo(() => buildRelatedDocs({ item, polled, en }), [item, polled, en]);

  if (actors.length === 0 && events.length === 0 && docs.length === 0) return null;

  return (
    <div data-dossier-context>
      {actors.length > 0 ? <ActorsBlock actors={actors} en={en} /> : null}
      {events.length > 0 ? <RelatedEventsBlock events={events} en={en} onSelect={onSelect} /> : null}
      {docs.length > 0 ? <RelatedDocsBlock docs={docs} en={en} /> : null}
    </div>
  );
}
