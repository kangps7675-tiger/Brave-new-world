"use client";

/**
 * 웹 전용 심층 보고서 — 화면 오른쪽에서 양피지 편집 지면처럼 열리는 사이드바.
 *
 * 지면은 둘이다.
 *  - 「실시간 논문」 — 지난 24시간 가장 크게 움직인 예측시장 질문 하나를 중심에 두고
 *    예측시장 가격(Polymarket·Kalshi) · 실물·거시 지표 · 1차 공식 원문 · 연구기관 글을 물려
 *    논문형 6단(초록 · 문제 제기와 시장 가격 반영 · 실물·거시 실증 근거 · 1차 공식 문서와 연구기관 대조 ·
 *    반론 및 대안 가설 · 결론·검증 기준 및 참고문헌)으로 받는다(`liveBrief` → `useWebBrief`).
 *  - 「연례보고서」 — 싱크탱크가 해마다 내는 연례 보고서를 원문 PDF로 읽고 노트 한 장으로 정리한 것
 *    (`@/data/annualReports`, 5종)을 카드 목록으로 보여 준다. 카드를 누르면 `openAnnualReport(id)` →
 *    전역 `AnnualReportNoteModal`이 열린다.
 *
 * 2026-12-27 필성 님 지시(「심층보고서 안에 아카이브 버리고 연례보고서 둬라」 · 「사건심층까지 지워라」)로
 * 장기 사안 · 사건 · 공식 문서 · 연구 글 심층 보고와 사안 선택 드롭다운을 걷어냈다.
 *
 * 자료
 *  - 본문: `/api/deep-report/brief`(서버 Claude + 캐시). 서버가 없거나 늦으면 같은 근거로
 *    화면 안에서 세운 폴백 글이 먼저 서고, 도착하면 그 글로 바뀐다.
 *  - 보고서 자체는 인쇄·PDF 저장으로 내보낸다.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { UserIndexSurface } from "@/components/index/UserIndexSurface";
import { useDeepReportSources } from "@/hooks/useDeepReportSources";
import { useWebBrief } from "@/hooks/useWebBrief";
import { useCsisNewAnalysis } from "@/hooks/useCsisNewAnalysis";
import { useLiveBriefIntel } from "@/hooks/useLiveBriefIntel";
import { buildLivePapers } from "@/lib/deepReport/liveBrief";
import { ANNUAL_REPORTS, CADENCE_LABELS, reportsByCadence } from "@/data/annualReports";
import { openAnnualReport } from "@/lib/annualReportStore";
import {
  WEB_BRIEF_ABSTRACT_LABEL,
  WEB_BRIEF_REFERENCES_LABEL,
  WEB_BRIEF_SECTIONS,
  type WebBriefSectionId,
  type WebBriefSource,
} from "@/lib/deepReport/webBrief";
import { zc } from "@/lib/uiStack";
import { BRAND_NAME } from "@/lib/brand";

const PAPER = "#F7F1E4";
const PAPER_HEAD = "#F1E8D5";
const INK = "#141310";
const BODY = "#332F27";
const MUTED = "#5B4F3D";
const FAINT = "#6B6152";
const RULE = "#D8CDB8";
const ACCENT = "#8E2A20";

/** 실시간 논문의 24시간 변동 색 — 상승 초록 / 하락 빨강 */
const CHANGE_UP = "#1F6B52";

export type DeepReportSidebarProps = {
  en: boolean;
  onClose: () => void;
};

type DeepReportTab = "live" | "annual";

const SECTION_LABEL = (id: WebBriefSectionId, en: boolean) =>
  WEB_BRIEF_SECTIONS.find((s) => s.id === id)?.[en ? "en" : "ko"] ?? id;

/** 연례 보고서 카드의 영문 조직 약칭 — `CFR(미국 외교협회, …)` 앞의 약어만 쓴다 */
function annualOrgTag(org: string, en: boolean): string {
  if (!en) return org;
  const head = org.split("(")[0]?.trim();
  return head || org;
}

/** 인쇄할 때 이 사이드바만 종이에 남긴다. 화면 요소는 visibility로 숨긴다 */
const PRINT_CSS = `
@media print {
  html, body { background: #fff !important; height: auto !important; overflow: visible !important; }
  body * { visibility: hidden !important; overflow: visible !important; }
  [data-deep-print], [data-deep-print] * { visibility: visible !important; }
  [data-deep-print] {
    position: absolute !important;
    inset: 0 auto auto 0 !important;
    width: 100% !important;
    max-width: none !important;
    height: auto !important;
    overflow: visible !important;
    background: #fff !important;
    border: 0 !important;
    box-shadow: none !important;
  }
  [data-deep-print] .cv-print-hide { display: none !important; }
  [data-deep-print] .cv-print-body { overflow: visible !important; height: auto !important; padding: 0 !important; }
  [data-deep-print] a { color: inherit !important; text-decoration: none !important; }
  [data-deep-print] h1, [data-deep-print] h2, [data-deep-print] h3 { break-after: avoid; }
  [data-deep-print] p, [data-deep-print] li, [data-deep-print] figure { break-inside: avoid; }
}
`;

/* ── 본문 ───────────────────────────────────────────────────── */

export function DeepReportSidebar({ en, onClose }: DeepReportSidebarProps) {
  const research = useDeepReportSources();
  const scroller = useRef<HTMLDivElement | null>(null);

  /** 지면 탭 — 기본은 실시간 논문, 연례보고서는 카드 목록 */
  const [tab, setTab] = useState<DeepReportTab>("live");
  /** 접어 둔 장 — 기본은 펼침. 인쇄에서는 접힌 장도 그대로 나온다(print:block) */
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  /** 실시간 논문 — 열 때만 사이트 읽기 API에서 급변·지표·공식 원문을 받는다 */
  const liveIntel = useLiveBriefIntel(tab === "live");
  const livePapers = useMemo(() => {
    if (!liveIntel.raw) return null;
    return buildLivePapers({
      raw: liveIntel.raw,
      research: research.items,
      lang: en ? "en" : "ko",
      now: liveIntel.now,
      publicBase: typeof window !== "undefined" ? window.location.origin : "",
    });
  }, [liveIntel.raw, liveIntel.now, research.items, en]);
  /** 실시간 논문에서 고른 급변 질문 id. 비어 있으면 가장 크게 움직인 질문(첫 번째) */
  const [livePick, setLivePick] = useState<string>("");
  const liveIndex = useMemo(() => {
    if (!livePapers) return 0;
    const at = livePapers.options.findIndex((row) => row.id === livePick);
    return at >= 0 ? at : 0;
  }, [livePapers, livePick]);
  const liveInput = tab === "live" ? (livePapers?.papers[liveIndex] ?? null) : null;
  const liveOption = livePapers?.options[liveIndex] ?? null;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const brief = useWebBrief(liveInput);
  const body = brief.body;
  const shownSources = brief.sources;
  const loading = brief.loading;
  const remoteSource = brief.remoteSource;
  /** 화면의 본문을 AI가 썼는가(서버 모델 글이거나 그 캐시). 규칙 글이면 false */
  const aiWritten = brief.aiWritten;
  /** 검증된 본문·인용문이 부족해 요약·보고서를 만들지 않았는가 */
  const insufficient = brief.insufficientEvidence;
  const minSources = brief.minSources;
  /** 실시간 논문 머리의 예측시장 한 줄 */
  const livePrimary = liveInput?.marketRows?.[0] ?? null;
  const reportDateLabel = liveInput?.dateLabel ?? new Date().toISOString().slice(0, 10);

  const jumpTo = useCallback((n: number) => {
    const el = document.getElementById(`deep-src-${n}`);
    if (el) el.scrollIntoView({ block: "center", behavior: "smooth" });
  }, []);

  const scrollToSection = useCallback((id: string) => {
    setCollapsed((cur) => (cur[id] ? { ...cur, [id]: false } : cur));
    const el = document.getElementById(`deep-sec-${id}`);
    if (el) el.scrollIntoView({ block: "start", behavior: "smooth" });
  }, []);

  const title =
    tab === "live"
      ? (liveInput?.title ?? (en ? "Live paper" : "실시간 논문"))
      : en
        ? "Annual & feature reports"
        : "연례·기획보고서";

  return (
    <aside
      role="dialog"
      aria-modal="true"
      aria-label={en ? "Deep report" : "심층 보고"}
      data-deep-report-sidebar
      data-deep-print
      data-deep-report-tab={tab}
      className={`fixed inset-y-0 right-0 flex w-full max-w-[560px] flex-col border-l shadow-2xl ${zc("alert")}`}
      style={{ borderColor: RULE, background: PAPER, color: BODY }}
    >
      <style>{PRINT_CSS}</style>

      {/* 머리 — 지면 탭과 닫기. 인쇄에서는 빠진다 */}
      <div
        className="cv-print-hide flex flex-wrap items-center gap-2 border-b px-4 py-2"
        style={{ borderColor: RULE, background: PAPER_HEAD }}
      >
        <p className="font-mono text-micro uppercase tracking-[0.18em]" style={{ color: MUTED }}>
          {BRAND_NAME[en ? "en" : "ko"]}
        </p>
        <span aria-hidden className="text-micro" style={{ color: RULE }}>
          |
        </span>
        <div
          role="group"
          aria-label={en ? "Deep report views" : "심층 보고 지면"}
          className="flex items-center border"
          style={{ borderColor: RULE }}
        >
          <button
            type="button"
            aria-pressed={tab === "live"}
            onClick={() => setTab("live")}
            className="px-2 py-0.5 text-micro font-semibold"
            style={tab === "live" ? { background: INK, color: PAPER } : { color: MUTED }}
          >
            {en ? "Live paper" : "실시간 논문"}
          </button>
          <button
            type="button"
            aria-pressed={tab === "annual"}
            onClick={() => setTab("annual")}
            className="px-2 py-0.5 text-micro font-semibold"
            style={tab === "annual" ? { background: INK, color: PAPER } : { color: MUTED }}
          >
            {en ? "Annual & feature" : "연례·기획보고서"}
          </button>
        </div>
        {tab === "live" && livePapers && livePapers.options.length > 0 ? (
          <>
            <label className="sr-only" htmlFor="deep-report-live-pick">
              {en ? "Choose the question" : "질문 고르기"}
            </label>
            <select
              id="deep-report-live-pick"
              value={liveOption?.id ?? ""}
              onChange={(event) => setLivePick(event.target.value)}
              className="min-w-0 flex-1 border bg-transparent px-1.5 py-0.5 text-micro font-semibold"
              style={{ borderColor: RULE, color: INK, background: PAPER }}
            >
              {livePapers.options.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.title.length > 70 ? `${option.title.slice(0, 70)}…` : option.title}
                </option>
              ))}
            </select>
          </>
        ) : null}
        {tab === "live" ? (
          <button
            type="button"
            onClick={() => window.print()}
            className="ml-auto border px-2 py-0.5 text-micro font-semibold"
            style={{ borderColor: RULE, color: INK }}
          >
            {en ? "Print / PDF" : "PDF 저장 · 인쇄"}
          </button>
        ) : null}
        <button
          type="button"
          onClick={onClose}
          aria-label={en ? "Close deep report" : "심층 보고 닫기"}
          className={`${tab === "live" ? "" : "ml-auto "}border px-2 py-0.5 text-caption font-semibold`}
          style={{ borderColor: RULE, color: MUTED }}
        >
          ×
        </button>
      </div>

      <div ref={scroller} className="cv-print-body min-h-0 flex-1 overflow-y-auto px-5 pb-20 pt-4">
        {tab === "annual" ? (
          <DeepAnnualReportList en={en} />
        ) : (
          /* 보고서 본문도 형광펜 판 — 사건 파일과 같은 색인함에 쌓인다 */
          <UserIndexSurface
            doc={{
              docId: `deep-report:live:${liveOption?.id ?? "latest"}`,
              docKind: "report",
              docTitle: title,
              sourceLabel: en ? "Deep report" : "심층 보고",
              sourceUrl: null,
              coord: null,
            }}
            className="min-w-0"
            ariaLabel={en ? "Deep report body" : "심층 보고 본문"}
          >
            {liveIntel.state === "loading" && !liveInput ? (
              <p className="py-10 text-center text-meta" style={{ color: MUTED }}>
                {en ? "Loading the live market, physical and macro snapshot…" : "실시간 시장·실물·거시 스냅샷을 불러오는 중입니다."}
              </p>
            ) : !liveInput ? (
              <div className="py-10 text-center">
                <p className="text-meta leading-relaxed" style={{ color: MUTED }}>
                  {en
                    ? "No live move or indicator came through right now. The annual report notes are in the Annual reports tab."
                    : "지금은 실시간 급변·지표 자료를 받지 못했습니다. 연례·기획보고서 노트는 연례·기획보고서 탭에 있습니다."}
                </p>
                <button
                  type="button"
                  onClick={() => setTab("annual")}
                  className="mt-2 border px-2 py-0.5 text-micro font-semibold"
                  style={{ borderColor: RULE, color: INK }}
                >
                  {en ? "Open annual & feature reports" : "연례·기획보고서 열기"}
                </button>
              </div>
            ) : (
              <>
                {/* 제목 · 질문 · 기준일 */}
                <header>
                  <p className="font-mono text-micro uppercase tracking-[0.16em]" style={{ color: FAINT }}>
                    {en ? "Live thesis paper · market, physical, macro and official record" : "실시간 논문형 심층 보고서 · 시장·실물·거시·공식 원문"}
                  </p>
                  <h1 className="mt-1.5 font-parchment text-[1.45rem] font-bold leading-[1.25]" style={{ color: INK }}>
                    {liveInput.title}
                  </h1>
                  <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-meta" style={{ color: MUTED }}>
                    <span>{liveInput.dateLabel}</span>
                    {liveInput.place ? <span>{liveInput.place}</span> : null}
                  </p>
                  {livePrimary ? (
                    <p className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-meta font-semibold" style={{ color: INK }}>
                      <span>{livePrimary.venue}</span>
                      {livePrimary.probabilityPct !== null ? <span>{livePrimary.probabilityPct.toFixed(1)}%</span> : null}
                      {livePrimary.changePp24h !== null ? (
                        <span style={{ color: livePrimary.changePp24h >= 0 ? CHANGE_UP : ACCENT }}>
                          {livePrimary.changePp24h > 0 ? "+" : ""}
                          {livePrimary.changePp24h.toFixed(1)}%p · 24h
                        </span>
                      ) : null}
                      {livePrimary.kalshiProbabilityPct !== null ? (
                        <span className="font-normal" style={{ color: MUTED }}>
                          Kalshi {livePrimary.kalshiProbabilityPct.toFixed(1)}%
                          {livePrimary.kalshiSpreadPp !== null
                            ? ` (${en ? "spread" : "괴리"} ${livePrimary.kalshiSpreadPp > 0 ? "+" : ""}${livePrimary.kalshiSpreadPp.toFixed(1)}%p)`
                            : ""}
                        </span>
                      ) : null}
                      {livePrimary.volumeUsd !== null ? (
                        <span className="font-normal" style={{ color: MUTED }}>
                          {livePrimary.volumeUsd >= 1_000_000
                            ? `$${(livePrimary.volumeUsd / 1_000_000).toFixed(1)}M`
                            : `$${Math.round(livePrimary.volumeUsd / 1000)}K`}{" "}
                          {en ? "24h volume" : "24h 거래대금"}
                        </span>
                      ) : null}
                    </p>
                  ) : null}
                  {body ? (
                    <p className="mt-2.5 border-l-2 pl-3 font-parchment text-[1.02rem] leading-[1.75]" style={{ borderColor: "#C8B995", color: INK }}>
                      {body.thesis}
                    </p>
                  ) : null}
                </header>

                {/* 안내 상자 — 무엇을 자동으로 썼고 무엇을 확인했는지 */}
                <div className="mt-4 border-y px-3 py-2.5 text-meta leading-[1.65]" style={{ borderColor: RULE, background: PAPER_HEAD, color: MUTED }}>
                  {insufficient ? (
                    en ? (
                      <>
                        Not enough sources with verified text or quotations to generate a summary, so none was written.
                        Title-only material is not used as evidence. {shownSources.length} verified sources of {minSources}{" "}
                        required.
                      </>
                    ) : (
                      <>
                        검증된 본문·인용문이 있는 자료가 부족해 요약을 생성하지 않았습니다. 제목만 있는 자료는 근거로
                        쓰지 않습니다. 확인된 근거 {shownSources.length}건, 최소 {minSources}건 필요.
                      </>
                    )
                  ) : en ? (
                    <>
                      {aiWritten
                        ? "This report was written by AI from the material we hold, not a newsletter."
                        : "This report was assembled by rules from the material we hold, not a newsletter."}{" "}
                      Quotations are inserted only where an original sentence was verified; the rest is our summary. Base date{" "}
                      {reportDateLabel}. {shownSources.length} sources, {shownSources.filter((s) => s.quote).length} with a
                      verified quote.
                    </>
                  ) : (
                    <>
                      {aiWritten ? "AI가 받아 둔 자료를 읽고 쓴 보고서입니다." : "받아 둔 자료를 규칙에 따라 이어 붙인 보고서입니다."} 메일로
                      보내는 글과 같지 않습니다. 인용문은 원문 문장을 확인한 자리에만 넣었고,
                      나머지는 요약입니다. 기준일 {reportDateLabel}. 근거 {shownSources.length}건 가운데 인용을 확인한
                      근거 {shownSources.filter((s) => s.quote).length}건.
                    </>
                  )}
                </div>

                {insufficient ? (
                  <section className="mt-4 border px-3 py-2.5" style={{ borderColor: RULE, background: PAPER_HEAD }} data-deep-insufficient>
                    <p className="text-caption font-semibold" style={{ color: INK }}>
                      {en ? "No report was generated" : "보고서를 생성하지 않았습니다"}
                    </p>
                    <p className="mt-1 text-meta leading-[1.65]" style={{ color: MUTED }}>
                      {en
                        ? "We hold too few sources whose text or quotation can be verified. Only the verified originals are listed in the references."
                        : "본문이나 인용문을 확인할 수 있는 자료가 모자랍니다. 참고문헌에는 확인된 원문만 실었습니다."}
                    </p>
                  </section>
                ) : null}

                {/* 목차 — 길어도 지치지 않게 */}
                {!insufficient ? (
                  <nav aria-label={en ? "Contents" : "목차"} className="cv-print-hide mt-3 border-b pb-2" style={{ borderColor: RULE }}>
                    <p className="font-mono text-micro uppercase tracking-[0.14em]" style={{ color: FAINT }}>
                      {en ? "Contents" : "목차"}
                    </p>
                    <ol className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-micro">
                      <li>
                        <button type="button" onClick={() => scrollToSection("summary")} className="underline decoration-1 underline-offset-2" style={{ color: MUTED }}>
                          {WEB_BRIEF_ABSTRACT_LABEL[en ? "en" : "ko"]}
                        </button>
                      </li>
                      {WEB_BRIEF_SECTIONS.map((section, i) => (
                        <li key={section.id}>
                          <button
                            type="button"
                            onClick={() => scrollToSection(section.id)}
                            className="underline decoration-1 underline-offset-2"
                            style={{ color: MUTED }}
                          >
                            {`${i + 1}. ${section[en ? "en" : "ko"]}`}
                          </button>
                        </li>
                      ))}
                      <li>
                        <button type="button" onClick={() => scrollToSection("limits")} className="underline decoration-1 underline-offset-2" style={{ color: MUTED }}>
                          {en ? "Limits" : "한계"}
                        </button>
                      </li>
                      <li>
                        <button type="button" onClick={() => scrollToSection("sources")} className="underline decoration-1 underline-offset-2" style={{ color: MUTED }}>
                          {WEB_BRIEF_REFERENCES_LABEL[en ? "en" : "ko"]}
                        </button>
                      </li>
                    </ol>
                    {loading && !brief.hasRemote ? (
                      <p className="mt-1 text-micro" style={{ color: FAINT }}>
                        {en ? "Building the fuller read from the same material…" : "같은 자료로 더 긴 글을 받아 오는 중입니다. 지금 글은 먼저 세운 요약입니다."}
                      </p>
                    ) : remoteSource === "fallback" ? (
                      <p className="mt-1 text-micro" style={{ color: FAINT }}>
                        {en ? "Model text is unavailable now, so this is the rule-built version." : "지금은 모델 글을 받지 못해 규칙으로 세운 글입니다."}
                      </p>
                    ) : null}
                  </nav>
                ) : null}

                {!insufficient ? (
                  <>
                    {/* 초록 (Abstract) */}
                    <section id="deep-sec-summary" className="mt-5 scroll-mt-4">
                      <SectionHead label={WEB_BRIEF_ABSTRACT_LABEL[en ? "en" : "ko"]} />
                      {body ? (
                        body.summary.split(/\n{2,}/).map((para, i) => (
                          <CitedParagraph key={`s-${i}`} text={para} onJump={jumpTo} />
                        ))
                      ) : (
                        <EmptyLine en={en} />
                      )}
                    </section>

                    {body
                      ? body.sections.map((section, index) => (
                          <section key={section.id} id={`deep-sec-${section.id}`} className="mt-6 scroll-mt-4">
                            <SectionHead
                              n={index + 1}
                              label={SECTION_LABEL(section.id, en)}
                              collapsed={Boolean(collapsed[section.id])}
                              onToggle={() => setCollapsed((cur) => ({ ...cur, [section.id]: !cur[section.id] }))}
                              en={en}
                            />
                            <div className={collapsed[section.id] ? "hidden print:block" : ""}>
                              {section.paragraphs.map((para, i) => (
                                <CitedParagraph key={`${section.id}-${i}`} text={para} onJump={jumpTo} />
                              ))}

                              {section.id === "conclusion" && body.watch.length > 0 ? (
                                <div className="mt-3 border px-3 py-2" style={{ borderColor: RULE, background: PAPER_HEAD }}>
                                  <p className="text-micro font-semibold" style={{ color: INK }}>
                                    {en ? "Signals to check next" : "앞으로 확인할 신호"}
                                  </p>
                                  <ol className="mt-1.5 list-decimal space-y-1.5 pl-4 text-body leading-[1.7]" style={{ color: BODY }}>
                                    {body.watch.map((row, i) => (
                                      <li key={`w-${i}`}>{row}</li>
                                    ))}
                                  </ol>
                                </div>
                              ) : null}
                            </div>
                          </section>
                        ))
                      : null}

                    {/* 한계 */}
                    <section id="deep-sec-limits" className="mt-6 scroll-mt-4">
                      <SectionHead n={6} label={en ? "Limits of this report" : "이 보고서의 한계"} />
                      {body ? (
                        <ul className="mt-1 space-y-1.5">
                          {body.limits.map((row, i) => (
                            <li key={`l-${i}`} className="flex gap-2 text-body leading-[1.7]" style={{ color: BODY }}>
                              <span aria-hidden style={{ color: ACCENT }}>
                                ·
                              </span>
                              <span>{row}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <EmptyLine en={en} />
                      )}
                    </section>
                  </>
                ) : null}

                {/* 출처 */}
                <section id="deep-sec-sources" className="mt-6 scroll-mt-4 border-t pt-3" style={{ borderColor: RULE }}>
                  <SectionHead label={WEB_BRIEF_REFERENCES_LABEL[en ? "en" : "ko"]} />
                  {shownSources.length === 0 ? (
                    <p className="mt-1.5 text-meta" style={{ color: MUTED }}>
                      {en ? "No source was tied to this matter." : "이 사안에 붙은 근거가 없습니다."}
                    </p>
                  ) : (
                    <ol className="mt-1 space-y-2">
                      {shownSources.map((source) => (
                        <SourceRow key={source.n} source={source} en={en} />
                      ))}
                    </ol>
                  )}
                </section>

                <p className="mt-5 border-t pt-2.5 text-meta leading-[1.6]" style={{ borderColor: RULE, color: FAINT }}>
                  {en
                    ? `${BRAND_NAME.en} · links and excerpts published by their outlets, plus verified quotations.`
                    : `${BRAND_NAME.ko} · 발행처가 공개한 링크·발췌와 확인된 인용문만 실었습니다.`}
                </p>
              </>
            )}
          </UserIndexSurface>
        )}
      </div>
    </aside>
  );
}

/* ── 연례보고서 지면 ──────────────────────────────────────── */

/**
 * 「연례보고서」 탭 — 싱크탱크 연례 보고서 노트(`@/data/annualReports`) 카드 목록. 연례 보고서와 기획 보고서 두 갈래로 나눈다.
 * 카드를 누르면 `openAnnualReport(id)` → 전역 `AnnualReportNoteModal`이 열린다(새 창·새 데이터 없음).
 */
export function DeepAnnualReportList({ en }: { en: boolean }) {
  const freshCsis = useCsisNewAnalysis(true);
  return (
    <section data-deep-annual aria-label={en ? "Annual and feature reports" : "연례·기획보고서"}>
      <p className="font-mono text-micro uppercase tracking-[0.16em]" style={{ color: FAINT }}>
        {en ? "Annual & feature reports · think-tank notes" : "연례·기획보고서 · 싱크탱크 노트"}
      </p>
      <h1 className="mt-1.5 font-parchment text-[1.45rem] font-bold leading-[1.25]" style={{ color: INK }}>
        {en ? "Annual & feature reports" : "연례·기획보고서"}
      </h1>
      <p className="mt-2 text-meta leading-[1.65]" style={{ color: MUTED }}>
        {en
          ? "Think-tank annual reports and feature reports, read from the original PDF and kept as one-page notes. Every line carries its page number and quotes are short and verbatim."
          : "싱크탱크가 해마다 내는 연례 보고서와 수시로 내는 기획 보고서를 원문 PDF로 읽고 노트 한 장으로 정리했습니다. 줄마다 원문 쪽수를 달았고, 인용은 짧게 원문 그대로 적었습니다."}
      </p>

      {ANNUAL_REPORTS.length === 0 ? (
        <p
          className="mt-4 border border-dashed px-3 py-3 text-meta leading-[1.6]"
          style={{ borderColor: RULE, color: MUTED }}
          data-deep-annual-empty
        >
          {en ? "No annual report notes are ready yet." : "연례보고서 노트가 아직 준비되지 않았습니다."}
        </p>
      ) : (
        <div className="mt-4 space-y-5">
          {reportsByCadence().map((group) =>
            group.reports.length === 0 ? null : (
              <div key={group.cadence} data-deep-cadence={group.cadence}>
                <h2
                  className="flex items-baseline gap-2 border-b pb-1 font-mono text-micro uppercase tracking-[0.14em]"
                  style={{ borderColor: RULE, color: MUTED }}
                >
                  <span>{CADENCE_LABELS[group.cadence][en ? "en" : "ko"]}</span>
                  <span className="tabular-nums">{group.reports.length}</span>
                </h2>
                <ul className="mt-2 space-y-2">
                  {group.reports.map((report) => (
            <li key={report.id}>
              <button
                type="button"
                onClick={() => openAnnualReport(report.id)}
                data-deep-annual-open={report.id}
                className="block w-full border px-3 py-2 text-left transition-colors hover:border-[#8E2A20]/60"
                style={{ borderColor: RULE, background: PAPER_HEAD }}
                title={en ? "Open the report note" : "보고서 노트 열기"}
              >
                <span
                  className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 font-mono text-micro"
                  style={{ color: MUTED }}
                >
                  <span className="min-w-0">{annualOrgTag(report.org, en)}</span>
                  <span className="shrink-0 tabular-nums">{report.publishedOn}</span>
                </span>
                <span
                  className="mt-1 block font-parchment text-[1.02rem] font-bold leading-snug"
                  style={{ color: INK }}
                >
                  {en ? report.titleEn : report.titleKo}
                </span>
                {en ? (
                  <span className="mt-1 block text-micro leading-[1.6]" style={{ color: MUTED }}>
                    Note in Korean · PDF {report.pdfPages} pages
                  </span>
                ) : (
                  <span className="mt-1 block text-meta leading-[1.6]" style={{ color: BODY }}>
                    {report.cardLine}
                  </span>
                )}
              </button>
            </li>
          ))}
                </ul>
              </div>
            ),
          )}
        </div>
      )}

      {freshCsis.length > 0 && (
        <div className="mt-5" data-deep-csis-new>
          <h2
            className="flex items-baseline gap-2 border-b pb-1 font-mono text-micro uppercase tracking-[0.14em]"
            style={{ borderColor: RULE, color: MUTED }}
          >
            <span>{en ? "New CSIS analysis · type unverified" : "새로 올라온 CSIS 글 · 유형 미확인"}</span>
            <span className="tabular-nums">{freshCsis.length}</span>
          </h2>
          <p className="mt-1.5 text-meta leading-[1.6]" style={{ color: FAINT }}>
            {en
              ? "Titles and links only, picked up from a Google News search. Whether each piece is a report or a commentary is not checked. Confirmed reports get a note and move up to Feature reports."
              : "구글 뉴스 검색이 잡은 제목과 링크뿐입니다. 보고서인지 논평인지는 확인하지 못했습니다. 보고서로 확인되면 노트를 써서 위 기획 보고서로 옮깁니다."}
          </p>
          <ul className="mt-2 space-y-1.5">
            {freshCsis.map((item) => (
              <li key={item.link}>
                <a
                  href={item.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-deep-csis-new-item
                  className="block border px-3 py-1.5 transition-colors hover:border-[#8E2A20]/60"
                  style={{ borderColor: RULE, background: PAPER_HEAD }}
                >
                  <span
                    className="flex flex-wrap items-baseline justify-between gap-x-2 font-mono text-micro"
                    style={{ color: MUTED }}
                  >
                    <span>{en ? "CSIS · type unverified · note pending" : "CSIS · 유형 미확인 · 노트 대기"}</span>
                    <span className="shrink-0 tabular-nums">{item.publishedAt.slice(0, 10)}</span>
                  </span>
                  <span className="mt-0.5 block text-meta leading-snug" style={{ color: INK }}>
                    {item.title}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="mt-5 border-t pt-2.5 text-meta leading-[1.6]" style={{ borderColor: RULE, color: FAINT }}>
        {en
          ? `${BRAND_NAME.en} · notes written by hand from the original PDFs; quotations stay the property of the issuing body.`
          : `${BRAND_NAME.ko} · 원문 PDF를 읽고 사람이 정리한 노트입니다. 인용의 저작권은 발행 기관에 있습니다.`}
      </p>
    </section>
  );
}

/* ── 조각 ───────────────────────────────────────────────────── */

function SectionHead({
  n,
  label,
  collapsed,
  onToggle,
  en,
}: {
  n?: number;
  label: string;
  collapsed?: boolean;
  onToggle?: () => void;
  en?: boolean;
}) {
  return (
    <div className="flex items-baseline gap-2 border-b pb-1" style={{ borderColor: RULE }}>
      <h2 className="flex flex-1 items-baseline gap-2 font-parchment text-[1.02rem] font-bold" style={{ color: INK }}>
        {n ? (
          <span className="font-mono text-micro" style={{ color: ACCENT }}>
            {n}
          </span>
        ) : null}
        <span>{label}</span>
      </h2>
      {onToggle ? (
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={!collapsed}
          className="cv-print-hide shrink-0 text-micro underline decoration-1 underline-offset-2"
          style={{ color: MUTED }}
        >
          {collapsed ? (en ? "Open" : "펼치기") : en ? "Fold" : "접기"}
        </button>
      ) : null}
    </div>
  );
}

function CitedParagraph({ text, onJump }: { text: string; onJump: (n: number) => void }) {
  const parts = text.split(/(\[\d{1,2}\])/g);
  return (
    <p className="mt-2.5 font-parchment text-[0.97rem] leading-[1.75]" style={{ color: BODY }}>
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
              style={{ color: ACCENT }}
            >
              [{n}]
            </button>
          </sup>
        );
      })}
    </p>
  );
}

function EmptyLine({ en }: { en: boolean }) {
  return (
    <p className="mt-2 border border-dashed px-2 py-1 text-micro" style={{ borderColor: RULE, color: MUTED }}>
      {en ? "No material for this part yet." : "이 장에 실을 자료가 아직 없습니다."}
    </p>
  );
}

/* ── 출처 한 줄 ───────────────────────────────────────────── */

function SourceRow({ source, en }: { source: WebBriefSource; en: boolean }) {
  return (
    <li id={`deep-src-${source.n}`} className="scroll-mt-4 text-meta leading-[1.65]" style={{ color: BODY }}>
      <span className="font-mono font-semibold" style={{ color: ACCENT }}>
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
          className="break-all underline decoration-1 underline-offset-2"
          style={{ color: INK }}
        >
          {en ? "open original ↗" : "근거 URL ↗"}
        </a>
      ) : (
        <span style={{ color: FAINT }}>{en ? "no original link" : "원문 없음"}</span>
      )}
      {source.quote ? (
        <span className="mt-1 block border-l-2 pl-2.5 font-parchment text-caption leading-[1.65]" style={{ borderColor: "#C8B995", color: MUTED }}>
          “{source.quote}”
        </span>
      ) : source.summary ? (
        <span className="mt-1 block border-l-2 pl-2.5 font-parchment text-caption leading-[1.65]" style={{ borderColor: "#C8B995", color: MUTED }}>
          {en ? "Original summary: " : "원문 요약: "}
          {source.summary}
        </span>
      ) : null}
    </li>
  );
}

export default DeepReportSidebar;
