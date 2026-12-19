/**
 * 호가창 스타일 차트의 순수 계산 — 화면(React)·네트워크 없이 돈다.
 *
 * 실제 값만 쓴다. 선물·옵션·환율은 일봉 종가로 «가격 사다리»(최근 30일 종가가 어느
 * 가격대에 몇 번 닿았나)와 가격 추이를 그린다. 실시간 L2 호가인 척하지 않는다.
 * Polymarket은 실제 CLOB 호가창이 있으면 그걸 그대로 쓰고, 없을 때만 확률 이력의
 * 분포 사다리를 «실시간 호가 아님»으로 표시한다.
 */

export type LadderSide = "ask" | "bid" | "mid";

export type PriceLadderLevel = {
  /** 가격대 중심 — 버킷의 가운데 값 */
  price: number;
  /** 이 가격대에 들어온 값의 수 (일봉 종가 또는 확률 이력 점) */
  count: number;
  /** count / maxCount, 0~1 */
  depth: number;
  side: LadderSide;
  /** 가장 위·아래 칸이면 high·low */
  extreme: "high" | "low" | null;
};

export type PriceLadder = {
  /** 비싼 가격대부터 내려가는 순서 */
  levels: PriceLadderLevel[];
  high: number;
  low: number;
  current: number;
  /** 현재값이 범위에서 차지하는 위치 0(저점)~1(고점) */
  rangePosition: number | null;
  samples: number;
  maxCount: number;
};

export type SeriesStats = {
  samples: number;
  high: number;
  low: number;
  current: number;
  first: number;
  /** first → current 변화율 % */
  changePct: number | null;
  /** (high - low) / low × 100 */
  rangePct: number | null;
  /** 일간 % 수익률의 표본 표준편차(σ) */
  dailyVolPct: number | null;
};

export type AreaChartGeometry = {
  width: number;
  height: number;
  points: Array<{ x: number; y: number; value: number; label?: string }>;
  linePath: string;
  areaPath: string;
  /** 데이터의 실제 최고·최저 */
  dataMin: number;
  dataMax: number;
  /** y축 스케일 (평평한 계열은 약간 벌려 0 나눗셈을 막는다) */
  min: number;
  max: number;
  last: { x: number; y: number };
  plot: { left: number; right: number; top: number; bottom: number };
};

export type ProbabilityPoint = { t: number; p: number };

export type ProbabilityHistorySummary = {
  /** 다운샘플된 확률 0~1 — 오래된 것 → 최신 */
  values: number[];
  /** 같은 순서의 시각 (유닉스 초) */
  timestamps: number[];
  high: number;
  low: number;
  latest: number;
  first: number;
  /** latest - first, 퍼센트포인트 */
  changePp: number;
  /** (high - low) × 100 */
  rangePp: number;
  /** 다운샘플 전 원래 점 수 */
  samples: number;
};

function finiteValues(values: readonly number[]): number[] {
  const out: number[] = [];
  for (const value of values) {
    if (typeof value === "number" && Number.isFinite(value)) out.push(value);
  }
  return out;
}

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

/**
 * 값 목록 → 가격대 사다리. 최근 `maxPoints`개 값(기본 30)을 `bins`칸(기본 9)으로 나눠
 * 칸마다 들어온 개수를 센다. 현재값보다 위 칸은 ask(빨강), 아래 칸은 bid(초록),
 * 현재값이 들어 있는 칸은 mid다. 값이 2개 미만이거나 전부 같으면 null.
 */
export function buildPriceLadder(
  values: readonly number[],
  current: number | null,
  options: { bins?: number; maxPoints?: number } = {},
): PriceLadder | null {
  const maxPoints = Math.max(2, options.maxPoints ?? 30);
  const points = finiteValues(values).slice(-maxPoints);
  if (points.length < 2) return null;
  const high = Math.max(...points);
  const low = Math.min(...points);
  if (!(high > low)) return null;
  const cur = current != null && Number.isFinite(current) ? current : points[points.length - 1]!;
  const bins = Math.max(3, Math.min(15, Math.round(options.bins ?? 9)));
  const step = (high - low) / bins;
  const counts = new Array<number>(bins).fill(0);
  for (const value of points) {
    const idx = Math.min(bins - 1, Math.max(0, Math.floor((value - low) / step)));
    counts[idx] = (counts[idx] ?? 0) + 1;
  }
  const maxCount = Math.max(...counts);
  const levels: PriceLadderLevel[] = [];
  for (let idx = bins - 1; idx >= 0; idx -= 1) {
    const lower = low + idx * step;
    const upper = lower + step;
    const count = counts[idx] ?? 0;
    const side: LadderSide = lower > cur ? "ask" : upper <= cur ? "bid" : "mid";
    levels.push({
      price: round(lower + step / 2, 6),
      count,
      depth: maxCount > 0 ? round(count / maxCount, 4) : 0,
      side,
      extreme: idx === bins - 1 ? "high" : idx === 0 ? "low" : null,
    });
  }
  const rangePosition = Math.min(1, Math.max(0, (cur - low) / (high - low)));
  return {
    levels,
    high,
    low,
    current: cur,
    rangePosition: round(rangePosition, 4),
    samples: points.length,
    maxCount,
  };
}

/** 최근 `maxPoints`개(기본 30) 종가의 고가·저가·변화율·변동폭·일간 변동성. */
export function priceSeriesStats(
  closes: readonly number[],
  current: number | null,
  options: { maxPoints?: number } = {},
): SeriesStats | null {
  const maxPoints = Math.max(2, options.maxPoints ?? 30);
  const points = finiteValues(closes).slice(-maxPoints);
  if (points.length < 2) return null;
  const high = Math.max(...points);
  const low = Math.min(...points);
  const first = points[0]!;
  const last = points[points.length - 1]!;
  const cur = current != null && Number.isFinite(current) ? current : last;

  const returns: number[] = [];
  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1]!;
    if (prev !== 0) returns.push(((points[i]! - prev) / prev) * 100);
  }
  let dailyVolPct: number | null = null;
  if (returns.length >= 2) {
    const mean = returns.reduce((sum, r) => sum + r, 0) / returns.length;
    const variance = returns.reduce((sum, r) => sum + (r - mean) ** 2, 0) / (returns.length - 1);
    const stdev = Math.sqrt(variance);
    dailyVolPct = Number.isFinite(stdev) ? round(stdev, 2) : null;
  }

  return {
    samples: points.length,
    high,
    low,
    current: cur,
    first,
    changePct: first !== 0 ? round(((cur - first) / first) * 100, 2) : null,
    rangePct: low !== 0 ? round(((high - low) / low) * 100, 2) : null,
    dailyVolPct,
  };
}

/**
 * 값 목록을 최대 `maxPoints`개로 균등하게 솎아 낸다. 첫 점과 마지막 점은 남긴다.
 * Polymarket 1개월 이력은 점이 1,000개를 넘을 수 있어 SVG 경로가 길어지지 않게 쓴다.
 */
export function downsampleValues<T>(values: readonly T[], maxPoints: number): T[] {
  if (!Array.isArray(values) || values.length === 0) return [];
  const limit = Math.max(2, Math.floor(maxPoints));
  if (values.length <= limit) return values.slice();
  const last = values.length - 1;
  const keep = new Set<number>();
  const count = Math.min(limit, values.length);
  for (let i = 0; i < count; i += 1) {
    keep.add(Math.round((i * last) / (count - 1)));
  }
  return [...keep].sort((a, b) => a - b).map((idx) => values[idx]!);
}

/** 값 목록 → 선+영역 SVG 경로와 축 좌표. 값이 2개 미만이면 null. */
export function areaChartGeometry(
  values: readonly number[],
  options: {
    width?: number;
    height?: number;
    padLeft?: number;
    padRight?: number;
    padTop?: number;
    padBottom?: number;
    labels?: readonly string[];
  } = {},
): AreaChartGeometry | null {
  const labels = options.labels ?? [];
  const entries: Array<{ value: number; label?: string }> = [];
  values.forEach((value, index) => {
    if (typeof value === "number" && Number.isFinite(value)) {
      const label = labels[index];
      entries.push(label != null ? { value, label } : { value });
    }
  });
  if (entries.length < 2) return null;

  const width = options.width ?? 300;
  const height = options.height ?? 88;
  const padLeft = options.padLeft ?? 4;
  const padRight = options.padRight ?? 40;
  const padTop = options.padTop ?? 8;
  const padBottom = options.padBottom ?? 12;
  const plotWidth = width - padLeft - padRight;
  const plotHeight = height - padTop - padBottom;
  if (!(plotWidth > 0) || !(plotHeight > 0)) return null;

  let dataMin = Infinity;
  let dataMax = -Infinity;
  for (const entry of entries) {
    if (entry.value < dataMin) dataMin = entry.value;
    if (entry.value > dataMax) dataMax = entry.value;
  }
  let min = dataMin;
  let max = dataMax;
  if (max - min < 1e-12) {
    const delta = Math.max(Math.abs(max) * 0.01, 0.01);
    min -= delta;
    max += delta;
  }

  const n = entries.length;
  const xFor = (index: number) => padLeft + (index / (n - 1)) * plotWidth;
  const yFor = (value: number) => padTop + plotHeight - ((value - min) / (max - min)) * plotHeight;

  const points = entries.map((entry, index) => {
    const x = xFor(index);
    const y = yFor(entry.value);
    return entry.label != null ? { x, y, value: entry.value, label: entry.label } : { x, y, value: entry.value };
  });

  let linePath = "";
  for (let i = 0; i < points.length; i += 1) {
    const point = points[i]!;
    linePath += `${i === 0 ? "M" : "L"}${point.x.toFixed(2)} ${point.y.toFixed(2)} `;
  }
  linePath = linePath.trim();
  const first = points[0]!;
  const last = points[points.length - 1]!;
  const bottom = padTop + plotHeight;
  const areaPath = `${linePath} L${last.x.toFixed(2)} ${bottom.toFixed(2)} L${first.x.toFixed(2)} ${bottom.toFixed(2)} Z`;

  return {
    width,
    height,
    points,
    linePath,
    areaPath,
    dataMin,
    dataMax,
    min,
    max,
    last: { x: last.x, y: last.y },
    plot: { left: padLeft, right: width - padRight, top: padTop, bottom },
  };
}

/**
 * Polymarket 확률 이력(유닉스 초, 0~1) → 요약과 다운샘플된 확률·시각 배열.
 * 범위 밖의 값이나 숫자가 아닌 점은 버린다. 점이 2개 미만이면 null.
 */
export function summarizeProbabilityHistory(
  points: readonly ProbabilityPoint[],
  options: { maxPoints?: number } = {},
): ProbabilityHistorySummary | null {
  const clean = points
    .filter(
      (point) =>
        point &&
        typeof point.t === "number" &&
        Number.isFinite(point.t) &&
        typeof point.p === "number" &&
        Number.isFinite(point.p) &&
        point.p >= 0 &&
        point.p <= 1,
    )
    .slice()
    .sort((a, b) => a.t - b.t);
  if (clean.length < 2) return null;

  const sampled = downsampleValues(clean, options.maxPoints ?? 90);
  const values = sampled.map((point) => point.p);
  const timestamps = sampled.map((point) => point.t);
  const allValues = clean.map((point) => point.p);
  const high = Math.max(...allValues);
  const low = Math.min(...allValues);
  const first = clean[0]!.p;
  const latest = clean[clean.length - 1]!.p;

  return {
    values,
    timestamps,
    high,
    low,
    latest,
    first,
    changePp: round((latest - first) * 100, 1),
    rangePp: round((high - low) * 100, 1),
    samples: clean.length,
  };
}
