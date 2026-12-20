"use client";

/**
 * 모바일 심층 본문 — 웹 심층 보고서와 같은 차례(한 문단 요약 · 1~5장 · 6 한계 · 출처)를 그린다.
 *
 * 글은 `useWebBrief`(`/api/deep-report/brief`)가 준다. 이 파일은 그 글을 그리기만 한다.
 * 생김새는 모바일 사건 보고서(`MobileDeepReportView`)의 본문과 같게 맞췄다: 명조 문단, 번호 붙은 장 머리,
 * 누르면 출처 줄로 내려가는 각주 `[n]`, 「앞으로 확인할 신호」 상자, 「원문 열기 ↗」가 달린 출처 줄.
 * 지금은 장기 사안(`MobileIssueDossier`)이 쓴다. 사건 보고서는 사진·추세·교차 확인 막대를 장마다 붙여서 따로 그린다.
 */

import {
  WEB_BRIEF_ABSTRACT_LABEL,
  WEB_BRIEF_REFERENCES_LABEL,
  WEB_BRIEF_SECTIONS,
  type WebBriefBody,
  type WebBriefSource,
} from "@/lib/deepReport/webBrief";
import type { WebBriefView } from "@/hooks/useWebBrief";

const PAPER_HEAD = "#F1EADA";
const INK = "#141310";
const BODY = "#3A362E";
const MUTED = "#5B4F3D";
const FAINT = "#665E50";
const RULE = "#DDD4C3";
const RULE_ROW = "#E8E0D1";
const ALERT = "#8E2A20";
const READ = "#1F6B52";
const QUOTE_RULE = "#C8B995";

/** 핵심 한 줄 — 머리 바로 아래 */
export function MobileBriefThesis({ body }: { body: WebBriefBody | null }) {
  if (!body?.thesis) return null;
  return (
    <p
      className="mt-3 border-l-2 pl-2 font-serif text-meta leading-relaxed"
      style={{ borderColor: QUOTE_RULE, color: BODY }}
      data-brief-thesis
    >
      {body.thesis}
    </p>
  );
}

export type MobileBriefBodyProps = {
  en: boolean;
  brief: WebBriefView;
  /** 출처 줄 id 앞부분 — 각주 `[n]`이 `${idPrefix}-${n}`으로 내려간다 */
  idPrefix: string;
  /** 출처 원문을 읽었는가. 이 화면이 그 원문을 모르면 null(읽음 칸을 숨긴다) */
  isSourceRead?: (url: string) => boolean | null;
  /** 원문을 열거나 「읽음 표시」를 누르면 부른다 */
  onSourceRead?: (url: string) => void;
};

export function MobileBriefBody({ en, brief, idPrefix, isSourceRead, onSourceRead }: MobileBriefBodyProps) {
  const { body, sources } = brief;
  const insufficient = Boolean(brief.insufficientEvidence);
  const minSources = brief.minSources ?? 3;
  const quoted = sources.filter((s) => s.quote).length;
  const jumpTo = (n: number) => {
    const el = typeof document !== "undefined" ? document.getElementById(`${idPrefix}-${n}`) : null;
    if (el) el.scrollIntoView({ block: "center", behavior: "smooth" });
  };
  const empty = en ? "No material for this part yet." : "이 장에 실을 자료가 아직 없습니다.";

  return (
    <div data-mobile-brief>
      {/* 안내 — 누가 썼고 근거가 몇 건인지 */}
      <div
        className="mt-3 border-y px-2 py-1.5 text-micro leading-relaxed"
        style={{ borderColor: RULE, background: PAPER_HEAD, color: MUTED }}
        data-brief-notice
      >
        {insufficient ? (
          en ? (
            <>Not enough sources with verified text or quotations to generate a summary, so none was written. Title-only material is not used as evidence. {sources.length} verified sources of {minSources} required.</>
          ) : (
            <>검증된 본문·인용문이 있는 자료가 부족해 요약을 생성하지 않았습니다. 제목만 있는 자료는 근거로 쓰지 않습니다. 확인된 근거 {sources.length}건, 최소 {minSources}건 필요.</>
          )
        ) : en ? (
          <>
            {brief.aiWritten
              ? "Written by AI from the material we hold. Quotations appear only where an original sentence was verified; the rest is summary. "
              : "Built by rules from the titles and summaries we hold, with no reading of its own. "}
            {sources.length} sources, {quoted} with a verified quote.
          </>
        ) : (
          <>
            {brief.aiWritten
              ? "AI가 받아 둔 자료를 읽고 쓴 보고서입니다. 인용문은 원문 문장을 확인한 자리에만 넣었고 나머지는 요약입니다. "
              : "받아 둔 자료의 제목과 요약을 규칙에 따라 이은 보고서입니다. 기관별 해석은 들어 있지 않습니다. "}
            근거 {sources.length}건 가운데 인용을 확인한 근거 {quoted}건.
          </>
        )}
        {!insufficient && brief.loading && !brief.hasRemote ? (
          <span className="mt-1 block" style={{ color: FAINT }}>
            {en
              ? "Fetching a longer read from the same material. What you see now is the first version."
              : "같은 자료로 더 긴 글을 받아 오는 중입니다. 지금 글은 먼저 세운 요약입니다."}
          </span>
        ) : brief.remoteSource === "fallback" ? (
          <span className="mt-1 block" style={{ color: FAINT }}>
            {en ? "Model text is unavailable now, so this is the rule-built version." : "지금은 모델 글을 받지 못해 규칙으로 세운 글입니다."}
          </span>
        ) : null}
      </div>

      {insufficient ? (
        <section className="mt-4 border px-2.5 py-2" style={{ borderColor: RULE, background: PAPER_HEAD }} data-brief-insufficient>
          <p className="text-caption font-bold" style={{ color: INK }}>
            {en ? "No summary was generated" : "요약을 생성하지 않았습니다"}
          </p>
          <p className="mt-1 text-micro leading-relaxed" style={{ color: MUTED }}>
            {en
              ? "We hold too few sources whose text or quotation can be verified. Only the verified originals are listed in the references."
              : "본문이나 인용문을 확인할 수 있는 자료가 모자랍니다. 참고문헌에는 확인된 원문만 실었습니다."}
          </p>
        </section>
      ) : null}

      {/* 초록 (Abstract) */}
      {insufficient ? null : (
      <section className="mt-4" data-brief-section="summary">
        <h3 className="border-b pb-1 text-caption font-bold" style={{ borderColor: RULE, color: INK }}>
          {WEB_BRIEF_ABSTRACT_LABEL[en ? "en" : "ko"]}
        </h3>
        {body ? (
          body.summary.split(/\n{2,}/).map((para, i) => <CitedParagraph key={`s-${i}`} text={para} onJump={jumpTo} />)
        ) : (
          <EmptyLine text={empty} />
        )}
      </section>
      )}

      {/* 1~5장 — 웹과 같은 이름·같은 순서 */}
      {!insufficient && body
        ? body.sections.map((section, index) => {
            const def = WEB_BRIEF_SECTIONS.find((row) => row.id === section.id);
            return (
              <section
                key={section.id}
                className="mt-4 border-t pt-2"
                style={{ borderColor: RULE }}
                data-brief-section={section.id}
              >
                <ChapterHead n={index + 1} label={def ? def[en ? "en" : "ko"] : section.id} />
                {section.paragraphs.map((para, i) => (
                  <CitedParagraph key={`${section.id}-${i}`} text={para} onJump={jumpTo} />
                ))}
                {section.id === "conclusion" && body.watch.length > 0 ? (
                  <div
                    className="mt-2 border px-2 py-1.5"
                    style={{ borderColor: RULE, background: PAPER_HEAD }}
                    data-brief-watch
                  >
                    <p className="text-micro font-semibold" style={{ color: INK }}>
                      {en ? "Signals to check next" : "앞으로 확인할 신호"}
                    </p>
                    <ol className="mt-1 list-decimal space-y-1 pl-4 text-micro leading-relaxed" style={{ color: BODY }}>
                      {body.watch.map((row, i) => (
                        <li key={`w-${i}`}>{row}</li>
                      ))}
                    </ol>
                  </div>
                ) : null}
              </section>
            );
          })
        : null}

      {/* 6 이 보고서의 한계 */}
      {insufficient ? null : (
      <section className="mt-4 border-t pt-2" style={{ borderColor: RULE }} data-brief-section="limits">
        <ChapterHead n={WEB_BRIEF_SECTIONS.length + 1} label={en ? "Limits of this report" : "이 보고서의 한계"} />
        {body ? (
          <ul className="mt-1 space-y-1">
            {body.limits.map((row, i) => (
              <li key={`l-${i}`} className="flex gap-1.5 text-micro leading-relaxed" style={{ color: BODY }}>
                <span aria-hidden style={{ color: ALERT }}>
                  ·
                </span>
                <span>{row}</span>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyLine text={empty} />
        )}
      </section>
      )}

      {/* 참고문헌 — 본문 [n]과 짝을 맞춘다 */}
      <section className="mt-4 border-t pt-2" style={{ borderColor: RULE }} data-brief-section="sources">
        <h3 className="text-caption font-bold" style={{ color: INK }}>
          {WEB_BRIEF_REFERENCES_LABEL[en ? "en" : "ko"]}
        </h3>
        {sources.length === 0 ? (
          <EmptyLine text={en ? "No source was tied to this matter." : "이 사안에 붙은 근거가 없습니다."} />
        ) : (
          <ol className="mt-1 space-y-2">
            {sources.map((source) => {
              const read = source.url && isSourceRead ? isSourceRead(source.url) : null;
              return (
                <SourceRow
                  key={source.n}
                  id={`${idPrefix}-${source.n}`}
                  source={source}
                  en={en}
                  read={read}
                  onRead={source.url && onSourceRead && read !== null ? () => onSourceRead(source.url!) : null}
                />
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
}

function ChapterHead({ n, label }: { n: number; label: string }) {
  return (
    <h3 className="flex items-baseline gap-2 text-caption font-bold" style={{ color: INK }}>
      <span className="font-mono text-micro" style={{ color: FAINT }}>
        {n}
      </span>
      <span>{label}</span>
    </h3>
  );
}

/** 본문 문단 — `[n]`을 누르면 그 번호의 출처 줄로 내려간다 */
function CitedParagraph({ text, onJump }: { text: string; onJump: (n: number) => void }) {
  const parts = text.split(/(\[\d{1,2}\])/g);
  return (
    <p className="mt-1.5 font-serif text-meta leading-relaxed" style={{ color: BODY }}>
      {parts.map((part, i) => {
        const match = /^\[(\d{1,2})\]$/.exec(part);
        if (!match) return <span key={i}>{part}</span>;
        const n = Number(match[1]);
        return (
          <sup key={i} className="ml-0.5">
            <button
              type="button"
              onClick={() => onJump(n)}
              aria-label={`source ${n}`}
              className="font-mono text-micro font-semibold underline decoration-1 underline-offset-1"
              style={{ color: ALERT }}
            >
              [{n}]
            </button>
          </sup>
        );
      })}
    </p>
  );
}

function SourceRow({
  id,
  source,
  en,
  read,
  onRead,
}: {
  id: string;
  source: WebBriefSource;
  en: boolean;
  /** null이면 읽음 칸을 그리지 않는다 */
  read: boolean | null;
  onRead: (() => void) | null;
}) {
  return (
    <li id={id} className="border-b pb-1.5 text-micro leading-relaxed" style={{ borderColor: RULE_ROW, color: BODY }}>
      <p>
        <span className="font-mono font-semibold" style={{ color: ALERT }}>
          [{source.n}]
        </span>{" "}
        <span className="font-semibold" style={{ color: INK }}>
          {source.org}
        </span>
        , “{source.title}”, <span style={{ color: MUTED }}>{source.date || (en ? "date unknown" : "날짜 미상")}</span>,{" "}
        {source.url ? (
          <a
            href={source.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onRead ?? undefined}
            className="break-all underline decoration-1 underline-offset-2"
            style={{ color: INK }}
          >
            {en ? "open original ↗" : "원문 열기 ↗"}
          </a>
        ) : (
          <span style={{ color: FAINT }}>{en ? "no original link" : "원문 없음"}</span>
        )}
      </p>
      {source.quote ? (
        <p className="mt-0.5 border-l-2 pl-2 font-serif" style={{ borderColor: QUOTE_RULE, color: MUTED }}>
          “{source.quote}”
        </p>
      ) : source.summary ? (
        <p className="mt-0.5 border-l-2 pl-2 font-serif" style={{ borderColor: QUOTE_RULE, color: MUTED }}>
          {en ? "Original summary: " : "원문 요약: "}
          {source.summary}
        </p>
      ) : null}
      {read !== null && onRead ? (
        <div className="mt-1 flex justify-end">
          <button
            type="button"
            onClick={onRead}
            disabled={read}
            aria-pressed={read}
            className="tap-target border px-2 py-0.5 text-micro font-semibold"
            style={{ borderColor: read ? READ : RULE, color: read ? READ : MUTED }}
          >
            {read ? (en ? "Read ✓" : "읽음 ✓") : en ? "Mark read" : "읽음 표시"}
          </button>
        </div>
      ) : null}
    </li>
  );
}

function EmptyLine({ text }: { text: string }) {
  return (
    <p className="mt-1.5 border border-dashed px-2 py-1 text-micro leading-relaxed" style={{ borderColor: RULE, color: MUTED }}>
      {text}
    </p>
  );
}
