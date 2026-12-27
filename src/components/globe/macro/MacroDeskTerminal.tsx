"use client";

import { Fragment, useState, type ReactNode } from "react";
import { DESK_LABEL, DESK_NUM, LiveDot } from "@/components/globe/desk/DeskPanel";
import { ChartTimeframeSelector } from "@/components/globe/charts/ChartTimeframeSelector";
import {
  DEFAULT_MACRO_TIMEFRAME,
  chartTimeframeLabel,
  dataSpanMsFromDates,
  slicePointsByTimeframeDate,
  sliceWeeklyValuesByTimeframe,
  weeklyHistorySpanMs,
  type ChartTimeframeKey,
} from "@/lib/chartRanges";
import { FreightSupplyDesk, SovereignRatesDesk } from "@/components/globe/macro/RatesFreightDesk";
import { TreasuryAuctionsBlock } from "@/components/globe/macro/TreasuryAuctionsBlock";
import { TrendSparkline } from "@/components/globe/charts/TrendSparkline";
import { useTrendHover } from "@/components/globe/charts/useTrendHover";
import { TrendTooltip } from "@/components/globe/charts/TrendTooltip";
import {
  buildTrendSegments,
  buildTrendTooltip,
  trendColorForDirection,
  type TrendPoint,
} from "@/lib/trendChart";
import { formatM2Month, formatM2SignedPct, formatM2Trillion } from "@/components/globe/macro/M2LiquidityChart";
import {
  DIRECTION_LABEL,
  DIRECTION_TONE,
  formatContracts,
  formatPercentile,
  formatSignedUsdBn,
  formatSofrChangeBp,
  formatUsdBn,
  PercentileMeter,
  ZONE_LABEL,
  ZONE_TONE,
} from "@/components/globe/macro/LiquidityCotStrip";
import {
  INDICATOR_CADENCE_SHORT,
  INDICATOR_TITLE,
  IndicatorDetail,
  indicatorHeadline,
  RegimeBadge,
} from "@/components/globe/macro/MacroDeskStrip";
import { useLiquidityCotFeed } from "@/components/globe/macro/useLiquidityCotFeed";
import { useM2Liquidity } from "@/components/globe/macro/useM2Liquidity";
import { useMacroDeskFeed } from "@/components/globe/macro/useMacroDeskFeed";
import { COT_SOURCE_URL, type CftcCotPayload, type CotMarket, type CotPosition } from "@/lib/cftcCot";
import { LIQUIDITY_SOURCE_URLS, type DollarLiquidityPayload, type LiquiditySeries } from "@/lib/dollarLiquidity";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { MacroDeskPayload } from "@/lib/macroDeskSignals";
import { M2_SERIES_URL, type M2LiquidityPayload } from "@/lib/m2Liquidity";
import { areaChartGeometry } from "@/lib/orderbookChart";
import type { TreasuryAuctionsPayload } from "@/lib/treasuryAuctions";

/**
 * 시장 큰 창의 「매크로 데스크」 칸 — 왼쪽 시장 보드 안에 눌려 있던 세 매크로 줄을 전체 폭으로 본다.
 *
 *  · M2 데스크        — 미 연준 공식 M2 통화량: 24개월 영역 차트와 지표표, 주간 M2
 *  · 달러 유동성 · COT — TGA · ON RRP · SOFR, 주간 순유동성 방향, 미 국채 입찰, CFTC COT 여섯 계약
 *  · 기관 매크로 데스크 — 연준 순유동성 · MOVE/하이일드 · 금리차/실질금리 · 기대인플레/구리·금
 *  · 주요국 금리      — 8개국 기준금리 · 단기 · 10년 · 장단기차 표 (`RatesFreightDesk.tsx`)
 *  · 운임 · 공급망    — 해운 운임 대리 종목 · IMF PortWatch 해협 통과량 · 뉴욕 연은 GSCPI (`RatesFreightDesk.tsx`)
 *
 * 값은 각 줄과 같은 훅(useM2Liquidity · useLiquidityCotFeed · useMacroDeskFeed)에서 받는다.
 * 못 받은 계열은 값을 지어내지 않고 「자료를 받지 못했습니다」로 비워 둔다.
 * 출처는 생짜 FRED 같은 약어 대신 기관 이름(미 연준 세인트루이스 연은 · 미 재무부 Fiscal Data ·
 * 뉴욕 연은 · CFTC · Yahoo Finance)으로 적는다. 터미널 팔레트(#02040a/#0f172a/#1e293b/#334155)와
 * 2px 모서리를 쓴다.
 */

export type MacroDeskSection = "m2" | "liquidity" | "institutional" | "rates" | "freight";

export const MACRO_DESK_SECTIONS: readonly {
  id: MacroDeskSection;
  labelKo: string;
  labelEn: string;
}[] = [
  { id: "m2", labelKo: "M2 데스크", labelEn: "M2 desk" },
  { id: "liquidity", labelKo: "달러 유동성 · COT", labelEn: "Dollar liquidity · COT" },
  { id: "institutional", labelKo: "기관 매크로 데스크", labelEn: "Institutional macro desk" },
  { id: "rates", labelKo: "주요국 금리", labelEn: "Sovereign rates" },
  { id: "freight", labelKo: "운임 · 공급망", labelEn: "Freight · supply chain" },
];

const UP = "#34d399";
const DOWN = "#ef4444";
const MUTED = "#64748b";
const GRID = "#1e293b";
const EMPTY_AXIS: number[] = [];

function signedTone(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "text-cv-termMuted";
  if (value > 0) return "text-cv-up";
  if (value < 0) return "text-cv-down";
  return "text-cv-termMuted";
}

function signedColor(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return MUTED;
  if (value > 0) return UP;
  if (value < 0) return DOWN;
  return MUTED;
}

function DeskBlockHeader({
  title,
  sub,
  right,
  live = false,
}: {
  title: string;
  sub?: ReactNode;
  right?: ReactNode;
  live?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-cv-termLine bg-cv-termPanel px-3 py-2">
      <div className="min-w-0">
        <h3 className={`flex items-center gap-1.5 ${DESK_LABEL}`}>
          {live ? <LiveDot /> : null}
          <span className="truncate">{title}</span>
        </h3>
        {sub ? <p className="mt-0.5 text-micro leading-snug text-cv-termMuted">{sub}</p> : null}
      </div>
      {right ? (
        <div className={`${DESK_NUM} shrink-0 text-micro text-cv-termMuted`}>{right}</div>
      ) : null}
    </div>
  );
}

function SourceAnchor({
  href,
  title,
  label,
  attr,
}: {
  href: string;
  title: string;
  label: string;
  attr?: string;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title={title}
      data-macro-full-source={attr}
      className="shrink-0 whitespace-nowrap font-mono text-micro text-cv-termMuted underline-offset-2 hover:text-cv-termText hover:underline"
    >
      {label}
    </a>
  );
}

/* ── M2 데스크 ─────────────────────────────────────────────── */

const M2_FULL_VIEW = { width: 760, height: 230 } as const;

export function M2DeskFullView({
  lang,
  payload,
  loading = false,
}: {
  lang: LabelLanguage;
  payload: M2LiquidityPayload | null;
  loading?: boolean;
}) {
  const en = lang === "en";
  const [timeframe, setTimeframe] = useState<ChartTimeframeKey>(DEFAULT_MACRO_TIMEFRAME);
  const ok = !!payload && payload.ok && payload.latest != null && payload.series.length >= 2;
  const latest = ok && payload ? payload.latest! : null;
  const yoyTone = signedTone(payload?.yoyPct);
  const stroke = signedColor(payload?.yoyPct);
  const history = payload
    ? payload.longSeries && payload.longSeries.length >= payload.series.length
      ? payload.longSeries
      : payload.series
    : [];
  const sliced = slicePointsByTimeframeDate(history, timeframe);
  const chartPoints = sliced.length >= 2 ? sliced : history;
  const tfLabel = chartTimeframeLabel(timeframe, lang);
  /* 2026-12-27 지시: 인접 구간(i−1 → i) 기준 오르면 초록·내리면 빨강 선 + 호버 툴팁(시각·값·직전 대비) */
  const finitePoints = chartPoints.filter((point) => Number.isFinite(point.valueTrillion));
  const trendPoints: TrendPoint[] = finitePoints.map((point) => ({
    value: point.valueTrillion,
    date: formatM2Month(point.date),
  }));
  const geo = ok && payload && finitePoints.length >= 2
    ? areaChartGeometry(
        finitePoints.map((point) => point.valueTrillion),
        {
          width: M2_FULL_VIEW.width,
          height: M2_FULL_VIEW.height,
          padLeft: 58,
          padRight: 66,
          padTop: 18,
          padBottom: 26,
          labels: finitePoints.map((point) => point.date),
        },
      )
    : null;
  const chartXs = geo ? geo.points.map((point) => point.x) : EMPTY_AXIS;
  const chartYs = geo ? geo.points.map((point) => point.y) : EMPTY_AXIS;
  const {
    hover,
    onMouseMove,
    onMouseLeave,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel,
    onPointerLeave,
  } = useTrendHover(chartXs, chartYs);
  const segments = geo
    ? buildTrendSegments(geo.points.map((point) => ({ x: point.x, y: point.y, value: point.value })))
    : [];
  const firstValue = trendPoints[0]?.value ?? null;
  const lastValue = trendPoints[trendPoints.length - 1]?.value ?? null;
  const areaDirection =
    firstValue == null || lastValue == null || firstValue === lastValue
      ? "flat"
      : lastValue > firstValue
        ? "up"
        : "down";
  const areaColor = trendColorForDirection(areaDirection);
  const lastSegmentColor = segments.length > 0 ? segments[segments.length - 1]!.color : MUTED;
  const hoverTip = hover
    ? buildTrendTooltip({
        points: trendPoints,
        index: hover.index,
        formatValue: (value) => `$${value.toFixed(2)}T`,
        formatDelta: (delta) => `${delta > 0 ? "+" : delta < 0 ? "-" : ""}$${Math.abs(delta).toFixed(2)}T`,
        lang,
      })
    : null;

  return (
    <section data-m2-desk-full aria-label={en ? "M2 liquidity desk" : "M2 유동성 데스크"}>
      <DeskBlockHeader
        title={en ? "M2 liquidity desk" : "M2 유동성 데스크"}
        sub={
          en
            ? "US Federal Reserve (St. Louis Fed) official monthly series · released with a lag of several weeks"
            : "미 연준(세인트루이스 연은) 공식 월간 통계 · 발표는 몇 주 늦습니다"
        }
        right={
          <SourceAnchor
            href={M2_SERIES_URL}
            title={
              en
                ? "US Federal Reserve (St. Louis Fed) — M2 money stock, monthly"
                : "미 연준(세인트루이스 연은) 공식 통계 — M2 통화량, 월간"
            }
            label={en ? "US Federal Reserve source ↗" : "미 연준(세인트루이스 연은) 원문 ↗"}
            attr="m2"
          />
        }
      />

      {loading && !payload ? (
        <p className="px-3 py-3 text-micro text-cv-termMuted" data-m2-full-loading>
          {en ? "Loading M2 liquidity…" : "M2 유동성을 불러오는 중…"}
        </p>
      ) : !ok || !payload || !latest ? (
        <p className="px-3 py-3 text-micro leading-snug text-cv-termMuted" data-m2-full-missing>
          {en
            ? "M2 data was not received — left blank. No values are filled in."
            : "M2 자료를 받지 못했습니다 — 비워 둡니다. 값을 지어내지 않습니다."}
        </p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-px border-b border-cv-termLine bg-cv-termLine md:grid-cols-4">
            <M2Stat
              label={en ? "Latest M2" : "최신 M2 통화량"}
              value={formatM2Trillion(latest.valueTrillion)}
              note={formatM2Month(latest.date)}
            />
            <M2Stat
              label={en ? "Year over year" : "전년 대비 (YoY)"}
              value={formatM2SignedPct(payload.yoyPct)}
              tone={yoyTone}
              note={
                payload.yoyBase
                  ? `${en ? "base" : "기준"} ${formatM2Month(payload.yoyBase.date)} ${formatM2Trillion(payload.yoyBase.valueBn / 1000)}`
                  : "—"
              }
            />
            <M2Stat
              label={en ? "Month over month" : "전월 대비 (MoM)"}
              value={formatM2SignedPct(payload.momPct)}
              tone={signedTone(payload.momPct)}
              note={formatM2Month(latest.date)}
            />
            <M2Stat
              label={en ? "3M annualized" : "3개월 연환산"}
              value={formatM2SignedPct(payload.impulse3mAnnualizedPct)}
              tone={signedTone(payload.impulse3mAnnualizedPct)}
              note={
                payload.impulseBase
                  ? `${en ? "base" : "기준"} ${formatM2Month(payload.impulseBase.date)} ${formatM2Trillion(payload.impulseBase.valueBn / 1000)}`
                  : "—"
              }
            />
          </div>

          <div className="border-b border-cv-termLine px-3 py-2" data-m2-full-chart-block>
            <ChartTimeframeSelector
              cadence="monthly"
              value={timeframe}
              onChange={setTimeframe}
              lang={lang}
              dataSpanMs={dataSpanMsFromDates(history.map((point) => point.date))}
              className="mb-1.5"
            />
            {geo ? (
              <svg
                data-m2-full-chart
                viewBox={`0 0 ${M2_FULL_VIEW.width} ${M2_FULL_VIEW.height}`}
                width="100%"
                role="img"
                aria-label={
                  en
                    ? `US M2 money stock, ${tfLabel} (${chartPoints.length} monthly points), latest ${formatM2Trillion(latest.valueTrillion)}`
                    : `미국 M2 통화량 ${tfLabel} 추이 (월간 ${chartPoints.length}점) 영역 그래프, 최신 ${formatM2Trillion(latest.valueTrillion)}`
                }
                className="block h-auto w-full overflow-visible"
                onMouseMove={onMouseMove}
                onMouseLeave={onMouseLeave}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerCancel}
                onPointerLeave={onPointerLeave}
              >
                <defs>
                  <linearGradient id="m2-desk-full-area-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={areaColor} stopOpacity="0.22" />
                    <stop offset="100%" stopColor={areaColor} stopOpacity="0.02" />
                  </linearGradient>
                </defs>
                {[geo.dataMax, (geo.dataMax + geo.dataMin) / 2, geo.dataMin].map((level, index) => {
                  const y =
                    geo.plot.top +
                    ((geo.max - level) / (geo.max - geo.min)) * (geo.plot.bottom - geo.plot.top);
                  return (
                    <g key={`m2-full-grid-${index}`}>
                      <line
                        x1={geo.plot.left}
                        x2={geo.plot.right}
                        y1={y}
                        y2={y}
                        stroke={GRID}
                        strokeWidth="1"
                        strokeDasharray={index === 1 ? "3 3" : undefined}
                      />
                      <text
                        x={geo.plot.left - 6}
                        y={y + 3.5}
                        textAnchor="end"
                        fill="#94a3b8"
                        fontSize="10"
                        fontFamily="ui-monospace, SFMono-Regular, monospace"
                      >
                        {formatM2Trillion(level)}
                      </text>
                    </g>
                  );
                })}

                <path d={geo.areaPath} fill="url(#m2-desk-full-area-fill)" data-m2-full-area />
                <g data-m2-full-line>
                  {segments.map((segment) => (
                    <line
                      key={segment.index}
                      x1={segment.x1.toFixed(2)}
                      y1={segment.y1.toFixed(2)}
                      x2={segment.x2.toFixed(2)}
                      y2={segment.y2.toFixed(2)}
                      stroke={segment.color}
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      data-trend-segment={segment.direction}
                      data-trend-from={segment.from}
                      data-trend-to={segment.to}
                    />
                  ))}
                </g>
                <circle cx={geo.last.x} cy={geo.last.y} r="3" fill={lastSegmentColor} />
                {hover && geo.points[hover.index] ? (
                  <g data-m2-full-hover>
                    <line
                      data-m2-full-crosshair
                      x1={geo.points[hover.index]!.x}
                      x2={geo.points[hover.index]!.x}
                      y1={geo.plot.top}
                      y2={geo.plot.bottom}
                      stroke="#94a3b8"
                      strokeOpacity="0.5"
                      strokeWidth="1"
                      strokeDasharray="3 3"
                    />
                    <circle
                      data-m2-full-hover-dot
                      cx={geo.points[hover.index]!.x}
                      cy={geo.points[hover.index]!.y}
                      r="3.4"
                      fill={segments[hover.index - 1]?.color ?? MUTED}
                      stroke="#02040a"
                      strokeWidth="1.2"
                    />
                  </g>
                ) : null}
                <text
                  x={geo.last.x + 6}
                  y={Math.min(Math.max(geo.last.y + 3, geo.plot.top + 10), geo.plot.bottom)}
                  fill={stroke}
                  fontSize="10"
                  fontWeight="700"
                  fontFamily="ui-monospace, SFMono-Regular, monospace"
                >
                  {formatM2Trillion(latest.valueTrillion)}
                </text>

                {[0, Math.floor(geo.points.length / 2), geo.points.length - 1].map((idx, i) => {
                  const point = geo.points[idx];
                  if (!point) return null;
                  const anchor = i === 0 ? "start" : i === 2 ? "end" : "middle";
                  return (
                    <text
                      key={`m2-full-x-${idx}`}
                      x={point.x}
                      y={geo.height - 6}
                      textAnchor={anchor}
                      fill="#94a3b8"
                      fontSize="10"
                      fontFamily="ui-monospace, SFMono-Regular, monospace"
                    >
                      {formatM2Month(String(point.label ?? ""))}
                    </text>
                  );
                })}
              </svg>
            ) : null}
            {hover && hoverTip ? (
              <TrendTooltip anchor={hover} tip={hoverTip} lang={lang} />
            ) : null}
          </div>

          <div className="px-3 py-2" data-m2-full-table-block>
            <table className="w-full border-collapse text-left" data-m2-full-table>
              <thead>
                <tr className="border-b border-cv-termLine">
                  <th scope="col" className={`py-1 pr-2 ${DESK_LABEL}`}>
                    {en ? "Indicator" : "지표"}
                  </th>
                  <th scope="col" className={`py-1 pr-2 text-right ${DESK_LABEL}`}>
                    {en ? "Value" : "값"}
                  </th>
                  <th scope="col" className={`py-1 pr-2 ${DESK_LABEL}`}>
                    {en ? "Date" : "기준일"}
                  </th>
                  <th scope="col" className={`py-1 ${DESK_LABEL}`}>
                    {en ? "Note" : "비고"}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cv-termLine/40">
                <tr data-m2-full-row="national">
                  <th scope="row" className="py-1.5 pr-2 text-micro font-semibold text-cv-termText">
                    {en ? "M2 money stock (monthly)" : "M2 통화량 (월간)"}
                  </th>
                  <td className={`${DESK_NUM} py-1.5 pr-2 text-right text-meta font-semibold text-cv-termText`}>
                    {formatM2Trillion(latest.valueTrillion)}
                  </td>
                  <td className={`${DESK_NUM} py-1.5 pr-2 text-micro text-cv-text2`}>
                    {formatM2Month(latest.date)}
                  </td>
                  <td className="py-1.5 text-micro text-cv-termMuted">
                    {en ? "Trillion USD" : "조 달러"}
                  </td>
                </tr>
                <tr data-m2-full-row="yoy">
                  <th scope="row" className="py-1.5 pr-2 text-micro font-semibold text-cv-termText">
                    {en ? "Year over year" : "전년 대비"}
                  </th>
                  <td className={`${DESK_NUM} py-1.5 pr-2 text-right text-meta font-semibold ${yoyTone}`}>
                    {formatM2SignedPct(payload.yoyPct)}
                  </td>
                  <td className={`${DESK_NUM} py-1.5 pr-2 text-micro text-cv-text2`}>
                    {payload.yoyBase
                      ? `${formatM2Month(payload.yoyBase.date)} → ${formatM2Month(latest.date)}`
                      : formatM2Month(latest.date)}
                  </td>
                  <td className={`${DESK_NUM} py-1.5 text-micro text-cv-termMuted`}>
                    {payload.yoyBase
                      ? `${en ? "base" : "기준"} ${formatM2Trillion(payload.yoyBase.valueBn / 1000)}`
                      : "—"}
                  </td>
                </tr>
                <tr data-m2-full-row="mom">
                  <th scope="row" className="py-1.5 pr-2 text-micro font-semibold text-cv-termText">
                    {en ? "Month over month" : "전월 대비"}
                  </th>
                  <td className={`${DESK_NUM} py-1.5 pr-2 text-right text-meta font-semibold ${signedTone(payload.momPct)}`}>
                    {formatM2SignedPct(payload.momPct)}
                  </td>
                  <td className={`${DESK_NUM} py-1.5 pr-2 text-micro text-cv-text2`}>
                    {formatM2Month(latest.date)}
                  </td>
                  <td className="py-1.5 text-micro text-cv-termMuted">—</td>
                </tr>
                <tr data-m2-full-row="impulse3m">
                  <th scope="row" className="py-1.5 pr-2 text-micro font-semibold text-cv-termText">
                    {en ? "3M annualized" : "3개월 연환산"}
                  </th>
                  <td className={`${DESK_NUM} py-1.5 pr-2 text-right text-meta font-semibold ${signedTone(payload.impulse3mAnnualizedPct)}`}>
                    {formatM2SignedPct(payload.impulse3mAnnualizedPct)}
                  </td>
                  <td className={`${DESK_NUM} py-1.5 pr-2 text-micro text-cv-text2`}>
                    {payload.impulseBase
                      ? `${formatM2Month(payload.impulseBase.date)} → ${formatM2Month(latest.date)}`
                      : formatM2Month(latest.date)}
                  </td>
                  <td className={`${DESK_NUM} py-1.5 text-micro text-cv-termMuted`}>
                    {payload.impulseBase
                      ? `${en ? "base" : "기준"} ${formatM2Trillion(payload.impulseBase.valueBn / 1000)}`
                      : "—"}
                  </td>
                </tr>
                {payload.weekly.ok && payload.weekly.latestTrillion != null ? (
                  <tr data-m2-full-row="weekly">
                    <th scope="row" className="py-1.5 pr-2 text-micro font-semibold text-cv-termText">
                      {en ? "Weekly M2" : "주간 M2 (주간 발표)"}
                    </th>
                    <td className={`${DESK_NUM} py-1.5 pr-2 text-right text-meta font-semibold text-cv-termText`}>
                      {formatM2Trillion(payload.weekly.latestTrillion)}
                    </td>
                    <td className={`${DESK_NUM} py-1.5 pr-2 text-micro text-cv-text2`}>
                      {payload.weekly.latestDate ?? "—"}
                    </td>
                    <td className={`${DESK_NUM} py-1.5 text-micro text-cv-termMuted`}>
                      {payload.weekly.weeklyChangeBn != null
                        ? `${en ? "wk" : "전주"} ${formatSignedUsdBn(payload.weekly.weeklyChangeBn)}`
                        : "—"}{" "}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>

            <p className="mt-2 text-micro leading-snug text-cv-termMuted">
              {en
                ? "US Federal Reserve (M2 Money Supply) monthly, by observation month. Released with a lag of several weeks. 3M ann. = (latest ÷ three months earlier)^4 − 1."
                : "미 연준 공식 통계 (M2 통화량) 월간, 관측월 기준. 발표는 몇 주 늦습니다. 3개월 연환산 = (최신 ÷ 3개월 전)^4 − 1. 주간 값은 주간 발표 계열입니다."}
            </p>
          </div>
        </>
      )}
    </section>
  );
}

function M2Stat({
  label,
  value,
  note,
  tone,
}: {
  label: string;
  value: string;
  note: string;
  tone?: string;
}) {
  return (
    <div className="bg-cv-termBg px-3 py-2">
      <p className="font-mono text-micro uppercase tracking-[0.12em] text-cv-termMuted">{label}</p>
      <p className={`${DESK_NUM} mt-0.5 text-2xl font-semibold leading-none ${tone ?? "text-cv-termText"}`}>
        {value}
      </p>
      <p className={`${DESK_NUM} mt-1 text-micro text-cv-termMuted`}>{note}</p>
    </div>
  );
}

/* ── 달러 유동성 · COT 데스크 ──────────────────────────────── */

const LIQUIDITY_CARDS: readonly {
  id: "tga" | "rrp" | "sofr";
  labelKo: string;
  labelEn: string;
  descKo: string;
  descEn: string;
  sourceKo: string;
  sourceEn: string;
  sourceTitleKo: string;
  sourceTitleEn: string;
}[] = [
  {
    id: "tga",
    labelKo: "TGA · 재무부 일반계좌",
    labelEn: "TGA · Treasury General Account",
    descKo: "미 재무부가 연방 정부 자금을 넣어 두는 계좌의 잔액",
    descEn: "Cash balance in the US Treasury's operating account",
    sourceKo: "미 재무부 Fiscal Data ↗",
    sourceEn: "US Treasury Fiscal Data ↗",
    sourceTitleKo: "미 재무부 Fiscal Data — Daily Treasury Statement Operating Cash Balance",
    sourceTitleEn: "US Department of the Treasury — Daily Treasury Statement Operating Cash Balance",
  },
  {
    id: "rrp",
    labelKo: "ON RRP · 역환매",
    labelEn: "ON RRP · reverse repo",
    descKo: "연준이 하루물로 유동성을 흡수해 둔 잔액",
    descEn: "Cash parked at the Fed overnight through reverse repurchase agreements",
    sourceKo: "뉴욕 연은 ↗",
    sourceEn: "NY Fed ↗",
    sourceTitleKo: "뉴욕 연은 — ON RRP 운영 결과",
    sourceTitleEn: "Federal Reserve Bank of New York — ON RRP operations",
  },
  {
    id: "sofr",
    labelKo: "SOFR · 하루물 담보금리",
    labelEn: "SOFR · overnight secured rate",
    descKo: "미 국채를 담보로 하루물로 빌리는 금리",
    descEn: "Overnight rate on loans secured by US Treasuries",
    sourceKo: "뉴욕 연은 ↗",
    sourceEn: "NY Fed ↗",
    sourceTitleKo: "뉴욕 연은 — SOFR 기준금리",
    sourceTitleEn: "Federal Reserve Bank of New York — SOFR",
  },
];

function LiquiditySeriesValue(series: LiquiditySeries, id: "tga" | "rrp" | "sofr"): string {
  if (series.value == null) return "";
  if (id === "sofr" || series.unit === "pct") return `${series.value.toFixed(2)}%`;
  if (id === "rrp") return formatUsdBn(series.value, 2);
  return formatUsdBn(series.value);
}

function LiquidityDeltas({ series, en }: { series: LiquiditySeries; en: boolean }) {
  const parts: string[] = [];
  if (series.unit === "pct") {
    const daily = formatSofrChangeBp(series.change);
    const weekly = formatSofrChangeBp(series.weeklyChange);
    if (daily) parts.push(`${en ? "prior" : "직전"} ${daily}`);
    if (weekly) parts.push(`${en ? "1w" : "전주"} ${weekly}`);
  } else {
    if (series.change != null) parts.push(`${en ? "prior" : "직전"} ${formatSignedUsdBn(series.change)}`);
    if (series.weeklyChange != null) parts.push(`${en ? "1w" : "전주"} ${formatSignedUsdBn(series.weeklyChange)}`);
  }
  if (parts.length === 0) return null;
  return <span className={`${DESK_NUM} text-micro text-cv-termMuted`}>{parts.join(" · ")}</span>;
}

function LiquidityFullCard({
  id,
  series,
  en,
}: {
  id: "tga" | "rrp" | "sofr";
  series: LiquiditySeries;
  en: boolean;
}) {
  const meta = LIQUIDITY_CARDS.find((card) => card.id === id)!;
  const valueText = LiquiditySeriesValue(series, id);
  return (
    <div
      data-liquidity-full-card={id}
      data-ok={series.ok ? "1" : "0"}
      className="flex min-w-0 flex-col bg-cv-termBg px-3 py-2"
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-micro font-semibold text-cv-termText">{en ? meta.labelEn : meta.labelKo}</span>
        <SourceAnchor
          href={series.sourceUrl}
          title={en ? meta.sourceTitleEn : meta.sourceTitleKo}
          label={en ? meta.sourceEn : meta.sourceKo}
          attr={`${id}-source`}
        />
      </div>
      <p className="mt-0.5 text-micro leading-snug text-cv-termMuted">{en ? meta.descEn : meta.descKo}</p>
      {series.ok && series.value != null ? (
        <>
          <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className={`${DESK_NUM} text-2xl font-semibold leading-none text-cv-termText`}>{valueText}</span>
            <LiquidityDeltas series={series} en={en} />
          </div>
          <span className={`${DESK_NUM} mt-1 text-micro text-cv-termMuted`}>
            {series.date ?? "—"}
          </span>
        </>
      ) : (
        <p className="mt-1.5 text-micro leading-snug text-cv-termMuted" data-liquidity-missing>
          {en ? "No data received — left blank." : "자료를 받지 못했습니다 — 비워 둡니다."}
        </p>
      )}
    </div>
  );
}

function CotFullSpark({ history }: { history: readonly number[]; zone: CotPosition["zone"] }) {
  /* 2026-12-27 지시: 주간 추이선도 오른 주는 초록·내린 주는 빨강(인접 구간별) — 호버 툴팁은 시각 미확인 */
  const points: TrendPoint[] = history.map((value) => ({ value }));
  if (points.length < 2) {
    return <span className="font-mono text-micro text-cv-termMuted">—</span>;
  }
  return (
    <TrendSparkline
      points={points}
      width={120}
      height={24}
      pad={2}
      lineWidth={1.4}
      formatValue={(value) => formatContracts(value)}
      className="shrink-0"
      dataAttrs={{ "data-cot-full-spark": "" }}
    />
  );
}

function CotFullCells({
  position,
  en,
  timeframe,
}: {
  position: CotPosition;
  en: boolean;
  timeframe: ChartTimeframeKey;
}) {
  const tone = ZONE_TONE[position.zone];
  return (
    <>
      <td className={`${DESK_NUM} whitespace-nowrap py-1.5 pr-3 text-right text-meta font-semibold text-cv-termText`}>
        {formatContracts(position.net)}
      </td>
      <td className={`${DESK_NUM} whitespace-nowrap py-1.5 pr-3 text-right text-micro text-cv-termMuted`}>
        {position.weeklyChange != null
          ? `${en ? "wk" : "주간"} ${formatContracts(position.weeklyChange)}`
          : `${en ? "wk —" : "주간 —"}`}
      </td>
      <td className="py-1.5 pr-3">
        <div className="flex min-w-[7.5rem] flex-col gap-1">
          <span className={`${DESK_NUM} whitespace-nowrap text-micro font-semibold ${tone}`}>
            {en ? ZONE_LABEL[position.zone].en : ZONE_LABEL[position.zone].ko}{" "}
            {formatPercentile(position.percentile)}
          </span>
          {position.percentile != null ? (
            <div className="w-24">
              <PercentileMeter percentile={position.percentile} tone={tone} />
            </div>
          ) : null}
        </div>
      </td>
      <td className="py-1.5">
        <CotFullSpark
          history={sliceWeeklyValuesByTimeframe(position.history, timeframe)}
          zone={position.zone}
        />
      </td>
    </>
  );
}

function CotFullRows({
  market,
  en,
  timeframe,
}: {
  market: CotMarket;
  en: boolean;
  timeframe: ChartTimeframeKey;
}) {
  return (
    <Fragment>
      <tr data-cot-full-market={market.id} data-cot-zone={market.nonCommercial.zone}>
        <th scope="row" className="py-1.5 pr-3 text-left text-micro font-semibold text-cv-termText">
          {en ? market.nameEn : market.nameKo}
          <span className={`${DESK_NUM} ml-1 text-micro font-normal text-cv-termMuted`}>
            {en ? "non-commercial" : "비상업"}
          </span>
        </th>
        <CotFullCells position={market.nonCommercial} en={en} timeframe={timeframe} />
      </tr>
      {market.leveraged ? (
        <tr data-cot-full-leveraged={market.id} data-cot-zone={market.leveraged.zone}>
          <th scope="row" className="py-1.5 pl-3 pr-3 text-left text-micro font-semibold text-cv-text2">
            <span aria-hidden className="mr-1 text-cv-termMuted">↳</span>
            {en ? "Leveraged money" : "관리형 머니"}
          </th>
          <CotFullCells position={market.leveraged} en={en} timeframe={timeframe} />
        </tr>
      ) : null}
    </Fragment>
  );
}

export function LiquidityCotFullView({
  lang,
  liquidity,
  cot,
  auctions,
  loading = false,
}: {
  lang: LabelLanguage;
  liquidity: DollarLiquidityPayload | null;
  cot: CftcCotPayload | null;
  auctions?: TreasuryAuctionsPayload | null;
  loading?: boolean;
}) {
  const en = lang === "en";
  const [cotTimeframe, setCotTimeframe] = useState<ChartTimeframeKey>(DEFAULT_MACRO_TIMEFRAME);
  const liqOk = !!liquidity && liquidity.ok;
  const cotOk = !!cot && cot.ok && cot.markets.length > 0;
  const net = liquidity?.net;
  const showNet = liqOk && net?.ok && net.direction && net.weeklyDrainBn != null;
  const sourceOk = cot?.sources.find((s) => s.id === "cftc-disaggregated")?.ok ?? false;
  const sampleLabel = cot ? (en ? `${cot.windowWeeks}w sample` : `${cot.windowWeeks}주 표본`) : "";
  const longestCotHistory = (cot?.markets ?? []).reduce(
    (max, market) => Math.max(max, market.nonCommercial.history.length, market.leveraged?.history.length ?? 0),
    0,
  );

  return (
    <section
      data-liquidity-cot-full
      aria-label={en ? "Dollar liquidity and COT desk" : "달러 유동성 · COT 데스크"}
    >
      <DeskBlockHeader
        title={en ? "Dollar liquidity · COT desk" : "달러 유동성 · COT 데스크"}
        sub={
          en
            ? "US Treasury Fiscal Data · Federal Reserve Bank of New York · CFTC weekly reports"
            : "미 재무부 Fiscal Data · 뉴욕 연은 · CFTC 주간 보고"
        }
        right={
          <span className="flex flex-wrap items-center justify-end gap-x-2 gap-y-0.5">
            <SourceAnchor
              href={LIQUIDITY_SOURCE_URLS.treasuryTga}
              title="US Department of the Treasury — Daily Treasury Statement"
              label={en ? "Treasury Fiscal Data ↗" : "재무부 Fiscal Data ↗"}
              attr="treasury"
            />
            <SourceAnchor
              href={LIQUIDITY_SOURCE_URLS.nyFedRrp}
              title="Federal Reserve Bank of New York — open market operations"
              label={en ? "NY Fed ↗" : "뉴욕 연은 ↗"}
              attr="nyfed"
            />
            <SourceAnchor
              href={COT_SOURCE_URL}
              title="CFTC Commitments of Traders"
              label={en ? "CFTC COT ↗" : "CFTC 원문 ↗"}
              attr="cftc"
            />
          </span>
        }
      />

      {loading && !liquidity && !cot ? (
        <p className="px-3 py-3 text-micro text-cv-termMuted" data-liquidity-cot-full-loading>
          {en ? "Loading dollar liquidity and COT…" : "달러 유동성과 COT를 불러오는 중…"}
        </p>
      ) : (
        <>
          {liquidity ? (
            <div className="grid grid-cols-1 gap-px border-b border-cv-termLine bg-cv-termLine md:grid-cols-3" data-liquidity-full-cards>
              <LiquidityFullCard id="tga" series={liquidity.tga} en={en} />
              <LiquidityFullCard id="rrp" series={liquidity.rrp} en={en} />
              <LiquidityFullCard id="sofr" series={liquidity.sofr} en={en} />
            </div>
          ) : (
            <p className="border-b border-cv-termLine px-3 py-2 text-micro leading-snug text-cv-termMuted" data-liquidity-missing>
              {en ? "No dollar liquidity data received — left blank." : "달러 유동성 자료를 받지 못했습니다 — 비워 둡니다."}
            </p>
          )}

          <div className="border-b border-cv-termLine px-3 py-2" data-liquidity-full-net data-direction={showNet && net?.direction ? net.direction : "none"} data-net-date={net?.date ?? ""}>
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className={DESK_LABEL}>
                {en ? "Net liquidity · weekly" : "주간 순유동성 방향"}
                {net?.ok && net.date ? (
                  <span className="ml-1 font-mono text-micro font-normal text-cv-termMuted" data-liquidity-net-date>
                    {en ? `· as of ${net.date}` : `· ${net.date} 기준`}
                  </span>
                ) : null}
              </span>
              {showNet && net?.direction && net.weeklyDrainBn != null ? (
                <span className={`${DESK_NUM} ml-auto text-lg font-semibold ${DIRECTION_TONE[net.direction]}`}>
                  {en ? DIRECTION_LABEL[net.direction].en : DIRECTION_LABEL[net.direction].ko}{" "}
                  {formatSignedUsdBn(net.weeklyDrainBn)}
                </span>
              ) : net?.reason === "date_mismatch" ? (
                <span className="ml-auto font-mono text-micro text-cv-termMuted" data-liquidity-net-mismatch>
                  {en ? "TGA·ON RRP common date missing — not summed" : "TGA·ON RRP 공통 기준일 없음 — 합산 안 함"}
                </span>
              ) : (
                <span className="ml-auto font-mono text-micro text-cv-termMuted">
                  {en ? "needs TGA and ON RRP" : "TGA·ON RRP 둘 다 있어야 계산"}
                </span>
              )}
            </div>
            <p className="mt-1 text-micro leading-snug text-cv-termMuted">
              {en
                ? "TGA + ON RRP weekly change only. Positive drains bank reserves, negative adds. The Fed balance sheet is not included."
                : "TGA·ON RRP 주간 변화의 합만 봅니다. 플러스면 은행 준비금 흡수, 마이너스면 공급입니다. 연준 총자산은 반영하지 않았습니다."}
            </p>
          </div>

          <div className="border-b border-cv-termLine px-3 py-2" data-liquidity-full-auctions>
            <TreasuryAuctionsBlock lang={lang} auctions={auctions ?? null} />
          </div>

          <div data-cot-full-block>
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-cv-termLine/60 bg-cv-termPanel px-3 py-1.5">
              <h4 className={DESK_LABEL}>{en ? "CFTC speculative positioning extremes" : "CFTC 선물 투기 포지션 극단치"}</h4>
              <span className={`${DESK_NUM} shrink-0 text-micro text-cv-termMuted`}>
                {cot?.reportDate ? `${cot.reportDate}${en ? "" : " 기준"}` : "CFTC"}
                {sampleLabel ? ` · ${sampleLabel}` : ""}
              </span>
            </div>
            {!cotOk ? (
              <p className="px-3 py-2 text-micro leading-snug text-cv-termMuted" data-cot-full-missing>
                {en ? "No CFTC data received — left blank." : "CFTC 자료를 받지 못했습니다 — 비워 둡니다."}
              </p>
            ) : (
              <div className="px-3 py-2">
                <div className="mb-1.5" data-cot-full-timeframe-row>
                  <ChartTimeframeSelector
                    cadence="weekly"
                    value={cotTimeframe}
                    onChange={setCotTimeframe}
                    lang={lang}
                    dataSpanMs={weeklyHistorySpanMs(longestCotHistory)}
                  />
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left" data-cot-full-table>
                    <thead>
                      <tr className="border-b border-cv-termLine">
                        <th scope="col" className={`py-1 pr-3 ${DESK_LABEL}`}>
                          {en ? "Contract" : "계약"}
                        </th>
                        <th scope="col" className={`py-1 pr-3 text-right ${DESK_LABEL}`}>
                          {en ? "Net (long − short)" : "순포지션 (롱−숏)"}
                        </th>
                        <th scope="col" className={`py-1 pr-3 text-right ${DESK_LABEL}`}>
                          {en ? "Weekly change" : "주간 변화"}
                        </th>
                        <th scope="col" className={`py-1 pr-3 ${DESK_LABEL}`}>
                          {en ? "Zone · percentile" : "구간 · 백분위"}
                        </th>
                        <th scope="col" className={`py-1 ${DESK_LABEL}`}>
                          {en ? "Recent trend" : "최근 추이"}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-cv-termLine/30">
                      {cot!.markets.map((market) => (
                        <CotFullRows key={market.id} market={market} en={en} timeframe={cotTimeframe} />
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 border-t border-cv-termLine/40 pt-1.5">
                  <p className="min-w-0 flex-1 text-micro leading-snug text-cv-termMuted">
                    {en
                      ? `Non-commercial net (long − short) ranked against the last ${cot!.windowWeeks} weekly reports. 90%ile or above long extreme, 10%ile or below short extreme. Leveraged money is the positioning of leveraged funds and is reported for crude, gold and copper only.`
                      : `비상업 순포지션(롱−숏)을 최근 ${cot!.windowWeeks}주 주간 보고와 견준 백분위입니다. 90%ile 이상 롱 극단, 10%ile 이하 숏 극단. 관리형 머니는 레버리지 자금의 포지션이며 원유·금·구리 세 상품에만 실립니다.`}
                    {sourceOk
                      ? ""
                      : en
                        ? " Leveraged money is unavailable right now."
                        : " 지금은 관리형 머니 자료가 없습니다."}
                  </p>
                  <SourceAnchor
                    href={COT_SOURCE_URL}
                    title="CFTC Commitments of Traders"
                    label={en ? "source ↗" : "원문 ↗"}
                    attr="cot-source"
                  />
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}

/* ── 기관 매크로 데스크 ────────────────────────────────────── */

const MACRO_FULL_CHART = { width: 760, height: 232 } as const;

export function InstitutionalMacroFullView({
  lang,
  payload,
  loading = false,
}: {
  lang: LabelLanguage;
  payload: MacroDeskPayload | null;
  loading?: boolean;
}) {
  const en = lang === "en";
  const indicators = payload?.indicators ?? [];

  return (
    <section
      data-macro-desk-full
      aria-label={en ? "Institutional macro desk" : "기관 매크로 데스크"}
    >
      <DeskBlockHeader
        title={en ? "Institutional macro desk" : "기관 매크로 데스크"}
        sub={
          en
            ? "US Federal Reserve (St. Louis Fed) · US Treasury Fiscal Data · NY Fed · Yahoo Finance"
            : "미 연준(세인트루이스 연은) · 미 재무부 Fiscal Data · 뉴욕 연은 · Yahoo Finance"
        }
        right={en ? "4 indicators · 1Y" : "지표 4개 · 최근 1년"}
      />

      {loading && !payload ? (
        <p className="px-3 py-3 text-micro text-cv-termMuted" data-macro-desk-full-loading>
          {en ? "Loading institutional macro desk…" : "기관 매크로 데스크를 불러오는 중…"}
        </p>
      ) : !payload || indicators.length === 0 ? (
        <p className="px-3 py-3 text-micro leading-snug text-cv-termMuted" data-macro-desk-missing>
          {en ? "No data received — left blank." : "자료를 받지 못했습니다 — 비워 둡니다."}
        </p>
      ) : (
        <div className="divide-y divide-cv-termLine">
          {indicators.map((indicator) => {
            const meta = INDICATOR_TITLE[indicator.id];
            const headline = indicatorHeadline(indicator, en);
            return (
              <div key={indicator.id} data-macro-desk-full-indicator={indicator.id} data-ok={indicator.ok ? "1" : "0"}>
                <div className="flex flex-wrap items-start justify-between gap-2 bg-cv-termBg px-3 py-2">
                  <div className="min-w-0">
                    <h4 className="text-caption font-semibold leading-tight text-cv-termText">
                      {en ? meta.en : meta.ko}
                    </h4>
                    <p className={`mt-0.5 ${DESK_NUM} text-micro text-cv-termMuted`}>
                      {meta.sub} · {en ? INDICATOR_CADENCE_SHORT[indicator.id].en : INDICATOR_CADENCE_SHORT[indicator.id].ko}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-baseline justify-end gap-x-2 gap-y-1">
                    <span className={`${DESK_NUM} text-meta font-semibold text-cv-termText`} data-macro-full-value>
                      {headline.primary}
                    </span>
                    {headline.secondary ? (
                      <span className={`${DESK_NUM} text-micro text-cv-termMuted`}>{headline.secondary}</span>
                    ) : null}
                    {indicator.regime ? <RegimeBadge regime={indicator.regime} en={en} /> : null}
                    {indicator.secondaryRegime ? <RegimeBadge regime={indicator.secondaryRegime} en={en} /> : null}
                  </div>
                </div>
                <IndicatorDetail
                  indicator={indicator}
                  en={en}
                  chartWidth={MACRO_FULL_CHART.width}
                  chartHeight={MACRO_FULL_CHART.height}
                />
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

/* ── 큰 창 본체 ────────────────────────────────────────────── */

export function MacroDeskTerminal({
  lang,
  active,
  section,
  onSectionChange,
}: {
  lang: LabelLanguage;
  /** 큰 창이 열려 있고 이 칸을 보고 있을 때만 자료를 받는다 */
  active: boolean;
  section: MacroDeskSection;
  onSectionChange: (section: MacroDeskSection) => void;
}) {
  const en = lang === "en";
  const m2 = useM2Liquidity(active && section === "m2");
  const liq = useLiquidityCotFeed(active && section === "liquidity");
  const macro = useMacroDeskFeed(active && section === "institutional");

  return (
    <section
      data-macro-desk-terminal
      aria-label={en ? "Macro desks: M2, dollar liquidity, institutional macro, rates, freight" : "매크로 데스크 — M2 · 달러 유동성 · 기관 매크로 · 금리 · 운임"}
      className="bg-cv-termBg text-cv-termText"
    >
      <div
        role="tablist"
        aria-label={en ? "Macro desk sections" : "매크로 데스크 구분"}
        className="flex flex-wrap items-center gap-1.5 border-b border-cv-termLine bg-cv-termPanel px-3 py-1.5"
        data-macro-desk-tabs
      >
        {MACRO_DESK_SECTIONS.map((item) => {
          const on = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={on}
              data-macro-desk-tab={item.id}
              onClick={() => onSectionChange(item.id)}
              className={`rounded-[2px] border px-2 py-1 font-mono text-micro font-semibold tracking-[0.02em] transition focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus ${
                on
                  ? "border-cv-amber/60 bg-cv-amber/10 text-cv-amberText"
                  : "border-cv-termLine bg-cv-termBg text-cv-termText2 hover:text-cv-termText"
              }`}
            >
              {en ? item.labelEn : item.labelKo}
            </button>
          );
        })}
        <span className={`${DESK_NUM} ml-auto text-micro text-cv-termMuted`}>
          {en
            ? "Sources: US Fed · US Treasury · NY Fed · CFTC · OECD · IMF · Yahoo"
            : "출처: 미 연준 · 미 재무부 · 뉴욕 연은 · CFTC · OECD · IMF · Yahoo"}
        </span>
      </div>

      <div data-macro-desk-terminal-panel={section}>
        {section === "m2" ? (
          <M2DeskFullView lang={lang} payload={m2.payload} loading={m2.loading} />
        ) : section === "liquidity" ? (
          <LiquidityCotFullView
            lang={lang}
            liquidity={liq.liquidity}
            cot={liq.cot}
            auctions={liq.auctions}
            loading={liq.loading}
          />
        ) : section === "rates" ? (
          <SovereignRatesDesk lang={lang} active={active} />
        ) : section === "freight" ? (
          <FreightSupplyDesk lang={lang} active={active} />
        ) : (
          <InstitutionalMacroFullView lang={lang} payload={macro.payload} loading={macro.loading} />
        )}
      </div>
    </section>
  );
}
