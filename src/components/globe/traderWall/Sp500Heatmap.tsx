"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { formatMarketCap, stabilizeLayoutCaps } from "@/lib/traderTreemap";
import { formatWallChangePct, formatWallPrice, formatWallUpdatedTime } from "@/lib/traderWall";
import { sp500SectorLabel, sp500ShortName, type Sp500SectorId } from "@/lib/sp500";
import {
  HEATMAP_UNIVERSES,
  heatmapConstituentByYahoo,
  heatmapUniverseDef,
  type HeatmapUniverse,
} from "@/lib/nasdaq100";
import {
  SP500_COLOR,
  buildSp500Breadth,
  buildSp500Treemap,
  sp500ColorForChange,
  sp500LabelMode,
  type Sp500Quote,
} from "@/lib/sp500Treemap";
import type { Sp500HeatmapState } from "@/components/globe/traderWall/useSp500Heatmap";
import { Sp500SearchBox } from "@/components/globe/traderWall/Sp500SearchBox";

/**
 * 중앙 하단 히트맵 — S&P 500 구성 종목 503개(기본) 또는 나스닥 100 구성 종목 101개(2026-12-28 필성
 * 「나스닥100을 선택할 시 나스닥 100 주식이 다 뜨는 식으로」).
 *
 *  - 섹터 → 세부 산업 → 종목 세 층 시가총액 트리맵(`sp500Treemap.ts`). 산업 이름 줄은 자리가 넉넉한 곳에만.
 *    유니버스(지수)만 바꿔 같은 트리맵·시장 폭·검색을 그대로 쓴다(구성 종목 목록은 `nasdaq100.ts`).
 *  - 색은 IBM Carbon 팔레트 초록·빨강 세 단계(±0.1%·1%·2%). 범례를 머리에 둔다.
 *  - 머리: 지수 토글(S&P 500 | 나스닥 100) · 오른 종목·내린 종목·보합 막대, 받은 종목으로 계산한 시총 가중 등락률,
 *    장 상태, 마지막 갱신. 섹터 이름 줄에는 그 섹터의 시총 가중 등락률을 같이 적는다.
 *  - 타일을 누르면 그 종목이 선택된다(우측 「관련 기업 소식」과 하단 「종목 상세」가 그 종목을 연다).
 *  - 작은 타일은 글자를 11px 밑으로 줄이지 않고 숨긴다. 내용은 툴팁(title)과 aria-label에 담는다.
 *  - 시세는 Yahoo Finance(기존 무료 라우트와 같은 원천), 60초 폴링. 시총을 못 받은 종목은 면적 없이 수만 적는다.
 *  - 나스닥 100으로 바꾸면 모바일 섹터 확대 보기도 나스닥 100 섹터·종목으로 다시 그린다.
 */

const FOCUS_RING =
  "focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-[-1px] focus-visible:outline-cv-amber";

const DEFAULT_BOX = { width: 1000, height: 420 } as const;

/** 세 층 트리맵 머리·최소 높이 옵션 — PC 503종목 트리맵과 모바일 섹터 확대 트리맵이 같은 값을 쓴다 */
const TREEMAP_OPTIONS = {
  sectorHeaderPx: 14,
  industryHeaderPx: 12,
  sectorMinHeaderWidthPx: 72,
  industryMinHeaderWidthPx: 70,
  minInnerHeightPx: 22,
} as const;

function useBox() {
  const ref = useRef<HTMLDivElement | null>(null);
  const [box, setBox] = useState<{ width: number; height: number }>(DEFAULT_BOX);
  useEffect(() => {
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
  }, []);
  return { ref, box };
}

function pct(part: number, whole: number): string {
  if (!(whole > 0) || !Number.isFinite(part)) return "0%";
  return `${Math.max(0, Math.min(100, (part / whole) * 100)).toFixed(3)}%`;
}

const Sp500Tile = memo(function Sp500Tile({
  symbol,
  quote,
  x,
  y,
  width,
  height,
  boxWidth,
  boxHeight,
  selected,
  lang,
  onSelect,
}: {
  symbol: string;
  quote: Sp500Quote | undefined;
  x: number;
  y: number;
  width: number;
  height: number;
  boxWidth: number;
  boxHeight: number;
  selected: boolean;
  lang: LabelLanguage;
  onSelect: (symbol: string) => void;
}) {
  const en = lang === "en";
  const row = heatmapConstituentByYahoo(symbol);
  const change = quote?.changePercent ?? null;
  const color = sp500ColorForChange(change);
  const mode = sp500LabelMode(width, height);
  const name = row ? sp500ShortName(row.name) : symbol;
  const changeText = formatWallChangePct(change);
  const display = row?.symbol ?? symbol;
  const big = width >= 110 && height >= 64;
  const tip = [
    `${display} · ${row?.name ?? symbol}`,
    row ? `${sp500SectorLabel(row.sector, en ? "en" : "ko")} · ${row.industry}` : null,
    `${en ? "Price" : "현재가"} ${quote?.price != null ? formatWallPrice(quote.price) : "—"} · ${changeText}`,
    `${en ? "Market cap" : "시가총액"} ${formatMarketCap(quote?.marketCap ?? null)}`,
    quote?.time ? `${en ? "Quote time" : "시세 시각"} ${formatWallUpdatedTime(quote.time) ?? "—"} KST` : null,
  ]
    .filter(Boolean)
    .join("\n");
  return (
    <button
      type="button"
      data-sp500-tile={display}
      data-sp500-tone={color.tone}
      data-sp500-level={color.level}
      aria-pressed={selected}
      aria-label={`${display} ${name}, ${changeText}${en ? " — show company news" : " — 관련 기업 소식 보기"}`}
      title={tip}
      onClick={() => onSelect(symbol)}
      style={{
        left: pct(x, boxWidth),
        top: pct(y, boxHeight),
        width: pct(width, boxWidth),
        height: pct(height, boxHeight),
        backgroundColor: color.bg,
        color: color.fg,
      }}
      className={`absolute flex flex-col items-center justify-center overflow-hidden border border-cv-termBg text-center leading-none transition-colors duration-300 motion-reduce:transition-none hover:brightness-125 ${
        selected ? "z-[2] outline outline-2 outline-offset-[-2px] outline-cv-amber" : ""
      } ${FOCUS_RING}`}
    >
      {mode === "full" ? (
        <>
          <span className={`font-mono font-bold ${big ? "text-body" : "text-micro"}`}>{display}</span>
          <span className={`mt-0.5 font-mono tabular-nums ${big ? "text-meta" : "text-micro"}`}>{changeText}</span>
        </>
      ) : mode === "symbol" ? (
        <span className="font-mono text-micro font-bold">{display}</span>
      ) : null}
    </button>
  );
});

function SectorChange({ value }: { value: number | null }) {
  if (value == null) return <span className="text-cv-termMuted">—</span>;
  const cls = value > 0 ? "text-cv-up" : value < 0 ? "text-cv-down" : "text-cv-termText2";
  return <span className={`tabular-nums ${cls}`}>{formatWallChangePct(value)}</span>;
}

function marketStateLabel(state: Sp500HeatmapState["marketState"], en: boolean): string {
  switch (state) {
    case "REGULAR":
      return en ? "regular session" : "정규장";
    case "PRE":
      return en ? "pre-market · regular-session %" : "프리마켓 · 정규장 기준 %";
    case "POST":
      return en ? "after-hours · regular-session %" : "애프터마켓 · 정규장 기준 %";
    case "CLOSED":
      return en ? "closed · last close" : "장 마감 · 마지막 종가 기준";
    default:
      return en ? "session unknown" : "장 상태 미확인";
  }
}

export const Sp500Heatmap = memo(function Sp500Heatmap({
  lang,
  state,
  selectedSymbol,
  onSelectSymbol,
  compact = false,
  universe = "sp500",
  onUniverseChange,
}: {
  lang: LabelLanguage;
  state: Sp500HeatmapState;
  /** Yahoo 심볼 */
  selectedSymbol: string | null;
  onSelectSymbol: (symbol: string) => void;
  compact?: boolean;
  /** 그리는 지수 — 기본 S&P 500, 「나스닥 100」을 고르면 나스닥 100 101종목 */
  universe?: HeatmapUniverse;
  /** 히트맵 머리 지수 토글 — 고르면 부모가 유니버스를 바꾼다 */
  onUniverseChange?: (universe: HeatmapUniverse) => void;
}) {
  const en = lang === "en";
  const { ref, box } = useBox();
  const universeDef = heatmapUniverseDef(universe);
  const constituents = universeDef.constituents;
  const indexLabel = en ? universeDef.en : universeDef.ko;
  /** 모바일에서 크게 본 섹터 — null이면 섹터 지도, 값이 있으면 그 섹터 종목 확대 */
  const [drillSector, setDrillSector] = useState<Sp500SectorId | null>(null);

  // 유니버스를 바꾸면 이전 지수의 섹터 확대 상태는 버린다
  useEffect(() => {
    setDrillSector(null);
  }, [universe]);

  const liveCaps = useMemo(() => {
    const map = new Map<string, number | null>();
    for (const [symbol, quote] of state.quotes) map.set(symbol, quote.marketCap);
    return map;
  }, [state.quotes]);
  const stableRef = useRef<ReadonlyMap<string, number>>(new Map());
  const caps = useMemo(() => {
    const next = stabilizeLayoutCaps(stableRef.current, liveCaps);
    if (next !== stableRef.current) stableRef.current = next;
    return next;
  }, [liveCaps]);

  /** PC — 선택한 유니버스의 전체 종목(503 또는 101)을 한눈에 */
  const fullLayout = useMemo(
    () => buildSp500Treemap(caps, box.width, box.height, TREEMAP_OPTIONS, constituents),
    [caps, box.width, box.height, constituents],
  );
  /** 모바일 섹터 확대 — 그 섹터 구성 종목만으로 같은 시총 비례 트리맵을 다시 그린다 */
  const activeSector = compact ? drillSector : null;
  const sectorLayout = useMemo(
    () =>
      activeSector
        ? buildSp500Treemap(
            caps,
            box.width,
            box.height,
            TREEMAP_OPTIONS,
            constituents.filter((row) => row.sector === activeSector),
          )
        : null,
    [activeSector, caps, box.width, box.height, constituents],
  );
  const layout = sectorLayout ?? fullLayout;
  const breadth = useMemo(() => buildSp500Breadth(state.quotes, constituents), [state.quotes, constituents]);
  const sectorTiles = useMemo(() => {
    const drawn = new Set(fullLayout.sectors.map((sector) => sector.id));
    return breadth.sectors.filter((sector) => drawn.has(sector.id)).sort((a, b) => b.marketCap - a.marketCap);
  }, [breadth.sectors, fullLayout.sectors]);
  const sectorChange = useMemo(() => {
    const map = new Map<Sp500SectorId, number | null>();
    for (const sector of breadth.sectors) map.set(sector.id, sector.changePercent);
    return map;
  }, [breadth]);

  const select = useCallback((symbol: string) => onSelectSymbol(symbol), [onSelectSymbol]);
  const priced = breadth.up + breadth.down + breadth.flat;
  const updated = formatWallUpdatedTime(state.updatedAt);

  return (
    <section
      data-trader-heatmap
      data-sp500-heatmap
      data-heatmap-universe={universe}
      data-sp500-status={state.status}
      aria-label={en ? `${indexLabel} heatmap — all constituents` : `${indexLabel} 히트맵 — 구성 종목 전부`}
      className={`flex min-w-0 flex-col rounded-[2px] border border-cv-termLine bg-cv-termBg ${
        compact ? "" : "min-h-0 flex-[1.35] overflow-hidden"
      }`}
    >
      <header className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 border-b border-cv-termLine bg-cv-termPanel px-2 py-1">
        {compact && activeSector ? (
          <button
            type="button"
            data-sp500-back-sectors
            onClick={() => setDrillSector(null)}
            className={`inline-flex min-h-9 items-center gap-1 rounded-[2px] border border-cv-termLine bg-cv-termBg px-2 font-mono text-micro font-bold text-cv-termText hover:border-cv-amber/60 sm:min-h-0 sm:h-5 sm:px-1.5 ${FOCUS_RING}`}
          >
            ← {en ? "All sectors" : "전체 섹터"}
          </button>
        ) : null}
        <h2 className="font-mono text-micro font-bold uppercase tracking-[0.12em] text-cv-termText">
          {indexLabel} · {en ? `${fullLayout.knownCount} names` : `${fullLayout.knownCount}종목`}
        </h2>
        <div
          role="group"
          aria-label={en ? "Heatmap index" : "히트맵 지수"}
          data-heatmap-universe-tabs
          className="flex items-center gap-1"
        >
          {HEATMAP_UNIVERSES.map((tab) => {
            const on = tab.id === universe;
            return (
              <button
                key={tab.id}
                type="button"
                data-heatmap-universe-tab={tab.id}
                aria-pressed={on}
                onClick={() => onUniverseChange?.(tab.id)}
                className={`rounded-[2px] border px-1.5 py-0.5 font-mono text-micro font-semibold leading-none transition motion-reduce:transition-none ${FOCUS_RING} ${
                  on
                    ? "border-cv-amber bg-cv-amber/15 text-cv-amberText"
                    : "border-cv-termLine bg-cv-termBg text-cv-termMuted hover:border-cv-amber/60 hover:text-cv-termText"
                }`}
              >
                {en ? tab.en : tab.ko} ({tab.count})
              </button>
            );
          })}
        </div>
        <Sp500SearchBox
          lang={lang}
          quotes={state.quotes}
          onSelect={select}
          constituents={constituents}
          indexLabel={indexLabel}
        />
        <span data-sp500-cap-weighted className="font-mono text-micro font-bold leading-none">
          <span className="text-cv-termMuted">{en ? "cap-wtd " : "시총가중 "}</span>
          <SectorChange value={breadth.capWeightedChange} />
        </span>
        {priced > 0 ? (
          <span
            data-sp500-breadth
            className="flex items-center gap-1 font-mono text-micro leading-none text-cv-termText2"
            title={
              en
                ? `${breadth.up} up · ${breadth.down} down · ${breadth.flat} flat (±0.1%)`
                : `상승 ${breadth.up} · 하락 ${breadth.down} · 보합 ${breadth.flat} (±0.1%)`
            }
          >
            <span className="tabular-nums text-cv-up">▲{breadth.up}</span>
            <span aria-hidden className="flex h-1.5 w-16 overflow-hidden rounded-[1px] bg-cv-termLine">
              <span style={{ width: pct(breadth.up, priced), backgroundColor: SP500_COLOR.up[2] }} />
              <span style={{ width: pct(breadth.flat, priced), backgroundColor: SP500_COLOR.flat }} />
              <span style={{ width: pct(breadth.down, priced), backgroundColor: SP500_COLOR.down[2] }} />
            </span>
            <span className="tabular-nums text-cv-down">▼{breadth.down}</span>
          </span>
        ) : null}
        <span className="font-mono text-micro leading-none text-cv-termMuted" data-sp500-session>
          {marketStateLabel(state.marketState, en)}
        </span>
        <span
          aria-hidden
          data-sp500-legend
          className="ml-auto flex items-center gap-px font-mono text-micro leading-none text-cv-termMuted"
        >
          <span className="mr-0.5">−2%</span>
          {[...SP500_COLOR.down].reverse().map((bg) => (
            <span key={bg} className="inline-block h-2 w-3" style={{ backgroundColor: bg }} />
          ))}
          <span className="inline-block h-2 w-3" style={{ backgroundColor: SP500_COLOR.flat }} />
          {SP500_COLOR.up.map((bg) => (
            <span key={bg} className="inline-block h-2 w-3" style={{ backgroundColor: bg }} />
          ))}
          <span className="ml-0.5">+2%</span>
        </span>
      </header>

      <div
        ref={ref}
        data-heatmap-treemap
        data-sp500-box={`${box.width}x${box.height}`}
        data-sp500-compact-sector-view={compact && !activeSector ? "1" : undefined}
        data-sp500-drill-sector={activeSector ?? undefined}
        className={`relative min-w-0 overflow-hidden bg-cv-termBg ${compact ? "h-[26rem]" : "min-h-0 flex-1"}`}
      >
        {compact && !activeSector ? (
          fullLayout.sectors.length === 0 ? (
            <p className="flex h-full items-center justify-center font-mono text-micro text-cv-termMuted">
              {state.status === "failed"
                ? en
                  ? `${universeDef.en} quotes unavailable — unverified`
                  : `${universeDef.ko} 시세를 받지 못했습니다 — 미확인`
                : en
                  ? `Loading ${constituents.length} constituents…`
                  : `${constituents.length}종목 시세 받는 중…`}
            </p>
          ) : (
            /* 모바일 — 수백 개 먼지 타일 대신 섹터를 먼저 크게 보여 주고, 누르면 그 섹터 종목만 확대한다 */
            <div
              data-sp500-sector-grid
              className="grid h-full grid-cols-2 auto-rows-fr gap-1 overflow-y-auto p-1"
              aria-label={en ? `${universeDef.en} sectors — tap to open` : `${universeDef.ko} 섹터 — 눌러서 열기`}
            >
              {sectorTiles.map((sector) => {
                const color = sp500ColorForChange(sector.changePercent);
                const label = sp500SectorLabel(sector.id, en ? "en" : "ko");
                const changeText = formatWallChangePct(sector.changePercent);
                return (
                  <button
                    key={sector.id}
                    type="button"
                    data-sp500-sector-tile={sector.id}
                    data-sp500-tone={color.tone}
                    aria-label={
                      en
                        ? `${label} ${changeText} — open this sector's stocks`
                        : `${label} ${changeText} — 이 섹터 종목 크게 보기`
                    }
                    onClick={() => setDrillSector(sector.id)}
                    style={{ backgroundColor: color.bg, color: color.fg }}
                    className={`flex min-h-16 min-w-0 flex-col justify-between gap-1 rounded-[1px] px-2 py-1.5 text-left leading-none transition-colors duration-300 motion-reduce:transition-none hover:brightness-125 ${FOCUS_RING}`}
                  >
                    <span className="flex w-full min-w-0 items-baseline justify-between gap-1">
                      <span className="min-w-0 truncate font-mono text-meta font-bold">{label}</span>
                      <span className="shrink-0 font-mono text-meta font-bold tabular-nums">{changeText}</span>
                    </span>
                    <span className="flex w-full items-center gap-1.5 font-mono text-micro tabular-nums opacity-80">
                      <span>▲{sector.up}</span>
                      <span>▼{sector.down}</span>
                      <span aria-hidden className="ml-auto">
                        ›
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )
        ) : (
          <>
            {layout.sectors.length === 0 ? (
              <p className="flex h-full items-center justify-center font-mono text-micro text-cv-termMuted">
                {state.status === "failed"
                  ? en
                    ? `${universeDef.en} quotes unavailable — unverified`
                    : `${universeDef.ko} 시세를 받지 못했습니다 — 미확인`
                  : en
                    ? `Loading ${constituents.length} constituents…`
                    : `${constituents.length}종목 시세 받는 중…`}
              </p>
            ) : null}
            {layout.sectors.map((sector) => (
              <div key={sector.id} data-sp500-sector={sector.id}>
                {sector.header ? (
                  <div
                    className="absolute flex items-center gap-1 overflow-hidden border border-cv-termBg bg-cv-termPanel px-1 font-mono text-micro font-bold uppercase leading-none tracking-[0.06em] text-cv-termText"
                    style={{
                      left: pct(sector.header.x, box.width),
                      top: pct(sector.header.y, box.height),
                      width: pct(sector.header.width, box.width),
                      height: pct(sector.header.height, box.height),
                    }}
                  >
                    <span className="truncate">{sp500SectorLabel(sector.id, en ? "en" : "ko")}</span>
                    <SectorChange value={sectorChange.get(sector.id) ?? null} />
                  </div>
                ) : null}
                {sector.industries.map((industry) =>
                  industry.header ? (
                    <div
                      key={industry.key}
                      data-sp500-industry={industry.name}
                      title={industry.name}
                      className="absolute overflow-hidden truncate border-x border-cv-termBg bg-cv-termBg/80 px-1 font-mono text-micro leading-[12px] text-cv-termText3"
                      style={{
                        left: pct(industry.header.x, box.width),
                        top: pct(industry.header.y, box.height),
                        width: pct(industry.header.width, box.width),
                        height: pct(industry.header.height, box.height),
                      }}
                    >
                      {industry.name}
                    </div>
                  ) : null,
                )}
              </div>
            ))}
            {layout.tiles.map((tile) => (
              <Sp500Tile
                key={tile.symbol}
                symbol={tile.symbol}
                quote={state.quotes.get(tile.symbol)}
                x={tile.x}
                y={tile.y}
                width={tile.width}
                height={tile.height}
                boxWidth={box.width}
                boxHeight={box.height}
                selected={tile.symbol === selectedSymbol}
                lang={lang}
                onSelect={select}
              />
            ))}
          </>
        )}
      </div>

      <footer className="flex shrink-0 flex-wrap items-center gap-x-2 border-t border-cv-termLine px-2 py-0.5 font-mono text-micro leading-tight text-cv-termMuted">
        <span data-sp500-count title={universeDef.source}>
          {en
            ? `${state.count}/${state.total || constituents.length} priced · area ∝ market cap · constituents ${universeDef.asOf}`
            : `시세 ${state.count}/${state.total || constituents.length} · 면적 ∝ 시가총액 · 구성 ${universeDef.asOf}`}
        </span>
        {fullLayout.unknown.length > 0 && fullLayout.sectors.length > 0 ? (
          <span data-sp500-unknown>
            {en ? `${fullLayout.unknown.length} without market cap (not drawn)` : `시총 미확인 ${fullLayout.unknown.length}종목(면적 없음)`}
          </span>
        ) : null}
        <span className="ml-auto">
          {en ? "Yahoo Finance · prev-day % · " : "Yahoo Finance · 전일 대비 % · "}
          {updated ? `${updated} KST` : en ? "unverified" : "미확인"}
        </span>
      </footer>
    </section>
  );
});
