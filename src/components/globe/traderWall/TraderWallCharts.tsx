"use client";

import { memo, useMemo } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { StockTickerItem } from "@/lib/stockTickers";
import { quoteStatusOf } from "@/lib/quoteStatus";
import { QuoteStatusBadge } from "@/components/globe/markets/QuoteStatusBadge";
import type { TraderWallHistoryEntry } from "@/components/globe/traderWall/useTraderWallQuotes";
import {
  buildWallCandleGeometry,
  formatCandleTimeKst,
  previousCloseFrom,
  toWallCandles,
  withLiveCandle,
  yieldSpreadBp,
  type WallCandle,
} from "@/lib/wallCandles";
import {
  TRADER_WALL_GROUPS,
  formatWallChangePct,
  formatWallPrice,
  sparklineToPoints,
  wallQuoteTone,
  type TraderWallChartRow,
  type TraderWallGroupId,
  type TraderWallPanel,
} from "@/lib/traderWall";

/**
 * 중앙 상단 봉 차트 격자 — 화면의 주인공.
 *
 *  - 2026-12-27 필성 「트레이딩뷰 상단 차트는 레이어가 아니라 저렇게 막대형으로」: 선·면 대신 봉(캔들)으로 그린다.
 *    각 칸은 `/api/stock-tickers/history?symbol=…&timeframe=1D`(15분 봉)의 실제 시가·고가·저가·종가로 봉을 세운다.
 *    시가·고가·저가가 없는 응답이면 「종가 막대」(직전 종가 → 종가)로 두고 칸에 그 사실을 적는다(`wallCandles.ts`).
 *    이력이 아예 없으면 `/api/stock-tickers`의 일봉 스파크라인으로 같은 종가 막대를 그린다.
 *  - 배치: 핵심 12칸(나스닥100 선물·SOX·VIX·달러·금·WTI·브렌트·미 10년·2년·5년·BTC·ETH)을 6×2 격자로,
 *    글로벌 지수는 7×2 격자로. 머리에는 이름·심볼·현재가·전일 대비 등락률(상승 초록·하락 빨강)·`QuoteStatusBadge`.
 *  - 봉 위에는 전일 종가 점선(현재가와 등락률로 거꾸로 구한 값, 범위 안일 때만)과 마지막 값 가로선을 긋는다.
 *  - 미 10년 칸에는 2년물이 있으면 장단기 금리차(2s10s, bp)를 같이 적는다.
 *  - 생김새는 IBM Carbon 터미널 말투(2px 모서리·1px 헤어라인·등폭 숫자·불투명 먹색). 남의 차트 위젯·로고·색을 쓰지 않는다.
 *  - 칸은 `memo` — 시세 폴링으로 값이 바뀐 칸만 다시 그린다.
 */

const FOCUS_RING =
  "focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-[-1px] focus-visible:outline-cv-amber";

const CANDLE_W = 240;
const CANDLE_H = 72;

function WallCandleChart({
  candles,
  prevClose,
  unit,
  lang,
}: {
  candles: readonly WallCandle[];
  prevClose: number | null;
  unit?: "%";
  lang: LabelLanguage;
}) {
  const en = lang === "en";
  const geometry = useMemo(
    () => buildWallCandleGeometry(candles, CANDLE_W, CANDLE_H, { pad: 3, gapRatio: 0.28, prevClose }),
    [candles, prevClose],
  );
  if (geometry.candles.length < 2) {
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
      data-wall-chart-svg
      data-wall-candles={geometry.candles.length}
      data-wall-candle-derived={geometry.derivedCount > 0 ? geometry.derivedCount : undefined}
      viewBox={`0 0 ${CANDLE_W} ${CANDLE_H}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={en ? `${geometry.candles.length} candles` : `봉 ${geometry.candles.length}개`}
      className="block h-full w-full"
    >
      {geometry.prevCloseY != null ? (
        <line
          data-wall-prev-close
          x1={0}
          x2={CANDLE_W}
          y1={geometry.prevCloseY}
          y2={geometry.prevCloseY}
          className="stroke-cv-termMuted"
          strokeWidth={1}
          strokeDasharray="3 3"
          vectorEffect="non-scaling-stroke"
        />
      ) : null}
      {geometry.candles.map((candle) => {
        const toneClass =
          candle.tone === "up" ? "fill-cv-up stroke-cv-up" : candle.tone === "down" ? "fill-cv-down stroke-cv-down" : "fill-cv-termText3 stroke-cv-termText3";
        const fmt = (value: number) => formatWallPrice(value, unit);
        return (
          <g key={candle.t} data-wall-candle={candle.tone} className={toneClass}>
            <title>
              {`${formatCandleTimeKst(candle.t)} KST · ${en ? "O" : "시"} ${fmt(candle.o)} · ${en ? "H" : "고"} ${fmt(candle.h)} · ${en ? "L" : "저"} ${fmt(candle.l)} · ${en ? "C" : "종"} ${fmt(candle.c)}${
                candle.derived ? (en ? " · close-only bar" : " · 종가 막대") : ""
              }`}
            </title>
            <line
              x1={candle.cx}
              x2={candle.cx}
              y1={candle.wickTop}
              y2={candle.wickBottom}
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
            <rect x={candle.x} y={candle.bodyTop} width={candle.width} height={candle.bodyHeight} strokeWidth={0} />
          </g>
        );
      })}
      {geometry.lastY != null ? (
        <line
          data-wall-last-line
          x1={0}
          x2={CANDLE_W}
          y1={geometry.lastY}
          y2={geometry.lastY}
          className="stroke-cv-amber/60"
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
        />
      ) : null}
    </svg>
  );
}

export const TraderWallChartTile = memo(function TraderWallChartTile({
  lang,
  row,
  ticker,
  historyEntry,
  compact,
  onSelectSymbol,
  spreadBp,
}: {
  lang: LabelLanguage;
  row: TraderWallChartRow;
  ticker: StockTickerItem | undefined;
  historyEntry: TraderWallHistoryEntry | undefined;
  compact: boolean;
  onSelectSymbol?: (symbol: string) => void;
  /** 미 10년 칸 — 장단기 금리차(bp) */
  spreadBp?: number | null;
}) {
  const en = lang === "en";
  const label = en ? row.labelEn : row.labelKo;
  const sub = en ? row.substituteEn : row.substituteKo;
  const note = en ? row.noteEn : row.noteKo;

  /** 봉 — 15분 봉이 있으면 그것, 없으면 일봉 스파크라인의 종가 막대. 현재가는 마지막 봉 종가에만 반영 */
  const candles: WallCandle[] = useMemo(() => {
    const payload = historyEntry?.payload;
    if (historyEntry?.status === "ready" && payload?.ok && payload.points.length >= 2) {
      return withLiveCandle(toWallCandles(payload.points), ticker?.price);
    }
    return withLiveCandle(toWallCandles(sparklineToPoints(ticker?.sparkline)), ticker?.price);
  }, [historyEntry?.status, historyEntry?.payload, ticker?.price, ticker?.sparkline]);

  const hasSymbol = Boolean(row.symbol);
  const changePercent = ticker && !ticker.stale ? ticker.changePercent : null;
  const tone = wallQuoteTone(changePercent);
  const status = ticker ? quoteStatusOf(ticker) : null;
  const prevClose = previousCloseFrom(ticker?.price, changePercent);
  const priceText = !hasSymbol
    ? en
      ? "No data"
      : "데이터 없음"
    : ticker && ticker.price != null
      ? formatWallPrice(ticker.price, row.unit)
      : en
        ? "Unverified"
        : "미확인";
  const changeText = !hasSymbol || !ticker ? "—" : formatWallChangePct(changePercent);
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
  const titleNote = note ? ` — ${note}` : "";
  /* 칸 바탕 — 전일 대비로 아주 옅게(상승 초록 · 하락 빨강) */
  const rowTintClass = tone === "up" ? "bg-cv-up/5" : tone === "down" ? "bg-cv-down/5" : "bg-cv-termBg";
  const canSelect = Boolean(row.symbol && onSelectSymbol);
  const derivedOnly = candles.length > 0 && candles.every((candle) => candle.derived);

  const body = (
    <span className="flex h-full min-h-0 w-full min-w-0 flex-col">
      <span className="flex min-w-0 shrink-0 items-start justify-between gap-1 px-1.5 pt-1">
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="flex min-w-0 items-center gap-1">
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
          <span className="truncate font-mono text-micro leading-none text-cv-termMuted">
            {row.symbol ?? (en ? "not in API" : "API에 없음")}
            {derivedOnly ? (en ? " · close bars" : " · 종가 막대") : ""}
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-0.5 text-right">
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
      <span data-wall-chart className={`min-h-0 w-full flex-1 px-1 pb-1 pt-0.5 ${compact ? "h-14" : "min-h-[2.4rem]"}`}>
        <WallCandleChart candles={candles} prevClose={prevClose} unit={row.unit} lang={lang} />
      </span>
      {spreadBp != null ? (
        <span
          data-wall-spread
          className="shrink-0 border-t border-cv-termLine/60 px-1.5 py-0.5 font-mono text-micro leading-none tabular-nums text-cv-termText2"
        >
          {en ? "2s10s" : "장단기차 2s10s"}{" "}
          <span className={spreadBp < 0 ? "text-cv-down" : "text-cv-termText"}>
            {spreadBp > 0 ? "+" : ""}
            {spreadBp} bp
          </span>
        </span>
      ) : null}
    </span>
  );

  return (
    <li
      data-wall-row={row.id}
      data-wall-symbol={row.symbol ?? ""}
      data-wall-missing={hasSymbol ? undefined : "1"}
      data-wall-tint={tone}
      title={`${label}${row.symbol ? ` · ${row.symbol}` : ""}${titleNote}`}
      className={`flex min-h-0 min-w-0 overflow-hidden rounded-[2px] border border-cv-termLine ${rowTintClass} transition-colors duration-300 motion-reduce:transition-none ${
        canSelect ? "cursor-pointer hover:border-cv-amber/50 hover:bg-cv-termPanel/60" : ""
      }`}
    >
      {canSelect && row.symbol ? (
        <button
          type="button"
          onClick={() => onSelectSymbol?.(row.symbol!)}
          aria-label={`${label} ${row.symbol}, ${priceText}, ${changeText} — ${en ? "open chart detail" : "차트 상세 열기"}`}
          className={`flex h-full w-full min-w-0 text-left ${FOCUS_RING}`}
        >
          {body}
        </button>
      ) : (
        <span className="flex h-full w-full min-w-0">{body}</span>
      )}
    </li>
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
  const rows = useMemo(() => panels.flatMap((panel) => panel.rows), [panels]);
  const spreadBp = yieldSpreadBp(tickers.get("^TNX")?.price, tickers.get("2YY=F")?.price);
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
          {group === "global" ? (en ? "Global indices · 15m candles" : "글로벌 지수 · 15분 봉") : en ? "Chart wall · 15m candles" : "차트 월 · 15분 봉"}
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

      <ul
        data-wall-panel-grid
        data-wall-candle-grid
        className={`min-h-0 min-w-0 gap-1 p-1 ${
          compact
            ? "grid grid-cols-2"
            : `grid flex-1 auto-rows-fr ${group === "global" ? "grid-cols-7" : "grid-cols-6"}`
        }`}
      >
        {rows.map((row) => (
          <TraderWallChartTile
            key={row.id}
            lang={lang}
            row={row}
            ticker={row.symbol ? tickers.get(row.symbol) : undefined}
            historyEntry={row.symbol ? history.get(row.symbol) : undefined}
            compact={compact}
            onSelectSymbol={onSelectSymbol}
            spreadBp={row.id === "us10y" ? spreadBp : undefined}
          />
        ))}
      </ul>
    </section>
  );
});
