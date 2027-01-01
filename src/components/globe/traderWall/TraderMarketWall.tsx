"use client";

import { memo } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { StockTickerItem } from "@/lib/stockTickers";
import type { TraderWallHistoryEntry } from "@/components/globe/traderWall/useTraderWallQuotes";
import { TraderWallChartTile } from "@/components/globe/traderWall/TraderWallCharts";
import { TRADER_WALL_MARKET_PANELS } from "@/lib/traderWall";

/**
 * 3키 트레이딩 월 — 히어로 차트 월 바로 아래에 이어 붙는 「선물 · 옵션 · 중국주식」 호가창.
 *
 * 2026-12-28 필성 「선물옵션 및 중국 주식은 히어로 거시경제 호가창처럼」.
 *  - 히어로 차트 월(`TraderWallCharts`)과 **같은 봉 타일**(`TraderWallChartTile`)을 그대로 쓴다:
 *    큰 이름·현재가·전일 대비 등락 배지(상승 초록·하락 빨강)·지연/휴장 배지·15분 봉(시가·고가·저가·종가).
 *  - 봉은 히어로와 같은 `/api/stock-tickers/history?symbol=…&timeframe=1D`(15분 봉)를 쓴다.
 *    시가·고가·저가가 없는 응답은 타일이 봉을 지어내지 않고 「종가 막대」로 표시한다.
 *  - 시세·이력 값이 없으면 타일이 「미확인」·「—」로 둔다(숫자 지어내기 0건 · 투자 권유 아님).
 *  - `memo` — 30초 시세 폴링으로 부모가 다시 그려도 tickers·history·lang·compact가 그대로면 다시 그리지 않는다.
 *    각 타일도 `memo`라 값이 바뀐 칸만 새로 그린다.
 */

const FOCUS_RING =
  "focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-[-1px] focus-visible:outline-cv-amber";

export const TraderMarketWall = memo(function TraderMarketWall({
  lang,
  tickers,
  history,
  compact = false,
  onSelectSymbol,
  onOpenFullWindow,
}: {
  lang: LabelLanguage;
  tickers: ReadonlyMap<string, StockTickerItem>;
  /** 15분 봉 이력 — 없으면 타일이 `/api/stock-tickers`의 일봉 스파크라인으로 종가 막대를 그린다 */
  history?: ReadonlyMap<string, TraderWallHistoryEntry>;
  compact?: boolean;
  onSelectSymbol?: (symbol: string) => void;
  onOpenFullWindow?: () => void;
}) {
  const en = lang === "en";
  return (
    <section
      data-trader-scroll-markets
      data-trader-market-wall
      aria-label={en ? "Futures, options, China stocks — quote wall" : "선물 · 옵션 · 중국주식 호가창"}
      className="border-b border-cv-termLine bg-cv-termBg px-2 py-2"
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <h2 className="font-mono text-meta font-bold uppercase tracking-[0.08em] text-cv-amberText">
          {en ? "Futures · options · China stocks — quote wall" : "선물 · 옵션 · 중국주식 — 호가창"}
        </h2>
        <span className="font-mono text-micro leading-none text-cv-termMuted">
          {en
            ? "same 15m candle cards as the hero chart wall · vs prior close · delay/closed on badge"
            : "히어로 차트 월과 같은 15분 봉 카드 · 전일 대비 · 지연·휴장은 배지에 표시"}
        </span>
        {onOpenFullWindow ? (
          <button
            type="button"
            data-trader-scroll-markets-window
            onClick={onOpenFullWindow}
            title={en ? "Open the order book window" : "전체 호가창 창 열기"}
            className={`ml-auto shrink-0 rounded-[2px] border border-cv-termLine bg-cv-termBg px-1.5 py-0.5 font-mono text-micro leading-none text-cv-text2 transition hover:border-cv-amber/60 hover:text-cv-amberText motion-reduce:transition-none ${FOCUS_RING}`}
          >
            {en ? "Full order book window ↗" : "전체 호가창 창 ↗"}
          </button>
        ) : null}
      </div>

      {TRADER_WALL_MARKET_PANELS.map((panel) => (
        <section
          key={panel.id}
          data-trader-market-group={panel.id}
          aria-label={en ? panel.titleEn : panel.titleKo}
          className="mt-1.5 min-w-0 rounded-[2px] border border-cv-termLine bg-cv-termBg"
        >
          <header className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-0.5 border-b border-cv-termLine bg-cv-termPanel px-2 py-1">
            <h3 className="font-mono text-micro font-bold uppercase tracking-[0.12em] text-cv-termText">
              {en ? panel.titleEn : panel.titleKo}
            </h3>
            <span
              data-trader-market-count={panel.id}
              className="font-mono text-micro tabular-nums leading-none text-cv-termMuted"
            >
              {panel.rows.length}
              {en ? "" : "개"}
            </span>
            <span className="ml-auto font-mono text-micro leading-none text-cv-termMuted">
              {en ? "15m candles · daily close bars when OHLC missing" : "15분 봉 · OHLC가 없으면 종가 막대"}
            </span>
          </header>
          <ul
            data-trader-market-grid={panel.id}
            className={`grid min-w-0 gap-1 p-1 ${
              compact
                ? "grid-cols-2"
                : "auto-rows-[minmax(5.5rem,auto)] grid-cols-[repeat(auto-fill,minmax(8.25rem,1fr))]"
            }`}
          >
            {panel.rows.map((row) => (
              <TraderWallChartTile
                key={row.id}
                lang={lang}
                row={row}
                ticker={row.symbol ? tickers.get(row.symbol) : undefined}
                historyEntry={row.symbol ? history?.get(row.symbol) : undefined}
                compact={compact}
                onSelectSymbol={onSelectSymbol}
              />
            ))}
          </ul>
        </section>
      ))}

      <p className="mt-1.5 font-mono text-micro leading-snug text-cv-termMuted">
        {en
          ? "Candles: /api/stock-tickers/history 15m bars (real open·high·low·close) · close-only bars are labeled when OHLC is missing · individual option chains are not in the free feed, so only volatility and tail-risk indices are shown · prices Yahoo Finance (existing free route) · not investment advice"
          : "봉: /api/stock-tickers/history 15분 봉(실제 시가·고가·저가·종가) · OHLC가 없는 심볼은 「종가 막대」로 표시 · 개별 옵션 체인(행사가·만기·콜/풋)은 무료 시세에 없어 변동성·꼬리위험 지수만 · 시세 Yahoo Finance(기존 무료 라우트) · 투자 권유 아님"}
      </p>
    </section>
  );
});
