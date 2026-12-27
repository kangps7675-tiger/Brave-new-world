/**
 * 시계열 선 그래프의 구간별 색(상승 초록 · 하락 빨강 · 보합 중립)과 호버 툴팁 계산.
 *
 * 2026-12-27 필성 지시 — 「거시경제 그래프도 올라간선 내려간선도 초록 레드로 표시」 ·
 * 「어떤 타임에 올라갔고 어떤 타임에 내려갔고 등등」 · 「호버 툴팁으로 정확한 시각·가격·
 * 직전 대비 등락」.
 *
 *  - 시계열의 **인접 구간(i−1 → i)** 마다 실제 관측값을 비교해 색을 정한다.
 *    전체 선을 시작가 대비 한 색으로 칠하지 않는다.
 *  - 값이 오르면 초록(#34d399), 내리면 빨강(#ef4444), 같으면 중립(#64748b).
 *  - 값·시각은 원본 데이터에 있는 것만 쓴다. 시각이 없으면 「시각 미확인」으로 남긴다.
 */

export const TREND_UP_COLOR = "#34d399";
export const TREND_DOWN_COLOR = "#ef4444";
export const TREND_FLAT_COLOR = "#64748b";

export type TrendDirection = "up" | "down" | "flat";

/** 선 위의 한 점 — 값과 (있으면) 실제 관측 시각·관측일. 없으면 추측하지 않고 비워 둔다 */
export type TrendPoint = {
  value: number;
  /** 실제 관측 시각 (epoch ms, 장중 시세 등). 없으면 null/undefined */
  timestamp?: number | null;
  /** 원본 관측일 문자열(YYYY-MM-DD · YYYY-MM). 있으면 그대로 보여 준다 */
  date?: string | null;
  /** 툴팁에 함께 보일 계열 이름 (선택) */
  seriesLabel?: string | null;
};

export function trendDirection(prev: number, curr: number): TrendDirection {
  if (curr > prev) return "up";
  if (curr < prev) return "down";
  return "flat";
}

export function trendColorForDirection(direction: TrendDirection): string {
  if (direction === "up") return TREND_UP_COLOR;
  if (direction === "down") return TREND_DOWN_COLOR;
  return TREND_FLAT_COLOR;
}

/** 인접한 두 값(prev → curr)의 선 색 — 오르면 초록, 내리면 빨강, 같으면 중립 */
export function trendSegmentColor(prev: number, curr: number): string {
  return trendColorForDirection(trendDirection(prev, curr));
}

export type TrendCoord = { x: number; y: number; value: number };

export type TrendSegment = {
  /** 도착 점 인덱스(구간 i−1 → i) */
  index: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  from: number;
  to: number;
  direction: TrendDirection;
  color: string;
  delta: number;
  deltaPct: number | null;
};

/** 좌표 배열 → 인접 구간 목록. 구간마다 방향·색·직전 대비 변화를 담는다 */
export function buildTrendSegments(coords: readonly TrendCoord[]): TrendSegment[] {
  const out: TrendSegment[] = [];
  for (let i = 1; i < coords.length; i += 1) {
    const a = coords[i - 1]!;
    const b = coords[i]!;
    if (!Number.isFinite(a.value) || !Number.isFinite(b.value)) continue;
    const direction = trendDirection(a.value, b.value);
    const delta = b.value - a.value;
    out.push({
      index: i,
      x1: a.x,
      y1: a.y,
      x2: b.x,
      y2: b.y,
      from: a.value,
      to: b.value,
      direction,
      color: trendColorForDirection(direction),
      delta,
      deltaPct: a.value !== 0 ? (delta / Math.abs(a.value)) * 100 : null,
    });
  }
  return out;
}

/* ── 스파크라인 기하 ──────────────────────────────────────────── */

export type TrendSparkGeometry = {
  width: number;
  height: number;
  pad: number;
  min: number;
  max: number;
  /** 값이 0을 사이에 둘 때만 채운다 (양수만·음수만이면 null) */
  zeroY: number | null;
  /** 선 아래를 닫은 면 (아래쪽은 height) */
  areaPath: string;
  points: Array<{ x: number; y: number; value: number }>;
};

/**
 * 값 배열 → 왼쪽 0 ~ 오른쪽 width 등간격 스파크라인 좌표.
 * `sparklinePoints`와 같은 식(x = i/(n−1)·width, y = height − pad − 비율·(height−2pad))을 쓴다.
 */
export function buildTrendSparklineGeometry(
  values: readonly number[],
  width: number,
  height: number,
  pad = 2,
): TrendSparkGeometry | null {
  if (!(width > 0) || !(height > 0) || pad < 0 || pad * 2 > height) return null;
  const clean = values.filter((value) => typeof value === "number" && Number.isFinite(value));
  if (clean.length < 2) return null;
  let min = clean[0]!;
  let max = clean[0]!;
  for (const value of clean) {
    if (value < min) min = value;
    if (value > max) max = value;
  }
  const span = max - min;
  const usable = height - pad * 2;
  const points = clean.map((value, index) => ({
    x: (index / (clean.length - 1)) * width,
    y: span === 0 ? height / 2 : height - pad - ((value - min) / span) * usable,
    value,
  }));
  const first = points[0]!;
  const last = points[points.length - 1]!;
  const line = points
    .map((point, index) => `${index === 0 ? "M" : "L"}${point.x.toFixed(2)} ${point.y.toFixed(2)}`)
    .join(" ");
  const areaPath = `${line} L${last.x.toFixed(2)} ${height.toFixed(2)} L${first.x.toFixed(2)} ${height.toFixed(2)} Z`;
  const zeroY =
    min < 0 && max > 0 ? height - pad - ((0 - min) / span) * usable : null;
  return { width, height, pad, min, max, zeroY, areaPath, points };
}

/* ── 호버: 포인터 → 가장 가까운 점 ─────────────────────────────── */

/** viewBox x 위치에서 가장 가까운 점 인덱스 */
export function nearestTrendIndex(xs: readonly number[], viewBoxX: number): number | null {
  if (xs.length === 0 || !Number.isFinite(viewBoxX)) return null;
  let best = 0;
  let bestDist = Number.POSITIVE_INFINITY;
  for (let i = 0; i < xs.length; i += 1) {
    const dist = Math.abs(xs[i]! - viewBoxX);
    if (dist < bestDist) {
      bestDist = dist;
      best = i;
    }
  }
  return best;
}

/* ── 시각·툴팁 문구 ───────────────────────────────────────────── */

/** epoch ms → "YYYY-MM-DD HH:MM KST" (보는 사람은 한국 시간 기준) */
export function formatTrendClock(ms: number): string | null {
  if (!Number.isFinite(ms) || ms <= 0) return null;
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Seoul",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(ms));
    const pick = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
    const date = `${pick("year")}-${pick("month")}-${pick("day")}`;
    const time = `${pick("hour")}:${pick("minute")}`;
    if (!date || !time) return null;
    return `${date} ${time} KST`;
  } catch {
    return null;
  }
}

/** epoch ms → UTC 달력 날짜(YYYY-MM-DD) — 일봉·월간 관측의 날짜 라벨로만 쓴다 */
export function utcDateLabel(ms: number): string | null {
  if (!Number.isFinite(ms) || ms <= 0) return null;
  try {
    return new Date(ms).toISOString().slice(0, 10);
  } catch {
    return null;
  }
}

export type TrendTooltipData = {
  index: number;
  /** 직전 점 대비 방향(첫 점은 flat) */
  direction: TrendDirection;
  /** 원본에 시각이 있는가 — false 면 timeText 에 「시각 미확인」이 들어간다 */
  timeKnown: boolean;
  timeText: string;
  dateText: string | null;
  valueText: string;
  /** 직전 대비 부호 있는 변화 + % — 첫 점은 "—" */
  changeText: string;
  changeKnown: boolean;
  delta: number | null;
  deltaPct: number | null;
  seriesLabel: string | null;
};

function signedPctText(pct: number): string {
  const sign = pct > 0 ? "+" : pct < 0 ? "-" : "";
  return `${sign}${Math.abs(pct).toFixed(2)}%`;
}

/**
 * 호버한 점 하나의 툴팁 문구를 만든다.
 *  - 시각: 원본에 시각(epoch ms)이 있으면 KST 시각, 관측일만 있으면 「관측일 · 시각 미확인」,
 *    둘 다 없으면 「시각 미확인」. 추측한 시각을 지어내지 않는다.
 *  - 등락: 직전 점 대비 변화와 % — 첫 점은 직전이 없으므로 「—」.
 */
export function buildTrendTooltip(args: {
  points: readonly TrendPoint[];
  index: number;
  formatValue: (value: number) => string;
  /** 부호 있는 변화 표기(단위 포함). 없으면 부호 + formatValue(|delta|) */
  formatDelta?: (delta: number) => string;
  lang?: "ko" | "en";
  seriesLabel?: string | null;
}): TrendTooltipData | null {
  const point = args.points[args.index];
  if (!point || !Number.isFinite(point.value)) return null;
  const en = args.lang === "en";
  const prev = args.index > 0 ? args.points[args.index - 1] : null;
  const timestamp =
    typeof point.timestamp === "number" && Number.isFinite(point.timestamp) && point.timestamp > 0
      ? point.timestamp
      : null;
  const clock = timestamp != null ? formatTrendClock(timestamp) : null;
  const dateText = typeof point.date === "string" && point.date.trim() ? point.date.trim() : null;
  let timeText: string;
  if (clock) timeText = clock;
  else if (dateText) timeText = `${dateText} · ${en ? "time unknown" : "시각 미확인"}`;
  else timeText = en ? "time unknown" : "시각 미확인";

  const direction = prev ? trendDirection(prev.value, point.value) : "flat";
  const delta = prev ? point.value - prev.value : null;
  const deltaPct =
    prev && prev.value !== 0 && delta != null ? (delta / Math.abs(prev.value)) * 100 : null;
  const formatDelta =
    args.formatDelta ??
    ((d: number) => {
      const sign = d > 0 ? "+" : d < 0 ? "-" : "";
      return `${sign}${args.formatValue(Math.abs(d))}`;
    });
  let changeText = "—";
  if (delta != null) {
    const pctText = deltaPct != null ? ` (${signedPctText(deltaPct)})` : "";
    changeText = `${formatDelta(delta)}${pctText}`;
  }
  return {
    index: args.index,
    direction,
    timeKnown: clock != null,
    timeText,
    dateText,
    valueText: args.formatValue(point.value),
    changeText,
    changeKnown: delta != null,
    delta,
    deltaPct,
    seriesLabel: args.seriesLabel ?? point.seriesLabel ?? null,
  };
}
