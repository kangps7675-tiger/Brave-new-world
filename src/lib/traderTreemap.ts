/**
 * 「3 트레이더창」 S&P 500 히트맵 — 실측 시가총액(marketCap) 비례 squarified treemap.
 *
 * React·네트워크 없음(순수 계산). Finviz 스타일로
 *   1) 바깥 층: 섹터 사각형 면적 ∝ 그 섹터에 속한 종목들의 실제 시가총액 합
 *   2) 안쪽 층: 섹터 안 종목 사각형 면적 ∝ 각 종목의 실제 시가총액
 * 으로 배치한다(Bruls·Huizing·van Wijk squarified treemap).
 *
 * 지키는 것
 *  - 시가총액은 숫자가 유한하고 0보다 클 때만 인정한다. null·0·음수·NaN은 「시총 미확인」으로
 *    따로 모으고 면적 비례 계산에 넣지 않는다(0이나 추정값으로 면적을 지어내지 않는다).
 *  - 정렬은 값 내림차순, 같으면 key 오름차순 고정 — 같은 입력이면 항상 같은 배치.
 *  - 면적은 입력한 상자(width × height) 면적에 비례한다(합 = 상자 면적, 서로 겹치지 않는다).
 */

export type SquarifyItem = {
  key: string;
  value: number;
};

export type TreemapRect = {
  key: string;
  /** 입력 상자 기준 좌표(px) */
  x: number;
  y: number;
  width: number;
  height: number;
  /** 이 사각형이 차지한 실제 값(양수) */
  value: number;
};

/** 시가총액으로 쓸 수 있는 값인가 — 유한한 양수만 인정, 아니면 null */
export function validMarketCap(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return null;
  return value;
}

/** 시가총액(달러) → "$5.02T" · "$502.3B" · "$6.9B" · "$842.0M" · "—" */
export function formatMarketCap(usd: number | null | undefined): string {
  if (typeof usd !== "number" || !Number.isFinite(usd) || usd <= 0) return "—";
  if (usd >= 1e12) return `$${(usd / 1e12).toFixed(2)}T`;
  if (usd >= 1e9) return `$${(usd / 1e9).toFixed(1)}B`;
  if (usd >= 1e6) return `$${(usd / 1e6).toFixed(1)}M`;
  return `$${Math.round(usd)}`;
}

/**
 * squarified treemap — 값에 비례한 면적으로 상자(width × height)를 빈틈·겹침 없이 나눈다.
 * 값이 양수가 아닌 항목은 결과에서 빠진다(면적을 만들지 않는다).
 */
export function squarifyTreemap(
  items: readonly SquarifyItem[],
  width: number,
  height: number,
): TreemapRect[] {
  if (!Array.isArray(items) || items.length === 0) return [];
  if (!(width > 0) || !(height > 0) || !Number.isFinite(width) || !Number.isFinite(height)) return [];

  const entries = items
    .filter((item) => item && typeof item.key === "string" && Number.isFinite(item.value) && item.value > 0)
    .slice()
    .sort((a, b) => {
      const diff = b.value - a.value;
      if (diff !== 0) return diff;
      return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
    });
  if (entries.length === 0) return [];

  const totalValue = entries.reduce((sum, item) => sum + item.value, 0);
  if (!(totalValue > 0)) return [];
  const scale = (width * height) / totalValue;

  type RowEntry = { key: string; value: number; area: number };
  const queue: RowEntry[] = entries.map((item) => ({
    key: item.key,
    value: item.value,
    area: item.value * scale,
  }));

  const out: TreemapRect[] = [];
  let x = 0;
  let y = 0;
  let w = width;
  let h = height;

  /** 한 줄(row)의 최악 가로세로비 — 작을수록 정사각형에 가깝다 */
  const worstAspect = (row: readonly RowEntry[], side: number): number => {
    if (row.length === 0 || !(side > 0)) return Infinity;
    let max = -Infinity;
    let min = Infinity;
    let sum = 0;
    for (const entry of row) {
      if (entry.area > max) max = entry.area;
      if (entry.area < min) min = entry.area;
      sum += entry.area;
    }
    if (!(sum > 0) || !(min > 0)) return Infinity;
    const side2 = side * side;
    return Math.max((side2 * max) / (sum * sum), (sum * sum) / (side2 * min));
  };

  let row: RowEntry[] = [];
  let rowArea = 0;

  const layoutRow = () => {
    if (row.length === 0) return;
    if (w >= h) {
      // 남은 상자의 짧은 변(h)을 따라 세로 열로 놓는다
      const colWidth = rowArea / h;
      let cursorY = y;
      for (const entry of row) {
        const itemHeight = entry.area / colWidth;
        out.push({ key: entry.key, x, y: cursorY, width: colWidth, height: itemHeight, value: entry.value });
        cursorY += itemHeight;
      }
      x += colWidth;
      w -= colWidth;
    } else {
      // 남은 상자의 짧은 변(w)을 따라 가로 줄로 놓는다
      const rowHeight = rowArea / w;
      let cursorX = x;
      for (const entry of row) {
        const itemWidth = entry.area / rowHeight;
        out.push({ key: entry.key, x: cursorX, y, width: itemWidth, height: rowHeight, value: entry.value });
        cursorX += itemWidth;
      }
      y += rowHeight;
      h -= rowHeight;
    }
    row = [];
    rowArea = 0;
  };

  for (let i = 0; i < queue.length; i += 1) {
    const next = queue[i]!;
    if (!(w > 1e-9) || !(h > 1e-9)) {
      // 부동소수점 오차로 상자가 바닥난 경우 — 남은 항목은 면적 0 자리에 둔다(지어내지 않는다)
      out.push({ key: next.key, x, y, width: 0, height: 0, value: next.value });
      continue;
    }
    const side = Math.min(w, h);
    if (row.length === 0) {
      row.push(next);
      rowArea += next.area;
      continue;
    }
    const withNext = [...row, next];
    if (worstAspect(withNext, side) <= worstAspect(row, side)) {
      row.push(next);
      rowArea += next.area;
    } else {
      layoutRow();
      i -= 1; // 다음 루프에서 새 줄의 첫 항목으로 다시 넣는다
    }
  }
  layoutRow();

  // 부동소수점 오차로 0 밑으로 내려간 폭은 0으로 자른다
  for (const rect of out) {
    if (rect.width < 0) rect.width = 0;
    if (rect.height < 0) rect.height = 0;
  }
  return out;
}

/* ── 두 층(섹터 → 종목) 시가총액 트리맵 ─────────────────────── */

export type TreemapSectorInput = {
  id: string;
  tiles: readonly { symbol: string; marketCap: number | null | undefined }[];
};

export type TreemapTileLayout = {
  symbol: string;
  sectorId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  marketCap: number;
};

export type TreemapHeaderLayout = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type TreemapSectorLayout = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** 섹터에 속한 시총 확인 종목의 시가총액 합 */
  marketCap: number;
  /** 확인된 전체 시총에서 이 섹터가 차지하는 몫(0~1) */
  share: number;
  /** 섹터 이름을 얹는 윗줄(자리가 넉넉한 섹터만) — 타일은 이 줄 아래에 놓인다 */
  header: TreemapHeaderLayout | null;
  tiles: TreemapTileLayout[];
};

export type MarketCapTreemapOptions = {
  /** 섹터 이름 줄 높이(px). 0이면 예약하지 않는다(기본 0). */
  sectorHeaderPx?: number;
  /** 이 폭 미만인 섹터는 이름 줄을 예약하지 않고 전체를 타일로 쓴다 */
  sectorMinHeaderWidthPx?: number;
  /** 이름 줄 아래 타일에 남겨야 하는 최소 높이(px) */
  sectorMinInnerHeightPx?: number;
};

export type MarketCapTreemapLayout = {
  width: number;
  height: number;
  sectors: TreemapSectorLayout[];
  /** 시총을 못 가져온 종목 — 면적 비례에서 빼고 별도 구역에 둔다 */
  unknown: { symbol: string; sectorId: string }[];
  totalMarketCap: number;
  knownCount: number;
  unknownCount: number;
};

/**
 * 섹터 → 종목 두 층 squarified treemap.
 * 바깥: 섹터 면적 ∝ 섹터 시총 합, 안쪽: 종목 면적 ∝ 종목 시총.
 * 시총이 없거나 0·음수·NaN인 종목은 `unknown`으로 모으고 어떤 면적도 주지 않는다.
 * `options.sectorHeaderPx`를 주면 자리가 넉넉한 섹터에만 이름 줄을 예약하고 그 아래에 타일을 깐다
 * (예약한 섹터 안에서도 타일 면적 비례는 그대로다).
 */
export function buildMarketCapTreemap(
  sectors: readonly TreemapSectorInput[],
  width: number,
  height: number,
  options: MarketCapTreemapOptions = {},
): MarketCapTreemapLayout {
  const headerPx = Math.max(0, Number.isFinite(options.sectorHeaderPx) ? (options.sectorHeaderPx ?? 0) : 0);
  const minHeaderWidth = options.sectorMinHeaderWidthPx ?? 96;
  const minInnerHeight = options.sectorMinInnerHeightPx ?? 44;
  const unknown: { symbol: string; sectorId: string }[] = [];
  const known: { id: string; tiles: { symbol: string; marketCap: number }[]; total: number }[] = [];
  let knownCount = 0;

  for (const sector of Array.isArray(sectors) ? sectors : []) {
    if (!sector || typeof sector.id !== "string") continue;
    const tiles: { symbol: string; marketCap: number }[] = [];
    let total = 0;
    const seen = new Set<string>();
    for (const tile of Array.isArray(sector.tiles) ? sector.tiles : []) {
      if (!tile || typeof tile.symbol !== "string" || seen.has(tile.symbol)) continue;
      seen.add(tile.symbol);
      const cap = validMarketCap(tile.marketCap);
      if (cap == null) {
        unknown.push({ symbol: tile.symbol, sectorId: sector.id });
        continue;
      }
      tiles.push({ symbol: tile.symbol, marketCap: cap });
      total += cap;
      knownCount += 1;
    }
    if (tiles.length > 0 && total > 0) known.push({ id: sector.id, tiles, total });
  }

  const totalMarketCap = known.reduce((sum, sector) => sum + sector.total, 0);
  const boxWidth = Number.isFinite(width) && width > 0 ? width : 0;
  const boxHeight = Number.isFinite(height) && height > 0 ? height : 0;

  const outer =
    boxWidth > 0 && boxHeight > 0 && known.length > 0
      ? squarifyTreemap(
          known.map((sector) => ({ key: sector.id, value: sector.total })),
          boxWidth,
          boxHeight,
        )
      : [];

  const sectorsOut: TreemapSectorLayout[] = [];
  for (const rect of outer) {
    const sector = known.find((item) => item.id === rect.key);
    if (!sector) continue;
    const hasHeader =
      headerPx > 0 && rect.width >= minHeaderWidth && rect.height >= headerPx + minInnerHeight;
    const innerX = rect.x;
    const innerY = hasHeader ? rect.y + headerPx : rect.y;
    const innerW = rect.width;
    const innerH = hasHeader ? rect.height - headerPx : rect.height;
    const inner = squarifyTreemap(
      sector.tiles.map((tile) => ({ key: tile.symbol, value: tile.marketCap })),
      innerW,
      innerH,
    );
    const capBySymbol = new Map(sector.tiles.map((tile) => [tile.symbol, tile.marketCap] as const));
    const tiles: TreemapTileLayout[] = inner.map((tileRect) => ({
      symbol: tileRect.key,
      sectorId: sector.id,
      x: innerX + tileRect.x,
      y: innerY + tileRect.y,
      width: tileRect.width,
      height: tileRect.height,
      marketCap: capBySymbol.get(tileRect.key) ?? 0,
    }));
    sectorsOut.push({
      id: sector.id,
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height,
      marketCap: sector.total,
      share: totalMarketCap > 0 ? sector.total / totalMarketCap : 0,
      header: hasHeader ? { x: rect.x, y: rect.y, width: rect.width, height: headerPx } : null,
      tiles,
    });
  }

  return {
    width: boxWidth,
    height: boxHeight,
    sectors: sectorsOut,
    unknown,
    totalMarketCap,
    knownCount,
    unknownCount: unknown.length,
  };
}

/* ── 타일 글자 크기 단계 ─────────────────────────────────────── */

export type TileLabelMode = "full" | "compact" | "symbol" | "none";

/**
 * 사각형 실제 크기(px)로 타일 안에 넣을 글자를 고른다.
 * 글자는 11px(text-micro) 밑으로 줄이지 않는다 — 들어갈 자리가 없으면 숨기고 툴팁·aria-label에 맡긴다.
 */
export function tileLabelMode(widthPx: number, heightPx: number): TileLabelMode {
  if (!(widthPx > 0) || !(heightPx > 0) || !Number.isFinite(widthPx) || !Number.isFinite(heightPx)) {
    return "none";
  }
  if (widthPx >= 92 && heightPx >= 52) return "full";
  if (widthPx >= 62 && heightPx >= 30) return "compact";
  if (widthPx >= 40 && heightPx >= 16) return "symbol";
  return "none";
}

/* ── 시총 스냅샷 고정(30초 폴링에 배치가 흔들리지 않게) ─────── */

/**
 * 배치용 시가총액을 고정한다 — 새 값이 이전 값의 `tolerance`(기본 3%) 안이면 이전 값을 유지해
 * 30초 등락률 폴링·시세 갱신 때 사각형 크기·위치가 움직이지 않게 한다.
 *  - 새로 시총이 확인된 종목은 새 값을 쓴다(처음부터 시총이 있던 종목은 1회 고정).
 *  - 시총을 잃은 종목은 뺀다(「시총 미확인」으로 정직하게 내린다).
 *  - 바뀐 것이 없으면 이전 Map을 그대로 돌려준다(리렌더 없음).
 */
export function stabilizeLayoutCaps(
  prev: ReadonlyMap<string, number>,
  next: ReadonlyMap<string, number | null | undefined>,
  tolerance = 0.03,
): ReadonlyMap<string, number> {
  const out = new Map<string, number>();
  for (const [symbol, raw] of next) {
    const cap = validMarketCap(raw);
    if (cap == null) continue;
    const before = prev.get(symbol);
    if (typeof before === "number" && before > 0) {
      const rel = Math.abs(cap - before) / before;
      if (rel <= tolerance) {
        out.set(symbol, before);
        continue;
      }
    }
    out.set(symbol, cap);
  }
  if (prev.size === out.size) {
    let same = true;
    for (const [symbol, value] of out) {
      if (prev.get(symbol) !== value) {
        same = false;
        break;
      }
    }
    if (same) return prev;
  }
  return out;
}
