"use client";

import { memo } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { StockTickerItem } from "@/lib/stockTickers";
import { quoteStatusOf } from "@/lib/quoteStatus";
import { QuoteStatusBadge } from "@/components/globe/markets/QuoteStatusBadge";
import { TrendSparkline } from "@/components/globe/charts/TrendSparkline";
import { formatWallChangePct, formatWallPrice, wallQuoteTone } from "@/lib/traderWall";

/**
 * 히트맵 아래 한 줄 띠 — 금 · 은 · 원/달러(참고 화면의 맨 아래 띠).
 * 값은 기존 `/api/stock-tickers`(30초 폴링, 같은 응답)에서 읽고, 선은 일봉 스파크라인(전일 대비 기준과 같은 축).
 */

export const TRADER_BOTTOM_STRIP: readonly { symbol: string; ko: string; en: string; unit: string }[] = [
  { symbol: "GC=F", ko: "금", en: "Gold", unit: "USD" },
  { symbol: "SI=F", ko: "은", en: "Silver", unit: "USD" },
  { symbol: "KRW=X", ko: "원/달러", en: "USD/KRW", unit: "KRW" },
];

export const TraderBottomStrip = memo(function TraderBottomStrip({
  lang,
  tickers,
  onSelectSymbol,
}: {
  lang: LabelLanguage;
  tickers: ReadonlyMap<string, StockTickerItem>;
  onSelectSymbol?: (symbol: string) => void;
}) {
  const en = lang === "en";
  return (
    <ul
      data-trader-bottom-strip
      aria-label={en ? "Gold, silver, USD/KRW" : "금 · 은 · 원/달러"}
      className="grid shrink-0 grid-cols-1 gap-1 rounded-[2px] border border-cv-termLine bg-cv-termBg p-1 sm:grid-cols-3"
    >
      {TRADER_BOTTOM_STRIP.map((item) => {
        const ticker = tickers.get(item.symbol);
        const change = ticker && !ticker.stale ? ticker.changePercent : null;
        const tone = wallQuoteTone(change);
        const status = ticker ? quoteStatusOf(ticker) : null;
        const points = (ticker?.sparkline ?? []).filter((v) => Number.isFinite(v)).map((value) => ({ value }));
        return (
          <li key={item.symbol} data-bottom-strip-symbol={item.symbol} className="min-w-0">
            <button
              type="button"
              onClick={() => onSelectSymbol?.(item.symbol)}
              className="flex w-full min-w-0 items-center gap-1.5 rounded-[2px] px-1 py-1 text-left hover:bg-cv-termPanel/60 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber sm:py-0.5"
            >
              <span className="shrink-0 font-mono text-micro font-bold text-cv-termText">{en ? item.en : item.ko}</span>
              <span className="shrink-0 font-mono text-meta font-bold tabular-nums text-cv-termText">
                {ticker?.price != null ? formatWallPrice(ticker.price) : en ? "unverified" : "미확인"}
              </span>
              <span className="shrink-0 font-mono text-micro text-cv-termMuted">{item.unit}</span>
              <span
                className={`shrink-0 font-mono text-micro font-bold tabular-nums ${
                  tone === "up" ? "text-cv-up" : tone === "down" ? "text-cv-down" : "text-cv-termMuted"
                }`}
              >
                {formatWallChangePct(change)}
              </span>
              {status ? <QuoteStatusBadge status={status} lang={lang} /> : null}
              <span className="ml-auto h-5 min-w-[3rem] flex-1">
                <TrendSparkline
                  points={points}
                  width={120}
                  height={20}
                  pad={1}
                  lineWidth={1.25}
                  lang={en ? "en" : "ko"}
                  formatValue={(value: number) => formatWallPrice(value)}
                  formatDelta={(delta: number) => `${delta > 0 ? "+" : ""}${formatWallPrice(delta)}`}
                  stretch
                  baseline="first"
                  className="block h-full w-full"
                  fallback={<span aria-hidden className="block h-full w-full" />}
                />
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
});
