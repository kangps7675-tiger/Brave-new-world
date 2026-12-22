"use client";

import { useMemo, useState } from "react";
import { useDialog } from "@/hooks/useDialog";
import { useLocalizedTextMap } from "@/hooks/useLocalizedTextMap";
import { zc } from "@/lib/uiStack";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";
import { isMostlyEnglish } from "@/lib/koreanTranslate";
import {
  buildUkmtoA4Header,
  buildUkmtoA4SpecRows,
  formatUkmtoLatLng,
  rawUkmtoDetail,
  resolveUkmtoOfficialUrl,
} from "@/lib/ukmtoAlertA4";

// 양피지 사건 파일(ParchmentDossier)·OfficialRecordA4Modal 과 같은 색팔레트
// (OfficialRecordA4Modal 은 손대지 않고 토큰만 같은 값으로 쓴다)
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

export type UkmtoOfficialA4ModalProps = {
  incident: UkmtoIncidentPoint;
  lang: LabelLanguage;
  onClose: () => void;
  /** 「사건 파일(교차검증) 보기」 — A4 를 닫고 그 UKMTO 사건의 양피지 사건 파일을 연다 */
  onOpenDossier: () => void;
};

/**
 * UKMTO 공식 공문 A4 — UKMTO 피격 알림의 「예」로 지구본이 그 해역에 착지한 뒤 열린다.
 *
 * 기존 양피지 편지 대신 공문서 양식(미색 A4 종이·고정폭 잉크·이중 테두리)으로:
 *  - 머리말: UKMTO · 사건 참조 번호 · 유형(피드 원문 값) · 발행/발생 UTC
 *  - 제원 표: 해역 · 좌표 · 선박/상태 · 표식 · 기준 시각 · 출처
 *  - 본문: 피드의 원문(detail)을 가공 없이 그대로. 없는 값은 「미확인」
 *  - 하단: UKMTO 원문 링크(실제 http(s) URL 이 있을 때만) · 사건 파일(교차검증) 보기 · 닫기
 *
 * 데스크톱은 오른쪽에 세로 A4 종이로 앉아 비행해 온 해역(화면 중앙)을 가리지 않고,
 * 폰은 화면을 가득 채운다. Escape·바깥 클릭으로 닫힌다(useDialog).
 */
export function UkmtoOfficialA4Modal({
  incident,
  lang,
  onClose,
  onOpenDossier,
}: UkmtoOfficialA4ModalProps) {
  const en = lang === "en";
  const dialogRef = useDialog<HTMLDivElement>({ open: true, onClose });

  const header = useMemo(() => buildUkmtoA4Header(incident, en ? "en" : "ko"), [incident, en]);
  const specRows = useMemo(
    () => buildUkmtoA4SpecRows(incident, en ? "en" : "ko"),
    [incident, en],
  );
  const detail = rawUkmtoDetail(incident);
  const officialUrl = resolveUkmtoOfficialUrl(incident);
  const coordSummary = formatUkmtoLatLng(incident.lat, incident.lng);

  /**
   * 원문 본문은 기본으로 원문 그대로 보여 준다.
   * 한국어 화면에서만 「한국어 번역 보기」를 눌렀을 때 번역을 요청하고,
   * 번역이 없거나 실패하면 원문을 그대로 둔다(지어내지 않는다).
   */
  const [showKorean, setShowKorean] = useState(false);
  const canTranslate = !en && Boolean(detail) && isMostlyEnglish(detail ?? "");
  const translationEntries = useMemo(
    () => (showKorean && detail ? [{ key: "detail", text: detail }] : []),
    [showKorean, detail],
  );
  const koTranslations = useLocalizedTextMap(translationEntries, "ko");
  const translated = showKorean && detail ? koTranslations.get("detail") : undefined;
  const bodyText = translated && translated.trim() ? translated : (detail ?? "");
  let translationHint = "";
  if (canTranslate && showKorean) {
    if (koTranslations.size === 0) translationHint = "번역 중…";
    else if (!translated || translated.trim() === detail?.trim()) {
      translationHint = "번역을 가져오지 못해 원문을 표시합니다";
    } else {
      translationHint = "자동 번역 · 원문은 「원문 보기」";
    }
  }

  const unconfirmed = en ? "Unconfirmed" : "미확인";
  const divider = "……………………………………………………………………………………";

  return (
    <div
      className={`fixed inset-0 flex justify-end bg-black/60 sm:items-center sm:bg-black/20 sm:p-4 ${zc("toast")}`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      data-ukmto-a4-backdrop
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={
          en
            ? `UKMTO official alert ${header.ref ?? incident.id}`
            : `UKMTO 공식 해상 경보 ${header.ref ?? incident.id}`
        }
        tabIndex={-1}
        data-ukmto-official-a4
        data-ukmto-incident-id={incident.id}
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
        {/* 공문 머리말 — UKMTO · 사건 번호 · 유형 · 발행/발생 UTC */}
        <div
          className="relative shrink-0 border-b-4 px-4 pb-2.5 pt-2 sm:px-6"
          style={{ borderColor: INK, borderStyle: "double", background: PAPER_HEAD }}
          data-ukmto-a4-head
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p
                className="font-mono text-micro font-bold uppercase leading-tight tracking-[0.16em] sm:text-caption"
                style={{ color: INK }}
                data-ukmto-a4-dispatch-head
              >
                {en ? "UKMTO // OFFICIAL MARITIME ALERT" : "UKMTO // 공식 해상 경보"}
              </p>
              <p
                className="mt-0.5 font-mono text-micro uppercase leading-tight tracking-[0.14em]"
                style={{ color: MUTED }}
              >
                {en
                  ? "UKMTO public feed · wire copy · not reviewed"
                  : "UKMTO 공개 피드 · 공문 사본 · 검수 전"}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={en ? "Close UKMTO alert" : "UKMTO 경보 닫기"}
              data-ukmto-a4-close
              className="shrink-0 border-2 px-1.5 py-0.5 font-mono text-micro font-bold uppercase leading-none"
              style={{ borderColor: INK, color: INK, background: PAPER }}
            >
              {en ? "CLOSE ✕" : "닫기 ✕"}
            </button>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-1.5" data-ukmto-a4-meta>
            <span
              className="inline-block border px-1.5 py-0.5 font-mono text-micro font-bold uppercase leading-none"
              style={{ borderColor: INK, color: INK, background: PAPER }}
              data-ukmto-a4-ref
            >
              {en ? "REF: " : "사건 No. "}
              {header.ref ?? unconfirmed}
            </span>
            <span
              className="inline-block border px-1.5 py-0.5 font-mono text-micro font-bold uppercase leading-none"
              style={{ borderColor: STAMP_RED, color: STAMP_RED, background: "rgba(142,42,32,0.06)" }}
              data-ukmto-a4-type
            >
              {en ? "TYPE: " : "유형: "}
              {header.typeRaw}
            </span>
            <span
              className="inline-block border px-1.5 py-0.5 font-mono text-micro leading-none"
              style={{ borderColor: RULE, color: BODY, background: PAPER }}
              data-ukmto-a4-issued
            >
              {en ? "ISSUED: " : "발행: "}
              {header.issuedUtc ?? unconfirmed}
            </span>
            <span
              className="inline-block border px-1.5 py-0.5 font-mono text-micro leading-none"
              style={{ borderColor: RULE, color: BODY, background: PAPER }}
              data-ukmto-a4-occurred
            >
              {en ? "OCCURRED: " : "발생: "}
              {header.occurredUtc ?? unconfirmed}
            </span>
          </div>

          <h2
            className="mt-1.5 font-mono text-caption font-bold leading-snug sm:text-meta"
            style={{ color: INK }}
            data-ukmto-a4-title
          >
            UKMTO · {header.typeLabel}
            {coordSummary ? ` · ${coordSummary}` : ""}
          </h2>
        </div>

        {/* 스크롤 본문 */}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-3 pt-2 sm:px-6">
          <section data-ukmto-a4-spec>
            <p
              className="font-mono text-micro font-bold uppercase tracking-[0.14em]"
              style={{ color: MUTED }}
            >
              {en ? "INCIDENT PARTICULARS // FEED FIELDS" : "사건 제원 // 피드 필드"}
            </p>
            <dl
              className="mt-1 divide-y border-y"
              style={{ borderColor: RULE_ROW }}
            >
              {specRows.map((row) => (
                <div
                  key={row.key}
                  className="grid grid-cols-[6.5rem_1fr] gap-2 py-1 font-mono text-micro leading-snug sm:grid-cols-[9rem_1fr]"
                  data-ukmto-a4-spec-row={row.key}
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

          <p
            className="mt-2 select-none overflow-hidden whitespace-nowrap font-mono text-micro leading-none"
            style={{ color: RULE }}
            aria-hidden
          >
            {divider}
          </p>

          <section className="mt-2" data-ukmto-a4-original>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p
                className="font-mono text-micro font-bold uppercase tracking-[0.14em]"
                style={{ color: MUTED }}
              >
                {en ? "ORIGINAL TEXT // UNEDITED" : "원문 본문 // 가공 없음"}
              </p>
              {canTranslate ? (
                <button
                  type="button"
                  onClick={() => setShowKorean((v) => !v)}
                  className="border px-1.5 py-0.5 font-mono text-micro font-bold uppercase leading-none"
                  style={{ borderColor: INK, color: INK, background: PAPER }}
                  data-ukmto-a4-lang-toggle
                >
                  {showKorean
                    ? en
                      ? "Original"
                      : "원문 보기"
                    : en
                      ? "Korean"
                      : "한국어 번역 보기"}
                </button>
              ) : null}
            </div>
            {detail ? (
              <>
                <blockquote
                  className="mt-1 whitespace-pre-wrap border-l-2 pl-2.5 font-mono text-micro leading-relaxed sm:text-meta"
                  style={{ borderColor: QUOTE_BORDER, color: INK }}
                  data-ukmto-a4-detail
                >
                  {`>> ${bodyText}`}
                </blockquote>
                {translationHint ? (
                  <p
                    className="mt-1 font-mono text-micro leading-snug"
                    style={{ color: FAINT }}
                    data-ukmto-a4-translation-hint
                  >
                    {translationHint}
                  </p>
                ) : null}
              </>
            ) : (
              <p
                className="mt-1 font-mono text-micro leading-relaxed"
                style={{ color: MUTED }}
                data-ukmto-a4-detail-missing
              >
                {en
                  ? ">> UNCONFIRMED — the feed carries no original text for this alert."
                  : ">> 미확인 — 이 피드에 원문 본문이 담기지 않았습니다."}
              </p>
            )}
          </section>

          <section
            className="mt-3 border-2 px-3 py-2"
            style={{ borderColor: QUOTE_BORDER, borderStyle: "double", borderWidth: 3, background: WELL }}
            data-ukmto-a4-source-block
          >
            <p
              className="font-mono text-micro font-bold uppercase tracking-[0.14em]"
              style={{ color: MUTED }}
            >
              {en ? "SOURCE OF RECORD" : "출처 // SOURCE OF RECORD"}
            </p>
            <p className="mt-0.5 font-mono text-caption font-bold uppercase leading-snug" style={{ color: INK }}>
              UKMTO · United Kingdom Maritime Trade Operations (UK Royal Navy)
            </p>
            {officialUrl ? (
              <a
                href={officialUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1.5 inline-flex items-center gap-1 border-2 px-2.5 py-1 font-mono text-micro font-bold uppercase leading-tight tracking-[0.08em]"
                style={{ borderColor: INK, color: INK, background: PAPER }}
                data-ukmto-a4-source-link
              >
                {en ? "OPEN UKMTO SOURCE ↗" : "UKMTO 원문 보기 ↗"}
              </a>
            ) : (
              <p
                className="mt-1 font-mono text-micro leading-snug"
                style={{ color: FAINT }}
                data-ukmto-a4-no-source-link
              >
                {en
                  ? "The UKMTO feed carries no per-incident URL, so no external link is shown."
                  : "UKMTO 피드에 건별 원문 URL이 없어 외부 링크를 걸지 않았습니다."}
              </p>
            )}
          </section>

          <p className="mt-2 text-center font-mono text-micro uppercase tracking-[0.14em]" style={{ color: FAINT }}>
            {en ? "-- END OF UKMTO ALERT --" : "-- UKMTO 경보 끝 --"}
          </p>
        </div>

        {/* 하단 동작 — 원문(있을 때만) · 사건 파일(교차검증) 보기 */}
        <div
          className="flex shrink-0 flex-wrap items-center gap-2 border-t-2 px-4 py-2 font-mono sm:px-6"
          style={{ borderColor: INK, borderStyle: "double", borderTopWidth: 3, background: PAPER_HEAD }}
          data-ukmto-a4-actions
        >
          <button
            type="button"
            onClick={onOpenDossier}
            className="border-2 px-2.5 py-1 font-mono text-micro font-bold uppercase leading-tight tracking-[0.06em]"
            style={{ borderColor: INK, color: PAPER, background: INK }}
            data-ukmto-a4-open-dossier
          >
            {en ? "CASE FILE (CROSS-CHECK) →" : "사건 파일(교차검증) 보기 →"}
          </button>
          <span className="font-mono text-micro leading-snug" style={{ color: MUTED }}>
            {en
              ? "Opens the cross-checked case file for this incident."
              : "이 사건의 교차검증 사건 파일로 이어집니다."}
          </span>
        </div>
      </div>
    </div>
  );
}
