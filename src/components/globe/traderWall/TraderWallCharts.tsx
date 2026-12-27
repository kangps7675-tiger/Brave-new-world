"use client";

import { memo, useMemo } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { StockTickerItem } from "@/lib/stockTickers";
import { quoteStatusOf } from "@/lib/quoteStatus";
import { QuoteStatusBadge } from "@/components/globe/markets/QuoteStatusBadge";
import type { TraderWallHistoryEntry } from "@/components/globe/traderWall/useTraderWallQuotes";
import {
  TRADER_WALL_GROUPS,
  buildWallChartGeometry,
  formatWallChangePct,
  formatWallPrice,
  sparklineToPoints,
  wallQuoteTone,
  withLivePrice,
  type TraderWallChartRow,
  type TraderWallGroupId,
  type TraderWallPanel,
  type WallChartGeometry,
} from "@/lib/traderWall";

/**
 * 중앙 상단 2×2 차트월 — 화면의 주인공.
 *
 *  - 각 행은 `/api/stock-tickers/history?symbol=…&timeframe=1D`(15분 봉)로 선+면 차트를 그리고,
 *    이력이 아직 없거나 모자라면 `/api/stock-tickers`의 일봉 스파크라인으로 대신한다.
 *  - 오른쪽 배지: 현재가·전일 대비 등락률(상승 초록 · 하락 빨강) + 기존 `QuoteStatusBadge`
 *    (실시간/지연/휴장). 값이 없으면 「미확인」, 심볼 자체가 없으면 「데이터 없음」.
 *  - 2026-12-27 필성 지시(「히어로 자산은 실시간으로 등락해야해 ... 오를 땐 초록, 내릴 땐 빨강」):
 *    선·가격·등락 배지·은은한 배경 틴트가 모두 **실제 시세 등락률**(`changePercent`, 전일 대비)을 따라
 *    즉시 초록/빨강으로 바뀐다. 30초 폴링으로 값이 바뀐 행만 다시 그린다(랜덤 깜빡임 0).
 *  - 묶음 전환 칩: `핵심 4분할` ↔ `글로벌 지수`(미국·아시아·중국·유럽·미국 선물).
 *  - 행은 `memo` — 시세 폴링으로 바뀐 행만 다시 그린다(값이 같은 행은 props 객체가 같다).
 */

const FOCUS_RING =
  "focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-[-1px] focus-visible:outline-cv-amber";

const CHART_W = 180;
const CHART_H = 44;

function chartStroke(tone: "up" | "down" | "flat" | "none", geometry: WallChartGeometry | null): string {
  if (tone === "up") return "#34d399";
  if (tone === "down") return "#ef4444";
  if (tone === "flat") return "#64748b";
  if (geometry && geometry.last !== geometry.first) return geometry.last > geometry.first ? "#34d399" : "#ef4444";
  return "#64748b";
}

function WallSparkline({
  geometry,
  stroke,
  fillId,
}: {
  geometry: WallChartGeometry | null;
  stroke: string;
  fillId: string;
}) {
  if (!geometry) {
    return (
      <span
        aria-hidden
        data-wall-chart-none
        className="flex h-full min-h-[1.8rem] w-full items-center justify-center font-mono text-micro text-cv-termMuted"
      >
        —
      </span>
    );
  }
  return (
    <svg
      viewBox={`0 0 ${geometry.width} ${geometry.height}`}
      preserveAspectRatio="none"
      aria-hidden
      data-wall-chart-svg
      className="block h-full w-full"
    >
      <defs>
        <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.26" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <path d={geometry.areaPath} fill={`url(#${fillId})`} stroke="none" />
      <line
        x1="0"
        x2={geometry.width}
        y1={geometry.baselineY}
        y2={geometry.baselineY}
        stroke="#64748b"
        strokeOpacity="0.4"
        strokeWidth="1"
        strokeDasharray="2 3"
        vectorEffect="non-scaling-stroke"
      />
      <path
        d={geometry.linePath}
        fill="none"
        stroke={stroke}
        strokeWidth="1.5"
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

const TraderWallChartRowView = memo(function TraderWallChartRowView({
  lang,
  row,
  ticker,
  historyEntry,
  compact,
  onSelectSymbol,
}: {
  lang: LabelLanguage;
  row: TraderWallChartRow;
  ticker: StockTickerItem | undefined;
  historyEntry: TraderWallHistoryEntry | undefined;
  compact: boolean;
  onSelectSymbol?: (symbol: string) => void;
}) {
  const en = lang === "en";
  const label = en ? row.labelEn : row.labelKo;
  const sub = en ? row.substituteEn : row.substituteKo;
  const note = en ? row.noteEn : row.noteKo;

  const points = useMemo(() => {
    const payload = historyEntry?.payload;
    if (historyEntry?.status === "ready" && payload?.ok && payload.points.length >= 2) {
      return withLivePrice(payload.points, ticker?.price);
    }
    const spark = withLivePrice(sparklineToPoints(ticker?.sparkline), ticker?.price);
    return spark.length >= 2 ? spark : [];
  }, [historyEntry?.status, historyEntry?.payload, ticker?.price, ticker?.sparkline]);

  const geometry = useMemo(
    () => (points.length >= 2 ? buildWallChartGeometry(points, CHART_W, CHART_H, 2) : null),
    [points],
  );

  const hasSymbol = Boolean(row.symbol);
  const changePercent = ticker && !ticker.stale ? ticker.changePercent : null;
  const tone = wallQuoteTone(changePercent);
  const stroke = chartStroke(tone, geometry);
  const status = ticker ? quoteStatusOf(ticker) : null;
  const priceText = !hasSymbol
    ? en
      ? "No data"
      : "데이터 없음"
    : ticker
      ? formatWallPrice(ticker.price, row.unit)
      : en
        ? "Unverified"
        : "미확인";
  const changeText = !hasSymbol || !ticker ? "—" : formatWallChangePct(changePercent);
  /* 등락 배지·가격·행 배경 틴트 — 상승 초록 / 하락 빨강 / 평면·없음 중립 */
  const changeBadgeClass =
    tone === "up"
      ? "border-cv-up/50 bg-cv-up/10 text-cv-up"
      : tone === "down"
        ? "border-cv-down/50 bg-cv-down/10 text-cv-down"
        : "border-transparent bg-transparent text-cv-termMuted";
  const priceToneClass =
    tone === "up"
      ? "text-cv-up"
      : tone === "down"
        ? "text-cv-down"
        : !hasSymbol || !ticker || ticker.price == null
          ? "text-cv-termMuted"
          : "text-cv-termText";
  const rowTintClass =
    tone === "up" ? "bg-cv-up/5" : tone === "down" ? "bg-cv-down/5" : "";
  const titleNote = note ? ` — ${note}` : "";
  const canSelect = Boolean(row.symbol && onSelectSymbol);
  const fillId = `trader-wall-area-${row.id}`;

  const body = (
    <span className="flex min-w-0 flex-1 items-stretch gap-1.5 px-1.5 py-1">
      <span className="flex w-[5.4rem] shrink-0 flex-col justify-center gap-0.5">
        <span className="flex items-center gap-1">
          <span className="truncate font-mono text-micro font-bold leading-tight text-cv-termText">{label}</span>
          {sub ? (
            <span
              data-wall-substitute
              className="shrink-0 rounded-[1px] border border-cv-amber/50 px-0.5 font-mono text-micro leading-tight text-cv-amberText"
            >
              {sub}
            </span>
          ) : null}
        </span>
        {row.symbol ? (
          <span className="truncate font-mono text-micro leading-none text-cv-termMuted">{row.symbol}</span>
        ) : (
          <span className="font-mono text-micro leading-none text-cv-termMuted">{en ? "not in API" : "API에 없음"}</span>
        )}
      </span>

      <span
        data-wall-chart
        className={`min-w-0 flex-1 ${compact ? "h-10" : "h-full min-h-[2rem]"}`}
      >
        <WallSparkline geometry={geometry} stroke={stroke} fillId={fillId} />
      </span>

      <span className="flex w-[6.7rem] shrink-0 flex-col items-end justify-center gap-0.5 text-right">
        <span
          data-wall-price
          className={`font-mono text-meta font-bold leading-tight tabular-nums transition-colors duration-300 motion-reduce:transition-none ${priceToneClass}`}
        >
          {priceText}
        </span>
        <span className="flex items-center justify-end gap-1">
          <span
            data-wall-change
            data-wall-tone={tone}
            className={`rounded-[2px] border px-1 py-0.5 font-mono text-micro font-bold leading-none tabular-nums transition-colors duration-300 motion-reduce:transition-none ${changeBadgeClass}`}
          >
            {changeText}
          </span>
          {status ? <QuoteStatusBadge status={status} lang={lang} /> : null}
        </span>
      </span>
    </span>
  );

  return (
    <li
      data-wall-row={row.id}
      data-wall-symbol={row.symbol ?? ""}
      data-wall-missing={hasSymbol ? undefined : "1"}
      data-wall-tint={tone}
      title={`${label}${row.symbol ? ` · ${row.symbol}` : ""}${titleNote}`}
      className={`min-w-0 flex-1 border-b border-cv-termLine/50 transition-colors duration-300 last:border-b-0 motion-reduce:transition-none ${
        compact ? "" : "flex min-h-0"
      } ${rowTintClass} ${
        canSelect ? "cursor-pointer hover:bg-cv-termPanel/60" : ""
      }`}
    >
      {canSelect && row.symbol ? (
        <button
          type="button"
          onClick={() => onSelectSymbol?.(row.symbol!)}
          aria-label={`${label} ${row.symbol}, ${priceText}, ${changeText} — ${en ? "open chart detail" : "차트 상세 열기"}`}
          className={`flex w-full min-w-0 flex-1 items-stretch text-left ${FOCUS_RING}`}
        >
          {body}
        </button>
      ) : (
        <span className="flex w-full min-w-0 flex-1 items-stretch">{body}</span>
      )}
    </li>
  );
});

const TraderWallChartPanelView = memo(function TraderWallChartPanelView({
  lang,
  panel,
  tickers,
  history,
  compact,
  onSelectSymbol,
}: {
  lang: LabelLanguage;
  panel: TraderWallPanel;
  tickers: ReadonlyMap<string, StockTickerItem>;
  history: ReadonlyMap<string, TraderWallHistoryEntry>;
  compact: boolean;
  onSelectSymbol?: (symbol: string) => void;
}) {
  const en = lang === "en";
  return (
    <section
      data-wall-panel={panel.id}
      aria-label={en ? panel.titleEn : panel.titleKo}
      className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-[2px] border border-cv-termLine bg-cv-termBg"
    >
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-cv-termLine bg-cv-termPanel px-2 py-1">
        <h2 className="truncate font-mono text-micro font-bold uppercase tracking-[0.1em] text-cv-amberText">
          {en ? panel.titleEn : panel.titleKo}
        </h2>
      </header>
      <ul className={`flex min-h-0 flex-1 flex-col ${compact ? "" : "divide-y-0"}`}>
        {panel.rows.map((row) => (
          <TraderWallChartRowView
            key={row.id}
            lang={lang}
            row={row}
            ticker={row.symbol ? tickers.get(row.symbol) : undefined}
            historyEntry={row.symbol ? history.get(row.symbol) : undefined}
            compact={compact}
            onSelectSymbol={onSelectSymbol}
          />
        ))}
      </ul>
    </section>
  );
});

export const TraderWallCharts = memo(function TraderWallCharts({
  lang,
  group,
  panels,
  onGroupChange,
  tickers,
  history,
  compact = false,
  onSelectSymbol,
}: {
  lang: LabelLanguage;
  group: TraderWallGroupId;
  panels: readonly TraderWallPanel[];
  onGroupChange: (group: TraderWallGroupId) => void;
  tickers: ReadonlyMap<string, StockTickerItem>;
  history: ReadonlyMap<string, TraderWallHistoryEntry>;
  compact?: boolean;
  onSelectSymbol?: (symbol: string) => void;
}) {
  const en = lang === "en";
  return (
    <section
      data-trader-wall-charts
      data-wall-group={group}
      aria-label={en ? "Live chart wall" : "실시간 차트 월"}
      className={`flex min-w-0 flex-col rounded-[2px] border border-cv-termLine bg-cv-termBg ${
        compact ? "" : "min-h-0 flex-[1.2] overflow-hidden"
      }`}
    >
      <header className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 border-b border-cv-termLine bg-cv-termPanel px-2 py-1">
        <h2 className="font-mono text-micro font-bold uppercase tracking-[0.12em] text-cv-termText">
          {group === "global" ? (en ? "Global indices" : "글로벌 지수") : en ? "Chart wall · 2×2" : "차트 월 · 2×2"}
        </h2>
        <div role="group" aria-label={en ? "Chart wall group" : "차트 월 묶음"} className="ml-auto flex items-center gap-1">
          {TRADER_WALL_GROUPS.map((g) => {
            const active = g.id === group;
            return (
              <button
                key={g.id}
                type="button"
                data-wall-group-chip={g.id}
                aria-pressed={active}
                onClick={() => onGroupChange(g.id)}
                className={`rounded-[2px] border px-1.5 py-0.5 font-mono text-micro font-semibold leading-none transition motion-reduce:transition-none ${FOCUS_RING} ${
                  active
                    ? "border-cv-amber bg-cv-amber/15 text-cv-amberText"
                    : "border-cv-termLine bg-cv-termBg text-cv-termMuted hover:border-cv-amber/60 hover:text-cv-termText"
                }`}
              >
                {en ? g.labelEn : g.labelKo}
              </button>
            );
          })}
        </div>
      </header>

      <div
        data-wall-panel-grid
        className={`min-h-0 min-w-0 gap-1 p-1 ${
          compact ? "grid grid-cols-1" : "grid flex-1 grid-cols-2 grid-rows-2"
        }`}
      >
        {panels.map((panel) => (
          <TraderWallChartPanelView
            key={panel.id}
            lang={lang}
            panel={panel}
            tickers={tickers}
            history={history}
            compact={compact}
            onSelectSymbol={onSelectSymbol}
          />
        ))}
      </div>
    </section>
  );
});
