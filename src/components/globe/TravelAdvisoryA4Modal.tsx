"use client";

import { useMemo } from "react";
import { useDialog } from "@/hooks/useDialog";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { zc } from "@/lib/uiStack";
import type { TravelAdvisoryItem } from "@/lib/travelAdvisorySignal";
import {
  buildTravelAdvisoryA4Model,
  travelAdvisoryA4Caveat,
  type TravelAdvisoryA4Tone,
} from "@/lib/travelAdvisoryA4";

// 양피지 사건 파일(ParchmentDossier)·UKMTO 공식 공문 A4 와 같은 종이 팔레트
const INK = "#141310";
const BODY = "#3A362E";
const MUTED = "#5B4F3D";
const FAINT = "#665E50";
const RULE = "#DDD4C3";
const RULE_ROW = "#E8E0D1";
const PAPER = "#F5EFE4";
const PAPER_HEAD = "#F1E8D5";
const WELL = "#E4DACA";
const QUOTE_BORDER = "#C8B995";
const STAMP_RED = "#8E2A20";
const STAMP_AMBER = "#8A5A12";

const TONE_INK: Record<TravelAdvisoryA4Tone, string> = {
  critical: STAMP_RED,
  watch: STAMP_AMBER,
  calm: MUTED,
};

export type TravelAdvisoryA4ModalProps = {
  advisory: TravelAdvisoryItem;
  lang: LabelLanguage;
  onClose: () => void;
};

/**
 * 여행경보 공식 공지 A4 문서 창.
 *
 * 미 국무부 · 영국 FCDO · 외교부 공개 피드에서 온 여행경보 급상향 건을
 * A4 용지 비율(1:1.414)의 공문서 양식으로 연다.
 *
 *  - 머리말: 기관 · 등급 배지 · 위험 급상향 분류 · 발령 시각
 *  - 제원 표: 발령 기관 · 국가/지역 · 경보 등급 · 급상향 분류 · 키워드 근거 · 발령 시각
 *  - 본문: 피드가 준 원문 발췌를 그대로 (번역·요약 없음 — 추가 유료·AI 호출 0건)
 *  - 하단: 공식 원문 링크(↗, 공식 호스트일 때만) · 키워드 규칙 고지
 *
 * 데스크톱은 오른쪽에 세로 A4 종이로 앉고, 폰은 화면을 가득 채운다.
 * Escape·바깥 클릭으로 닫힌다(useDialog).
 */
export function TravelAdvisoryA4Modal({ advisory, lang, onClose }: TravelAdvisoryA4ModalProps) {
  const en = lang === "en";
  const dialogRef = useDialog<HTMLDivElement>({ open: true, onClose });
  const model = useMemo(
    () => buildTravelAdvisoryA4Model(advisory, en ? "en" : "ko"),
    [advisory, en],
  );
  const toneColor = TONE_INK[model.tone];
  const divider = "……………………………………………………………………………………";

  return (
    <div
      className={`fixed inset-0 flex justify-end bg-black/60 sm:items-center sm:bg-black/20 sm:p-4 ${zc("toast")}`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      data-travel-advisory-a4-backdrop
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={
          en
            ? `Travel advisory — ${model.country} (${model.levelBadge})`
            : `여행경보 — ${model.country} (${model.levelBadge})`
        }
        tabIndex={-1}
        data-travel-advisory-a4
        data-advisory-id={advisory.id}
        data-advisory-severity={advisory.severity}
        data-advisory-source={advisory.source}
        className="flex h-full w-full flex-col overflow-hidden border-l-4 font-mono shadow-2xl outline-none sm:h-[min(92vh,130vw)] sm:w-auto sm:max-w-[92vw] sm:aspect-[1/1.414] sm:border-4 sm:border-double"
        style={{
          background: PAPER,
          backgroundColor: PAPER,
          backgroundImage:
            "repeating-linear-gradient(0deg, rgba(20,19,16,0.028) 0px, rgba(20,19,16,0.028) 1px, transparent 1px, transparent 4px)",
          color: INK,
          borderColor: INK,
        }}
      >
        {/* 공문 머리말 — 기관 · 등급 · 급상향 분류 · 발령 시각 */}
        <div
          className="relative shrink-0 border-b-4 px-4 pb-2.5 pt-2 sm:px-6"
          style={{ borderColor: INK, borderStyle: "double", background: PAPER_HEAD }}
          data-advisory-a4-head
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p
                className="font-mono text-micro font-bold uppercase leading-tight tracking-[0.16em] sm:text-caption"
                style={{ color: INK }}
                data-advisory-a4-dispatch-head
              >
                {en ? "TRAVEL ADVISORY // OFFICIAL NOTICE" : "TRAVEL ADVISORY // 여행경보 공식 공지"}
              </p>
              <p
                className="mt-0.5 font-mono text-micro uppercase leading-tight tracking-[0.14em]"
                style={{ color: MUTED }}
                data-advisory-a4-agency
              >
                {model.agencyLine}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={en ? "Close travel advisory" : "여행경보 닫기"}
              data-advisory-a4-close
              className="shrink-0 border-2 px-1.5 py-0.5 font-mono text-micro font-bold uppercase leading-none"
              style={{ borderColor: INK, color: INK, background: PAPER }}
            >
              {en ? "CLOSE ✕" : "닫기 ✕"}
            </button>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-1.5" data-advisory-a4-meta>
            <span
              className="inline-block border px-1.5 py-0.5 font-mono text-micro font-bold uppercase leading-none"
              style={{ borderColor: toneColor, color: toneColor, background: "rgba(142,42,32,0.06)" }}
              data-advisory-a4-level
            >
              {en ? "LEVEL: " : "등급: "}
              {model.levelBadge}
            </span>
            <span
              className="inline-block border px-1.5 py-0.5 font-mono text-micro font-bold uppercase leading-none"
              style={{ borderColor: toneColor, color: toneColor, background: PAPER }}
              data-advisory-a4-severity
            >
              {model.severityLabel}
            </span>
            <span
              className="inline-block border px-1.5 py-0.5 font-mono text-micro leading-none"
              style={{ borderColor: RULE, color: BODY, background: PAPER }}
              data-advisory-a4-issued
            >
              {en ? "ISSUED: " : "발령: "}
              {model.issuedText}
            </span>
          </div>

          <h2
            className="mt-1.5 font-mono text-caption font-bold leading-snug sm:text-meta"
            style={{ color: INK }}
            data-advisory-a4-title
          >
            {model.country}
            {model.title && model.title !== model.country ? ` · ${model.title}` : ""}
          </h2>
        </div>

        {/* 스크롤 본문 */}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-3 pt-2 sm:px-6">
          <section data-advisory-a4-spec>
            <p
              className="font-mono text-micro font-bold uppercase tracking-[0.14em]"
              style={{ color: MUTED }}
            >
              {en ? "ADVISORY PARTICULARS // FEED FIELDS" : "경보 제원 // 피드 필드"}
            </p>
            <dl className="mt-1 divide-y border-y" style={{ borderColor: RULE_ROW }}>
              {model.specRows.map((row) => (
                <div
                  key={row.key}
                  className="grid grid-cols-[6.5rem_1fr] gap-2 py-1 font-mono text-micro leading-snug sm:grid-cols-[9rem_1fr]"
                  data-advisory-a4-spec-row={row.key}
                >
                  <dt className="font-bold uppercase" style={{ color: MUTED }}>
                    {row.label}
                  </dt>
                  <dd style={{ color: INK }}>
                    {row.value}
                    {row.note ? (
                      <span className="mt-0.5 block text-micro leading-snug" style={{ color: FAINT }}>
                        {row.note}
                      </span>
                    ) : null}
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          <div className="mt-2" data-advisory-a4-keywords>
            <p
              className="font-mono text-micro font-bold uppercase tracking-[0.14em]"
              style={{ color: MUTED }}
            >
              {en ? "ESCALATION KEYWORDS // MATCHED IN FEED TEXT" : "급상향 키워드 근거 // 피드 문구에서 잡힘"}
            </p>
            {model.keywords.length > 0 ? (
              <div className="mt-1 flex flex-wrap gap-1">
                {model.keywords.map((keyword) => (
                  <span
                    key={keyword}
                    className="inline-block border px-1.5 py-0.5 font-mono text-micro leading-none"
                    style={{ borderColor: QUOTE_BORDER, color: INK, background: WELL }}
                    data-advisory-keyword={keyword}
                  >
                    {keyword}
                  </span>
                ))}
              </div>
            ) : (
              <p
                className="mt-1 font-mono text-micro leading-snug"
                style={{ color: FAINT }}
                data-advisory-keywords-empty
              >
                {en ? "No escalation keyword matched." : "잡힌 급상향 키워드가 없습니다."}
              </p>
            )}
          </div>

          <p
            className="mt-2 select-none overflow-hidden whitespace-nowrap font-mono text-micro leading-none"
            style={{ color: RULE }}
            aria-hidden
          >
            {divider}
          </p>

          <section className="mt-2" data-advisory-a4-body-section>
            <p
              className="font-mono text-micro font-bold uppercase tracking-[0.14em]"
              style={{ color: MUTED }}
            >
              {en ? "ORIGINAL EXCERPT // UNEDITED" : "원문 발췌 // 가공 없음"}
            </p>
            {model.body ? (
              <blockquote
                className="mt-1 whitespace-pre-wrap border-l-2 pl-2.5 font-mono text-micro leading-relaxed sm:text-meta"
                style={{ borderColor: QUOTE_BORDER, color: INK }}
                data-advisory-a4-body
              >
                {`>> ${model.body}`}
              </blockquote>
            ) : (
              <p
                className="mt-1 font-mono text-micro leading-relaxed"
                style={{ color: MUTED }}
                data-advisory-a4-body-missing
              >
                {en
                  ? ">> UNCONFIRMED — the feed carries no body text for this advisory."
                  : ">> 미확인 — 이 피드에 원문 본문이 담기지 않았습니다."}
              </p>
            )}
          </section>

          <section
            className="mt-3 border-2 px-3 py-2"
            style={{ borderColor: QUOTE_BORDER, borderStyle: "double", borderWidth: 3, background: WELL }}
            data-advisory-a4-source-block
          >
            <p
              className="font-mono text-micro font-bold uppercase tracking-[0.14em]"
              style={{ color: MUTED }}
            >
              {en ? "SOURCE OF RECORD" : "출처 // SOURCE OF RECORD"}
            </p>
            <p className="mt-0.5 font-mono text-caption font-bold uppercase leading-snug" style={{ color: INK }}>
              {en ? advisory.agencyEn : advisory.agencyKo}
            </p>
            {model.officialUrl ? (
              <a
                href={model.officialUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1.5 inline-flex items-center gap-1 border-2 px-2.5 py-1 font-mono text-micro font-bold uppercase leading-tight tracking-[0.08em]"
                style={{ borderColor: INK, color: INK, background: PAPER }}
                data-advisory-a4-source-link
              >
                {en ? "OPEN OFFICIAL SOURCE ↗" : "공식 원문 보기 ↗"}
              </a>
            ) : (
              <p
                className="mt-1 font-mono text-micro leading-snug"
                style={{ color: FAINT }}
                data-advisory-a4-no-source-link
              >
                {en
                  ? "This feed gives no official per-item URL, so no external link is shown."
                  : "이 피드에 건별 공식 원문 주소가 없어 외부 링크를 걸지 않았습니다."}
              </p>
            )}
          </section>

          <p
            className="mt-2 font-mono text-micro leading-snug"
            style={{ color: FAINT }}
            data-advisory-a4-caveat
          >
            {travelAdvisoryA4Caveat(lang)}
          </p>
          <p className="mt-2 text-center font-mono text-micro uppercase tracking-[0.14em]" style={{ color: FAINT }}>
            {en ? "-- END OF TRAVEL ADVISORY --" : "-- 여행경보 공지 끝 --"}
          </p>
        </div>
      </div>
    </div>
  );
}

export default TravelAdvisoryA4Modal;
