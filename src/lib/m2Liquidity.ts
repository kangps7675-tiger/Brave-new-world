/**
 * 미국 M2 통화량(유동성) — FRED M2SL 월간, WM2NS 주간.
 *
 * - `FRED_API_KEY`가 있으면 api.stlouisfed.org의 series/observations를 먼저 읽는다.
 * - 키가 없거나 API가 실패하면 키 없이 열리는 fredgraph.csv로 받는다.
 * - WM2NS(주간)는 있으면 덧붙이고, 없거나 실패하면 `weekly.ok:false`로 두고 월간만 쓴다.
 *
 * 받은 값만 쓴다. 원천이 실패했을 때 값을 지어내지 않고 최신·YoY·3개월 연환산을
 * null 또는 ok:false로 둔다. 단위는 FRED 원값(십억 달러)을 조 달러로 나눠 싣는다.
 *
 * YoY = 최신 관측 ÷ 같은 달 1년 전 관측 − 1.
 * 3개월 연환산 = (최신 ÷ 3개월 전 관측)^4 − 1.
 */

import { getFredApiKey } from "@/lib/fred";
import { parseFredCsv } from "@/lib/macro/fredCsv";

export const M2_MONTHLY_SERIES_ID = "M2SL";
export const M2_WEEKLY_SERIES_ID = "WM2NS";
export const M2_SERIES_URL = "https://fred.stlouisfed.org/series/M2SL";
export const M2_WEEKLY_SERIES_URL = "https://fred.stlouisfed.org/series/WM2NS";
/** 화면 스파크라인·영역 그래프에 싣는 최근 점 수 */
export const M2_SPARKLINE_POINTS = 24;
/** 기간 10단(3개월~10년) 그래프용 최근 점 수 — 10년 = 120개월 + 여유 */
export const M2_LONG_HISTORY_POINTS = 121;

const FRED_API_URL = "https://api.stlouisfed.org/fred/series/observations";
const FRED_CSV_URL = "https://fred.stlouisfed.org/graph/fredgraph.csv";
const FRED_UA = "conflict-view/0.2 (+https://www.crosscheckglobe.com)";
const FETCH_TIMEOUT_MS = 12_000;
const MONTHLY_API_LIMIT = 132; // 10년(120개월) + YoY 기준 12개월 여유
const WEEKLY_API_LIMIT = 60;
/** 월간 관측일은 매달 1일 — 같은 달 베이스를 찾을 때 이보다 늦으면 다른 달로 본다 */
const BASE_MAX_LAG_DAYS = 5;

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** FRED 관측 하나. 값 단위는 십억 달러(M2SL·WM2NS 모두 billion USD). */
export type M2Observation = { date: string; value: number };

/** 화면 그래프에 쓰는 점 — 조 달러 단위. */
export type M2SeriesPoint = { date: string; valueTrillion: number };

export type M2MonthlySummary = {
  latestBn: number;
  latestDate: string;
  previousBn: number | null;
  previousDate: string | null;
  momPct: number | null;
  yoyPct: number | null;
  yoyBaseBn: number | null;
  yoyBaseDate: string | null;
  impulse3mAnnualizedPct: number | null;
  impulseBaseBn: number | null;
  impulseBaseDate: string | null;
  series: M2SeriesPoint[];
  /** 기간 10단 그래프용 최근 10년 월간 관측(최대 121점) */
  longSeries: M2SeriesPoint[];
  sparkline: number[];
};

export type M2WeeklySummary = {
  ok: boolean;
  seriesId: typeof M2_WEEKLY_SERIES_ID;
  latestBn: number | null;
  latestDate: string | null;
  latestTrillion: number | null;
  previousBn: number | null;
  previousDate: string | null;
  weeklyChangeBn: number | null;
  series: M2SeriesPoint[];
  sparkline: number[];
  sourceUrl: string;
  error?: string;
};

export type M2SourceId = "m2sl" | "wm2ns";
export type M2FetchVia = "fred-api" | "fred-csv" | "none";

export type M2SourceStatus = {
  id: M2SourceId;
  ok: boolean;
  via: M2FetchVia;
  error?: string;
};

export type M2LiquidityPayload = {
  ok: boolean;
  fetchedAt: string;
  seriesId: typeof M2_MONTHLY_SERIES_ID;
  source: "fred-api" | "fred-csv" | "none";
  latest: { valueTrillion: number; valueBn: number; date: string } | null;
  momPct: number | null;
  yoyPct: number | null;
  yoyBase: { date: string; valueBn: number } | null;
  impulse3mAnnualizedPct: number | null;
  impulseBase: { date: string; valueBn: number } | null;
  /** 최근 24개월 — 오래된 것 → 최신 */
  series: M2SeriesPoint[];
  /** 최근 최대 10년 월간 관측 — 기간 10단 그래프가 이걸 구간별로 잘라 쓴다 */
  longSeries?: M2SeriesPoint[];
  /** `series` 값(조 달러)만 뽑은 배열 — 스파크라인용 */
  sparkline: number[];
  weekly: M2WeeklySummary;
  sources: M2SourceStatus[];
  notes: string[];
  error?: string;
};

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function errorText(reason: unknown): string {
  return reason instanceof Error ? reason.message : String(reason);
}

function toTrillion(valueBn: number): number {
  return round(valueBn / 1000, 3);
}

/** FRED fredgraph.csv 본문(M2SL 등) → 관측 목록 (오래된 → 최신). `.` 결측은 건너뛴다. */
export function parseM2Csv(text: string, seriesId: string = M2_MONTHLY_SERIES_ID): M2Observation[] {
  return parseFredCsv(text, seriesId).observations.map((row) => ({ date: row.date, value: row.value }));
}

/**
 * FRED `series/observations` JSON → 관측 목록 (오래된 → 최신).
 * value는 문자열 `"23532.8"` 또는 `"."`(결측)로 온다. 숫자가 아닌 행은 버린다.
 */
export function parseM2ApiJson(json: unknown): M2Observation[] {
  const rows =
    json && typeof json === "object" && Array.isArray((json as { observations?: unknown }).observations)
      ? ((json as { observations: unknown[] }).observations ?? [])
      : [];
  const byDate = new Map<string, number>();
  for (const raw of rows) {
    if (!raw || typeof raw !== "object") continue;
    const row = raw as { date?: unknown; value?: unknown };
    const date = typeof row.date === "string" ? row.date.trim() : "";
    if (!ISO_DATE_RE.test(date)) continue;
    const value =
      typeof row.value === "number"
        ? Number.isFinite(row.value)
          ? row.value
          : null
        : typeof row.value === "string" && row.value.trim() !== "" && row.value.trim() !== "."
          ? Number(row.value.trim())
          : null;
    if (value == null || !Number.isFinite(value)) continue;
    byDate.set(date, value);
  }
  return [...byDate.entries()]
    .map(([date, value]) => ({ date, value }))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/** `2026-10-01`에서 달을 더하거나 뺀다. 일(day)은 그대로 둔다. */
export function shiftIsoMonths(isoDate: string, months: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) throw new Error(`잘못된 날짜: ${isoDate}`);
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = match[3]!;
  const total = year * 12 + (month - 1) + months;
  const nextYear = Math.floor(total / 12);
  const nextMonth = (total % 12 + 12) % 12 + 1;
  return `${String(nextYear).padStart(4, "0")}-${String(nextMonth).padStart(2, "0")}-${day}`;
}

/**
 * targetDate와 같거나 그 이전인 가장 최근 관측. 관측일이 targetDate보다 `maxLagDays`일
 * 넘게 이르면 다른 달로 보고 null을 돌려준다(13개월 전 값을 12개월 전으로 쓰지 않는다).
 */
export function findObservationOnOrBefore(
  observations: readonly M2Observation[],
  targetDate: string,
  maxLagDays: number = BASE_MAX_LAG_DAYS,
): M2Observation | null {
  let found: M2Observation | null = null;
  for (const observation of observations) {
    if (observation.date <= targetDate) found = observation;
    else break;
  }
  if (!found) return null;
  const lagDays = (Date.parse(`${targetDate}T00:00:00Z`) - Date.parse(`${found.date}T00:00:00Z`)) / 86_400_000;
  if (!Number.isFinite(lagDays) || lagDays > maxLagDays) return null;
  return found;
}

/** M2SL 월간 관측 → 최신·MoM·YoY·3개월 연환산·최근 24점. 관측이 없으면 null. */
export function summarizeM2Monthly(
  observations: readonly M2Observation[],
  options: { points?: number; historyPoints?: number } = {},
): M2MonthlySummary | null {
  const sorted = observations
    .filter((row) => row && ISO_DATE_RE.test(row.date) && typeof row.value === "number" && Number.isFinite(row.value))
    .slice()
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  if (sorted.length === 0) return null;

  const latest = sorted[sorted.length - 1]!;
  const previous = sorted.length >= 2 ? sorted[sorted.length - 2]! : null;
  const yoyBase = findObservationOnOrBefore(sorted, shiftIsoMonths(latest.date, -12));
  const impulseBase = findObservationOnOrBefore(sorted, shiftIsoMonths(latest.date, -3));

  const momPct =
    previous && previous.value !== 0
      ? round(((latest.value - previous.value) / previous.value) * 100, 2)
      : null;
  const yoyPct = yoyBase && yoyBase.value !== 0 ? round(((latest.value / yoyBase.value) - 1) * 100, 2) : null;
  const impulse3mAnnualizedPct =
    impulseBase && impulseBase.value !== 0
      ? round(((latest.value / impulseBase.value) ** 4 - 1) * 100, 2)
      : null;

  const points = Math.max(2, options.points ?? M2_SPARKLINE_POINTS);
  const series = sorted.slice(-points).map((row) => ({
    date: row.date,
    valueTrillion: toTrillion(row.value),
  }));
  const historyPoints = Math.max(points, options.historyPoints ?? M2_LONG_HISTORY_POINTS);
  const longSeries = sorted.slice(-historyPoints).map((row) => ({
    date: row.date,
    valueTrillion: toTrillion(row.value),
  }));

  return {
    latestBn: latest.value,
    latestDate: latest.date,
    previousBn: previous?.value ?? null,
    previousDate: previous?.date ?? null,
    momPct,
    yoyPct,
    yoyBaseBn: yoyBase?.value ?? null,
    yoyBaseDate: yoyBase?.date ?? null,
    impulse3mAnnualizedPct,
    impulseBaseBn: impulseBase?.value ?? null,
    impulseBaseDate: impulseBase?.date ?? null,
    series,
    longSeries,
    sparkline: series.map((point) => point.valueTrillion),
  };
}

export function emptyM2Weekly(error?: string): M2WeeklySummary {
  return {
    ok: false,
    seriesId: M2_WEEKLY_SERIES_ID,
    latestBn: null,
    latestDate: null,
    latestTrillion: null,
    previousBn: null,
    previousDate: null,
    weeklyChangeBn: null,
    series: [],
    sparkline: [],
    sourceUrl: M2_WEEKLY_SERIES_URL,
    ...(error ? { error } : {}),
  };
}

/** WM2NS 주간 관측 → 최신·직전 대비·최근 24점(주). 관측이 없으면 ok:false. */
export function summarizeM2Weekly(
  observations: readonly M2Observation[],
  options: { points?: number; error?: string } = {},
): M2WeeklySummary {
  const sorted = observations
    .filter((row) => row && ISO_DATE_RE.test(row.date) && typeof row.value === "number" && Number.isFinite(row.value))
    .slice()
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  if (sorted.length === 0) return emptyM2Weekly(options.error ?? "no observations");

  const latest = sorted[sorted.length - 1]!;
  const previous = sorted.length >= 2 ? sorted[sorted.length - 2]! : null;
  const points = Math.max(2, options.points ?? M2_SPARKLINE_POINTS);
  const series = sorted.slice(-points).map((row) => ({
    date: row.date,
    valueTrillion: toTrillion(row.value),
  }));

  return {
    ok: true,
    seriesId: M2_WEEKLY_SERIES_ID,
    latestBn: latest.value,
    latestDate: latest.date,
    latestTrillion: toTrillion(latest.value),
    previousBn: previous?.value ?? null,
    previousDate: previous?.date ?? null,
    weeklyChangeBn: previous ? round(latest.value - previous.value, 1) : null,
    series,
    sparkline: series.map((point) => point.valueTrillion),
    sourceUrl: M2_WEEKLY_SERIES_URL,
  };
}

/**
 * 24점 시리즈에서 YoY % 점을 거슬러 계산한다 — 12개월 전 점이 있는 구간만.
 * 점이 13개 미만이면 빈 배열. 관측월(date)을 함께 돌려주어 호버 툴팁이 시각을 적을 수 있게 한다.
 */
export function yoyPointsFromSeries(series: readonly M2SeriesPoint[]): Array<{ date: string; value: number }> {
  const out: Array<{ date: string; value: number }> = [];
  for (let i = 12; i < series.length; i += 1) {
    const base = series[i - 12]!;
    const value = series[i]!;
    if (base.valueTrillion === 0) continue;
    out.push({ date: value.date, value: round(((value.valueTrillion / base.valueTrillion) - 1) * 100, 2) });
  }
  return out;
}

export function yoySparklineFromSeries(series: readonly M2SeriesPoint[]): number[] {
  return yoyPointsFromSeries(series).map((point) => point.value);
}

export function emptyM2LiquidityPayload(error: string): M2LiquidityPayload {
  return {
    ok: false,
    fetchedAt: new Date().toISOString(),
    seriesId: M2_MONTHLY_SERIES_ID,
    source: "none",
    latest: null,
    momPct: null,
    yoyPct: null,
    yoyBase: null,
    impulse3mAnnualizedPct: null,
    impulseBase: null,
    series: [],
    longSeries: [],
    sparkline: [],
    weekly: emptyM2Weekly(error),
    sources: [
      { id: "m2sl", ok: false, via: "none", error },
      { id: "wm2ns", ok: false, via: "none", error },
    ],
    notes: [],
    error,
  };
}

async function fetchFredCsvObservations(fetchImpl: typeof fetch, seriesId: string): Promise<M2Observation[]> {
  const res = await fetchImpl(`${FRED_CSV_URL}?id=${encodeURIComponent(seriesId)}`, {
    headers: { Accept: "text/csv", "User-Agent": FRED_UA },
    cache: "no-store",
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`FRED CSV ${seriesId} HTTP ${res.status}`);
  const contentType = res.headers.get("content-type") ?? "";
  if (!contentType.includes("csv")) {
    throw new Error(`FRED CSV ${seriesId} non-csv response: ${contentType || "no content-type"}`);
  }
  const text = await res.text();
  return parseM2Csv(text, seriesId);
}

async function fetchFredApiObservations(
  fetchImpl: typeof fetch,
  apiKey: string,
  seriesId: string,
  limit: number,
): Promise<M2Observation[]> {
  const params = new URLSearchParams({
    series_id: seriesId,
    api_key: apiKey,
    file_type: "json",
    sort_order: "desc",
    limit: String(limit),
  });
  const res = await fetchImpl(`${FRED_API_URL}?${params.toString()}`, {
    headers: { Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`FRED API ${seriesId} HTTP ${res.status}`);
  const json: unknown = await res.json();
  const observations = parseM2ApiJson(json);
  if (observations.length === 0) throw new Error(`FRED API ${seriesId} returned no observations`);
  return observations;
}

/**
 * M2SL(월간)을 먼저 읽고, 성공하면 WM2NS(주간)를 덧붙인다.
 * 월간을 못 읽으면 payload.ok:false이며 어떤 값도 채우지 않는다.
 */
export async function fetchM2Liquidity(options: { fetchImpl?: typeof fetch } = {}): Promise<M2LiquidityPayload> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const apiKey = getFredApiKey();
  const notes: string[] = [];

  let monthly: M2Observation[] = [];
  let source: M2FetchVia = "none";
  let apiError: string | null = null;
  let m2slError: string | null = null;

  if (apiKey) {
    try {
      monthly = await fetchFredApiObservations(fetchImpl, apiKey, M2_MONTHLY_SERIES_ID, MONTHLY_API_LIMIT);
      source = "fred-api";
    } catch (error) {
      apiError = errorText(error);
    }
  }
  if (monthly.length === 0) {
    try {
      monthly = await fetchFredCsvObservations(fetchImpl, M2_MONTHLY_SERIES_ID);
      source = "fred-csv";
      if (apiError) notes.push("FRED API(M2SL)를 읽지 못해 키 없는 fredgraph.csv로 다시 받았습니다.");
    } catch (error) {
      const csvError = errorText(error);
      m2slError = apiError ? `${apiError} · ${csvError}` : csvError;
    }
  }

  const summary = monthly.length > 0 ? summarizeM2Monthly(monthly) : null;
  const m2Ok = summary !== null;
  if (!m2Ok && m2slError == null) m2slError = "M2SL observations unavailable";

  let weekly: M2WeeklySummary = emptyM2Weekly("M2SL monthly series unavailable");
  let weeklyVia: M2FetchVia = "none";
  if (m2Ok) {
    let weeklyObs: M2Observation[] = [];
    let weeklyApiError: string | null = null;
    let weeklyError: string | null = null;
    if (apiKey) {
      try {
        weeklyObs = await fetchFredApiObservations(fetchImpl, apiKey, M2_WEEKLY_SERIES_ID, WEEKLY_API_LIMIT);
        weeklyVia = "fred-api";
      } catch (error) {
        weeklyApiError = errorText(error);
      }
    }
    if (weeklyObs.length === 0) {
      try {
        weeklyObs = await fetchFredCsvObservations(fetchImpl, M2_WEEKLY_SERIES_ID);
        weeklyVia = "fred-csv";
      } catch (error) {
        const csvError = errorText(error);
        weeklyError = weeklyApiError ? `${weeklyApiError} · ${csvError}` : csvError;
      }
    }
    weekly =
      weeklyObs.length > 0
        ? summarizeM2Weekly(weeklyObs)
        : emptyM2Weekly(weeklyError ?? "WM2NS unavailable");
  }

  notes.push(
    "M2SL: FRED series M2SL — M2 money stock, monthly, seasonally adjusted, billions of USD.",
    "WM2NS: FRED series WM2NS — M2 money stock, weekly, seasonally adjusted, billions of USD (optional).",
    "YoY = latest observation vs the observation one year earlier. 3-month annualized impulse = (latest / observation three months earlier)^4 − 1.",
    "M2SL is released monthly with a lag of several weeks; the date shown is the observation month, not the release date.",
  );

  const sources: M2SourceStatus[] = [
    {
      id: "m2sl",
      ok: m2Ok,
      via: m2Ok ? source : "none",
      ...(m2Ok ? {} : { error: m2slError ?? "no observations" }),
    },
    {
      id: "wm2ns",
      ok: weekly.ok,
      via: weekly.ok ? weeklyVia : "none",
      ...(weekly.ok ? {} : { error: weekly.error }),
    },
  ];

  return {
    ok: m2Ok,
    fetchedAt: new Date().toISOString(),
    seriesId: M2_MONTHLY_SERIES_ID,
    source: m2Ok ? source : "none",
    latest: summary
      ? { valueTrillion: toTrillion(summary.latestBn), valueBn: summary.latestBn, date: summary.latestDate }
      : null,
    momPct: summary?.momPct ?? null,
    yoyPct: summary?.yoyPct ?? null,
    yoyBase:
      summary?.yoyBaseBn != null && summary.yoyBaseDate
        ? { date: summary.yoyBaseDate, valueBn: summary.yoyBaseBn }
        : null,
    impulse3mAnnualizedPct: summary?.impulse3mAnnualizedPct ?? null,
    impulseBase:
      summary?.impulseBaseBn != null && summary.impulseBaseDate
        ? { date: summary.impulseBaseDate, valueBn: summary.impulseBaseBn }
        : null,
    series: summary?.series ?? [],
    longSeries: summary?.longSeries ?? [],
    sparkline: summary?.sparkline ?? [],
    weekly,
    sources,
    notes,
    ...(m2Ok ? {} : { error: m2slError ?? "no observations" }),
  };
}
