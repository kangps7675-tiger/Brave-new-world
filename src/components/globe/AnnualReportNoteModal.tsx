"use client";

import { OrgVideoStrip } from "@/components/globe/OrgVideoStrip";
import { Fragment, useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useDialog } from "@/hooks/useDialog";
import { zc } from "@/lib/uiStack";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { safeHttpUrl } from "@/lib/safeHttpUrl";
import { getAnnualReport } from "@/data/annualReports";
import type {
  AnnualContingency,
  AnnualReport,
  AnnualReportNote,
} from "@/data/annualReports/types";
import { moveTag, summarizeTierMoves } from "@/data/annualReports/compare";
import {
  closeAnnualReport,
  getAnnualReportState,
  subscribeAnnualReport,
} from "@/lib/annualReportStore";

// 사건 파일·싱크탱크 리더와 같은 양피지 색
const PAPER = "#F5EFE4";
const PAPER_HEAD = "#F1E8D5";
const INK = "#141310";
const BODY = "#3A362E";
const MUTED = "#5B4F3D";
const FAINT = "#665E50";
const RULE = "#DDD4C3";
const WELL = "#E4DACA";
const MARK = "#F6D860";

const KIND_LABEL = { observation: "관측", claim: "주장", limit: "한계" } as const;

const SECTIONS: { id: AnnualReportNote["section"]; title: string }[] = [
  { id: "results", title: "보고서가 말한 것" },
  { id: "change", title: "작년과 달라진 점" },
  { id: "outlook", title: "보고서가 내다본 내년" },
  { id: "limits", title: "한계" },
];

const LEVELS = ["high", "moderate", "low"] as const;
const LEVEL_KO = { high: "높음", moderate: "중간", low: "낮음" } as const;

/** `**…**`로 감싼 대목에 형광펜을 칠한다. 요약(우리 문장)에는 칠하지 않는다 */
export function HighlightedQuote({ text }: { text: string }) {
  const parts = text.split("**");
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <mark
            key={i}
            data-annual-mark
            style={{ background: `linear-gradient(transparent 52%, ${MARK} 52%)`, color: INK }}
          >
            {part}
          </mark>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        ),
      )}
    </>
  );
}

function pdfPageHref(report: AnnualReport, page: number): string | null {
  const base = safeHttpUrl(report.pdfUrl);
  return base ? `${base}#page=${page}` : null;
}

function PageChip({ report, page }: { report: AnnualReport; page: number }) {
  const href = pdfPageHref(report, page);
  const label = `원문 PDF ${page}쪽`;
  const cls = "rounded-[2px] border px-1 font-mono text-micro";
  const style = { borderColor: RULE, color: MUTED };
  return href ? (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`${cls} underline-offset-2 hover:underline`}
      style={style}
      aria-label={`${label}, 새 탭에서 열기`}
      data-annual-page-chip
    >
      p.{page} ↗
    </a>
  ) : (
    <span className={cls} style={style}>
      p.{page}
    </span>
  );
}

export function NoteCard({ report, note }: { report: AnnualReport; note: AnnualReportNote }) {
  return (
    <li
      data-annual-note={note.id}
      data-annual-note-kind={note.kind}
      className="border-t py-3 first:border-t-0"
      style={{ borderColor: RULE }}
    >
      <div className="flex items-start gap-2">
        <span
          className="mt-[3px] shrink-0 rounded-[2px] border px-1 font-mono text-micro"
          style={{ borderColor: RULE, color: MUTED }}
        >
          {KIND_LABEL[note.kind]}
        </span>
        <h4 className="min-w-0 flex-1 font-parchment text-[15px] font-semibold leading-snug" style={{ color: INK }}>
          {note.headline}
        </h4>
        <PageChip report={report} page={note.pdfPage} />
      </div>
      <p className="mt-1.5 text-caption leading-relaxed" style={{ color: BODY }}>
        {note.summary}
      </p>
      {note.quote ? (
        <blockquote
          lang="en"
          className="mt-2 border-l-2 pl-2.5 text-caption italic leading-relaxed"
          style={{ borderColor: "#C8B995", color: MUTED }}
        >
          “<HighlightedQuote text={note.quote} />”
        </blockquote>
      ) : null}
    </li>
  );
}

/** 가능성(가로) × 영향(세로) 3×3. 칸 안에는 우리가 줄여 쓴 이름만 둔다. 점 위치를 지어내지 않는다 */
export function ContingencyGrid({
  items,
  onPick,
}: {
  items: readonly AnnualContingency[];
  onPick?: (c: AnnualContingency) => void;
}) {
  const cell = (impact: (typeof LEVELS)[number], likelihood: (typeof LEVELS)[number]) =>
    items.filter((c) => c.impact === impact && c.likelihood === likelihood);
  const likeOrder = ["low", "moderate", "high"] as const;
  return (
    <div data-annual-grid className="overflow-x-auto">
      <div
        className="grid min-w-[34rem] gap-px text-meta"
        style={{ gridTemplateColumns: "3.5rem repeat(3, minmax(0, 1fr))", background: RULE }}
      >
        <div style={{ background: PAPER }} />
        {likeOrder.map((l) => (
          <div
            key={l}
            className="px-1.5 py-1 text-center font-mono text-micro"
            style={{ background: PAPER_HEAD, color: MUTED }}
          >
            가능성 {LEVEL_KO[l]}
          </div>
        ))}
        {LEVELS.map((impact) => (
          <Fragment key={impact}>
            <div
              className="flex items-center justify-center px-1 text-center font-mono text-micro"
              style={{ background: PAPER_HEAD, color: MUTED }}
            >
              영향 {LEVEL_KO[impact]}
            </div>
            {likeOrder.map((likelihood) => {
              const here = cell(impact, likelihood);
              return (
                <div
                  key={likelihood}
                  data-annual-grid-cell={`${likelihood}-${impact}`}
                  className="min-h-[3.5rem] p-1.5"
                  style={{ background: PAPER }}
                >
                  <p className="mb-0.5 font-mono text-micro" style={{ color: FAINT }}>
                    {here.length > 0 ? `${here.length}건 · ${here[0]!.tier}등급` : "0건"}
                  </p>
                  <p className="leading-snug" style={{ color: BODY }}>
                    {here.map((c, i) => {
                      const tag = moveTag(c);
                      return (
                        <Fragment key={c.id}>
                          {i > 0 ? " · " : ""}
                          {onPick && c.geo ? (
                            <button
                              type="button"
                              data-annual-fly={c.id}
                              onClick={() => onPick(c)}
                              aria-label={`${c.labelKo} 지도에서 보기`}
                              title="지도에서 보기(지역 중심 근사)"
                              className="underline decoration-dotted underline-offset-2 hover:decoration-solid"
                              style={{ color: INK }}
                            >
                              {c.labelKo}
                            </button>
                          ) : (
                            c.labelKo
                          )}
                          {tag ? (
                            <span data-annual-move={c.id} className="ml-0.5 font-mono text-micro" style={{ color: MUTED }}>
                              ({tag})
                            </span>
                          ) : null}
                        </Fragment>
                      );
                    })}
                  </p>
                </div>
              );
            })}
          </Fragment>
        ))}
      </div>
    </div>
  );
}


/** 지난해판과 등급을 맞댄 표. 두 보고서의 등급 표를 우리가 맞댄 것이다 */
export function TierMoveTable({ report }: { report: AnnualReport }) {
  const sum = summarizeTierMoves(report);
  if (!sum || !report.previous) return null;
  const prev = report.previous;
  const line = (label: string, items: AnnualContingency[], key: string) =>
    items.length === 0 ? null : (
      <li key={key} className="py-1 text-caption leading-relaxed" style={{ color: BODY }}>
        <span className="mr-1.5 font-mono text-micro" style={{ color: MUTED }}>
          {label} {items.length}건
        </span>
        {items.map((c, i) => (
          <Fragment key={c.id}>
            {i > 0 ? " · " : ""}
            {c.labelKo}
            {c.prevTier ? ` (${c.prevTier}→${c.tier}등급)` : ""}
          </Fragment>
        ))}
      </li>
    );
  return (
    <section aria-label={`${prev.label} 대비`} data-annual-moves className="mb-5">
      <h3 className="mb-1 font-parchment text-[15px] font-semibold" style={{ color: INK }}>
        {prev.label}과 맞대 보면
      </h3>
      <ul className="border-t" style={{ borderColor: RULE }}>
        {line("올라감", sum.up, "up")}
        {line("내려감", sum.down, "down")}
        {line("올해 새로 들어옴", sum.fresh, "fresh")}
        <li className="py-1 text-caption leading-relaxed" style={{ color: BODY }}>
          <span className="mr-1.5 font-mono text-micro" style={{ color: MUTED }}>
            그대로 {sum.same}건
          </span>
          <span className="mr-1.5 font-mono text-micro" style={{ color: MUTED }}>
            · 빠짐 {sum.dropped.length}건
          </span>
          {sum.dropped.map((d, i) => (
            <Fragment key={d.labelKo}>
              {i > 0 ? " · " : ""}
              {d.labelKo} ({d.prevTier}등급이었음)
            </Fragment>
          ))}
        </li>
      </ul>
      <p className="mt-1.5 text-meta leading-relaxed" style={{ color: FAINT }}>
        두 해의 등급 표를 우리가 맞댄 것이고, 보고서가 직접 적은 순위표가 아닙니다. 설문 문항과 표본이 해마다 달라 같은 잣대의 변화로 읽으면 안 됩니다.{" "}
        <a href={prev.pdfUrl} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">
          {prev.label} 원문 PDF ↗
        </a>
      </p>
    </section>
  );
}

export function AnnualReportNoteSheet({
  lang,
  report,
  onClose,
  initialCoreOnly = false,
  onFlyTo,
}: {
  lang: LabelLanguage;
  report: AnnualReport;
  onClose: () => void;
  initialCoreOnly?: boolean;
  /** 지도에서 보기. 있으면 칸 안 이름이 단추가 되고, 누르면 창을 닫고 그 지역으로 간다 */
  onFlyTo?: (lat: number, lng: number) => void;
}) {
  const dialogRef = useDialog<HTMLDivElement>({ open: true, onClose });
  const [coreOnly, setCoreOnly] = useState(initialCoreOnly);
  const pdf = safeHttpUrl(report.pdfUrl);
  const page = safeHttpUrl(report.reportUrl);
  const visible = (note: AnnualReportNote) => (coreOnly ? note.section === "limits" || Boolean(note.core) : true);
  const tierCounts = (["I", "II", "III"] as const).map((t) => ({
    tier: t,
    n: report.contingencies.filter((c) => c.tier === t).length,
  }));

  return (
    <div
      className={`fixed inset-0 flex items-center justify-center bg-black/70 p-3 ${zc("toast")}`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      data-annual-report-backdrop
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={`${report.titleKo} 노트`}
        tabIndex={-1}
        data-annual-report-note={report.id}
        className="flex max-h-[88vh] w-full max-w-[46rem] flex-col overflow-hidden rounded-[3px] shadow-2xl"
        style={{ background: PAPER, color: INK }}
      >
        <header className="border-b px-5 pb-3 pt-4" style={{ background: PAPER_HEAD, borderColor: RULE }}>
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="font-mono text-micro" style={{ color: MUTED }}>
                {report.org} · {report.unit}
              </p>
              <h2 className="mt-1 font-parchment text-[19px] font-semibold leading-snug" style={{ color: INK }}>
                {report.titleKo}
              </h2>
              <p lang="en" className="text-meta" style={{ color: FAINT }}>
                {report.titleEn}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={lang === "en" ? "Close" : "닫기"}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[2px] border text-lg"
              style={{ borderColor: RULE, color: MUTED }}
            >
              ×
            </button>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-meta">
            <button
              type="button"
              onClick={() => setCoreOnly((v) => !v)}
              aria-pressed={coreOnly}
              data-annual-core-toggle
              className="rounded-[2px] border px-2 py-1 font-mono"
              style={{
                borderColor: coreOnly ? INK : RULE,
                background: coreOnly ? INK : "transparent",
                color: coreOnly ? PAPER : MUTED,
              }}
            >
              30초 핵심만
            </button>
            {pdf ? (
              <a href={pdf} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline" style={{ color: MUTED }}>
                원문 PDF ↗
              </a>
            ) : null}
            {page ? (
              <a href={page} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline" style={{ color: MUTED }}>
                보고서 페이지 ↗
              </a>
            ) : null}
            <span style={{ color: FAINT }}>노트 확인일 {report.checkedOn}</span>
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4" data-annual-body>
          {lang === "en" ? (
            <p className="mb-3 text-meta" style={{ color: FAINT }}>
              These notes are written in Korean. Quotes are in the original English.
            </p>
          ) : null}

          <OrgVideoStrip org={report.org} title={report.titleEn} at={null} en={lang === "en"} className="mb-4" />

          {!coreOnly ? (
            <section aria-label="조사 방법" data-annual-method className="mb-4 rounded-[2px] p-3" style={{ background: WELL }}>
              <h3 className="font-mono text-micro" style={{ color: MUTED }}>
                {report.methodTitle ?? "누가 어떻게 조사했나"}
              </h3>
              <ol className="mt-1.5 space-y-1 text-caption leading-relaxed" style={{ color: BODY }}>
                {report.method.map((step) => (
                  <li key={step.when} className="flex flex-wrap items-baseline gap-1.5">
                    <span className="font-mono text-micro" style={{ color: MUTED }}>
                      {step.when}
                    </span>
                    <span>{step.text}</span>
                    <PageChip report={report} page={step.pdfPage} />
                  </li>
                ))}
              </ol>
              <p className="mt-2 text-meta leading-relaxed" style={{ color: FAINT }}>
                {report.publishedNote}
              </p>
              {report.authorNote ? (
                <p data-annual-author-note className="mt-1 text-[12px] leading-relaxed" style={{ color: BODY }}>
                  {report.authorNote}
                </p>
              ) : null}
            </section>
          ) : null}

          {report.contingencies.length > 0 ? (
          <section aria-label="30건 한눈에" className="mb-5">
            <h3 className="mb-1.5 font-parchment text-[15px] font-semibold" style={{ color: INK }}>
              30건 한눈에
              <span className="ml-2 font-mono text-micro font-normal" style={{ color: FAINT }}>
                {tierCounts.map((t) => `${t.tier}등급 ${t.n}건`).join(" · ")}
              </span>
            </h3>
            <ContingencyGrid
              items={report.contingencies}
              onPick={
                onFlyTo
                  ? (c) => {
                      if (!c.geo) return;
                      onClose();
                      onFlyTo(c.geo.lat, c.geo.lng);
                    }
                  : undefined
              }
            />
            <p className="mt-1.5 text-meta leading-relaxed" style={{ color: FAINT }}>
              칸은 보고서의 등급 분류를 그대로 옮겼고, 칸 안의 순서에는 뜻이 없습니다. 밑줄 친 이름을 누르면 그 지역으로 가며, 좌표는 지역 중심의 근사값입니다. 원문 17쪽 차트의 점 위치는 옮기지 않았습니다.
            </p>
          </section>
          ) : null}

          {!coreOnly ? <TierMoveTable report={report} /> : null}

          {SECTIONS.map((section) => {
            const notes = report.notes.filter((n) => n.section === section.id && visible(n));
            if (notes.length === 0 && section.id !== "outlook") return null;
            return (
              <section key={section.id} aria-label={section.title} data-annual-section={section.id} className="mb-4">
                <h3 className="border-b pb-1 font-parchment text-[16px] font-semibold" style={{ color: INK, borderColor: INK }}>
                  {section.title}
                </h3>
                {notes.length > 0 ? (
                  <ul>
                    {notes.map((note) => (
                      <NoteCard key={note.id} report={report} note={note} />
                    ))}
                  </ul>
                ) : (
                  <p className="py-2 text-caption" style={{ color: FAINT }}>
                    이 보고서는 전망을 따로 다루지 않습니다.
                  </p>
                )}
              </section>
            );
          })}
        </div>

        <footer className="border-t px-5 py-2 text-micro leading-snug" style={{ borderColor: RULE, color: FAINT, background: PAPER_HEAD }}>
          이 노트는 원문을 읽고 사람이 정리한 것이고, 요약에는 원문에 없는 해석을 넣지 않았습니다.{" "}
          {report.footerNote ??
            "인용은 짧게 적었고 저작권은 발행 기관에 있습니다. 설문 결과는 전문가 의견이지 예측 모델이 아니고, 사라·팔라는 뜻이 아닙니다."}
        </footer>
      </div>
    </div>
  );
}

export function AnnualReportNoteModal({
  lang,
  onFlyTo,
}: {
  lang: LabelLanguage;
  onFlyTo?: (lat: number, lng: number) => void;
}) {
  const state = useSyncExternalStore(subscribeAnnualReport, getAnnualReportState, getAnnualReportState);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const report = state ? getAnnualReport(state.id) : null;
  if (!mounted || typeof document === "undefined" || !state || !report) return null;
  return createPortal(
    <AnnualReportNoteSheet key={`${state.id}:${state.at}`} lang={lang} report={report} onClose={closeAnnualReport} onFlyTo={onFlyTo} />,
    document.body,
  );
}
