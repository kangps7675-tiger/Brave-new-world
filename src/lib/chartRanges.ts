/**
 * 차트 기간 10단 공용 규격 — 예측시장(Polymarket·Kalshi)을 뺀 모든 그래프가 같은 기간 단추를 쓴다.
 *
 *  6시간 · 1일 · 1주 · 1개월 · 3개월 · 6개월 · 1년 · 3년 · 5년 · 10년
 *  (6H · 1D · 1W · 1M · 3M · 6M · 1Y · 3Y · 5Y · 10Y)
 *
 * 화면은 이 상수 하나만 보고, 서버도 같은 키로 Yahoo Finance 구간·간격을 고른다.
 *
 * 정직 규칙
 *  - 거래되는 자산(Yahoo Finance 주식·선물·환율·원자재·ETF)은 장중 봉이 있어 10단 모두 연다.
 *    다만 봉이 2개 미만인 구간(장 마감 주말 등)은 값을 지어내지 않고 「봉 없음」으로 비운다.
 *  - 공식·거시 계열은 발표 주기가 있다. 그 주기보다 잘게 쪼갠 구간은 새 점을 만들 수 없으므로
 *    비활성으로 두고 이유를 적는다(일 1회 발표 지표 · 주 1회 발표 지표 · 월 1회 발표 지표).
 *  - 보유한 시계열 길이보다 긴 구간도 비활성(자료 범위 밖)이다.
 */

export const CHART_HOUR_MS = 3_600_000;
export const CHART_DAY_MS = 86_400_000;

/** 기간 10단 — 순서가 곧 배열 순서다(짧은 구간 → 긴 구간). */
export const CHART_TIMEFRAME_KEYS = [
  "6H",
  "1D",
  "1W",
  "1M",
  "3M",
  "6M",
  "1Y",
  "3Y",
  "5Y",
  "10Y",
] as const;

export type ChartTimeframeKey = (typeof CHART_TIMEFRAME_KEYS)[number];

export type ChartTimeframeSpec = {
  key: ChartTimeframeKey;
  labelKo: string;
  labelEn: string;
  /** 구간 길이(ms) — 날짜·시각 슬라이스와 Yahoo 구간 선택에 같은 값을 쓴다 */
  windowMs: number;
};

export const CHART_TIMEFRAMES: readonly ChartTimeframeSpec[] = [
  { key: "6H", labelKo: "6시간", labelEn: "6H", windowMs: 6 * CHART_HOUR_MS },
  { key: "1D", labelKo: "1일", labelEn: "1D", windowMs: CHART_DAY_MS },
  { key: "1W", labelKo: "1주", labelEn: "1W", windowMs: 7 * CHART_DAY_MS },
  { key: "1M", labelKo: "1개월", labelEn: "1M", windowMs: 30 * CHART_DAY_MS },
  { key: "3M", labelKo: "3개월", labelEn: "3M", windowMs: 90 * CHART_DAY_MS },
  { key: "6M", labelKo: "6개월", labelEn: "6M", windowMs: 180 * CHART_DAY_MS },
  { key: "1Y", labelKo: "1년", labelEn: "1Y", windowMs: 365 * CHART_DAY_MS },
  { key: "3Y", labelKo: "3년", labelEn: "3Y", windowMs: 3 * 365 * CHART_DAY_MS },
  { key: "5Y", labelKo: "5년", labelEn: "5Y", windowMs: 5 * 365 * CHART_DAY_MS },
  { key: "10Y", labelKo: "10년", labelEn: "10Y", windowMs: 10 * 365 * CHART_DAY_MS },
] as const;

const BY_KEY: Record<ChartTimeframeKey, ChartTimeframeSpec> = Object.fromEntries(
  CHART_TIMEFRAMES.map((spec) => [spec.key, spec]),
) as Record<ChartTimeframeKey, ChartTimeframeSpec>;

/** 기본 기간 — 거래 자산 그래프는 1개월(옛 30일 스파크라인과 같은 창) */
export const DEFAULT_MARKET_TIMEFRAME: ChartTimeframeKey = "1M";
/** 기본 기간 — 공식·거시 계열 그래프는 1년(옛 1년 추이와 같은 창) */
export const DEFAULT_MACRO_TIMEFRAME: ChartTimeframeKey = "1Y";

export type ChartCadence = "intraday" | "daily" | "weekly" | "monthly";

/**
 * 계열 발표 주기별로 «점이 최소 2개» 나오는 가장 짧은 구간.
 *  - 일간 계열: 1일 구간엔 점이 1개뿐 → 1주(7일 ≈ 영업일 5개)부터 연다.
 *  - 주간 계열: 1주 구간엔 점이 1개뿐 → 1개월(30일 ≈ 주간 보고 4~5개)부터 연다.
 *  - 월간 계열: 1개월 구간엔 점이 1개뿐 → 3개월(90일 ≈ 월간 관측 3개)부터 연다.
 *  - 장중 시세: 10단 모두 연다(봉이 모자란 날은 화면이 「봉 없음」으로 비운다).
 */
export const CADENCE_MIN_WINDOW_MS: Record<Exclude<ChartCadence, "intraday">, number> = {
  daily: 2 * CHART_DAY_MS,
  weekly: 14 * CHART_DAY_MS,
  monthly: 60 * CHART_DAY_MS,
};

export const CADENCE_LABEL: Record<ChartCadence, { ko: string; en: string }> = {
  intraday: { ko: "장중 시세", en: "Intraday quotes" },
  daily: { ko: "일 1회 발표 지표", en: "Daily series" },
  weekly: { ko: "주 1회 발표 지표", en: "Weekly series" },
  monthly: { ko: "월 1회 발표 지표", en: "Monthly series" },
};

export function isChartTimeframeKey(value: unknown): value is ChartTimeframeKey {
  return typeof value === "string" && (CHART_TIMEFRAME_KEYS as readonly string[]).includes(value);
}

export function chartTimeframe(key: ChartTimeframeKey): ChartTimeframeSpec {
  return BY_KEY[key];
}

export function chartTimeframeLabel(key: ChartTimeframeKey, lang: "ko" | "en"): string {
  const spec = BY_KEY[key];
  return lang === "en" ? spec.labelEn : spec.labelKo;
}

/** 이 발표 주기에서 그 구간이 점 2개 이상을 담는가 */
export function isTimeframeEnabledForCadence(cadence: ChartCadence, key: ChartTimeframeKey): boolean {
  if (cadence === "intraday") return true;
  return BY_KEY[key].windowMs >= CADENCE_MIN_WINDOW_MS[cadence];
}

/** 슬라이스 사유를 두 단계로 돌려준다 — 발표 주기 사유가 먼저다 */
export function timeframeDisabledReason(
  cadence: ChartCadence,
  key: ChartTimeframeKey,
  lang: "ko" | "en",
  dataSpanMs?: number | null,
): string | null {
  if (!isTimeframeEnabledForCadence(cadence, key)) return CADENCE_LABEL[cadence][lang];
  if (dataSpanMs != null && Number.isFinite(dataSpanMs) && dataSpanMs > 0) {
    // 보유 시계열보다 긴 구간 — 2% 여유(월 경계·휴일) 안이면 연다
    if (BY_KEY[key].windowMs > dataSpanMs * 1.02) {
      return lang === "en" ? "Outside data span" : "자료 범위 밖";
    }
  }
  return null;
}

export type ChartTimeframeOption = {
  key: ChartTimeframeKey;
  label: string;
  enabled: boolean;
  /** 비활성 사유 (활성이면 null) */
  reason: string | null;
};

/** 기간 단추 10개 — 화면(선택기)과 테스트가 그대로 쓴다 */
export function chartTimeframeOptions(
  cadence: ChartCadence,
  lang: "ko" | "en",
  options: { dataSpanMs?: number | null } = {},
): ChartTimeframeOption[] {
  return CHART_TIMEFRAMES.map((spec) => {
    const reason = timeframeDisabledReason(cadence, spec.key, lang, options.dataSpanMs);
    return {
      key: spec.key,
      label: lang === "en" ? spec.labelEn : spec.labelKo,
      enabled: reason == null,
      reason,
    };
  });
}

/** 관측일('YYYY-MM-DD') 목록이 덮는 길이(ms). 점이 2개 미만이면 null */
export function dataSpanMsFromDates(dates: readonly string[]): number | null {
  let first = Number.POSITIVE_INFINITY;
  let last = Number.NEGATIVE_INFINITY;
  for (const date of dates) {
    const ms = Date.parse(`${date}T00:00:00Z`);
    if (!Number.isFinite(ms)) continue;
    if (ms < first) first = ms;
    if (ms > last) last = ms;
  }
  if (!Number.isFinite(first) || !Number.isFinite(last) || !(last > first)) return null;
  return last - first;
}

/** epoch ms 시각 목록이 덮는 길이(ms). 점이 2개 미만이면 null */
export function dataSpanMsFromTimes(times: readonly number[]): number | null {
  let first = Number.POSITIVE_INFINITY;
  let last = Number.NEGATIVE_INFINITY;
  for (const t of times) {
    if (typeof t !== "number" || !Number.isFinite(t)) continue;
    if (t < first) first = t;
    if (t > last) last = t;
  }
  if (!Number.isFinite(first) || !Number.isFinite(last) || !(last > first)) return null;
  return last - first;
}

export function chartWindowStartMs(key: ChartTimeframeKey, nowMs: number): number {
  return nowMs - BY_KEY[key].windowMs;
}

/** 날짜 계열(오래된 → 최신)을 고른 구간으로 자른다. 기준은 «마지막 관측일»이다 */
export function slicePointsByTimeframeDate<T extends { date: string }>(
  points: readonly T[],
  key: ChartTimeframeKey,
): T[] {
  if (points.length < 2) return points.slice();
  const lastDate = points[points.length - 1]!.date;
  const lastMs = Date.parse(`${lastDate}T00:00:00Z`);
  if (!Number.isFinite(lastMs)) return points.slice();
  const cutoff = new Date(lastMs - BY_KEY[key].windowMs).toISOString().slice(0, 10);
  return points.filter((point) => point.date >= cutoff);
}

/** 시각(ms) 계열을 고른 구간으로 자른다. 기준은 «마지막 점 시각»이다 */
export function slicePointsByTimeframeTime<T extends { t: number }>(
  points: readonly T[],
  key: ChartTimeframeKey,
): T[] {
  if (points.length < 2) return points.slice();
  const lastT = points[points.length - 1]!.t;
  if (!Number.isFinite(lastT)) return points.slice();
  const cutoff = lastT - BY_KEY[key].windowMs;
  return points.filter((point) => point.t >= cutoff);
}

/** 마지막 점 시각에서 뒤로 windowMs 안에 있는 점만 남긴다 */
export function trimPointsToLastWindow<T extends { t: number }>(
  points: readonly T[],
  windowMs: number,
): T[] {
  if (points.length === 0) return [];
  const lastT = points[points.length - 1]!.t;
  if (!Number.isFinite(lastT) || !(windowMs > 0)) return points.slice();
  const cutoff = lastT - windowMs;
  return points.filter((point) => point.t >= cutoff);
}

/**
 * 주간 계열(값 배열, 오래된 것 → 최신, 주 1회 보고)을 기간으로 자른다.
 * 날짜가 없어도 주 수로 센다 — 1개월≈4주 · 1년=52주 · 5년=260주(COT 표본 상한).
 */
export function sliceWeeklyValuesByTimeframe(
  values: readonly number[],
  key: ChartTimeframeKey,
): number[] {
  const weeks = Math.max(2, Math.round(BY_KEY[key].windowMs / (7 * CHART_DAY_MS)));
  return values.slice(-weeks);
}

/** 주간 관측 n개가 덮는 길이(ms) — n개면 간격은 n−1주 */
export function weeklyHistorySpanMs(pointCount: number): number | null {
  if (!Number.isFinite(pointCount) || pointCount < 2) return null;
  return (Math.floor(pointCount) - 1) * 7 * CHART_DAY_MS;
}

/**
 * 점 목록을 최대 maxPoints 개로 균등하게 솎아 낸다. 첫 점과 마지막 점은 남긴다.
 * (orderbookChart.downsampleValues와 같은 규칙 — 순환 참조를 피하려 따로 둔다.)
 */
export function downsampleChartPoints<T>(points: readonly T[], maxPoints: number): T[] {
  if (!Array.isArray(points) || points.length === 0) return [];
  const limit = Math.max(2, Math.floor(maxPoints));
  if (points.length <= limit) return points.slice();
  const last = points.length - 1;
  const keep = new Set<number>();
  for (let i = 0; i < limit; i += 1) {
    keep.add(Math.round((i * last) / (limit - 1)));
  }
  return [...keep].sort((a, b) => a - b).map((idx) => points[idx]!);
}

/* ── Yahoo Finance v8 chart 구간·간격 ─────────────────────────── */

export type YahooChartSpec = {
  /** Yahoo `range` 값 */
  range: string;
  /** Yahoo `interval` 값 */
  interval: string;
  /** 마지막 봉 시각에서 뒤로 이만큼만 남긴다(구간을 정확히 맞추려고) */
  trimLastMs?: number;
  /** 화면으로 넘기는 점 상한 */
  maxPoints: number;
};

/**
 * 거래 자산 10단 → Yahoo Finance v8 chart 요청.
 * 2026-12-22 라이브 확인: 주식·선물·환율·지수 모두 이 조합이 2점 이상을 돌려준다.
 *  - 6H: 5분봉 하루치에서 마지막 6시간만
 *  - 1D: 15분봉 5일치에서 마지막 24시간만 (주식은 마지막 거래일 세션, 24시간 자산은 하루)
 *  - 1W: 30분봉 1개월치에서 마지막 7일만 (5일치면 주말·휴일 낀 주식·선물·금리를 7일로 못 채운다)
 *  - 1M·3M·6M·1Y: 일봉 (1M은 목록의 40일 일봉 스파크라인과 같은 결을 쓴다)
 *  - 3Y: 주봉 5년치에서 마지막 3년만
 *  - 5Y: 주봉 5년
 *  - 10Y: 월봉 10년
 */
export const YAHOO_CHART_SPEC: Record<ChartTimeframeKey, YahooChartSpec> = {
  "6H": { range: "1d", interval: "5m", trimLastMs: 6 * CHART_HOUR_MS, maxPoints: 72 },
  "1D": { range: "5d", interval: "15m", trimLastMs: CHART_DAY_MS, maxPoints: 96 },
  "1W": { range: "1mo", interval: "30m", trimLastMs: 7 * CHART_DAY_MS, maxPoints: 336 },
  "1M": { range: "1mo", interval: "1d", maxPoints: 31 },
  "3M": { range: "3mo", interval: "1d", maxPoints: 90 },
  "6M": { range: "6mo", interval: "1d", maxPoints: 180 },
  "1Y": { range: "1y", interval: "1d", maxPoints: 260 },
  "3Y": { range: "5y", interval: "1wk", trimLastMs: 3 * 365 * CHART_DAY_MS, maxPoints: 160 },
  "5Y": { range: "5y", interval: "1wk", maxPoints: 260 },
  "10Y": { range: "10y", interval: "1mo", maxPoints: 120 },
};
