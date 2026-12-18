"use client";

import {
  PM_ALERT,
  PM_BODY,
  PM_FAINT,
  PM_INK,
  PM_MUTED,
  PM_OK,
  PM_PAPER,
  PM_PAPER_SOFT,
  PM_RULE,
  PM_WARN,
} from "@/components/globe/polymarket/paper";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { formatProbabilityPercent } from "@/lib/polymarket/format";
import { displayOutcomeLabel, type MacroCountdownRow } from "@/lib/polymarket/macroMarkets";

/**
 * 매크로 일정 카운트다운 그래프 — 일정 타임라인과 Polymarket 확률 막대를 한 그림으로 그린다.
 *
 * 줄마다 위쪽에 D-N·일정 이름·날짜, 그 아래에 «오늘 → 가장 먼 일정» 눈금 위의 점(타임라인),
 * 붙는 예측 시장이 있으면 0~100% 확률 막대와 정확한 % 값을 단다. 시장이 없으면 막대를
 * 아예 그리지 않는다 — 0%나 빈 막대로 메우면 없는 값을 그린 것이 된다.
 *
 * 색은 두 벌이다. 기본은 Polymarket 패널과 같은 종이·잉크(paper.ts), `tone="terminal"`은
 * 흑요석 수신함 안에서 쓰는 터미널 팔레트(호박색 머리·초록/빨강 등락)다(2026-12-19).
 */

export type MacroCountdownTone = "paper" | "terminal";

type ChartColors = {
  paper: string;
  paperSoft: string;
  ink: string;
  heading: string;
  body: string;
  muted: string;
  faint: string;
  rule: string;
  alert: string;
  warn: string;
  ok: string;
  hover: string;
};

const CHART_COLORS: Record<MacroCountdownTone, ChartColors> = {
  paper: {
    paper: PM_PAPER,
    paperSoft: PM_PAPER_SOFT,
    ink: PM_INK,
    heading: PM_INK,
    body: PM_BODY,
    muted: PM_MUTED,
    faint: PM_FAINT,
    rule: PM_RULE,
    alert: PM_ALERT,
    warn: PM_WARN,
    ok: PM_OK,
    hover: "hover:bg-[rgba(139,105,20,0.08)]",
  },
  terminal: {
    paper: "#090c10",
    paperSoft: "#0d1117",
    ink: "#e6edf3",
    heading: "#fbbf24",
    body: "#aab6c3",
    muted: "#8b949e",
    faint: "#8b949e",
    rule: "#1e2633",
    alert: "#ef4444",
    warn: "#f59e0b",
    ok: "#22c55e",
    hover: "hover:bg-[#0e141c]",
  },
};

function clampProbability(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/**
 * 타임라인 위 점의 자리(0~100%). 왼쪽이 오늘, 오른쪽이 이 목록에서 가장 먼 일정이다.
 * 가장 먼 일정은 100, 오늘 일정은 0에 선다.
 */
export function timelinePositionPercent(daysUntil: number, horizon: number): number {
  if (!Number.isFinite(daysUntil) || daysUntil <= 0) return 0;
  if (!Number.isFinite(horizon) || horizon <= 0) return 100;
  const pct = (Math.min(daysUntil, horizon) / horizon) * 100;
  return Math.round(Math.min(100, Math.max(0, pct)) * 10) / 10;
}

function ddayText(daysUntil: number, en: boolean): string {
  if (daysUntil <= 0) return en ? "Today" : "오늘";
  return `D-${daysUntil}`;
}

function dateLabel(isoDate: string): string {
  // "2026-12-17" → "12.17"
  return isoDate.slice(5).replace("-", ".");
}

export function MacroCountdownChart({
  lang,
  rows,
  onSelectRow,
  tone = "paper",
}: {
  lang: LabelLanguage;
  rows: readonly MacroCountdownRow[];
  /** 줄을 누르면 그 일정의 양피지 리포트를 연다 */
  onSelectRow?: (row: MacroCountdownRow) => void;
  /** paper — 종이 패널(기본). terminal — 흑요석 수신함 */
  tone?: MacroCountdownTone;
}) {
  const en = lang === "en";
  const c = CHART_COLORS[tone];
  if (rows.length === 0) return null;
  const horizon = Math.max(1, ...rows.map((row) => row.event.daysUntil));

  return (
    <section
      data-macro-countdown
      aria-label={en ? "Macro event countdown and Polymarket odds" : "매크로 일정 카운트다운과 Polymarket 확률"}
      className="border-b px-3 pb-2.5 pt-2"
      style={{ borderColor: c.rule, background: c.paper, color: c.ink }}
    >
      <div className="mb-1.5 flex items-baseline gap-1.5">
        <span
          className="shrink-0 font-mono text-micro font-semibold uppercase tracking-[0.14em]"
          style={{ color: c.heading }}
        >
          {en ? "Macro calendar" : "매크로 일정"}
        </span>
        <span className="min-w-0 truncate text-micro" style={{ color: c.faint }}>
          {en ? "official dates · Polymarket odds" : "공식 확정일 · Polymarket 확률"}
        </span>
        <span
          className="ml-auto shrink-0 font-mono text-micro tabular-nums"
          style={{ color: c.muted }}
          data-macro-axis
        >
          {en ? `today → D-${horizon}` : `오늘 → D-${horizon}`}
        </span>
      </div>

      <ol className="space-y-1" data-macro-rows>
        {rows.map((row) => {
          const { event, match, liveProbability } = row;
          const days = event.daysUntil;
          const pos = timelinePositionPercent(days, horizon);
          // 가까울수록 눈에 띄게 — D-1 이하는 붉게, D-3 이하는 주황으로
          const proximityTone = days <= 1 ? c.alert : days <= 3 ? c.warn : c.muted;
          const label = event.label[lang];
          const probability = match ? clampProbability(liveProbability ?? match.outcome.probability) : null;
          const pctText = probability != null ? formatProbabilityPercent(probability) : "";
          const barWidth = probability != null ? Math.round(probability * 1000) / 10 : 0;
          const outcomeText = match ? displayOutcomeLabel(match.outcome.label, en ? "en" : "ko") : "";
          const live = match != null && liveProbability != null;

          return (
            <li key={event.id} data-macro-row={event.id} data-macro-kind={event.kind} className="min-w-0">
              <button
                type="button"
                onClick={() => onSelectRow?.(row)}
                data-macro-open={event.id}
                title={en ? "Open macro report" : "매크로 리포트 열기"}
                className={`block w-full rounded-[2px] px-1 py-1 text-left transition-colors ${c.hover}`}
              >
                <div className="flex items-baseline gap-1.5 leading-none">
                  <span
                    className="shrink-0 font-mono text-caption font-bold tabular-nums"
                    style={{ color: proximityTone }}
                    data-macro-dday
                  >
                    {ddayText(days, en)}
                  </span>
                  <span className="min-w-0 truncate text-caption font-semibold" style={{ color: c.ink }}>
                    {label}
                  </span>
                  <span
                    className="ml-auto shrink-0 font-mono text-micro tabular-nums"
                    style={{ color: c.faint }}
                    data-macro-date
                  >
                    {dateLabel(event.date)}
                  </span>
                </div>

                {/* 일정 타임라인 — 왼쪽이 오늘, 오른쪽이 가장 먼 일정. 점의 자리가 D-day 에 가까운 정도다 */}
                <div
                  className="relative mt-1.5 h-[7px]"
                  data-macro-track
                  data-macro-marker={pos}
                  role="img"
                  aria-label={
                    en
                      ? `${event.label.en} in ${days === 0 ? "today" : `${days} day${days === 1 ? "" : "s"}`}`
                      : `${event.label.ko} ${days === 0 ? "오늘" : `${days}일 후`}`
                  }
                >
                  <span
                    aria-hidden
                    className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2"
                    style={{ background: c.rule }}
                  />
                  <span
                    aria-hidden
                    className="absolute left-0 top-1/2 h-[3px] -translate-y-1/2 rounded-none"
                    style={{ width: `${pos}%`, background: proximityTone }}
                    data-macro-proximity
                  />
                  <span
                    aria-hidden
                    className="absolute top-1/2 h-[7px] w-[7px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2"
                    style={{ left: `${pos}%`, background: c.paper, borderColor: days <= 3 ? proximityTone : c.ink }}
                    data-macro-dot
                  />
                </div>

                {match && probability != null ? (
                  <div
                    className="mt-1.5"
                    data-macro-odds={match.event.id}
                    title={`${match.event.title} · ${match.outcome.question}`}
                  >
                    <div className="flex items-baseline gap-1.5 text-micro leading-none">
                      <span className="min-w-0 truncate" style={{ color: c.body }} data-macro-outcome>
                        {outcomeText}
                      </span>
                      {live ? (
                        <span
                          className="shrink-0 font-mono text-micro uppercase tracking-[0.08em]"
                          style={{ color: c.ok }}
                          data-macro-live
                        >
                          {en ? "live" : "실시간"}
                        </span>
                      ) : null}
                      <span
                        className="ml-auto shrink-0 font-mono text-meta font-semibold tabular-nums"
                        style={{ color: c.ink }}
                        data-macro-prob
                      >
                        {pctText}
                      </span>
                    </div>
                    <div
                      className="relative mt-1 h-[6px] overflow-hidden rounded-[1px]"
                      style={{ background: c.paperSoft, boxShadow: `inset 0 0 0 1px ${c.rule}` }}
                      role="img"
                      aria-label={
                        en
                          ? `Polymarket implied probability ${pctText}: ${outcomeText}`
                          : `Polymarket 확률 ${pctText}: ${outcomeText}`
                      }
                      data-macro-prob-track
                    >
                      <span
                        className="block h-full rounded-[1px]"
                        style={{ width: `${barWidth}%`, background: c.ok }}
                        data-macro-prob-bar={barWidth}
                      />
                    </div>
                  </div>
                ) : null}
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
