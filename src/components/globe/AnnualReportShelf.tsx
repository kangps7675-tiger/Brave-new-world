"use client";

import {
  ANNUAL_REPORTS,
  CADENCE_LABELS,
  reportsByCadence,
} from "@/data/annualReports";
import { openAnnualReport } from "@/lib/annualReportStore";

/**
 * 시그널 데스크 「보고서함」 맨 위의 「연례 보고서 노트」 선반.
 *
 * 해마다 나오는 싱크탱크 보고서를 노트 한 장으로 정리한 것을 여기서 사용자가 눌러 연다.
 * 저절로 뜨지 않는다 — 카드를 누를 때만 노트 창이 열린다(2026-12-26, 첫 진입 자동 팝업 해제).
 * 2026-12-27부터 심층 보고서 사이드바의 「연례보고서」 탭(`DeepReportSidebar`의 `DeepAnnualReportList`)도
 * 같은 데이터를 카드 목록으로 보여 주고 `openAnnualReport(id)`로 이 노트 창을 연다.
 */

// 터미널 수신함(흑요석) 팔레트 — 공식 원문 줄과 같은 색
const INK = "#f1f5f9";
const AMBER = "#f59e0b";
const MUTED = "#64748b";
const RULE = "#334155";
const WELL = "#0f172a";

export function AnnualReportShelf({ en }: { en: boolean }) {
  if (ANNUAL_REPORTS.length === 0) return null;
  return (
    <section
      className="border-b px-3 py-2"
      style={{ borderColor: RULE }}
      aria-label={
        en ? "Annual and feature report notes" : "연례·기획 보고서 노트"
      }
      data-annual-report-shelf
    >
      <p
        className="flex items-baseline gap-1.5 font-mono text-micro uppercase tracking-[0.14em]"
        style={{ color: MUTED }}
      >
        <span
          aria-hidden
          className="h-[6px] w-[6px] shrink-0 self-center"
          style={{ background: AMBER }}
        />
        <span style={{ color: AMBER }}>
          {en ? "Annual & feature report notes" : "연례·기획 보고서 노트"}
        </span>
        <span className="tabular-nums">{ANNUAL_REPORTS.length}</span>
        {en ? (
          <span className="normal-case tracking-normal">
            · titles in Korean
          </span>
        ) : null}
      </p>
      {reportsByCadence().map((group) =>
        group.reports.length === 0 ? null : (
          <div
            key={group.cadence}
            className="mt-2"
            data-annual-cadence={group.cadence}
          >
            <p
              className="font-mono text-micro uppercase tracking-[0.12em]"
              style={{ color: MUTED }}
            >
              {CADENCE_LABELS[group.cadence][en ? "en" : "ko"]}
              <span className="ml-1.5 tabular-nums">
                {group.reports.length}
              </span>
            </p>
            <ul className="mt-1 space-y-1">
              {group.reports.map((report) => (
                <li key={report.id}>
                  <button
                    type="button"
                    onClick={() => openAnnualReport(report.id)}
                    data-annual-report-open={report.id}
                    className="block w-full rounded-[2px] border px-2 py-1.5 text-left transition-colors hover:border-cv-amber/45"
                    style={{ borderColor: RULE, background: WELL }}
                    title={en ? "Open the report note" : "보고서 노트 열기"}
                  >
                    <span
                      className="block font-mono text-micro leading-none"
                      style={{ color: MUTED }}
                    >
                      {report.org}
                    </span>
                    <span
                      className="mt-1 line-clamp-2 block text-meta font-semibold leading-snug"
                      style={{ color: INK }}
                    >
                      {en ? `${report.titleEn}` : report.titleKo}
                    </span>
                    {en ? null : (
                      <span
                        className="mt-0.5 block text-micro leading-snug"
                        style={{ color: MUTED }}
                      >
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
    </section>
  );
}
