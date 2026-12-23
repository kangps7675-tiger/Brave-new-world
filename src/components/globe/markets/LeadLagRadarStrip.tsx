"use client";

import { DESK_LABEL, DESK_NUM } from "@/components/globe/desk/DeskPanel";
import { openLeadTimeRecord } from "@/lib/leadTimeRecordOpen";
import { PM_BODY, PM_FAINT, PM_INK, PM_OK, PM_PAPER_SOFT, PM_RULE, PM_WARN } from "@/components/globe/polymarket/paper";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { MarketLeadLag } from "@/lib/marketLeadLag";
import { BaselineChip } from "@/components/globe/BaselineChip";

/**
 * 실물 선행신호 ↔ 시장 시차(Lead-Lag) 레이더 — 보드와 예측시장 창 위쪽에 붙는 띠.
 *
 * 「선행신호 N건 · 시장 +1.1%p」처럼 실제로 받아 온 피드에서 걸린 신호 수와 그 마켓의 24시간
 * 변동만 적는다. 이미 같이 움직인 마켓은 「동반 반응」으로 가른다. 인사이트 한 줄이
 * «신호의 사실»과 «마켓의 변동»을 나란히 놓고, 누르면 그 마켓의 호가창이 열린다.
 */

export type LeadLagVariant = "terminal" | "paper";

function stateTone(state: MarketLeadLag["state"], variant: LeadLagVariant): { color?: string; className: string } {
  if (variant === "paper") {
    return { color: state === "muted" ? PM_WARN : PM_OK, className: "font-bold" };
  }
  return { className: state === "muted" ? "font-bold text-cv-info" : "font-bold text-cv-warn" };
}

/** 줄 안에 붙는 한 덩이 — 배지 한 줄 + 인사이트 한 문단 */
/** 선행신호에 붙은 평시 대비 배수 칩 — 있는 신호만 최대 2개 */
export function LeadLagBaselineChips({
  signals,
  lang,
  variant = "terminal",
}: {
  signals: MarketLeadLag["signals"];
  lang: LabelLanguage;
  variant?: LeadLagVariant;
}) {
  const withBaseline = signals.filter((sig) => sig.baseline != null).slice(0, 2);
  if (withBaseline.length === 0) return null;
  return (
    <span className="mt-1 flex flex-wrap gap-1" data-leadlag-baselines>
      {withBaseline.map((sig) => (
        <BaselineChip
          key={`${sig.id}:baseline`}
          baseline={sig.baseline}
          lang={lang}
          variant={variant === "paper" ? "paper" : "terminal"}
        />
      ))}
    </span>
  );
}

export function LeadLagBadge({
  evaluation,
  lang,
  variant = "terminal",
}: {
  evaluation: MarketLeadLag | null | undefined;
  lang: LabelLanguage;
  variant?: LeadLagVariant;
}) {
  if (!evaluation) return null;
  const en = lang === "en";
  const tone = stateTone(evaluation.state, variant);
  const isPaper = variant === "paper";
  return (
    <div
      data-leadlag-badge-row={evaluation.market.id}
      data-leadlag-state={evaluation.state}
      className={`mt-1.5 border-l-2 pl-1.5 ${isPaper ? "" : "border-cv-info/60"}`}
      style={isPaper ? { borderColor: evaluation.state === "muted" ? PM_WARN : PM_OK } : undefined}
    >
      <span
        data-leadlag-badge={evaluation.state}
        className={`block font-mono text-micro leading-none ${tone.className}`}
        style={tone.color ? { color: tone.color } : undefined}
      >
        {evaluation.badge}
      </span>
      <p
        data-leadlag-insight
        className={`mt-0.5 text-micro leading-snug ${isPaper ? "" : "text-cv-text2"}`}
        style={isPaper ? { color: PM_BODY } : undefined}
      >
        {evaluation.insight}
      </p>
      <p
        className={`mt-0.5 font-mono text-micro leading-snug ${isPaper ? "" : "text-cv-termMuted"}`}
        style={isPaper ? { color: PM_FAINT } : undefined}
      >
        {en ? "Matched" : "걸린 신호"}: {evaluation.signals
          .slice(0, 2)
          .map((sig) => `${sig.label} (${sig.source})`)
          .join(" · ")}
        {evaluation.signals.length > 2 ? ` +${evaluation.signals.length - 2}` : ""}
      </p>
      <LeadLagBaselineChips signals={evaluation.signals} lang={lang} variant={variant} />
    </div>
  );
}

export function LeadLagRadarStrip({
  evaluations,
  lang,
  variant = "terminal",
  onOpenMarket,
  tr,
}: {
  evaluations: readonly MarketLeadLag[];
  lang: LabelLanguage;
  variant?: LeadLagVariant;
  onOpenMarket?: (marketId: string) => void;
  tr?: (s: string) => string;
}) {
  if (evaluations.length === 0) return null;
  const en = lang === "en";
  const isPaper = variant === "paper";
  const title = en ? "Physical leads ↔ market lag" : "실물 선행신호 ↔ 시장 시차";
  return (
    <section
      data-leadlag-radar={variant}
      aria-label={title}
      className={isPaper ? "border-b" : "border-b border-cv-info/30 bg-cv-info/10"}
      style={isPaper ? { borderColor: PM_RULE, background: PM_PAPER_SOFT } : undefined}
    >
      <div
        className={`flex items-baseline justify-between gap-2 px-2.5 py-1 ${isPaper ? "" : "bg-cv-termPanel"}`}
      >
        <span className={isPaper ? "font-mono text-micro uppercase tracking-[0.1em]" : DESK_LABEL} style={isPaper ? { color: PM_FAINT } : undefined}>
          {title}
        </span>
        <span className="ml-auto flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => openLeadTimeRecord()}
            data-leadlag-track-record
            aria-haspopup="dialog"
            aria-label={en ? "Open the lead-time track record" : "선행 적중 기록 창 열기"}
            title={en ? "How far ahead of the news earlier signals fired" : "선행신호가 후속 속보보다 얼마나 먼저였는지 실측 로그"}
            className={`shrink-0 rounded-[2px] border px-1.5 py-0.5 font-mono text-micro leading-none transition hover:border-cv-amber/60 hover:text-cv-amberText focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber ${
              isPaper ? "" : "border-cv-termLine bg-cv-termBg text-cv-termText2"
            }`}
            style={isPaper ? { borderColor: PM_RULE, color: PM_FAINT } : undefined}
          >
            {en ? "Track record →" : "적중 기록 →"}
          </button>
          <span className={`${DESK_NUM} text-micro`} style={isPaper ? { color: PM_FAINT } : undefined}>
            <span className={isPaper ? "" : "text-cv-termMuted"}>{evaluations.length}</span>
          </span>
        </span>
      </div>
      <ul className={isPaper ? "" : "divide-y divide-cv-info/20"}>
        {evaluations.map((ev) => {
          const tone = stateTone(ev.state, variant);
          const question = tr ? tr(ev.market.question) : ev.market.question;
          const body = (
            <>
              <span
                data-leadlag-badge={ev.state}
                className={`block font-mono text-micro leading-none ${tone.className}`}
                style={tone.color ? { color: tone.color } : undefined}
              >
                {ev.badge}
              </span>
              <span
                className={`mt-1 block text-caption font-semibold leading-snug ${isPaper ? "" : "text-cv-termText"}`}
                style={isPaper ? { color: PM_INK } : undefined}
              >
                {question}
              </span>
              <span
                data-leadlag-insight
                className={`mt-0.5 block text-micro leading-snug ${isPaper ? "" : "text-cv-text2"}`}
                style={isPaper ? { color: PM_BODY } : undefined}
              >
                {ev.insight}
              </span>
              <span
                className={`mt-0.5 block font-mono text-micro leading-snug ${isPaper ? "" : "text-cv-termMuted"}`}
                style={isPaper ? { color: PM_FAINT } : undefined}
              >
                {en ? "Matched · " : "걸린 신호 · "}
                {ev.signals[0]?.label}
                {ev.signals[0]?.source ? ` (${ev.signals[0]!.source})` : ""}
                {ev.signals.length > 1 ? ` · ${en ? `+${ev.signals.length - 1} more` : `외 ${ev.signals.length - 1}건`}` : ""}
              </span>
              <LeadLagBaselineChips signals={ev.signals} lang={lang} variant={variant} />
            </>
          );
          return (
            <li key={ev.market.id} data-leadlag-item={ev.market.id} data-leadlag-state={ev.state}>
              {onOpenMarket ? (
                <button
                  type="button"
                  onClick={() => onOpenMarket(ev.market.id)}
                  className={`block w-full px-2.5 py-1.5 text-left transition ${
                    isPaper ? "hover:bg-black/[0.03]" : "hover:bg-cv-termPanel/70 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
                  }`}
                  title={en ? "Open orderbook-style chart" : "호가창 스타일 차트 열기"}
                >
                  {body}
                </button>
              ) : (
                <div className="px-2.5 py-1.5">{body}</div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
