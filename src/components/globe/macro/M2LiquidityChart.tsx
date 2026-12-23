"use client";

import { useState } from "react";
import { DESK_LABEL, DESK_NUM } from "@/components/globe/desk/DeskPanel";
import { ChartTimeframeSelector } from "@/components/globe/charts/ChartTimeframeSelector";
import {
  DEFAULT_MACRO_TIMEFRAME,
  chartTimeframeLabel,
  dataSpanMsFromDates,
  slicePointsByTimeframeDate,
  type ChartTimeframeKey,
} from "@/lib/chartRanges";
import { useM2Liquidity } from "@/components/globe/macro/useM2Liquidity";
import { sparklinePoints } from "@/lib/breakingMarketLink";
import {
  M2_SERIES_URL,
  yoySparklineFromSeries,
  type M2LiquidityPayload,
  type M2SeriesPoint,
} from "@/lib/m2Liquidity";
import { areaChartGeometry, type AreaChartGeometry } from "@/lib/orderbookChart";
import type { LabelLanguage } from "@/lib/layerPrefs";

/**
 * M2 통화량 유동성 — 미 연준 공식 통계(M2 통화량, FRED M2SL)의 최신 조 달러·YoY·3개월 연환산을 터미널 영역 그래프로.
 *
 * 위 칸은 접히는 한 줄(요약: `$23.53T · YoY +4.4%`), 펼치면 24개월 영역 그래프와
 * YoY 보조 스파크라인이 나온다. 주간 WM2NS는 받았을 때만 한 줄 덧붙인다.
 * 자료를 못 받으면 값을 지어내지 않고 「자료를 받지 못했습니다」로 비워 둔다.
 */

export const M2_CHART_VIEWBOX = { width: 300, height: 84 } as const;

const UP = "#34d399";
const DOWN = "#ef4444";
const AMBER = "#f59e0b";
const MUTED = "#64748b";

const M2_PAD = { padLeft: 4, padRight: 42, padTop: 8, padBottom: 12 } as const;

export function formatM2Trillion(valueTrillion: number): string {
  return `$${valueTrillion.toFixed(2)}T`;
}

export function formatM2SignedPct(pct: number | null | undefined): string {
  if (pct == null || !Number.isFinite(pct)) return "—";
  const abs = Math.abs(pct).toFixed(1);
  if (Math.abs(pct) < 0.05) return `0.0%`;
  return `${pct > 0 ? "+" : "-"}${abs}%`;
}

export function formatM2Month(isoDate: string): string {
  return /^\d{4}-\d{2}/.test(isoDate) ? isoDate.slice(0, 7) : isoDate;
}

/** 최근 24점 시리즈 → 영역 그래프 좌표. 점이 2개 미만이면 null. */
export function m2ChartGeometry(
  series: readonly M2SeriesPoint[],
  options: { width?: number; height?: number } = {},
): AreaChartGeometry | null {
  return areaChartGeometry(
    series.map((point) => point.valueTrillion),
    {
      width: options.width ?? M2_CHART_VIEWBOX.width,
      height: options.height ?? M2_CHART_VIEWBOX.height,
      ...M2_PAD,
      labels: series.map((point) => point.date),
    },
  );
}

export type M2LiquidityChartBodyProps = {
  lang: LabelLanguage;
  payload: M2LiquidityPayload | null;
  loading?: boolean;
  open: boolean;
  onToggle: () => void;
  /** 「전체 창」 — 큰 창의 M2 데스크를 연다 */
  onOpenFull?: () => void;
};

/** 받은 값만 그리는 몸통 — 테스트가 고정 자료로 접힌·펼친 모습을 직접 그려 본다 */
export function M2LiquidityChartBody({
  lang,
  payload,
  loading = false,
  open,
  onToggle,
  onOpenFull,
}: M2LiquidityChartBodyProps) {
  const en = lang === "en";
  const ok = !!payload && payload.ok && payload.latest != null && payload.series.length >= 2;
  const yoyTone =
    payload?.yoyPct == null ? MUTED : payload.yoyPct >= 0 ? UP : DOWN;

  let summaryText: string;
  if (loading && !payload) {
    summaryText = en ? "loading…" : "불러오는 중…";
  } else if (ok && payload?.latest) {
    summaryText = `${formatM2Trillion(payload.latest.valueTrillion)} · YoY ${formatM2SignedPct(payload.yoyPct)}`;
  } else {
    summaryText = en ? "data n/a" : "자료 없음";
  }

  return (
    <section
      aria-label={en ? "M2 money supply liquidity" : "M2 통화량 유동성"}
      data-m2-liquidity
      className="border-t border-cv-termLine/30"
    >
      <div className="flex items-center gap-1.5 bg-cv-termPanel/40 px-2.5 py-1.5 transition hover:bg-cv-termPanel/50">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          data-m2-toggle
          className="flex min-w-0 flex-1 items-center gap-1.5 text-left focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus"
        >
          <span className={`min-w-0 shrink-0 ${DESK_LABEL}`}>{en ? "M2 liquidity" : "M2 유동성"}</span>
          <span
            data-m2-summary
            className={`${DESK_NUM} ml-auto min-w-0 truncate text-micro`}
            style={{ color: ok ? yoyTone : "#64748b" }}
          >
            {summaryText}
          </span>
          <span aria-hidden className="shrink-0 font-mono text-micro text-cv-termMuted">
            {open ? "▾" : "▸"}
          </span>
        </button>
        {onOpenFull ? (
          <button
            type="button"
            onClick={onOpenFull}
            data-m2-full-open
            aria-haspopup="dialog"
            title={en ? "Open the full M2 desk" : "M2 데스크 전체 창 열기"}
            className="shrink-0 rounded-[2px] border border-cv-termLine bg-cv-termBg px-1.5 py-0.5 font-mono text-micro leading-none text-cv-text2 transition hover:border-cv-amber/60 hover:text-cv-amberText focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
          >
            {en ? "Full view ↗" : "전체 창"}
          </button>
        ) : null}
      </div>

      {open ? (
        <div className="px-2.5 pb-2 pt-1.5" data-m2-body>
          {loading && !payload ? (
            <p className="text-micro text-cv-termMuted" data-m2-loading>
              {en ? "Loading M2 liquidity…" : "M2 유동성을 불러오는 중…"}
            </p>
          ) : !ok || !payload || !payload.latest ? (
            <p className="text-micro leading-snug text-cv-termMuted" data-m2-missing>
              {en
                ? "M2 data was not received — left blank. No values are filled in."
                : "M2 자료를 받지 못했습니다 — 비워 둡니다. 값을 지어내지 않습니다."}
            </p>
          ) : (
            <M2LiquidityContent en={en} payload={payload} />
          )}
        </div>
      ) : null}
    </section>
  );
}

function M2LiquidityContent({ en, payload }: { en: boolean; payload: M2LiquidityPayload }) {
  const lang = en ? "en" : "ko";
  const [timeframe, setTimeframe] = useState<ChartTimeframeKey>(DEFAULT_MACRO_TIMEFRAME);
  const latest = payload.latest!;
  /** 기간 10단 그래프용 — 10년 월간 관측이 있으면 그걸, 없으면 24개월 계열을 쓴다 */
  const history =
    payload.longSeries && payload.longSeries.length >= payload.series.length
      ? payload.longSeries
      : payload.series;
  const sliced = slicePointsByTimeframeDate(history, timeframe);
  const shown = sliced.length >= 2 ? sliced : history;
  const spanMs = dataSpanMsFromDates(history.map((point) => point.date));
  const tfLabel = chartTimeframeLabel(timeframe, lang);
  const geometry = m2ChartGeometry(shown);
  const yoySpark = yoySparklineFromSeries(payload.series);
  const yoyPts = yoySpark.length >= 2 ? sparklinePoints(yoySpark, 46, 14, 1.5) : null;
  const stroke = payload.yoyPct == null ? MUTED : payload.yoyPct >= 0 ? UP : DOWN;
  const yoyTone = payload.yoyPct == null ? "text-cv-termMuted" : payload.yoyPct >= 0 ? "text-cv-up" : "text-cv-down";
  const firstDate = shown[0]?.date ?? "";
  const lastDate = shown[shown.length - 1]?.date ?? latest.date;

  return (
    <>
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span data-m2-latest className={`${DESK_NUM} text-meta font-semibold text-cv-termText`}>
          {formatM2Trillion(latest.valueTrillion)}
        </span>
        <span data-m2-yoy className={`${DESK_NUM} text-micro font-bold ${yoyTone}`}>
          YoY {formatM2SignedPct(payload.yoyPct)}
        </span>
        <span data-m2-impulse className={`${DESK_NUM} text-micro text-cv-text2`}>
          {en ? "3M ann." : "3개월 연환산"} {formatM2SignedPct(payload.impulse3mAnnualizedPct)}
        </span>
        <span className={`${DESK_NUM} ml-auto text-micro text-cv-termMuted`} data-m2-asof>
          {formatM2Month(latest.date)}
        </span>
      </div>

      <div className="mt-1.5" data-m2-timeframe-row>
        <ChartTimeframeSelector
          cadence="monthly"
          value={timeframe}
          onChange={setTimeframe}
          lang={lang}
          dataSpanMs={spanMs}
        />
      </div>

      {geometry ? (
        <svg
          data-m2-chart
          data-m2-timeframe={timeframe}
          viewBox={`0 0 ${M2_CHART_VIEWBOX.width} ${M2_CHART_VIEWBOX.height}`}
          width="100%"
          height={M2_CHART_VIEWBOX.height}
          role="img"
          aria-label={
            en
              ? `US M2 money stock, ${tfLabel} (${shown.length} monthly points), latest ${formatM2Trillion(latest.valueTrillion)}`
              : `미국 M2 통화량 ${tfLabel} 추이 (월간 ${shown.length}점), 최신 ${formatM2Trillion(latest.valueTrillion)}`
          }
          className="mt-1 block overflow-visible"
        >
          <defs>
            <linearGradient id="m2-liquidity-area-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={stroke} stopOpacity="0.28" />
              <stop offset="100%" stopColor={stroke} stopOpacity="0.02" />
            </linearGradient>
          </defs>
          <line
            x1={geometry.plot.left}
            x2={geometry.plot.right}
            y1={geometry.plot.top}
            y2={geometry.plot.top}
            stroke="#1e293b"
            strokeWidth="1"
            strokeDasharray="2 2"
          />
          <line
            x1={geometry.plot.left}
            x2={geometry.plot.right}
            y1={geometry.plot.bottom}
            y2={geometry.plot.bottom}
            stroke="#1e293b"
            strokeWidth="1"
            strokeDasharray="2 2"
          />
          <path d={geometry.areaPath} fill="url(#m2-liquidity-area-fill)" data-m2-area />
          <path
            d={geometry.linePath}
            fill="none"
            stroke={stroke}
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            data-m2-line
          />
          <circle cx={geometry.last.x} cy={geometry.last.y} r="2" fill={stroke} />
          <text
            x={geometry.plot.left + 1}
            y={geometry.plot.top + 8}
            fill="#64748b"
            fontSize="8"
            fontFamily="ui-monospace, SFMono-Regular, monospace"
          >
            {formatM2Trillion(geometry.dataMax)}
          </text>
          <text
            x={geometry.plot.left + 1}
            y={geometry.plot.bottom - 2}
            fill="#64748b"
            fontSize="8"
            fontFamily="ui-monospace, SFMono-Regular, monospace"
          >
            {formatM2Trillion(geometry.dataMin)}
          </text>
          <text
            x={M2_CHART_VIEWBOX.width - 1}
            y={Math.min(Math.max(geometry.last.y + 3, geometry.plot.top + 8), geometry.plot.bottom)}
            textAnchor="end"
            fill={stroke}
            fontSize="8"
            fontWeight="700"
            fontFamily="ui-monospace, SFMono-Regular, monospace"
          >
            {formatM2Trillion(latest.valueTrillion)}
          </text>
          <text
            x={geometry.plot.left}
            y={M2_CHART_VIEWBOX.height - 2}
            fill="#64748b"
            fontSize="7"
            fontFamily="ui-monospace, SFMono-Regular, monospace"
          >
            {formatM2Month(firstDate)}
          </text>
          <text
            x={geometry.plot.right}
            y={M2_CHART_VIEWBOX.height - 2}
            textAnchor="end"
            fill="#64748b"
            fontSize="7"
            fontFamily="ui-monospace, SFMono-Regular, monospace"
          >
            {formatM2Month(lastDate)}
          </text>
        </svg>
      ) : null}

      <div className="mt-1 flex items-center gap-1.5" data-m2-yoy-row>
        <span className={DESK_LABEL}>{en ? "YoY %" : "전년 대비 %"}</span>
        {yoyPts ? (
          <svg width={46} height={14} viewBox="0 0 46 14" className="shrink-0" aria-hidden data-m2-yoy-spark>
            <polyline
              fill="none"
              stroke={AMBER}
              strokeWidth="1.3"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={yoyPts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")}
            />
          </svg>
        ) : null}
        {payload.yoyBase ? (
          <span className={`${DESK_NUM} ml-auto whitespace-nowrap text-micro text-cv-termMuted`} data-m2-yoy-base>
            {en ? "base" : "기준"} {formatM2Month(payload.yoyBase.date)} {formatM2Trillion(payload.yoyBase.valueBn / 1000)}
          </span>
        ) : null}
      </div>

      {payload.weekly.ok && payload.weekly.latestTrillion != null ? (
        <p className="mt-1 flex flex-wrap items-baseline gap-x-1.5 font-mono text-micro" data-m2-weekly>
          <span className={DESK_LABEL}>{en ? "Weekly M2" : "주간 M2"}</span>
          <span className={`${DESK_NUM} text-cv-text2`}>{formatM2Trillion(payload.weekly.latestTrillion)}</span>
          <span className={`${DESK_NUM} text-cv-termMuted`}>{payload.weekly.latestDate}</span>
          {payload.weekly.weeklyChangeBn != null ? (
            <span className={`${DESK_NUM} text-cv-termMuted`}>
              {en ? "wk" : "전주"} {payload.weekly.weeklyChangeBn > 0 ? "+" : ""}
              {payload.weekly.weeklyChangeBn.toFixed(1)}B
            </span>
          ) : null}
        </p>
      ) : null}

      <p className="mt-1 text-micro leading-snug text-cv-termMuted">
        {en
          ? "US Federal Reserve (M2 Money Supply) monthly, by observation month. Released with a lag of several weeks. 3M ann. = (latest ÷ three months earlier)^4 − 1."
          : "미 연준 공식 통계 (M2 통화량) 월간, 관측월 기준. 발표는 몇 주 늦습니다. 3개월 연환산 = (최신 ÷ 3개월 전)^4 − 1."}{" "}
        <a
          href={M2_SERIES_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="underline decoration-dotted underline-offset-2 hover:text-cv-termText"
          data-m2-source
        >
          {en ? "US Federal Reserve Source ↗" : "미 연준(세인트루이스 연은) 원문 ↗"}
        </a>
      </p>
    </>
  );
}

export function M2LiquidityChart({
  lang,
  /** 첫 화면에는 접어 둔다 — 펼칠 때만 자료를 받는다(2026-12-19 첫 화면 경량화) */
  defaultOpen = false,
  onOpenFull,
}: {
  lang: LabelLanguage;
  defaultOpen?: boolean;
  onOpenFull?: () => void;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const { payload, loading } = useM2Liquidity(open);
  return (
    <M2LiquidityChartBody
      lang={lang}
      payload={payload}
      loading={loading}
      open={open}
      onToggle={() => setOpen((value) => !value)}
      onOpenFull={onOpenFull}
    />
  );
}
