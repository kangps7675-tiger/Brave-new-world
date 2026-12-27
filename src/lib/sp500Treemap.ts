/**
 * S&P 500 503종목 히트맵 — 섹터 → 세부 산업 → 종목 세 층 시가총액 트리맵과 시장 폭(순수 계산).
 *
 *  - 면적: 섹터 ∝ 섹터 시총 합, 산업 ∝ 산업 시총 합, 종목 ∝ 종목 시총(Yahoo `marketCap`).
 *    시총이 없는 종목은 면적을 주지 않고 `unknown`으로 따로 센다(0이나 추정값으로 면적을 지어내지 않는다).
 *  - 색: IBM Carbon 데이터 시각화 팔레트의 초록·빨강 세 단계(±0.1% 미만은 회색 보합, 1%·2%에서 한 단계씩 진해진다).
 *    값이 없으면 더 어두운 회색. 남의 히트맵 색표를 쓰지 않는다.
 *  - 시장 폭: 오른 종목·내린 종목·보합 수, 시총 가중 등락률(전체·섹터별). 값이 있는 종목만 센다.
 *  - 같은 입력이면 늘 같은 배치(정렬 고정, 랜덤 없음). 배치용 시총은 `stabilizeLayoutCaps`로 흔들림을 막는다.
 */

import {
  SP500_CONSTITUENTS,
  SP500_SECTORS,
  type Sp500Constituent,
  type Sp500SectorId,
} from "@/lib/sp500";
import { squarifyTreemap, validMarketCap } from "@/lib/traderTreemap";
import type { Sp500QuoteRow } from "@/lib/sp500Quotes";

/* ── 색 ───────────────────────────────────────────────────────── */

export type Sp500Tone = "up" | "down" | "flat" | "none";

export type Sp500TileColor = {
  bg: string;
  fg: string;
  tone: Sp500Tone;
  /** 0 보합 · 1~3 진하기 단계 */
  level: 0 | 1 | 2 | 3;
};

/** IBM Carbon 팔레트 — green 70/60/50, red 80/70/60, gray 80/90 */
export const SP500_COLOR = {
  up: ["#0e6027", "#198038", "#24a148"],
  down: ["#750e13", "#a2191f", "#da1e28"],
  flat: "#393939",
  none: "#262626",
  fg: "#f4f4f4",
  fgMuted: "#8d8d8d",
} as const;

/** 단계 경계(%) — 보합 0.1 미만, 1단계 1 미만, 2단계 2 미만, 3단계 그 위 */
export const SP500_COLOR_STEPS = { flat: 0.1, level2: 1, level3: 2 } as const;

export function sp500ColorForChange(changePercent: number | null | undefined): Sp500TileColor {
  if (changePercent == null || !Number.isFinite(changePercent)) {
    return { bg: SP500_COLOR.none, fg: SP500_COLOR.fgMuted, tone: "none", level: 0 };
  }
  const size = Math.abs(changePercent);
  if (size < SP500_COLOR_STEPS.flat) return { bg: SP500_COLOR.flat, fg: SP500_COLOR.fg, tone: "flat", level: 0 };
  const level: 1 | 2 | 3 = size < SP500_COLOR_STEPS.level2 ? 1 : size < SP500_COLOR_STEPS.level3 ? 2 : 3;
  const palette = changePercent > 0 ? SP500_COLOR.up : SP500_COLOR.down;
  return { bg: palette[level - 1]!, fg: SP500_COLOR.fg, tone: changePercent > 0 ? "up" : "down", level };
}

/* ── 시세 맞추기 ─────────────────────────────────────────────── */

export type Sp500Quote = {
  price: number | null;
  changePercent: number | null;
  marketCap: number | null;
  time: number | null;
};

export function quoteMapFromRows(rows: readonly Sp500QuoteRow[] | null | undefined): Map<string, Sp500Quote> {
  const out = new Map<string, Sp500Quote>();
  for (const row of rows ?? []) {
    if (!row || typeof row.s !== "string") continue;
    out.set(row.s, {
      price: typeof row.p === "number" && Number.isFinite(row.p) ? row.p : null,
      changePercent: typeof row.c === "number" && Number.isFinite(row.c) ? row.c : null,
      marketCap: validMarketCap(row.m),
      time: typeof row.t === "number" && Number.isFinite(row.t) ? row.t : null,
    });
  }
  return out;
}

/* ── 시장 폭 ─────────────────────────────────────────────────── */

export type Sp500SectorStat = {
  id: Sp500SectorId;
  /** 시총 가중 등락률(값이 있는 종목만). 없으면 null */
  changePercent: number | null;
  up: number;
  down: number;
  flat: number;
  marketCap: number;
};

export type Sp500Breadth = {
  up: number;
  down: number;
  flat: number;
  missing: number;
  /** 시총 가중 등락률 — S&P 500 지수 자체가 아니라 받은 종목으로 계산한 값 */
  capWeightedChange: number | null;
  sectors: Sp500SectorStat[];
  /** 시총 상위 종목 가운데 가장 크게 오른·내린 종목(지수에 끼친 기여 = 시총 × 등락률 순) */
  leaders: { symbol: string; contribution: number; changePercent: number }[];
  laggards: { symbol: string; contribution: number; changePercent: number }[];
};

export function buildSp500Breadth(
  quotes: ReadonlyMap<string, Sp500Quote>,
  constituents: readonly Sp500Constituent[] = SP500_CONSTITUENTS,
): Sp500Breadth {
  let up = 0;
  let down = 0;
  let flat = 0;
  let missing = 0;
  let weighted = 0;
  let weightTotal = 0;
  const sectorAcc = new Map<Sp500SectorId, { w: number; wc: number; up: number; down: number; flat: number; cap: number }>();
  const contributions: { symbol: string; contribution: number; changePercent: number }[] = [];
  for (const row of constituents) {
    const quote = quotes.get(row.yahoo);
    const change = quote?.changePercent;
    const acc = sectorAcc.get(row.sector) ?? { w: 0, wc: 0, up: 0, down: 0, flat: 0, cap: 0 };
    if (change == null || !Number.isFinite(change)) {
      missing += 1;
      sectorAcc.set(row.sector, acc);
      continue;
    }
    if (Math.abs(change) < SP500_COLOR_STEPS.flat) {
      flat += 1;
      acc.flat += 1;
    } else if (change > 0) {
      up += 1;
      acc.up += 1;
    } else {
      down += 1;
      acc.down += 1;
    }
    const cap = quote?.marketCap ?? null;
    if (cap != null) {
      weighted += cap * change;
      weightTotal += cap;
      acc.w += cap;
      acc.wc += cap * change;
      acc.cap += cap;
      contributions.push({ symbol: row.yahoo, contribution: (cap * change) / 100, changePercent: change });
    }
    sectorAcc.set(row.sector, acc);
  }
  const sectors: Sp500SectorStat[] = SP500_SECTORS.map((def) => {
    const acc = sectorAcc.get(def.id);
    return {
      id: def.id,
      changePercent: acc && acc.w > 0 ? round2(acc.wc / acc.w) : null,
      up: acc?.up ?? 0,
      down: acc?.down ?? 0,
      flat: acc?.flat ?? 0,
      marketCap: acc?.cap ?? 0,
    };
  });
  const sorted = contributions.slice().sort((a, b) => b.contribution - a.contribution || a.symbol.localeCompare(b.symbol));
  return {
    up,
    down,
    flat,
    missing,
    capWeightedChange: weightTotal > 0 ? round2(weighted / weightTotal) : null,
    sectors,
    leaders: sorted.filter((row) => row.contribution > 0).slice(0, 5),
    laggards: sorted
      .filter((row) => row.contribution < 0)
      .slice(-5)
      .reverse(),
  };
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/* ── 세 층 트리맵 ────────────────────────────────────────────── */

export type Sp500TileRect = {
  symbol: string;
  sector: Sp500SectorId;
  industry: string;
  x: number;
  y: number;
  width: number;
  height: number;
  marketCap: number;
};

export type Sp500HeaderRect = { x: number; y: number; width: number; height: number };

export type Sp500IndustryRect = {
  key: string;
  name: string;
  sector: Sp500SectorId;
  x: number;
  y: number;
  width: number;
  height: number;
  header: Sp500HeaderRect | null;
  tiles: Sp500TileRect[];
};

export type Sp500SectorRect = {
  id: Sp500SectorId;
  x: number;
  y: number;
  width: number;
  height: number;
  marketCap: number;
  share: number;
  header: Sp500HeaderRect | null;
  industries: Sp500IndustryRect[];
};

export type Sp500TreemapLayout = {
  width: number;
  height: number;
  sectors: Sp500SectorRect[];
  tiles: Sp500TileRect[];
  /** 시총을 못 받아 면적을 받지 못한 종목(Yahoo 심볼) */
  unknown: string[];
  knownCount: number;
  totalMarketCap: number;
};

export type Sp500TreemapOptions = {
  sectorHeaderPx?: number;
  industryHeaderPx?: number;
  /** 이름 줄을 얹을 최소 폭·남겨야 할 최소 높이 */
  sectorMinHeaderWidthPx?: number;
  industryMinHeaderWidthPx?: number;
  minInnerHeightPx?: number;
};

function headerFits(width: number, height: number, headerPx: number, minWidth: number, minInner: number): boolean {
  return headerPx > 0 && width >= minWidth && height >= headerPx + minInner;
}

/**
 * 섹터 → 산업 → 종목. `caps`는 배치용 시총(심볼 → 달러). 없는 종목은 `unknown`.
 */
export function buildSp500Treemap(
  caps: ReadonlyMap<string, number>,
  width: number,
  height: number,
  options: Sp500TreemapOptions = {},
  constituents: readonly Sp500Constituent[] = SP500_CONSTITUENTS,
): Sp500TreemapLayout {
  const sectorHeaderPx = options.sectorHeaderPx ?? 14;
  const industryHeaderPx = options.industryHeaderPx ?? 12;
  const sectorMinW = options.sectorMinHeaderWidthPx ?? 72;
  const industryMinW = options.industryMinHeaderWidthPx ?? 64;
  const minInner = options.minInnerHeightPx ?? 22;

  type IndustryAcc = { key: string; name: string; total: number; tiles: { symbol: string; cap: number }[] };
  const bySector = new Map<Sp500SectorId, Map<string, IndustryAcc>>();
  const unknown: string[] = [];
  let knownCount = 0;
  for (const row of constituents) {
    const cap = validMarketCap(caps.get(row.yahoo));
    if (cap == null) {
      unknown.push(row.yahoo);
      continue;
    }
    knownCount += 1;
    const industries = bySector.get(row.sector) ?? new Map<string, IndustryAcc>();
    const key = `${row.sector}:${row.industry}`;
    const acc = industries.get(key) ?? { key, name: row.industry, total: 0, tiles: [] };
    acc.total += cap;
    acc.tiles.push({ symbol: row.yahoo, cap });
    industries.set(key, acc);
    bySector.set(row.sector, industries);
  }

  const sectorTotals = SP500_SECTORS.map((def) => {
    const industries = bySector.get(def.id);
    let total = 0;
    for (const acc of industries?.values() ?? []) total += acc.total;
    return { id: def.id, total };
  }).filter((row) => row.total > 0);
  const totalMarketCap = sectorTotals.reduce((sum, row) => sum + row.total, 0);
  const boxW = Number.isFinite(width) && width > 0 ? width : 0;
  const boxH = Number.isFinite(height) && height > 0 ? height : 0;
  const empty: Sp500TreemapLayout = {
    width: boxW,
    height: boxH,
    sectors: [],
    tiles: [],
    unknown,
    knownCount,
    totalMarketCap,
  };
  if (boxW <= 0 || boxH <= 0 || sectorTotals.length === 0) return empty;

  const outer = squarifyTreemap(
    sectorTotals.map((row) => ({ key: row.id, value: row.total })),
    boxW,
    boxH,
  );
  const sectors: Sp500SectorRect[] = [];
  const allTiles: Sp500TileRect[] = [];
  for (const rect of outer) {
    const id = rect.key as Sp500SectorId;
    const industries = [...(bySector.get(id)?.values() ?? [])];
    const hasHeader = headerFits(rect.width, rect.height, sectorHeaderPx, sectorMinW, minInner);
    const innerY = hasHeader ? rect.y + sectorHeaderPx : rect.y;
    const innerH = hasHeader ? rect.height - sectorHeaderPx : rect.height;
    const industryRects = squarifyTreemap(
      industries.map((acc) => ({ key: acc.key, value: acc.total })),
      rect.width,
      innerH,
    );
    const industriesOut: Sp500IndustryRect[] = [];
    for (const irect of industryRects) {
      const acc = industries.find((item) => item.key === irect.key);
      if (!acc) continue;
      const ix = rect.x + irect.x;
      const iy = innerY + irect.y;
      const iHeader = headerFits(irect.width, irect.height, industryHeaderPx, industryMinW, minInner);
      const tileY = iHeader ? iy + industryHeaderPx : iy;
      const tileH = iHeader ? irect.height - industryHeaderPx : irect.height;
      const tileRects = squarifyTreemap(
        acc.tiles.map((tile) => ({ key: tile.symbol, value: tile.cap })),
        irect.width,
        tileH,
      );
      const capBySymbol = new Map(acc.tiles.map((tile) => [tile.symbol, tile.cap] as const));
      const tiles: Sp500TileRect[] = tileRects.map((trect) => ({
        symbol: trect.key,
        sector: id,
        industry: acc.name,
        x: ix + trect.x,
        y: tileY + trect.y,
        width: trect.width,
        height: trect.height,
        marketCap: capBySymbol.get(trect.key) ?? 0,
      }));
      allTiles.push(...tiles);
      industriesOut.push({
        key: acc.key,
        name: acc.name,
        sector: id,
        x: ix,
        y: iy,
        width: irect.width,
        height: irect.height,
        header: iHeader ? { x: ix, y: iy, width: irect.width, height: industryHeaderPx } : null,
        tiles,
      });
    }
    const total = sectorTotals.find((row) => row.id === id)?.total ?? 0;
    sectors.push({
      id,
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height,
      marketCap: total,
      share: totalMarketCap > 0 ? total / totalMarketCap : 0,
      header: hasHeader ? { x: rect.x, y: rect.y, width: rect.width, height: sectorHeaderPx } : null,
      industries: industriesOut,
    });
  }
  return { width: boxW, height: boxH, sectors, tiles: allTiles, unknown, knownCount, totalMarketCap };
}

/** 타일 글자 단계 — 11px 밑으로 줄이지 않는다. 자리가 없으면 숨기고 툴팁에 맡긴다 */
export type Sp500LabelMode = "full" | "symbol" | "none";

export function sp500LabelMode(width: number, height: number): Sp500LabelMode {
  if (!(width > 0) || !(height > 0)) return "none";
  if (width >= 44 && height >= 30) return "full";
  if (width >= 26 && height >= 14) return "symbol";
  return "none";
}
