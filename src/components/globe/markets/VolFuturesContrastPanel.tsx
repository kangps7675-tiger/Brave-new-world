"use client";

import { DESK_LABEL, DESK_NUM } from "@/components/globe/desk/DeskPanel";
import { QuoteStatusBadge } from "@/components/globe/markets/QuoteStatusBadge";
import { useVolFuturesContrast } from "@/hooks/useVolFuturesContrast";
import type { LabelLanguage } from "@/lib/layerPrefs";
import {
  contrastVerdictLabel,
  physicalGroupLabel,
  physicalSourceLabel,
  physicalStateLabel,
  summarizeVolFuturesContrast,
  usMarketSessionLabel,
  volFuturesAxisLabel,
  volFuturesContrastHeadline,
  volFuturesStateLabel,
  volFuturesThresholdNote,
  volFuturesUnknownReasonLabel,
  type ContrastVerdict,
  type PhysicalSignalGroup,
  type PhysicalSignalPresence,
  type PhysicalSignalState,
  type VolFuturesAxisEvaluation,
  type VolFuturesContrast,
  type VolFuturesQuote,
  type VolFuturesState,
} from "@/lib/marketVolFuturesContrast";
import { quoteAsOfLabel } from "@/lib/quoteFreshness";
import type { QuoteStatus } from "@/lib/quoteStatus";
import { formatTickerChangePercent, tickerChangeTone, tickerDisplayName } from "@/lib/stockTickers";

/**
 * 옵션 변동성(^OVX·^GVZ·^VIX) ↔ 선물(CL=F·BZ=F·GC=F·ES=F·NQ=F) 괴리와
 * 물리 신호(위성 열점·해상 경보·전력/BGP 이상) 동반 여부를 한 카드에 놓는다.
 *
 * 「단발성 공포 스파이크」와 「물리 신호 동반 반응」을 나란히 보라고 만든 대조 카드다.
 * 매수·매도·추천·방향 예측 문구는 쓰지 않는다. 시세는 야후 파이낸스 무료 시세(지연 가능)라
 * 기준일과 미국 정규장 휴장 상태를 함께 적고, 값이 없거나 묽으면 0으로 꾸미지 않고 미확인으로 둔다.
 *
 * 자리: 데스크톱 시장 보드(`MarketMoversCard`) · 호가창 큰 창(`MarketGridDesk`) ·
 * 폰 시장 화면(`MobileMarketDesk`) · 상황실 요약(`CrinkWatchWindow`).
 */

const TONE_TEXT: Record<"up" | "down" | "flat", string> = {
  up: "text-cv-up",
  down: "text-cv-down",
  flat: "text-cv-termMuted",
};

const STATE_COLOR: Record<VolFuturesState, string> = {
  "vol-leads": "#f59e0b",
  "both-move": "#f87171",
  "futures-move": "#22d3ee",
  "vol-eases": "#94a3b8",
  "both-calm": "#94a3b8",
  unknown: "#94a3b8",
};

const PHYSICAL_COLOR: Record<PhysicalSignalState, string> = {
  observed: "#f87171",
  clear: "#34d399",
  unavailable: "#94a3b8",
};

const VERDICT_COLOR: Record<ContrastVerdict, string> = {
  "co-observed": "#f59e0b",
  "market-only": "#22d3ee",
  "physical-only": "#f59e0b",
  quiet: "#34d399",
  unconfirmed: "#94a3b8",
};

function quoteValue(quote: VolFuturesQuote, lang: LabelLanguage): string {
  const en = lang === "en";
  const pct = formatTickerChangePercent(quote.changePercent);
  if (quote.changePercent != null) return pct;
  return quote.stale ? `${pct} (${en ? "stale" : "묵음"})` : pct;
}

function AxisRow({ evaluation, lang }: { evaluation: VolFuturesAxisEvaluation; lang: LabelLanguage }) {
  const en = lang === "en";
  const { axis, vol, futures, state } = evaluation;
  const stateLabel = volFuturesStateLabel(state, lang);
  const volTone = tickerChangeTone(vol.changePercent);
  const volText = quoteValue(vol, lang);
  const futuresText = futures
    .map((quote) => `${tickerDisplayName(quote.symbol, lang)} ${quoteValue(quote, lang)}`)
    .join(" · ");
  const gapText =
    evaluation.divergencePp == null
      ? "—"
      : `${evaluation.divergencePp > 0 ? "+" : ""}${evaluation.divergencePp.toFixed(1)}%p`;
  // 선물 여러 개의 장 상태가 같으면 배지 하나로 합친다(다르면 각각 적는다)
  const futuresStatuses: QuoteStatus[] = [];
  const seenStatus = new Set<string>();
  for (const quote of futures) {
    if (!quote.status) continue;
    const key = `${quote.status.kind}:${quote.status.asOf ?? ""}:${quote.status.delayMinutes ?? ""}`;
    if (seenStatus.has(key)) continue;
    seenStatus.add(key);
    futuresStatuses.push(quote.status);
  }

  return (
    <li
      data-volfut-axis={axis.id}
      data-volfut-state={state}
      className="border-b border-cv-termLine/50 py-1.5 last:border-b-0"
    >
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span className="text-micro font-semibold leading-tight text-cv-termText">
          {volFuturesAxisLabel(axis.id, lang)}
        </span>
        <span className="font-mono text-micro leading-tight text-cv-termMuted" title={axis.volSymbol}>
          {tickerDisplayName(axis.volSymbol, lang)}
        </span>
        <span
          data-volfut-vol
          className={`${DESK_NUM} text-micro font-bold ${TONE_TEXT[volTone]}`}
          title={en ? `${axis.volSymbol} prior-day change` : `${axis.volSymbol} 전일 대비 등락률`}
        >
          {volText}
        </span>
        <QuoteStatusBadge status={vol.status} lang={lang} />
        <span className="font-mono text-micro leading-tight text-cv-termMuted">{en ? "vs" : "↔"}</span>
        <span data-volfut-futures className="min-w-0 font-mono text-micro leading-tight text-cv-termText2">
          {futuresText}
        </span>
        {futuresStatuses.map((status) => (
          <QuoteStatusBadge
            key={`${status.kind}:${status.asOf ?? ""}:${status.delayMinutes ?? ""}`}
            status={status}
            lang={lang}
          />
        ))}
        <span
          data-volfut-state-label
          className="ml-auto shrink-0 rounded-[2px] border px-1.5 py-0.5 font-mono text-micro font-semibold leading-none"
          style={{ borderColor: STATE_COLOR[state], color: STATE_COLOR[state] }}
        >
          {stateLabel}
        </span>
      </div>
      {state === "unknown" ? (
        <p
          className="mt-0.5 font-mono text-micro leading-snug text-cv-termMuted"
          data-volfut-unknown={evaluation.unknownReason ?? "unknown"}
        >
          {evaluation.unknownReason ? volFuturesUnknownReasonLabel(evaluation.unknownReason, lang) : stateLabel}
          {" · "}
          {en ? `Futures read: ${futuresText}` : `선물 시세: ${futuresText}`}
        </p>
      ) : (
        <p className="mt-0.5 font-mono text-micro leading-snug text-cv-termMuted" data-volfut-gap>
          {en ? `Vol − futures avg ${gapText}` : `변동성 − 선물 평균 ${gapText}`}
        </p>
      )}
    </li>
  );
}

function PhysicalGroupChip({ group, lang }: { group: PhysicalSignalGroup; lang: LabelLanguage }) {
  const en = lang === "en";
  const sourceTitle = group.sources
    .map(
      (source) =>
        `${physicalSourceLabel(source.id, lang)} ${
          source.state === "unavailable" ? physicalStateLabel("unavailable", lang) : source.count
        }`,
    )
    .join(" · ");
  return (
    <li
      data-volfut-physical-group={group.id}
      data-volfut-physical-state={group.state}
      title={sourceTitle}
      className="inline-flex items-baseline gap-1 font-mono text-micro leading-tight"
    >
      <span
        aria-hidden
        className="inline-block h-1.5 w-1.5 shrink-0 rounded-full"
        style={{ background: PHYSICAL_COLOR[group.state] }}
      />
      <span className="text-cv-termText2">{physicalGroupLabel(group.id, lang)}</span>
      <span className="text-cv-termText" data-volfut-physical-items>
        {group.state === "unavailable"
          ? physicalStateLabel("unavailable", lang)
          : en
            ? String(group.count)
            : `${group.count}건`}
      </span>
      {group.unavailableSources > 0 && group.state !== "unavailable" ? (
        <span className="text-cv-termMuted">
          {en ? `· ${group.unavailableSources} unconfirmed` : `· 일부 미확인 ${group.unavailableSources}`}
        </span>
      ) : null}
    </li>
  );
}

function PhysicalBlock({ presence, lang }: { presence: PhysicalSignalPresence; lang: LabelLanguage }) {
  const en = lang === "en";
  const countLabel = en
    ? `${presence.observedGroups}/${presence.totalGroups} observed${presence.observedItems > 0 ? ` · ${presence.observedItems} items` : ""}${presence.unavailableGroups > 0 ? ` · ${presence.unavailableGroups} unconfirmed` : ""}`
    : `${presence.observedGroups}/${presence.totalGroups}항목 관측${presence.observedItems > 0 ? ` · ${presence.observedItems}건` : ""}${presence.unavailableGroups > 0 ? ` · 미확인 ${presence.unavailableGroups}` : ""}`;
  return (
    <div
      data-volfut-physical
      data-volfut-physical-observed={presence.observedGroups}
      className="mt-2 rounded-[2px] border border-cv-termLine bg-cv-termPanel px-2 py-1.5"
    >
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span className={DESK_LABEL}>{en ? "Physical signals alongside" : "물리 신호 동반 여부"}</span>
        <span className={`${DESK_NUM} text-micro text-cv-termText2`} data-volfut-physical-count>
          {countLabel}
        </span>
      </div>
      <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5" data-volfut-physical-groups>
        {presence.groups.map((group) => (
          <PhysicalGroupChip key={group.id} group={group} lang={lang} />
        ))}
      </ul>
    </div>
  );
}

export function VolFuturesContrastView({
  model,
  lang,
  loading = false,
  flush = false,
}: {
  model: VolFuturesContrast;
  lang: LabelLanguage;
  loading?: boolean;
  /** true면 보드 안 띠처럼(둥근 테두리 없이 아래 선만), false면 카드로 그린다 */
  flush?: boolean;
}) {
  const en = lang === "en";
  const summary = summarizeVolFuturesContrast(model);
  const headline = volFuturesContrastHeadline(model, lang);
  const asOfLabel = quoteAsOfLabel(model.asOf, en);
  const sessionLabel = usMarketSessionLabel(model.session, lang);

  return (
    <section
      data-volfut-contrast-panel
      data-volfut-verdict={summary.verdict}
      aria-label={
        en
          ? "Options volatility vs futures divergence and physical signals"
          : "옵션 변동성·선물 괴리와 물리 신호 대조"
      }
      className={
        flush
          ? "border-b border-cv-termLine bg-cv-termBg px-2.5 py-2 text-cv-termText"
          : "overflow-hidden rounded-[2px] border border-cv-termLine bg-cv-termBg px-3 py-2 text-cv-termText"
      }
    >
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <h3 className={DESK_LABEL}>
          {en ? "Options volatility ↔ futures · physical contrast" : "옵션 변동성 ↔ 선물 괴리 · 물리 신호 대조"}
        </h3>
        <span
          className={`${DESK_NUM} ml-auto shrink-0 text-micro text-cv-termMuted`}
          data-volfut-session
        >
          {loading
            ? en
              ? "Loading quotes… unconfirmed"
              : "시세 확인 중… 미확인"
            : `${sessionLabel}${asOfLabel ? ` · ${asOfLabel}` : ""}`}
        </span>
      </div>

      <p className="mt-1 text-micro font-semibold leading-snug text-cv-termText" data-volfut-headline>
        {headline}
      </p>

      <p className="mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span
          data-volfut-verdict-label
          className="inline-flex items-center gap-1 rounded-[2px] border px-1.5 py-0.5 font-mono text-micro font-semibold leading-none"
          style={{ borderColor: VERDICT_COLOR[summary.verdict], color: VERDICT_COLOR[summary.verdict] }}
        >
          {contrastVerdictLabel(summary.verdict, lang)}
        </span>
        <span className="font-mono text-micro leading-snug text-cv-termMuted" data-volfut-contrast-hint>
          {en
            ? "A lone volatility spike and physical signals alongside are shown side by side — not a causal verdict."
            : "단발성 공포 스파이크와 물리 신호 동반 반응을 나란히 놓아 대조합니다. 인과 판정이 아닙니다."}
        </span>
      </p>

      <ul className="mt-1.5" data-volfut-axes>
        {model.axes.map((evaluation) => (
          <AxisRow key={evaluation.axis.id} evaluation={evaluation} lang={lang} />
        ))}
      </ul>

      <PhysicalBlock presence={model.physical} lang={lang} />

      <p className="mt-1.5 font-mono text-micro leading-snug text-cv-termMuted" data-volfut-note>
        {volFuturesThresholdNote(lang)}{" "}
        {en
          ? "Yahoo Finance free quotes (may be delayed) · prior-day change · simultaneous observation is not causation and this is not a buy/sell recommendation or forecast."
          : "야후 파이낸스 무료 시세(지연 가능) · 전일 대비 · 동시 관측은 인과가 아니며 매수·매도 추천이나 방향 전망이 아닙니다."}
      </p>
      <p className="mt-0.5 font-mono text-micro leading-snug text-cv-termMuted" data-volfut-sources>
        {en
          ? "Sources: Yahoo Finance · NASA FIRMS · UKMTO · NAVAREA · Elexon BMRS · SMARD · RIPE NCC RIPEstat (non-commercial)."
          : "출처: Yahoo Finance · NASA FIRMS · UKMTO · NAVAREA · Elexon BMRS · SMARD · RIPE NCC RIPEstat(비상업)."}
      </p>
    </section>
  );
}

export function VolFuturesContrastPanel({
  lang,
  enabled = true,
  flush = false,
}: {
  lang: LabelLanguage;
  /** false면 시세·물리 피드를 부르지 않는다(창이 닫혀 있을 때) */
  enabled?: boolean;
  flush?: boolean;
}) {
  const { model, loading } = useVolFuturesContrast({ enabled });
  return <VolFuturesContrastView model={model} lang={lang} loading={loading} flush={flush} />;
}

export default VolFuturesContrastPanel;
