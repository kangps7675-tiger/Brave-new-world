"use client";

import { memo, useEffect, useMemo, useRef, useState } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { StockTickerItem } from "@/lib/stockTickers";
import {
  buildHeatmapModel,
  formatWallChangePct,
  formatWallPrice,
  wallQuoteTone,
  type HeatmapSectorModel,
  type HeatmapTileModel,
} from "@/lib/traderWall";

/**
 * 중앙 하단 S&P 500 · 섹터 히트맵.
 *
 *  - 기존 `/api/stock-tickers` 응답에 실제로 있는 미국 상장 종목만 섹터로 묶는다(가짜 등락률 0).
 *  - 색: 상승 초록 · 하락 빨강 고정, |등락률|/3%로 진하기가 연속으로 바뀐다(0%·데이터 없음 = 중립 회색,
 *    데이터 없음은 「—」). 전환은 300ms transition.
 *  - 값이 실제로 바뀐 타일만 짧게 테두리를 켠다(타일 안에서 이전 값과 비교). 값이 그대로면 깜빡이지
 *    않는다 — prefers-reduced-motion이면 강조 테두리도 켜지 않는다.
 *  - 타일 크기는 시가총액 데이터가 없어 종목 수 기준 동일 비중(섹터가 차지하는 넓이만 종목 수 비례).
 *  - 타일을 누르면 하단 상세 패널의 「종목 상세」 탭에 기존 호가창 스타일 차트가 열린다.
 */

const FOCUS_RING =
  "focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-[-1px] focus-visible:outline-cv-amber";

export const TraderHeatmapTileView = memo(function TraderHeatmapTileView({
  lang,
  tile,
  selected,
  onSelectSymbol,
}: {
  lang: LabelLanguage;
  tile: HeatmapTileModel;
  selected: boolean;
  onSelectSymbol?: (symbol: string) => void;
}) {
  const en = lang === "en";
  const prevRef = useRef<{ pct: number | null; price: number | null } | null>(null);
  const [flash, setFlash] = useState(false);

  useEffect(() => {
    const prev = prevRef.current;
    prevRef.current = { pct: tile.changePercent, price: tile.price };
    if (!prev) return undefined;
    if (prev.pct === tile.changePercent && prev.price === tile.price) return undefined;
    if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
      try {
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
      } catch {
        /* matchMedia를 못 쓰면 그냥 켠다 */
      }
    }
    setFlash(true);
    const timer = window.setTimeout(() => setFlash(false), 520);
    return () => window.clearTimeout(timer);
  }, [tile.changePercent, tile.price]);

  const changeText = tile.hasData ? formatWallChangePct(tile.changePercent) : "—";
  const priceText = tile.hasData ? formatWallPrice(tile.price) : en ? "no data" : "데이터 없음";
  const label = `${tile.symbol} — ${tile.name} · ${changeText}`;
  const baseClass =
    "relative flex min-h-[2.1rem] min-w-0 flex-col items-center justify-center overflow-hidden px-1 py-0.5 text-center leading-tight transition-colors duration-300 ease-out motion-reduce:transition-none";
  const inner = (
    <>
      <span className="max-w-full truncate font-mono text-micro font-bold leading-tight">{tile.symbol}</span>
      <span className="max-w-full truncate font-mono text-micro font-bold leading-tight tabular-nums">
        {changeText}
      </span>
      {flash ? (
        <span
          aria-hidden
          data-heatmap-flash
          className="pointer-events-none absolute inset-0 border-2 border-white/80 motion-reduce:hidden"
        />
      ) : null}
    </>
  );

  if (tile.hasData && onSelectSymbol) {
    return (
      <button
        type="button"
        data-heatmap-tile={tile.symbol}
        data-heatmap-tone={tile.tone}
        data-heatmap-bg={tile.bg}
        data-heatmap-selected={selected ? "1" : undefined}
        aria-label={`${label} · ${priceText} — ${en ? "open chart detail" : "차트 상세 열기"}`}
        title={`${label} · ${priceText}${tile.hasData ? "" : ` · ${en ? "no data" : "데이터 없음"}`}`}
        onClick={() => onSelectSymbol(tile.symbol)}
        className={`${baseClass} ${FOCUS_RING} ${selected ? "outline outline-2 -outline-offset-2 outline-cv-amber" : ""}`}
        style={{ backgroundColor: tile.bg, color: tile.fg }}
      >
        {inner}
      </button>
    );
  }

  return (
    <div
      data-heatmap-tile={tile.symbol}
      data-heatmap-tone={tile.tone}
      data-heatmap-bg={tile.bg}
      data-heatmap-missing="1"
      aria-label={`${label} · ${priceText}`}
      title={`${label} · ${priceText}`}
      className={baseClass}
      style={{ backgroundColor: tile.bg, color: tile.fg }}
    >
      {inner}
    </div>
  );
});

const TraderHeatmapSectorView = memo(function TraderHeatmapSectorView({
  lang,
  sector,
  compact,
  selectedSymbol,
  onSelectSymbol,
}: {
  lang: LabelLanguage;
  sector: HeatmapSectorModel;
  compact: boolean;
  selectedSymbol: string | null;
  onSelectSymbol?: (symbol: string) => void;
}) {
  const en = lang === "en";
  const avgTone = wallQuoteTone(sector.avgChangePercent);
  const avgClass =
    avgTone === "up" ? "text-cv-up" : avgTone === "down" ? "text-cv-down" : "text-cv-termMuted";
  return (
    <section
      data-heatmap-sector={sector.id}
      aria-label={en ? sector.labelEn : sector.labelKo}
      className="flex min-h-0 min-w-0 flex-col gap-px"
      style={{ flexGrow: Math.max(1, sector.total), flexBasis: 0 }}
    >
      <header className="flex shrink-0 items-baseline justify-between gap-1 truncate px-1 py-0.5">
        <span className="truncate font-mono text-micro font-bold uppercase tracking-[0.06em] text-cv-termText2">
          {en ? sector.labelEn : sector.labelKo}
        </span>
        <span
          data-heatmap-sector-avg
          title={en ? "Equal-weight average change (prev close)" : "같은 비중 평균 등락(전일 대비)"}
          className={`shrink-0 font-mono text-micro font-bold tabular-nums ${avgClass}`}
        >
          {formatWallChangePct(sector.avgChangePercent)}
        </span>
      </header>
      <div
        className={`grid min-h-0 flex-1 auto-rows-fr gap-px ${
          compact
            ? "grid-cols-[repeat(auto-fill,minmax(4.6rem,1fr))]"
            : "grid-cols-[repeat(auto-fill,minmax(4.3rem,1fr))]"
        }`}
      >
        {sector.tiles.map((tile) => (
          <TraderHeatmapTileView
            key={tile.symbol}
            lang={lang}
            tile={tile}
            selected={selectedSymbol === tile.symbol}
            onSelectSymbol={onSelectSymbol}
          />
        ))}
      </div>
    </section>
  );
});

export const TraderHeatmap = memo(function TraderHeatmap({
  lang,
  tickers,
  compact = false,
  selectedSymbol,
  onSelectSymbol,
}: {
  lang: LabelLanguage;
  tickers: ReadonlyMap<string, StockTickerItem>;
  compact?: boolean;
  selectedSymbol: string | null;
  onSelectSymbol?: (symbol: string) => void;
}) {
  const en = lang === "en";
  const model = useMemo(() => buildHeatmapModel(tickers, lang), [tickers, lang]);

  return (
    <section
      data-trader-heatmap
      aria-label={en ? "S&P 500 sector heatmap" : "S&P 500 섹터 히트맵"}
      className={`flex min-w-0 flex-col rounded-[2px] border border-cv-termLine bg-cv-termBg ${
        compact ? "" : "min-h-0 flex-1 overflow-hidden"
      }`}
    >
      <header className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-0.5 border-b border-cv-termLine bg-cv-termPanel px-2 py-1">
        <h2 className="font-mono text-micro font-bold uppercase tracking-[0.12em] text-cv-termText">
          {en ? "S&P 500 · sector heatmap" : "S&P 500 · 섹터 히트맵"}
        </h2>
        <span className="font-mono text-micro leading-none text-cv-termMuted" data-heatmap-count>
          {model.okCount}/{model.total} {en ? "priced" : "시세 있음"}
        </span>
        <span className="ml-auto flex items-center gap-1 font-mono text-micro leading-none text-cv-termMuted">
          <span className="text-cv-up">▲ {en ? "up" : "상승"}</span>
          <span className="text-cv-down">▼ {en ? "down" : "하락"}</span>
          <span>{en ? "· prev-day %" : "· 전일 대비 %"}</span>
        </span>
      </header>

      <div
        data-heatmap-rows
        className={`flex min-h-0 min-w-0 flex-1 flex-col gap-1 p-1 ${compact ? "" : "overflow-hidden"}`}
      >
        {model.rows.map((row, rowIndex) => (
          <div
            key={`heatmap-row-${rowIndex}`}
            data-heatmap-row={rowIndex}
            className={`flex min-w-0 gap-1 ${compact ? "min-h-[5rem]" : "min-h-0 flex-1"}`}
          >
            {row.map((sector) => (
              <TraderHeatmapSectorView
                key={sector.id}
                lang={lang}
                sector={sector}
                compact={compact}
                selectedSymbol={selectedSymbol}
                onSelectSymbol={onSelectSymbol}
              />
            ))}
          </div>
        ))}
      </div>

      <p className="shrink-0 border-t border-cv-termLine px-2 py-0.5 font-mono text-micro leading-snug text-cv-termMuted">
        {en
          ? "Tile size = equal weight by symbol count (not market cap) · prev-day close · source Yahoo Finance · not investment advice"
          : "타일 크기 = 종목 수 기준 동일 비중(시가총액 아님) · 전일 대비 · 출처 Yahoo Finance · 투자 권유 아님"}
      </p>
    </section>
  );
});
