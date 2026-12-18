"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  dualLensTickerNote,
  formatTickerChangePercent,
  formatTickerPrice,
  isDualLensTickerSymbol,
  mergeTickerStripSymbols,
  STOCK_TICKER_SYMBOLS,
  tickerChangeTone,
  tickerDisplayName,
  type StockTickerItem,
} from "@/lib/stockTickers";
import type { HeroStatus } from "@/lib/news/types";
import { TICKER_SPIKE_THRESHOLD_PERCENT, type IntelStackMode } from "@/lib/news/intelStackMode";
import { liveTickerPollMs } from "@/lib/liveRenderGuard";
import { useLocale } from "@/contexts/LocaleContext";
import type { LabelLanguage } from "@/lib/layerPrefs";
import {
  commodityOverlayConfig,
  openCommodityOverlay,
} from "@/lib/commodityPolymarketOverlay";
import { t } from "@/lib/uiStrings";
import type { ViewerMode } from "@/lib/viewPackages";

type StockTickersResponse = {
  tickers?: StockTickerItem[];
  error?: string;
};

const TONE_CLASS = {
  up: "text-emerald-400",
  down: "text-rose-400",
  flat: "text-slate-400",
} as const;

const SPARKLINE_STROKE = {
  up: "#34d399",
  down: "#fb7185",
  flat: "#94a3b8",
} as const;

export type StockTickerStripProps = {
  mode?: IntelStackMode;
  /** 지정학 equity vs 지경학 선물 스트립 코어 */
  viewerMode?: import("@/lib/viewPackages").ViewerMode;
  highlightSymbols?: string[];
  alertTone?: HeroStatus;
  /** L2 패널 헤더 라벨 표시 */
  showHeader?: boolean;
  /** 카메라 이동 중 폴링·CSS 스크롤 정지 */
  paused?: boolean;
};

function orderStripSymbols(
  highlightSymbols: string[],
  viewerMode: ViewerMode = "conflict",
): string[] {
  return mergeTickerStripSymbols(highlightSymbols, viewerMode === "economy" ? "economy" : "conflict");
}

function TickerSparkline({
  data,
  tone,
}: {
  data: number[];
  tone: keyof typeof SPARKLINE_STROKE;
}) {
  const width = 52;
  const height = 18;

  if (data.length < 2) {
    return <span className="inline-block h-[18px] w-[52px] shrink-0 rounded bg-white/5" />;
  }

  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const points = data
    .map((value, index) => {
      const x = (index / (data.length - 1)) * width;
      const y = height - ((value - min) / range) * (height - 2) - 1;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="shrink-0"
      aria-hidden
    >
      <polyline
        fill="none"
        stroke={SPARKLINE_STROKE[tone]}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  );
}

function SkeletonStrip({ symbols }: { symbols: string[] }) {
  return (
    <div className="flex h-10 min-w-0 items-center gap-4 overflow-hidden px-3">
      {symbols.map((symbol) => {
        const item = STOCK_TICKER_SYMBOLS.find((entry) => entry.symbol === symbol);
        if (!item) return null;
        return (
          <div key={item.symbol} className="flex shrink-0 items-center gap-2">
            <span className="h-3 w-12 animate-pulse rounded bg-white/10" />
            <span className="h-[18px] w-[52px] animate-pulse rounded bg-white/10" />
            <span className="h-3 w-16 animate-pulse rounded bg-white/10" />
            <span className="h-3 w-10 animate-pulse rounded bg-white/10" />
          </div>
        );
      })}
    </div>
  );
}

function formatSpikeBadge(changePercent: number | null): string | null {
  if (changePercent === null || Math.abs(changePercent) < TICKER_SPIKE_THRESHOLD_PERCENT) {
    return null;
  }
  const sign = changePercent > 0 ? "▲" : "▼";
  return `${sign}${Math.abs(changePercent).toFixed(1)}% SPIKE`;
}

function TickerRow({
  item,
  highlighted,
  showSpike,
  lang,
}: {
  item: StockTickerItem;
  highlighted?: boolean;
  showSpike?: boolean;
  lang: LabelLanguage;
}) {
  const tone = tickerChangeTone(item.changePercent);
  const changeText = formatTickerChangePercent(item.changePercent, {
    lang,
    withBasis: true,
  });
  const spikeBadge = showSpike && highlighted ? formatSpikeBadge(item.changePercent) : null;
  const name = tickerDisplayName(item.symbol, lang);
  const dualLens = isDualLensTickerSymbol(item.symbol);
  const titleBits = [item.symbol];
  if (dualLens) titleBits.push(dualLensTickerNote(lang));
  if (item.asOf) titleBits.push(lang === "en" ? `as of ${item.asOf}` : `${item.asOf} 관측`);
  titleBits.push(lang === "en" ? "change vs prior day" : "등락은 전일 대비");
  /** 원자재·달러·금리 다섯 심볼은 누르면 원자재×폴리마켓 겹침 차트가 열린다 */
  const overlay = commodityOverlayConfig(item.symbol);
  if (overlay) {
    titleBits.push(lang === "en" ? "open commodity × Polymarket chart" : "원자재·폴리마켓 겹침 차트 열기");
  }
  const rowClass = `inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap ${
    highlighted ? (spikeBadge ? "ticker-row--spike" : "ticker-row--highlight") : ""
  }`;
  const content = (
    <>
      <span className={highlighted ? "font-semibold text-rose-100" : "text-slate-300"} title={titleBits.join(" · ")}>
        {dualLens ? (
          <span className="mr-0.5 text-cyan-300/80" aria-hidden="true" title={dualLensTickerNote(lang)}>
            ⇄
          </span>
        ) : null}
        {name}
      </span>
      <TickerSparkline data={item.sparkline} tone={tone} />
      <span className={highlighted ? "font-semibold text-white" : "text-slate-100"}>
        {formatTickerPrice(item.price)}
      </span>
      {spikeBadge ? (
        <span className="ticker-spike-badge rounded px-1 py-0.5 text-micro font-bold tracking-wide text-rose-100">
          {spikeBadge}
        </span>
      ) : (
        <span className={TONE_CLASS[tone]}>{changeText}</span>
      )}
    </>
  );

  if (overlay) {
    return (
      <button
        type="button"
        onClick={() => openCommodityOverlay(item.symbol)}
        title={titleBits.join(" · ")}
        aria-label={lang === "en" ? `Open ${name} × Polymarket chart` : `${name} · 폴리마켓 겹침 차트 열기`}
        data-commodity-overlay-trigger={item.symbol}
        className={`${rowClass} -mx-1 cursor-pointer rounded-sm border-b border-dotted border-violet-400/60 px-1 transition hover:bg-violet-500/15 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus`}
      >
        {content}
      </button>
    );
  }
  return <span className={rowClass}>{content}</span>;
}

function alertStripClass(mode: IntelStackMode, alertTone?: HeroStatus): string {
  if (mode !== "alert" || !alertTone) {
    return "border-y border-white/10 bg-[#0b0c10]/88";
  }
  if (alertTone === "confirmed") return "stock-ticker-strip--alert-confirmed border-y";
  if (alertTone === "unverified") return "stock-ticker-strip--alert-unverified border-y";
  return "stock-ticker-strip--alert-breaking border-y";
}

export function StockTickerStrip({
  mode = "calm",
  viewerMode = "conflict",
  highlightSymbols = [],
  alertTone,
  showHeader = false,
  paused = false,
}: StockTickerStripProps) {
  const { lang } = useLocale();
  const [tickers, setTickers] = useState<StockTickerItem[] | null>(null);
  const [loading, setLoading] = useState(true);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  const orderedSymbols = useMemo(
    () => orderStripSymbols(highlightSymbols, viewerMode),
    [highlightSymbols, viewerMode],
  );

  const highlightSet = useMemo(() => new Set(highlightSymbols), [highlightSymbols]);

  const refresh = useCallback(async () => {
    if (pausedRef.current) return;
    try {
      const res = await fetch("/api/stock-tickers", { cache: "no-store" });
      const payload = (await res.json()) as StockTickersResponse;
      if (res.ok && Array.isArray(payload.tickers) && payload.tickers.length > 0) {
        setTickers(payload.tickers);
      }
    } catch {
      // keep last good values
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), liveTickerPollMs());
    return () => window.clearInterval(timer);
  }, [refresh]);

  const stripTitle =
    viewerMode === "economy"
      ? lang === "en"
        ? "Futures · macro"
        : "선물 · 매크로"
      : lang === "en"
        ? "Defense · equities"
        : "방산 · equity";

  return (
    <div
      className={`pointer-events-auto w-full overflow-hidden ${alertStripClass(mode, alertTone)} ${
        showHeader ? "rounded-b-2xl" : "h-10 rounded-none"
      }`}
      aria-label={t("hoverStockTickerTheater", lang)}
      style={paused ? { animationPlayState: "paused" } : undefined}
    >
      {showHeader ? (
        <div className="flex items-center justify-between gap-2 border-b border-white/10 px-3 py-1.5">
          <span className="text-micro font-bold uppercase tracking-[0.22em] text-emerald-200/85">
            {stripTitle}
          </span>
          <span className="text-micro text-slate-500">
            {mode === "alert"
              ? t("marketsStripAlertHint", lang)
              : highlightSymbols.length > 0
                ? t("marketsStripTheaterHint", lang)
                : t("marketsStripCalmHint", lang)}
          </span>
        </div>
      ) : null}
      {loading && !tickers ? (
        <SkeletonStrip symbols={orderedSymbols} />
      ) : (
        <div className="stock-ticker-scroll flex h-10 items-center gap-5 overflow-x-auto px-3 text-xs font-mono">
          {orderedSymbols.map((symbol) => {
            const item =
              tickers?.find((entry) => entry.symbol === symbol) ??
              (() => {
                const config = STOCK_TICKER_SYMBOLS.find((entry) => entry.symbol === symbol);
                if (!config) return null;
                return {
                  ...config,
                  price: null,
                  changePercent: null,
                  sparkline: [],
                } satisfies StockTickerItem;
              })();
            if (!item) return null;
            const highlighted = highlightSet.has(item.symbol);
            return (
              <TickerRow
                key={item.symbol}
                item={item}
                highlighted={highlighted}
                showSpike={mode === "alert"}
                lang={lang}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
