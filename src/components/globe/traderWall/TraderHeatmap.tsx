"use client";

import {
  Fragment,
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { StockTickerItem } from "@/lib/stockTickers";
import {
  TRADER_WALL_HEATMAP_SECTORS,
  buildHeatmapModel,
  formatWallChangePct,
  formatWallNewsTime,
  formatWallPrice,
  wallQuoteTone,
  type HeatmapSectorModel,
  type HeatmapTileModel,
} from "@/lib/traderWall";
import {
  buildMarketCapTreemap,
  formatMarketCap,
  stabilizeLayoutCaps,
  tileLabelMode,
  type TileLabelMode,
  type TreemapTileLayout,
} from "@/lib/traderTreemap";

/**
 * 중앙 하단 S&P 500 · 섹터 히트맵 (Finviz 스타일 시가총액 트리맵).
 *
 *  - 기존 `/api/stock-tickers` 응답에 실제로 있는 미국 상장 종목만 섹터로 묶는다(가짜 등락률 0).
 *  - 타일 면적 ∝ 실제 시가총액(Yahoo `quote.marketCap`, 추가 호출 없음 — 기존 시세 응답에 실려 온다).
 *    섹터 사각형 면적 ∝ 섹터 시총 합, 섹터 안 종목 사각형 면적 ∝ 종목 시총 합(`traderTreemap.ts`).
 *  - 시총을 못 가져온 종목은 면적 비례에서 빼고 「시총 미확인」 별도 구역에 같은 크기로 둔다.
 *    시총이 하나도 없으면 종목 수 기준 같은 크기 격자로 그리고 그 사실을 화면에 적는다.
 *  - 색: 상승 초록 · 하락 빨강 고정, |등락률|/3%로 진하기가 연속으로 바뀐다(0%·데이터 없음 = 중립 회색,
 *    데이터 없음은 「—」). 전환은 300ms transition.
 *  - 값이 실제로 바뀐 타일만 짧게 테두리를 켠다(타일 안에서 이전 값과 비교). 값이 그대로면 깜빡이지
 *    않는다 — prefers-reduced-motion이면 강조 테두리도 켜지 않는다.
 *  - 30초 폴링으로 등락률이 바뀌어도 시총 배치(사각형 크기·위치)는 흔들리지 않는다: 배치용 시총은
 *    3% 안의 갱신이면 이전 값을 유지하고, 색·숫자만 부드럽게 갱신한다.
 *  - 작은 사각형은 글자 크기를 11px 밑으로 줄이지 않고 라벨을 숨긴다(티커 → 빈 칸). 내용은
 *    호버/포커스 툴팁과 aria-label에 그대로 담는다(티커 · 종목명 · 섹터 · 시가총액 · 등락률 · 기준 시각).
 *  - 타일을 누르면 하단 상세 패널의 「종목 상세」 탭에 기존 호가창 스타일 차트가 열린다.
 */

const FOCUS_RING =
  "focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-[-1px] focus-visible:outline-cv-amber";

/** 컨테이너를 재기 전(SSR·첫 렌더)에 쓰는 기준 상자 — 비율만 의미가 있다 */
const DEFAULT_TREEMAP_BOX = { width: 1000, height: 400 } as const;
/** 섹터 이름을 예약하는 윗줄 높이(px) — 글자는 11px(text-micro) */
const SECTOR_HEADER_PX = 16;
/** 툴팁 대략 크기(px) — 상자 밖으로 넘치지 않게 자리를 잡는다 */
const TOOLTIP_WIDTH = 224;
const TOOLTIP_HEIGHT = 104;

export type TraderHeatmapTileFrame = {
  /** 컨테이너(트리맵 상자) 기준 % */
  left: number;
  top: number;
  width: number;
  height: number;
};

/** 0~100 퍼센트 문자열 */
function pct(part: number, whole: number): string {
  if (!(whole > 0) || !Number.isFinite(part)) return "0%";
  const value = Math.max(0, Math.min(100, (part / whole) * 100));
  return `${value.toFixed(3)}%`;
}

/** 타일의 기준 시각 — 체결 시각(KST) → 기준일 → 「—」 */
function heatmapTileStamp(tile: HeatmapTileModel): string {
  if (tile.quoteTime) {
    const stamped = formatWallNewsTime(tile.quoteTime);
    if (stamped) return stamped;
  }
  if (tile.asOf) return tile.asOf;
  return "—";
}

/** 시가총액 표기 — 값이 없으면 「시총 미확인」 */
function marketCapText(tile: HeatmapTileModel, en: boolean): string {
  return tile.marketCap != null ? formatMarketCap(tile.marketCap) : en ? "market cap n/a" : "시총 미확인";
}

export const TraderHeatmapTileView = memo(function TraderHeatmapTileView({
  lang,
  tile,
  selected,
  onSelectSymbol,
  frame,
  labelMode = "full",
  sectorLabel,
  chip = false,
  onHoverChange,
}: {
  lang: LabelLanguage;
  tile: HeatmapTileModel;
  selected: boolean;
  onSelectSymbol?: (symbol: string) => void;
  /** 트리맵 타일 — 있으면 상자 안 절대 위치(%)로 그린다 */
  frame?: TraderHeatmapTileFrame;
  /** 사각형 크기로 고른 글자 단계(기본 full = 기존 격자 타일) */
  labelMode?: TileLabelMode;
  /** 툴팁·aria-label에 넣는 섹터 이름 */
  sectorLabel?: string;
  /** 「시총 미확인」 별도 구역의 작은 칩 */
  chip?: boolean;
  onHoverChange?: (hovered: boolean) => void;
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

  const isTreemap = frame != null;
  const mode: TileLabelMode = isTreemap ? labelMode : "full";
  const changeText = tile.hasData ? formatWallChangePct(tile.changePercent) : "—";
  const priceText = tile.hasData ? formatWallPrice(tile.price) : en ? "no data" : "데이터 없음";
  const capText = marketCapText(tile, en);
  const stamp = heatmapTileStamp(tile);
  const label = `${tile.symbol} — ${tile.name}${sectorLabel ? ` · ${sectorLabel}` : ""} · ${
    en ? "market cap" : "시총"
  } ${capText} · ${changeText} · ${en ? "as of" : "기준"} ${stamp}`;
  const baseClass = isTreemap
    ? "absolute flex min-h-0 min-w-0 flex-col items-center justify-center overflow-hidden border border-cv-termBg px-0.5 py-0.5 text-center leading-tight transition-colors duration-300 ease-out motion-reduce:transition-none"
    : chip
      ? "relative flex h-8 w-[4.6rem] min-w-0 shrink-0 flex-col items-center justify-center overflow-hidden px-1 py-0.5 text-center leading-tight transition-colors duration-300 ease-out motion-reduce:transition-none"
      : "relative flex min-h-[2.1rem] min-w-0 flex-col items-center justify-center overflow-hidden px-1 py-0.5 text-center leading-tight transition-colors duration-300 ease-out motion-reduce:transition-none";

  const hoverProps = onHoverChange
    ? {
        onMouseEnter: () => onHoverChange(true),
        onMouseLeave: () => onHoverChange(false),
        onFocus: () => onHoverChange(true),
        onBlur: () => onHoverChange(false),
      }
    : {};

  const style: CSSProperties = { backgroundColor: tile.bg, color: tile.fg };
  if (frame) {
    style.left = `${frame.left}%`;
    style.top = `${frame.top}%`;
    style.width = `${frame.width}%`;
    style.height = `${frame.height}%`;
    // 면적 비례상 몇 px 짜리로 줄어드는 소형주도 최소한 보이고 가리킬 수 있게 (배치 계산엔 영향 없음)
    style.minWidth = 6;
    style.minHeight = 6;
  }

  const symbolTextClass = isTreemap && mode === "full" ? "text-caption" : "text-micro";
  const inner =
    mode === "none" ? (
      flash ? (
        <span
          aria-hidden
          data-heatmap-flash
          className="pointer-events-none absolute inset-0 border-2 border-white/80 motion-reduce:hidden"
        />
      ) : null
    ) : (
      <>
        <span className={`max-w-full truncate font-mono ${symbolTextClass} font-bold leading-tight`}>
          {tile.symbol}
        </span>
        {mode !== "symbol" ? (
          <span className="max-w-full truncate font-mono text-micro font-bold leading-tight tabular-nums">
            {changeText}
          </span>
        ) : null}
        {mode === "full" && isTreemap && tile.marketCap != null ? (
          <span className="max-w-full truncate font-mono text-micro leading-none tabular-nums opacity-80">
            {formatMarketCap(tile.marketCap)}
          </span>
        ) : null}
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
        data-heatmap-label={isTreemap ? mode : undefined}
        data-heatmap-cap={tile.marketCap != null ? String(Math.round(tile.marketCap)) : undefined}
        data-heatmap-selected={selected ? "1" : undefined}
        aria-label={`${label} · ${priceText} — ${en ? "open chart detail" : "차트 상세 열기"}`}
        title={`${label} · ${priceText}${tile.hasData ? "" : ` · ${en ? "no data" : "데이터 없음"}`}`}
        onClick={() => onSelectSymbol(tile.symbol)}
        className={`${baseClass} ${FOCUS_RING} ${selected ? "outline outline-2 -outline-offset-2 outline-cv-amber" : ""}`}
        style={style}
        {...hoverProps}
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
      data-heatmap-label={isTreemap ? mode : undefined}
      data-heatmap-cap={tile.marketCap != null ? String(Math.round(tile.marketCap)) : undefined}
      data-heatmap-missing="1"
      aria-label={`${label} · ${priceText}`}
      title={`${label} · ${priceText}`}
      className={baseClass}
      style={style}
      {...hoverProps}
    >
      {inner}
    </div>
  );
});

/** 시총이 하나도 없을 때(또는 SSR·첫 렌더) 쓰는 기존 동일 크기 격자 — 숨기지 않고 그대로 보여 준다 */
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

/** 트리맵 상자 실측 — 컨테이너가 바뀌면 squarified 배치를 그 비율로 다시 계산한다 */
function useTreemapBox(active: boolean) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [box, setBox] = useState<{ width: number; height: number }>(DEFAULT_TREEMAP_BOX);
  useEffect(() => {
    if (!active) return undefined;
    const el = ref.current;
    if (!el) return undefined;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      const width = Math.round(rect.width);
      const height = Math.round(rect.height);
      if (!(width > 0) || !(height > 0)) return;
      setBox((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
    };
    measure();
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(measure);
      observer.observe(el);
    }
    window.addEventListener("resize", measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [active]);
  return { ref, box };
}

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

  const tileIndex = useMemo(() => {
    const map = new Map<string, { tile: HeatmapTileModel; sector: HeatmapSectorModel }>();
    for (const row of model.rows) {
      for (const sector of row) {
        for (const tile of sector.tiles) map.set(tile.symbol, { tile, sector });
      }
    }
    return map;
  }, [model]);

  const sectorById = useMemo(() => {
    const map = new Map<string, HeatmapSectorModel>();
    for (const row of model.rows) for (const sector of row) map.set(sector.id, sector);
    return map;
  }, [model]);

  /** 지금 시세 응답에 실제로 실려 온 시가총액만 모은다 */
  const liveCaps = useMemo(() => {
    const caps = new Map<string, number>();
    for (const [, entry] of tileIndex) {
      if (entry.tile.marketCap != null) caps.set(entry.tile.symbol, entry.tile.marketCap);
    }
    return caps;
  }, [tileIndex]);

  /**
   * 배치용 시총 스냅샷 — 3% 안의 시총 갱신이면 이전 값을 유지해 30초 폴링에 사각형이 흔들리지 않는다.
   * 시총이 처음 확인된 종목은 그 값으로 자리를 잡는다.
   */
  const stableCapsRef = useRef<ReadonlyMap<string, number>>(new Map());
  const layoutCaps = useMemo(() => {
    const next = stabilizeLayoutCaps(stableCapsRef.current, liveCaps);
    if (next !== stableCapsRef.current) stableCapsRef.current = next;
    return next;
  }, [liveCaps]);

  const hasCaps = layoutCaps.size > 0;
  const { ref: boxRef, box } = useTreemapBox(hasCaps);

  const treemap = useMemo(() => {
    if (!hasCaps) return null;
    return buildMarketCapTreemap(
      TRADER_WALL_HEATMAP_SECTORS.map((sector) => ({
        id: sector.id,
        tiles: sector.symbols.map((symbol) => ({ symbol, marketCap: layoutCaps.get(symbol) ?? null })),
      })),
      box.width,
      box.height,
      {
        sectorHeaderPx: SECTOR_HEADER_PX,
        sectorMinHeaderWidthPx: 96,
        sectorMinInnerHeightPx: 44,
      },
    );
  }, [hasCaps, layoutCaps, box.width, box.height]);

  /** 심볼 → 트리맵 타일 위치(툴팁 자리 계산용) */
  const tileRects = useMemo(() => {
    const map = new Map<string, TreemapTileLayout>();
    for (const sector of treemap?.sectors ?? []) {
      for (const tile of sector.tiles) map.set(tile.symbol, tile);
    }
    return map;
  }, [treemap]);

  const [hoveredSymbol, setHoveredSymbol] = useState<string | null>(null);
  const handleHover = useCallback((symbol: string, hovered: boolean) => {
    setHoveredSymbol((prev) => (hovered ? symbol : prev === symbol ? null : prev));
  }, []);
  const hoveredEntry = hoveredSymbol ? tileIndex.get(hoveredSymbol) : undefined;
  const hoveredRect = hoveredSymbol ? tileRects.get(hoveredSymbol) : undefined;
  const hoveredSector = hoveredEntry ? sectorById.get(hoveredEntry.sector.id) : undefined;

  const tooltip =
    hoveredEntry && hoveredRect && box.width > 0 && box.height > 0 ? (
      (() => {
        const tile = hoveredEntry.tile;
        const sectorsLabel = hoveredSector ? (en ? hoveredSector.labelEn : hoveredSector.labelKo) : "";
        const left = Math.min(
          Math.max(4, hoveredRect.x + hoveredRect.width / 2 - TOOLTIP_WIDTH / 2),
          Math.max(4, box.width - TOOLTIP_WIDTH - 4),
        );
        const below = hoveredRect.y + 8;
        const top =
          below + TOOLTIP_HEIGHT <= box.height
            ? below
            : Math.max(4, hoveredRect.y - TOOLTIP_HEIGHT - 4);
        const changeText = tile.hasData ? formatWallChangePct(tile.changePercent) : "—";
        const tone = wallQuoteTone(tile.hasData ? tile.changePercent : null);
        const changeClass =
          tone === "up" ? "text-cv-up" : tone === "down" ? "text-cv-down" : "text-cv-termMuted";
        return (
          <div
            role="tooltip"
            data-heatmap-tooltip={tile.symbol}
            className="pointer-events-none absolute z-10 rounded-[2px] border border-cv-termLine bg-cv-termPanel/95 px-2 py-1.5 shadow-lg"
            style={{ left, top, width: TOOLTIP_WIDTH }}
          >
            <div className="flex items-baseline justify-between gap-2">
              <span className="truncate font-mono text-meta font-bold text-cv-termText">{tile.symbol}</span>
              <span className={`shrink-0 font-mono text-micro font-bold tabular-nums ${changeClass}`}>
                {changeText}
              </span>
            </div>
            <div className="truncate font-mono text-micro text-cv-termText2">{tile.name}</div>
            <div className="mt-0.5 flex items-baseline justify-between gap-2 font-mono text-micro">
              <span className="truncate text-cv-termMuted">{sectorsLabel}</span>
              <span className="shrink-0 font-bold tabular-nums text-cv-termText">
                {marketCapText(tile, en)}
              </span>
            </div>
            <div className="mt-0.5 flex items-baseline justify-between gap-2 font-mono text-micro leading-none text-cv-termMuted">
              <span>
                {en ? "as of" : "기준"} {heatmapTileStamp(tile)}
              </span>
              <span className="tabular-nums">{tile.hasData ? formatWallPrice(tile.price) : "—"}</span>
            </div>
          </div>
        );
      })()
    ) : null;

  return (
    <section
      data-trader-heatmap
      data-heatmap-mode={hasCaps ? "marketcap-treemap" : "equal-weight"}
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
        {hasCaps ? (
          <span className="font-mono text-micro leading-none text-cv-termMuted" data-heatmap-cap-count>
            {en ? `mcap ${layoutCaps.size}/${model.total}` : `시총 ${layoutCaps.size}/${model.total}`}
          </span>
        ) : null}
        <span className="ml-auto flex items-center gap-1 font-mono text-micro leading-none text-cv-termMuted">
          <span className="text-cv-up">▲ {en ? "up" : "상승"}</span>
          <span className="text-cv-down">▼ {en ? "down" : "하락"}</span>
          <span>{en ? "· prev-day %" : "· 전일 대비 %"}</span>
        </span>
      </header>

      {treemap ? (
        <div
          ref={boxRef}
          data-heatmap-treemap
          data-heatmap-box-width={box.width}
          data-heatmap-box-height={box.height}
          className={`relative min-w-0 overflow-hidden bg-cv-termBg ${
            compact ? "h-[22rem]" : "min-h-0 flex-1"
          }`}
        >
          {treemap.sectors.map((sectorLayout) => {
            const sectorModel = sectorById.get(sectorLayout.id);
            if (!sectorModel) return null;
            const sectorLabel = en ? sectorModel.labelEn : sectorModel.labelKo;
            const avgTone = wallQuoteTone(sectorModel.avgChangePercent);
            const avgClass =
              avgTone === "up" ? "text-cv-up" : avgTone === "down" ? "text-cv-down" : "text-cv-termMuted";
            return (
              <Fragment key={sectorLayout.id}>
                <div
                  data-heatmap-sector={sectorLayout.id}
                  data-heatmap-sector-share={sectorLayout.share.toFixed(4)}
                  data-heatmap-sector-cap={Math.round(sectorLayout.marketCap)}
                  role="group"
                  aria-label={sectorLabel}
                  className="pointer-events-none absolute"
                  style={{
                    left: pct(sectorLayout.x, box.width),
                    top: pct(sectorLayout.y, box.height),
                    width: pct(sectorLayout.width, box.width),
                    height: pct(sectorLayout.height, box.height),
                  }}
                >
                  {sectorLayout.header ? (
                    <header
                      data-heatmap-sector-header
                      className="flex h-full min-w-0 items-center justify-between gap-1 overflow-hidden border-b border-cv-termBg bg-cv-termPanel px-1"
                    >
                      <span className="truncate font-mono text-micro font-bold uppercase tracking-[0.06em] text-cv-termText2">
                        {sectorLabel}
                      </span>
                      <span
                        data-heatmap-sector-avg
                        title={en ? "Equal-weight average change (prev close)" : "같은 비중 평균 등락(전일 대비)"}
                        className={`shrink-0 font-mono text-micro font-bold leading-none tabular-nums ${avgClass}`}
                      >
                        {formatWallChangePct(sectorModel.avgChangePercent)}
                      </span>
                    </header>
                  ) : null}
                </div>
                {sectorLayout.tiles.map((tileLayout) => {
                  const entry = tileIndex.get(tileLayout.symbol);
                  if (!entry) return null;
                  const frame: TraderHeatmapTileFrame = {
                    left: (tileLayout.x / box.width) * 100,
                    top: (tileLayout.y / box.height) * 100,
                    width: (tileLayout.width / box.width) * 100,
                    height: (tileLayout.height / box.height) * 100,
                  };
                  return (
                    <TraderHeatmapTileView
                      key={entry.tile.symbol}
                      lang={lang}
                      tile={entry.tile}
                      selected={selectedSymbol === entry.tile.symbol}
                      onSelectSymbol={onSelectSymbol}
                      frame={frame}
                      labelMode={tileLabelMode(tileLayout.width, tileLayout.height)}
                      sectorLabel={sectorLabel}
                      onHoverChange={(hovered) => handleHover(entry.tile.symbol, hovered)}
                    />
                  );
                })}
              </Fragment>
            );
          })}
          {tooltip}
        </div>
      ) : (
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
      )}

      {treemap && treemap.unknown.length > 0 ? (
        <div
          data-heatmap-unknown
          className="flex shrink-0 flex-wrap items-center gap-1 border-t border-cv-termLine bg-cv-termPanel/60 px-1 py-1"
        >
          <span className="shrink-0 font-mono text-micro leading-none text-cv-termMuted">
            {en
              ? `Market cap n/a · ${treemap.unknownCount} (equal size)`
              : `시총 미확인 · ${treemap.unknownCount}종목 (면적 비례 아님)`}
          </span>
          <div className="flex min-w-0 flex-1 flex-wrap gap-px">
            {treemap.unknown.map((unknown) => {
              const entry = tileIndex.get(unknown.symbol);
              if (!entry) return null;
              const sectorModel = sectorById.get(unknown.sectorId);
              const sectorLabel = sectorModel ? (en ? sectorModel.labelEn : sectorModel.labelKo) : undefined;
              return (
                <TraderHeatmapTileView
                  key={entry.tile.symbol}
                  lang={lang}
                  tile={entry.tile}
                  selected={selectedSymbol === entry.tile.symbol}
                  onSelectSymbol={onSelectSymbol}
                  labelMode="compact"
                  sectorLabel={sectorLabel}
                  chip
                />
              );
            })}
          </div>
        </div>
      ) : null}

      {!hasCaps ? (
        <p
          data-heatmap-cap-missing
          className="shrink-0 border-t border-cv-termLine bg-cv-termPanel/60 px-2 py-0.5 font-mono text-micro leading-snug text-cv-termMuted"
        >
          {en
            ? "Market cap not loaded — tiles are equal size by symbol count (not area-weighted)"
            : "시총 미확인 — 타일 크기는 종목 수 기준 같은 크기(면적 비례 아님)"}
        </p>
      ) : null}

      <p className="shrink-0 border-t border-cv-termLine px-2 py-0.5 font-mono text-micro leading-snug text-cv-termMuted">
        {hasCaps
          ? en
            ? "Tile area = actual market cap (Yahoo Finance marketCap) · color = prev-day % · not investment advice"
            : "타일 면적 = 실제 시가총액 비례(Yahoo Finance marketCap) · 색 = 전일 대비 % · 투자 권유 아님"
          : en
            ? "Tile size = symbol-count equal weight · prev-day close · source Yahoo Finance · not investment advice"
            : "타일 크기 = 종목 수 기준 동일 비중 · 전일 대비 · 출처 Yahoo Finance · 투자 권유 아님"}
      </p>
    </section>
  );
});
