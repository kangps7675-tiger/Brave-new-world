/**
 * 기관 매크로 데스크 — 연준 순유동성(WALCL − TGA − ON RRP), 채권 변동성(^MOVE) ·
 * 하이일드 스프레드(BAMLH0A0HYM2), 장단기 금리차(T10Y2Y) · 실질금리(DFII10),
 * 기대인플레(T10YIE) · 구리/금 비율(HG=F ÷ GC=F).
 *
 * 원천:
 *  - FRED (WALCL · BAMLH0A0HYM2 · T10Y2Y · DFII10 · T10YIE): 서버 `FRED_API_KEY`가 있으면
 *    api.stlouisfed.org를 쓰고, 없거나 실패하면 키 없이 열리는 fredgraph.csv로 폴백한다.
 *  - Yahoo Finance chart: ^MOVE · HG=F · GC=F (1년 일봉).
 *    COMMERCIAL-WARNING(yahoo-finance) — 노란불 4. 비상업 약관 소스라 상업 티어에서는 일부로 끄지 않는다.
 *    유료 출시 전에 FRED 확대 + 유료 시세 라이선스로 교체할 것.
 *    @see src/lib/commercial/yahooFinanceNotice.ts · docs/commercial-licensing.md
 *  - U.S. Treasury Fiscal Data: TGA 일간 잔액. FRBNY Markets Data: ON RRP 일간 낙찰액.
 *    둘 다 `dollarLiquidity.ts`의 파서를 그대로 쓴다.
 *
 * 받은 값만 쓴다. 한 원천이 실패하면 그 계열만 `ok:false`와 사유를 남기고,
 * 값이나 방향을 지어내지 않는다. 순유동성은 WALCL·TGA·ON RRP가 모두 있을 때만 계산한다.
 *
 * 레짐 래더(호가창 형태)는 최근 1년 관측에서 실제로 읽은 최고·최저·분위수와 명시한
 * 임계선만 세운다. 막대 길이는 그 수준 이상(위)·이하(아래)에 머문 관측일의 비율이며,
 * 실시간 호가 잔량이 아니다.
 */

import { parseFredCsv, type FredObservation } from "@/lib/macro/fredCsv";
import {
  LIQUIDITY_SOURCE_URLS,
  parseRrpOperations,
  parseTgaRows,
  shiftIsoDate,
} from "@/lib/dollarLiquidity";
import { CHART_DAY_MS, chartTimeframe, downsampleChartPoints, type ChartTimeframeKey } from "@/lib/chartRanges";

export type MacroDeskSourceId =
  | "fred-walcl"
  | "fred-hy-oas"
  | "fred-t10y2y"
  | "fred-dfii10"
  | "fred-t10yie"
  | "yahoo-move"
  | "yahoo-copper"
  | "yahoo-gold"
  | "treasury-tga"
  | "nyfed-rrp"
  | "derived-net-liquidity"
  | "derived-copper-gold";

export type MacroDeskUnit = "usd_tn" | "usd_bn" | "usd" | "pct" | "bps" | "index" | "ratio";

export type MacroDeskIndicatorId = "liquidity" | "risk" | "curve" | "inflation";

export type MacroDeskRegimeTone = "ok" | "warn" | "danger" | "info" | "muted";

export type MacroDeskRegime = {
  id: string;
  tone: MacroDeskRegimeTone;
  labelKo: string;
  labelEn: string;
};

export type MacroDeskPoint = { date: string; value: number };

export type MacroDeskStats = {
  windowDays: number;
  count: number;
  min: number;
  max: number;
  minDate: string;
  maxDate: string;
  p10: number;
  p25: number;
  median: number;
  p75: number;
  p90: number;
  /** 최신값의 표본 내 백분위 (0-100) */
  percentile: number;
};

export type MacroDeskSeries = {
  ok: boolean;
  sourceId: MacroDeskSourceId;
  sourceUrl: string;
  unit: MacroDeskUnit;
  digits: number;
  /** 데이터 발표 주기·지연 구분 */
  cadenceId: MacroDeskCadenceId;
  value: number | null;
  date: string | null;
  previous: number | null;
  previousDate: string | null;
  change: number | null;
  weekAgo: number | null;
  weekAgoDate: string | null;
  weeklyChange: number | null;
  stats: MacroDeskStats | null;
  /** 최근 1년 관측 (오래된 → 최신). 차트·래더가 쓴다. */
  history: MacroDeskPoint[];
  error?: string;
};

export type MacroDeskThreshold = {
  value: number;
  labelKo: string;
  labelEn: string;
  tone: MacroDeskRegimeTone;
};

export type MacroDeskLadderRow = {
  side: "above" | "current" | "below";
  kind: "observed-extreme" | "percentile" | "threshold" | "current";
  value: number;
  labelKo: string;
  labelEn: string;
  /** 최근 1년 관측 중 이 수준 이상(위)·이하(아래)에 머문 날의 비율(%) */
  sharePct: number | null;
  date: string | null;
  tone?: MacroDeskRegimeTone;
};

export type MacroDeskLadder = {
  sourceId: MacroDeskSourceId;
  labelKo: string;
  labelEn: string;
  unit: MacroDeskUnit;
  digits: number;
  current: number;
  percentile: number | null;
  rows: MacroDeskLadderRow[];
};

export type MacroDeskIndicator = {
  id: MacroDeskIndicatorId;
  ok: boolean;
  series: MacroDeskSeries[];
  ladders: MacroDeskLadder[];
  regime: MacroDeskRegime | null;
  secondaryRegime: MacroDeskRegime | null;
};

export type MacroDeskSourceStatus = {
  id: MacroDeskSourceId;
  ok: boolean;
  error?: string;
};

export type MacroDeskPayload = {
  ok: boolean;
  fetchedAt: string;
  indicators: MacroDeskIndicator[];
  sources: MacroDeskSourceStatus[];
  notes: string[];
};

export const MACRO_DESK_SOURCE_URLS = {
  walcl: "https://fred.stlouisfed.org/series/WALCL",
  hyOas: "https://fred.stlouisfed.org/series/BAMLH0A0HYM2",
  t10y2y: "https://fred.stlouisfed.org/series/T10Y2Y",
  dfii10: "https://fred.stlouisfed.org/series/DFII10",
  t10yie: "https://fred.stlouisfed.org/series/T10YIE",
  move: "https://finance.yahoo.com/quote/%5EMOVE",
  copper: "https://finance.yahoo.com/quote/HG%3DF",
  gold: "https://finance.yahoo.com/quote/GC%3DF",
  tga: LIQUIDITY_SOURCE_URLS.treasuryTga,
  rrp: LIQUIDITY_SOURCE_URLS.nyFedRrp,
} as const;

/** FRED series id */
export const MACRO_DESK_FRED_SERIES = {
  walcl: "WALCL",
  hyOas: "BAMLH0A0HYM2",
  t10y2y: "T10Y2Y",
  dfii10: "DFII10",
  t10yie: "T10YIE",
} as const;

/**
 * 레짐 판정에 쓰는 임계선. 모두 화면에 그대로 적는다.
 *  - ^MOVE > 110 · 하이일드 OAS > 4.0% → 위험
 *  - T10Y2Y < 0 → 역전
 *  - DFII10 ≥ 2.0% → 긴축적 실질금리, < 0 → 완화적
 *  - T10YIE ≥ 2.5% → 인플레 경계 (2.0%는 목표선)
 */
export const MACRO_DESK_THRESHOLDS = {
  moveStress: 110,
  hyOasStressPct: 4.0,
  inversionLine: 0,
  realRateZero: 0,
  realRateRestrictivePct: 2.0,
  breakevenTargetPct: 2.0,
  breakevenElevatedPct: 2.5,
} as const;

/**
 * 데이터 발표 주기·지연 — 실시간처럼 오인되지 않게 화면과 응답에 그대로 적는다.
 *  - Yahoo Finance(^MOVE·HG=F·GC=F): 장중 시세, 약 15분 지연
 *  - 미 연준 공식 일간(T10Y2Y·DFII10·T10YIE·BAMLH0A0HYM2): 영업일 종가, 하루~이틀 지연
 *  - 미 연준 주간(WALCL): 매주 목요일 발표
 */
export type MacroDeskCadenceId =
  | "fed-weekly-thursday"
  | "fed-daily-close"
  | "yahoo-delayed-15m"
  | "treasury-daily"
  | "nyfed-daily"
  | "mixed-weekly-daily";

export type MacroDeskCadence = {
  id: MacroDeskCadenceId;
  /** 줄·배지 옆에 붙는 짧은 표 */
  shortKo: string;
  shortEn: string;
  /** 출처 줄에 적는 전체 설명 */
  longKo: string;
  longEn: string;
};

export const MACRO_DESK_CADENCE: Record<MacroDeskCadenceId, MacroDeskCadence> = {
  "fed-weekly-thursday": {
    id: "fed-weekly-thursday",
    shortKo: "주간 발표 (목)",
    shortEn: "Weekly (Thu)",
    longKo: "미 연준(세인트루이스 연은) 주간 발표(매주 목요일)",
    longEn: "US Federal Reserve (St. Louis Fed) weekly release (Thursdays)",
  },
  "fed-daily-close": {
    id: "fed-daily-close",
    shortKo: "일간 종가",
    shortEn: "Daily close",
    longKo: "미 연준(세인트루이스 연은) 공식 일간(영업일 종가, 하루~이틀 지연)",
    longEn: "US Federal Reserve (St. Louis Fed) official daily close (1–2 business day lag)",
  },
  "yahoo-delayed-15m": {
    id: "yahoo-delayed-15m",
    shortKo: "약 15분 지연",
    shortEn: "~15m delayed",
    longKo: "Yahoo Finance 장중 시세(약 15분 지연)",
    longEn: "Yahoo Finance intraday quote (~15m delayed)",
  },
  "treasury-daily": {
    id: "treasury-daily",
    shortKo: "일간 공시",
    shortEn: "Daily",
    longKo: "미 재무부 일간 공시(Daily Treasury Statement)",
    longEn: "U.S. Treasury Daily Treasury Statement (daily, published after each business day)",
  },
  "nyfed-daily": {
    id: "nyfed-daily",
    shortKo: "일간",
    shortEn: "Daily",
    longKo: "뉴욕 연은 일간 운영 결과",
    longEn: "NY Fed daily operation results",
  },
  "mixed-weekly-daily": {
    id: "mixed-weekly-daily",
    shortKo: "주간(목) + 일간",
    shortEn: "Weekly (Thu) + daily",
    longKo: "WALCL 주간 발표(매주 목요일)에 TGA·ON RRP 일간 값을 반영",
    longEn: "Weekly WALCL release (Thursdays) combined with daily TGA and ON RRP",
  },
};

export const MACRO_DESK_CADENCE_BY_SOURCE: Record<MacroDeskSourceId, MacroDeskCadenceId> = {
  "fred-walcl": "fed-weekly-thursday",
  "fred-hy-oas": "fed-daily-close",
  "fred-t10y2y": "fed-daily-close",
  "fred-dfii10": "fed-daily-close",
  "fred-t10yie": "fed-daily-close",
  "yahoo-move": "yahoo-delayed-15m",
  "yahoo-copper": "yahoo-delayed-15m",
  "yahoo-gold": "yahoo-delayed-15m",
  "treasury-tga": "treasury-daily",
  "nyfed-rrp": "nyfed-daily",
  "derived-net-liquidity": "mixed-weekly-daily",
  "derived-copper-gold": "yahoo-delayed-15m",
};

const FRED_CSV_BASE = "https://fred.stlouisfed.org/graph/fredgraph.csv";
const FRED_API_BASE = "https://api.stlouisfed.org/fred/series/observations";
const YAHOO_CHART_BASE = "https://query1.finance.yahoo.com/v8/finance/chart";
const RRP_API_BASE = "https://markets.newyorkfed.org/api/rp/reverserepo/propositions/search.json";

const HTTP_USER_AGENT =
  "Mozilla/5.0 (compatible; CrossCheckGlobe/0.2; +https://www.crosscheckglobe.com)";
const FETCH_TIMEOUT_MS = 12_000;

/** TGA 300영업일(약 14개월) — 1년 순유동성 궤적을 그릴 만큼 받는다. */
export const MACRO_TGA_API_URL =
  "https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v1/accounting/dts/operating_cash_balance" +
  "?filter=account_type%3Aeq%3ATreasury+General+Account+%28TGA%29+Closing+Balance" +
  "&sort=-record_date&page%5Bsize%5D=300" +
  "&fields=record_date%2Caccount_type%2Cclose_today_bal%2Copen_today_bal";

export const MACRO_RRP_LOOKBACK_DAYS = 380;
export const MACRO_DESK_LOOKBACK_DAYS = 400;
export const MACRO_DESK_WINDOW_DAYS = 365;
const HISTORY_LIMIT = 260;

export function macroFredCsvUrl(seriesId: string, cosd?: string): string {
  const params = new URLSearchParams({ id: seriesId });
  if (cosd) params.set("cosd", cosd);
  return `${FRED_CSV_BASE}?${params.toString()}`;
}

export function macroFredApiUrl(seriesId: string, apiKey: string, cosd?: string): string {
  const params = new URLSearchParams({
    series_id: seriesId,
    api_key: apiKey,
    file_type: "json",
    sort_order: "asc",
  });
  if (cosd) params.set("observation_start", cosd);
  return `${FRED_API_BASE}?${params.toString()}`;
}

export function macroYahooChartUrl(
  symbol: string,
  options: { lookbackDays?: number; nowMs?: number } = {},
): string {
  const lookbackDays = options.lookbackDays ?? MACRO_DESK_LOOKBACK_DAYS;
  if (lookbackDays > MACRO_DESK_LOOKBACK_DAYS) {
    // 1년을 넘는 구간은 날짜 구간(period1·period2)으로 받는다 — range=1y 로는 부족하다
    const nowMs = options.nowMs ?? Date.now();
    const endSec = Math.floor(nowMs / 1000);
    const startSec = endSec - Math.round(lookbackDays * 86_400);
    return `${YAHOO_CHART_BASE}/${encodeURIComponent(symbol)}?period1=${startSec}&period2=${endSec}&interval=1d`;
  }
  return `${YAHOO_CHART_BASE}/${encodeURIComponent(symbol)}?range=1y&interval=1d`;
}

export function macroRrpApiUrl(now: Date, lookbackDays: number = MACRO_RRP_LOOKBACK_DAYS): string {
  const end = now.toISOString().slice(0, 10);
  const start = shiftIsoDate(end, -lookbackDays);
  return `${RRP_API_BASE}?startDate=${start}&endDate=${end}`;
}

/** TGA URL — 1년 이내는 고정 300영업일 URL, 더 긴 구간은 날짜 필터와 5,000행으로 받는다 */
export function macroTgaApiUrl(
  options: { lookbackDays?: number; now?: Date } = {},
): string {
  const lookbackDays = options.lookbackDays ?? MACRO_DESK_LOOKBACK_DAYS;
  if (lookbackDays <= MACRO_DESK_LOOKBACK_DAYS) return MACRO_TGA_API_URL;
  const now = options.now ?? new Date();
  const cosd = shiftIsoDate(now.toISOString().slice(0, 10), -lookbackDays);
  return (
    "https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v1/accounting/dts/operating_cash_balance" +
    "?filter=account_type%3Aeq%3ATreasury+General+Account+%28TGA%29+Closing+Balance" +
    `%2Crecord_date%3Agte%3A${cosd}` +
    "&sort=-record_date&page%5Bsize%5D=5000" +
    "&fields=record_date%2Caccount_type%2Cclose_today_bal%2Copen_today_bal"
  );
}

/** 3년·5년·10년 차트 이력 — 구간(일)과 점 상한. 1년 이하이면 null(기본 응답으로 충분) */
export function macroLongHistorySpec(
  timeframe: ChartTimeframeKey,
): { chartWindowDays: number; lookbackDays: number; chartHistoryLimit: number } | null {
  const windowDays = Math.ceil(chartTimeframe(timeframe).windowMs / CHART_DAY_MS);
  if (windowDays <= MACRO_DESK_WINDOW_DAYS) return null;
  return {
    chartWindowDays: windowDays,
    // FRED 공개 지연(1~2영업일)과 월 경계 여유
    lookbackDays: windowDays + 35,
    chartHistoryLimit: timeframe === "10Y" ? 200 : 220,
  };
}

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function errorText(reason: unknown): string {
  return reason instanceof Error ? reason.message : String(reason);
}

function sortPoints(points: readonly MacroDeskPoint[]): MacroDeskPoint[] {
  return [...points]
    .filter((p) => typeof p.date === "string" && Number.isFinite(p.value))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** 날짜 오름차순 점 목록에서 그 날짜 이전(포함)의 마지막 점 */
export function pointOnOrBefore(
  pointsAsc: readonly MacroDeskPoint[],
  date: string,
): MacroDeskPoint | null {
  let found: MacroDeskPoint | null = null;
  for (const point of pointsAsc) {
    if (point.date > date) break;
    found = point;
  }
  return found;
}

// ── 숫자 표기 ─────────────────────────────────────────────────────

function groupFixed(value: number, digits: number): string {
  return Math.abs(value).toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

/** 값 표기 — 단위별로 약속한 꼴. 값이 없으면 — */
export function formatMacroDeskValue(
  value: number | null | undefined,
  unit: MacroDeskUnit,
  digits?: number,
): string {
  if (value == null || !Number.isFinite(value)) return "—";
  const sign = value < 0 ? "-" : "";
  const abs = Math.abs(value);
  switch (unit) {
    case "usd_tn":
      return `${sign}$${abs.toFixed(digits ?? 2)}T`;
    case "usd_bn":
      return `${sign}$${abs.toFixed(digits ?? 1)}B`;
    case "usd":
      return `${sign}$${groupFixed(abs, digits ?? 2)}`;
    case "pct":
      return `${value.toFixed(digits ?? 2)}%`;
    case "bps":
      return `${value > 0 ? "+" : value < 0 ? "-" : ""}${Math.abs(value).toFixed(digits ?? 0)}bp`;
    case "index":
      return value.toFixed(digits ?? 1);
    case "ratio":
      return abs < 0.01 ? value.toFixed(digits ?? 6) : value.toFixed(digits ?? 3);
  }
}

/** 변화 표기 — 같은 단위의 부호 있는 차이 */
export function formatMacroDeskDelta(
  change: number | null | undefined,
  unit: MacroDeskUnit,
  digits?: number,
): string {
  if (change == null || !Number.isFinite(change)) return "—";
  const d = digits ?? (unit === "usd_tn" ? 2 : unit === "usd_bn" ? 1 : unit === "pct" ? 2 : unit === "ratio" ? 6 : 0);
  const sign = change > 0 ? "+" : change < 0 ? "-" : "";
  const abs = Math.abs(change);
  switch (unit) {
    case "usd_tn":
      return `${sign}$${abs.toFixed(d)}T`;
    case "usd_bn":
      return `${sign}$${abs.toFixed(d)}B`;
    case "usd":
      return `${sign}$${groupFixed(abs, d)}`;
    case "pct":
      return `${sign}${abs.toFixed(d)}%p`;
    case "bps":
      return `${sign}${abs.toFixed(d)}bp`;
    case "index":
      return `${sign}${abs.toFixed(d)}`;
    case "ratio":
      return `${sign}${abs.toFixed(d)}`;
  }
}

// ── 통계 · 래더 ──────────────────────────────────────────────────

/**
 * 최근 `windowDays`일 관측의 최고·최저·분위수와 최신값의 백분위.
 * 관측이 없으면 null. 값은 반올림하지 않고 원 관측값 그대로 둔다.
 */
export function computeMacroDeskStats(
  rawPoints: readonly MacroDeskPoint[],
  windowDays = MACRO_DESK_WINDOW_DAYS,
): MacroDeskStats | null {
  const points = sortPoints(rawPoints);
  if (points.length === 0) return null;
  const latest = points[points.length - 1]!;
  const cutoff = shiftIsoDate(latest.date, -windowDays);
  const window = points.filter((p) => p.date >= cutoff);
  if (window.length === 0) return null;

  const values = window.map((p) => p.value);
  const sorted = [...values].sort((a, b) => a - b);
  const quantile = (q: number): number => sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * q)))]!;

  let minPoint = window[0]!;
  let maxPoint = window[0]!;
  for (const point of window) {
    if (point.value < minPoint.value) minPoint = point;
    if (point.value > maxPoint.value) maxPoint = point;
  }

  const latestValue = latest.value;
  let below = 0;
  let equal = 0;
  for (const value of values) {
    if (value < latestValue) below += 1;
    else if (value === latestValue) equal += 1;
  }

  return {
    windowDays,
    count: window.length,
    min: minPoint.value,
    max: maxPoint.value,
    minDate: minPoint.date,
    maxDate: maxPoint.date,
    p10: quantile(0.1),
    p25: quantile(0.25),
    median: quantile(0.5),
    p75: quantile(0.75),
    p90: quantile(0.9),
    percentile: round(((below + equal / 2) / values.length) * 100, 1),
  };
}

export type MacroDeskSeriesMeta = {
  sourceId: MacroDeskSourceId;
  sourceUrl: string;
  unit: MacroDeskUnit;
  digits: number;
  cadenceId?: MacroDeskCadenceId;
  windowDays?: number;
  historyLimit?: number;
  /**
   * 차트에 싣는 `history` 의 구간(일) — 없으면 windowDays(1년)와 같다.
   * 3년·5년·10년 차트는 이 값만 늘리고, 최신값·직전·주간 변화·래더 분위수는 그대로
   * 1년 창(`windowDays`)에서 읽는다.
   */
  chartWindowDays?: number;
  /** 차트 `history` 점 상한 — 넘으면 균등하게 솎아 낸다 */
  chartHistoryLimit?: number;
};

export function failedMacroSeries(meta: MacroDeskSeriesMeta, error: string): MacroDeskSeries {
  return {
    ok: false,
    sourceId: meta.sourceId,
    sourceUrl: meta.sourceUrl,
    unit: meta.unit,
    digits: meta.digits,
    cadenceId: meta.cadenceId ?? MACRO_DESK_CADENCE_BY_SOURCE[meta.sourceId],
    value: null,
    date: null,
    previous: null,
    previousDate: null,
    change: null,
    weekAgo: null,
    weekAgoDate: null,
    weeklyChange: null,
    stats: null,
    history: [],
    error,
  };
}

/** 점 목록 → 화면·래더가 쓰는 계열 (최근 1년 창, 직전·전주 대비, 분위수 포함) */
export function summarizeMacroSeries(
  rawPoints: readonly MacroDeskPoint[],
  meta: MacroDeskSeriesMeta,
): MacroDeskSeries {
  const windowDays = meta.windowDays ?? MACRO_DESK_WINDOW_DAYS;
  const historyLimit = meta.historyLimit ?? HISTORY_LIMIT;
  const points = sortPoints(rawPoints);
  if (points.length === 0) return failedMacroSeries(meta, "no observations");

  const latestDate = points[points.length - 1]!.date;
  const cutoff = shiftIsoDate(latestDate, -windowDays);
  const inWindow = points.filter((p) => p.date >= cutoff);
  /** 최신값·직전·주간 변화·분위수는 늘 정해진 통계 창(기본 1년)에서 읽는다 */
  const statWindow = (inWindow.length > 0 ? inWindow : points).slice(-historyLimit);
  const latest = statWindow[statWindow.length - 1]!;
  const previous = statWindow.length >= 2 ? statWindow[statWindow.length - 2]! : null;
  const weekAgo = pointOnOrBefore(statWindow, shiftIsoDate(latest.date, -7));
  const stats = computeMacroDeskStats(statWindow, windowDays);
  /** 차트에 싣는 history — 요청한 차트 구간이 있으면 그 구간을 솎아 낸다 */
  const chartWindowDays = meta.chartWindowDays ?? windowDays;
  const chartLimit = Math.max(2, meta.chartHistoryLimit ?? historyLimit);
  let history = statWindow;
  if (chartWindowDays !== windowDays || chartLimit !== historyLimit) {
    const chartCutoff = shiftIsoDate(latestDate, -chartWindowDays);
    const chartPoints = points.filter((p) => p.date >= chartCutoff);
    const source = chartPoints.length > 0 ? chartPoints : statWindow;
    history = source.length > chartLimit ? downsampleChartPoints(source, chartLimit) : source.slice(-chartLimit);
  }

  return {
    ok: true,
    sourceId: meta.sourceId,
    sourceUrl: meta.sourceUrl,
    unit: meta.unit,
    digits: meta.digits,
    cadenceId: meta.cadenceId ?? MACRO_DESK_CADENCE_BY_SOURCE[meta.sourceId],
    value: round(latest.value, meta.digits),
    date: latest.date,
    previous: previous ? round(previous.value, meta.digits) : null,
    previousDate: previous?.date ?? null,
    change: previous ? round(latest.value - previous.value, meta.digits) : null,
    weekAgo: weekAgo ? round(weekAgo.value, meta.digits) : null,
    weekAgoDate: weekAgo?.date ?? null,
    weeklyChange: weekAgo ? round(latest.value - weekAgo.value, meta.digits) : null,
    stats,
    history,
  };
}

export type MacroDeskLadderSpec = {
  labelKo: string;
  labelEn: string;
  thresholds: readonly MacroDeskThreshold[];
  maxPerSide?: number;
};

/**
 * 호가창 모양의 레짐 래더 — 현재값을 가운데 두고 위(빨강)에 저항/경계 수준,
 * 아래(초록)에 지지/완화 수준을 세운다.
 *
 * 줄은 최근 1년 관측에서 읽은 최고·최저·분위수(p90·p75 / p25·p10)와 호출부가 정한
 * 임계선뿐이다. 막대 길이는 그 수준 이상(위)·이하(아래)에 머문 관측일의 비율이다.
 * 계열이 실패했으면 null.
 */
export function buildMacroDeskLadder(
  series: MacroDeskSeries,
  spec: MacroDeskLadderSpec,
): MacroDeskLadder | null {
  if (!series.ok || series.value == null || !series.stats) return null;
  const stats = series.stats;
  const current = series.value;
  const history = series.history;
  const maxPerSide = spec.maxPerSide ?? 4;
  const span = stats.max - stats.min;
  const duplicateEpsilon = span > 0 ? span * 0.015 : Math.abs(current) * 0.001 || 1e-9;

  const sharePct = (level: number, side: "above" | "below"): number | null => {
    if (history.length === 0) return null;
    const count =
      side === "above"
        ? history.filter((p) => p.value >= level).length
        : history.filter((p) => p.value <= level).length;
    return round((count / history.length) * 100, 1);
  };

  const above: MacroDeskLadderRow[] = [];
  const below: MacroDeskLadderRow[] = [];

  const push = (list: MacroDeskLadderRow[], row: MacroDeskLadderRow) => {
    if (list.some((existing) => Math.abs(existing.value - row.value) <= duplicateEpsilon)) return;
    list.push(row);
  };

  if (stats.max > current) {
    push(above, {
      side: "above",
      kind: "observed-extreme",
      value: stats.max,
      labelKo: "관측 최고",
      labelEn: "Window high",
      sharePct: sharePct(stats.max, "above"),
      date: stats.maxDate,
    });
  }
  if (stats.p90 > current) {
    push(above, {
      side: "above",
      kind: "percentile",
      value: stats.p90,
      labelKo: "상위 10%",
      labelEn: "90th pct",
      sharePct: sharePct(stats.p90, "above"),
      date: null,
    });
  }
  if (stats.p75 > current) {
    push(above, {
      side: "above",
      kind: "percentile",
      value: stats.p75,
      labelKo: "상위 25%",
      labelEn: "75th pct",
      sharePct: sharePct(stats.p75, "above"),
      date: null,
    });
  }
  for (const threshold of spec.thresholds) {
    if (threshold.value > current) {
      push(above, {
        side: "above",
        kind: "threshold",
        value: threshold.value,
        labelKo: threshold.labelKo,
        labelEn: threshold.labelEn,
        sharePct: sharePct(threshold.value, "above"),
        date: null,
        tone: threshold.tone,
      });
    }
  }

  if (stats.min < current) {
    push(below, {
      side: "below",
      kind: "observed-extreme",
      value: stats.min,
      labelKo: "관측 최저",
      labelEn: "Window low",
      sharePct: sharePct(stats.min, "below"),
      date: stats.minDate,
    });
  }
  if (stats.p10 < current) {
    push(below, {
      side: "below",
      kind: "percentile",
      value: stats.p10,
      labelKo: "하위 10%",
      labelEn: "10th pct",
      sharePct: sharePct(stats.p10, "below"),
      date: null,
    });
  }
  if (stats.p25 < current) {
    push(below, {
      side: "below",
      kind: "percentile",
      value: stats.p25,
      labelKo: "하위 25%",
      labelEn: "25th pct",
      sharePct: sharePct(stats.p25, "below"),
      date: null,
    });
  }
  for (const threshold of spec.thresholds) {
    if (threshold.value < current) {
      push(below, {
        side: "below",
        kind: "threshold",
        value: threshold.value,
        labelKo: threshold.labelKo,
        labelEn: threshold.labelEn,
        sharePct: sharePct(threshold.value, "below"),
        date: null,
        tone: threshold.tone,
      });
    }
  }

  // 위: 높은 순(먼 것부터). 아래: 높은 순(현재값에 가까운 것부터).
  above.sort((a, b) => b.value - a.value);
  below.sort((a, b) => b.value - a.value);

  const currentRow: MacroDeskLadderRow = {
    side: "current",
    kind: "current",
    value: current,
    labelKo: "현재",
    labelEn: "Current",
    sharePct: stats.percentile,
    date: series.date,
  };

  return {
    sourceId: series.sourceId,
    labelKo: spec.labelKo,
    labelEn: spec.labelEn,
    unit: series.unit,
    digits: series.digits,
    current,
    percentile: stats.percentile,
    rows: [...above.slice(0, maxPerSide), currentRow, ...below.slice(0, maxPerSide)],
  };
}

// ── 원천 파싱 ────────────────────────────────────────────────────

export function parseYahooChart(raw: unknown): MacroDeskPoint[] {
  const root = raw as
    | { chart?: { result?: Array<{ timestamp?: unknown; indicators?: { quote?: Array<{ close?: unknown }> } }> } }
    | null
    | undefined;
  const result = root?.chart?.result?.[0];
  const timestamps = result?.timestamp;
  const closes = result?.indicators?.quote?.[0]?.close;
  if (!Array.isArray(timestamps) || !Array.isArray(closes)) return [];

  const byDate = new Map<string, number>();
  const length = Math.min(timestamps.length, closes.length);
  for (let i = 0; i < length; i += 1) {
    const ts = timestamps[i];
    const close = closes[i];
    if (typeof ts !== "number" || !Number.isFinite(ts)) continue;
    if (typeof close !== "number" || !Number.isFinite(close) || close <= 0) continue;
    const date = new Date(ts * 1000).toISOString().slice(0, 10);
    byDate.set(date, close);
  }
  return [...byDate.entries()]
    .map(([date, value]) => ({ date, value }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function fredObservationsToPoints(
  observations: readonly FredObservation[],
  transform?: (value: number) => number,
): MacroDeskPoint[] {
  return observations.map((o) => ({
    date: o.date,
    value: transform ? transform(o.value) : o.value,
  }));
}

/** 두 계열의 같은 날짜를 맞춰 비율(분자 ÷ 분모) 시계열을 만든다 */
export function buildRatioPoints(
  numerator: readonly MacroDeskPoint[],
  denominator: readonly MacroDeskPoint[],
  digits = 6,
): MacroDeskPoint[] {
  const denomByDate = new Map(denominator.map((p) => [p.date, p.value]));
  const out: MacroDeskPoint[] = [];
  for (const point of numerator) {
    const denom = denomByDate.get(point.date);
    if (denom == null || !Number.isFinite(denom) || denom === 0) continue;
    if (!Number.isFinite(point.value)) continue;
    out.push({ date: point.date, value: round(point.value / denom, digits) });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * 연준 순유동성 궤적 = WALCL(주간, 수요일) − TGA(일간) − ON RRP(일간), 단위 $T.
 * WALCL은 그 날짜 이전의 마지막 주간 관측을 그대로 이어 쓴다(step). 세 계열 중
 * 하나라도 그 날짜에 값이 없으면 그 날은 건너뛴다. 셋 다 있어야 계산한다.
 */
export function buildNetLiquidityPoints(
  walcl: readonly MacroDeskPoint[],
  tga: readonly MacroDeskPoint[],
  rrp: readonly MacroDeskPoint[],
): MacroDeskPoint[] {
  const walclSorted = sortPoints(walcl);
  const tgaSorted = sortPoints(tga);
  const rrpSorted = sortPoints(rrp);
  if (walclSorted.length === 0 || tgaSorted.length === 0 || rrpSorted.length === 0) return [];

  const dates = [...new Set([...tgaSorted.map((p) => p.date), ...rrpSorted.map((p) => p.date)])].sort();
  const out: MacroDeskPoint[] = [];
  for (const date of dates) {
    const w = pointOnOrBefore(walclSorted, date);
    const t = pointOnOrBefore(tgaSorted, date);
    const r = pointOnOrBefore(rrpSorted, date);
    if (!w || !t || !r) continue;
    out.push({ date, value: round(w.value - t.value - r.value, 4) });
  }
  return out;
}

// ── 레짐 판정 ────────────────────────────────────────────────────

export function liquidityRegime(net: MacroDeskSeries): MacroDeskRegime | null {
  if (!net.ok || net.weeklyChange == null) return null;
  if (net.weeklyChange > 0) {
    return { id: "expansion", tone: "ok", labelKo: "확장", labelEn: "Expanding" };
  }
  if (net.weeklyChange < 0) {
    return { id: "contraction", tone: "danger", labelKo: "긴축", labelEn: "Contracting" };
  }
  return { id: "flat", tone: "muted", labelKo: "보합", labelEn: "Flat" };
}

export function riskRegime(move: MacroDeskSeries, hyOas: MacroDeskSeries): MacroDeskRegime | null {
  const moveValue = move.ok ? move.value : null;
  const hyValue = hyOas.ok ? hyOas.value : null;
  if (moveValue == null && hyValue == null) return null;
  const stressed =
    (moveValue != null && moveValue > MACRO_DESK_THRESHOLDS.moveStress) ||
    (hyValue != null && hyValue > MACRO_DESK_THRESHOLDS.hyOasStressPct);
  return stressed
    ? { id: "stress", tone: "danger", labelKo: "위험", labelEn: "Stress" }
    : { id: "calm", tone: "ok", labelKo: "안정", labelEn: "Calm" };
}

export function curveRegime(t10y2y: MacroDeskSeries): MacroDeskRegime | null {
  if (!t10y2y.ok || t10y2y.value == null) return null;
  return t10y2y.value < MACRO_DESK_THRESHOLDS.inversionLine
    ? { id: "inverted", tone: "danger", labelKo: "역전", labelEn: "Inverted" }
    : { id: "normal", tone: "ok", labelKo: "정상", labelEn: "Normal" };
}

export function realRateRegime(dfii10: MacroDeskSeries): MacroDeskRegime | null {
  if (!dfii10.ok || dfii10.value == null) return null;
  if (dfii10.value >= MACRO_DESK_THRESHOLDS.realRateRestrictivePct) {
    return { id: "restrictive", tone: "warn", labelKo: "긴축적 실질금리", labelEn: "Restrictive real yield" };
  }
  if (dfii10.value < MACRO_DESK_THRESHOLDS.realRateZero) {
    return { id: "accommodative", tone: "info", labelKo: "완화적 실질금리", labelEn: "Accommodative real yield" };
  }
  return { id: "neutral", tone: "muted", labelKo: "중립 실질금리", labelEn: "Neutral real yield" };
}

export function inflationRegime(t10yie: MacroDeskSeries): MacroDeskRegime | null {
  if (!t10yie.ok || t10yie.value == null) return null;
  return t10yie.value >= MACRO_DESK_THRESHOLDS.breakevenElevatedPct
    ? { id: "elevated", tone: "warn", labelKo: "인플레 경계", labelEn: "Elevated" }
    : { id: "contained", tone: "ok", labelKo: "인플레 안정", labelEn: "Contained" };
}

/** 구리/금 비율의 약 1개월 추이 — 오르면 성장 기대 상승, 내리면 둔화 */
export function copperGoldMomentum(ratio: MacroDeskSeries): MacroDeskRegime | null {
  if (!ratio.ok || ratio.value == null || ratio.history.length < 2) return null;
  const latest = ratio.history[ratio.history.length - 1]!;
  const monthAgo = pointOnOrBefore(ratio.history, shiftIsoDate(latest.date, -30));
  if (!monthAgo || monthAgo.date === latest.date) return null;
  if (latest.value > monthAgo.value) {
    return { id: "copper-gold-up", tone: "ok", labelKo: "구리/금 상승", labelEn: "Copper/gold rising" };
  }
  if (latest.value < monthAgo.value) {
    return { id: "copper-gold-down", tone: "warn", labelKo: "구리/금 하락", labelEn: "Copper/gold falling" };
  }
  return { id: "copper-gold-flat", tone: "muted", labelKo: "구리/금 보합", labelEn: "Copper/gold flat" };
}

// ── 서버 fetch ───────────────────────────────────────────────────

export type MacroDeskFetchOptions = {
  fetchImpl?: typeof fetch;
  now?: Date;
  /** 테스트용 주입. undefined면 process.env.FRED_API_KEY */
  fredApiKey?: string | null;
  /** FRED CSV 연속 호출 사이 간격 (Akamai 차단 완화) */
  fredSpacingMs?: number;
  /** 403·429·503 한 번 재시도 전 대기 */
  fredRetryDelayMs?: number;
  /** 원천 조회 되돌아보기(일). 기본 400일 — 3년·5년·10년 차트는 더 길게 받는다 */
  lookbackDays?: number;
  /** 차트 history 구간(일) — 없으면 1년 */
  chartWindowDays?: number;
  /** 차트 history 점 상한 — 넘으면 균등하게 솎는다 */
  chartHistoryLimit?: number;
};

type FredFetchResult = { observations: FredObservation[]; via: "api" | "csv" };

function sleep(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithTimeout(
  fetchImpl: typeof fetch,
  url: string,
  headers: Record<string, string>,
): Promise<Response> {
  return fetchImpl(url, {
    headers,
    cache: "no-store",
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
}

async function fetchFredFromApi(
  fetchImpl: typeof fetch,
  seriesId: string,
  cosd: string,
  apiKey: string,
): Promise<FredObservation[]> {
  const res = await fetchWithTimeout(fetchImpl, macroFredApiUrl(seriesId, apiKey, cosd), {
    Accept: "application/json",
  });
  if (!res.ok) throw new Error(`FRED API HTTP ${res.status}`);
  const json = (await res.json()) as {
    observations?: Array<{ date?: unknown; value?: unknown }>;
  };
  const out: FredObservation[] = [];
  for (const row of json.observations ?? []) {
    const date = typeof row.date === "string" ? row.date : "";
    const raw = typeof row.value === "string" ? row.value.trim() : String(row.value ?? "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    if (raw === "" || raw === "." || raw === "NaN") continue;
    const value = Number(raw);
    if (!Number.isFinite(value)) continue;
    out.push({ date, value });
  }
  if (out.length === 0) throw new Error("FRED API returned no observations");
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

async function fetchFredFromCsv(
  fetchImpl: typeof fetch,
  seriesId: string,
  cosd: string,
  retryDelayMs: number,
): Promise<FredObservation[]> {
  const url = macroFredCsvUrl(seriesId, cosd);
  const headers = { Accept: "text/csv", "User-Agent": HTTP_USER_AGENT };
  let res = await fetchWithTimeout(fetchImpl, url, headers);
  if (res.status === 403 || res.status === 429 || res.status === 503) {
    await sleep(retryDelayMs);
    res = await fetchWithTimeout(fetchImpl, url, headers);
  }
  if (!res.ok) throw new Error(`FRED CSV HTTP ${res.status}`);
  const contentType = res.headers.get("content-type") ?? "";
  if (!/csv|text\/plain/i.test(contentType)) {
    throw new Error(`FRED CSV가 아닌 응답: ${contentType || "content-type 없음"}`);
  }
  const text = await res.text();
  return parseFredCsv(text, seriesId).observations;
}

/**
 * FRED 시계열 하나. 키가 있으면 API를 먼저 쓰고, 없거나 실패하면 fredgraph.csv로 폴백한다.
 * 둘 다 실패하면 던진다 — 호출부가 그 계열을 ok:false로 남긴다.
 */
export async function fetchFredObservations(
  fetchImpl: typeof fetch,
  seriesId: string,
  options: { cosd: string; apiKey?: string | null; retryDelayMs?: number },
): Promise<FredFetchResult> {
  const apiKey = options.apiKey?.trim() || null;
  if (apiKey) {
    try {
      const observations = await fetchFredFromApi(fetchImpl, seriesId, options.cosd, apiKey);
      return { observations, via: "api" };
    } catch {
      /* API 실패 → CSV 폴백 */
    }
  }
  const observations = await fetchFredFromCsv(
    fetchImpl,
    seriesId,
    options.cosd,
    options.retryDelayMs ?? 800,
  );
  return { observations, via: "csv" };
}

export async function fetchYahooChartPoints(
  fetchImpl: typeof fetch,
  symbol: string,
  options: { lookbackDays?: number; nowMs?: number } = {},
): Promise<MacroDeskPoint[]> {
  const res = await fetchWithTimeout(fetchImpl, macroYahooChartUrl(symbol, options), {
    Accept: "application/json",
    "User-Agent": HTTP_USER_AGENT,
  });
  if (!res.ok) throw new Error(`Yahoo HTTP ${res.status}`);
  const json = (await res.json()) as unknown;
  const points = parseYahooChart(json);
  if (points.length < 2) throw new Error("Yahoo chart returned no closes");
  return points;
}

async function fetchTgaPoints(fetchImpl: typeof fetch, url: string = MACRO_TGA_API_URL): Promise<MacroDeskPoint[]> {
  const res = await fetchWithTimeout(fetchImpl, url, {
    Accept: "application/json",
    "User-Agent": HTTP_USER_AGENT,
  });
  if (!res.ok) throw new Error(`Treasury TGA HTTP ${res.status}`);
  const json = (await res.json()) as unknown;
  const rows = parseTgaRows(json);
  if (rows.length === 0) throw new Error("no TGA closing balance rows");
  return rows.map((row) => ({ date: row.date, value: row.balanceMillion / 1_000_000 }));
}

async function fetchRrpPoints(
  fetchImpl: typeof fetch,
  now: Date,
  lookbackDays: number = MACRO_RRP_LOOKBACK_DAYS,
): Promise<MacroDeskPoint[]> {
  const res = await fetchWithTimeout(fetchImpl, macroRrpApiUrl(now, lookbackDays), {
    Accept: "application/json",
    "User-Agent": HTTP_USER_AGENT,
  });
  if (!res.ok) throw new Error(`NY Fed RRP HTTP ${res.status}`);
  const json = (await res.json()) as unknown;
  const rows = parseRrpOperations(json);
  if (rows.length === 0) throw new Error("no ON RRP operations");
  // $B 그대로. 순유동성($T) 계산에서만 /1000 한다.
  return rows.map((row) => ({ date: row.date, value: row.acceptedBn }));
}

type SettledPoints = { ok: true; points: MacroDeskPoint[] } | { ok: false; error: string };

function fromSettled(
  result: PromiseSettledResult<MacroDeskPoint[]>,
  transform?: (points: MacroDeskPoint[]) => MacroDeskPoint[],
): SettledPoints {
  if (result.status === "fulfilled") {
    return { ok: true, points: transform ? transform(result.value) : result.value };
  }
  return { ok: false, error: errorText(result.reason) };
}

function fromFredSettled(
  result: PromiseSettledResult<FredFetchResult>,
  transform?: (points: MacroDeskPoint[]) => MacroDeskPoint[],
): SettledPoints {
  if (result.status === "fulfilled") {
    const points = fredObservationsToPoints(result.value.observations);
    return { ok: true, points: transform ? transform(points) : points };
  }
  return { ok: false, error: errorText(result.reason) };
}

function seriesFromSettled(
  settled: SettledPoints,
  meta: MacroDeskSeriesMeta,
): MacroDeskSeries {
  if (!settled.ok) return failedMacroSeries(meta, settled.error);
  const series = summarizeMacroSeries(settled.points, meta);
  return series.ok ? series : failedMacroSeries(meta, series.error ?? "no observations");
}

// ── 인디케이터 조립 ───────────────────────────────────────────────

const MOVE_THRESHOLDS: readonly MacroDeskThreshold[] = [
  { value: MACRO_DESK_THRESHOLDS.moveStress, labelKo: "스트레스 경계", labelEn: "Stress line", tone: "danger" },
];

const HY_OAS_THRESHOLDS: readonly MacroDeskThreshold[] = [
  { value: MACRO_DESK_THRESHOLDS.hyOasStressPct, labelKo: "스트레스 경계", labelEn: "Stress line", tone: "danger" },
];

const T10Y2Y_THRESHOLDS: readonly MacroDeskThreshold[] = [
  { value: MACRO_DESK_THRESHOLDS.inversionLine, labelKo: "역전 경계", labelEn: "Inversion line", tone: "warn" },
];

const DFII10_THRESHOLDS: readonly MacroDeskThreshold[] = [
  { value: MACRO_DESK_THRESHOLDS.realRateRestrictivePct, labelKo: "긴축 2%", labelEn: "Restrictive 2%", tone: "warn" },
  { value: MACRO_DESK_THRESHOLDS.realRateZero, labelKo: "0% 경계", labelEn: "Zero line", tone: "info" },
];

const T10YIE_THRESHOLDS: readonly MacroDeskThreshold[] = [
  { value: MACRO_DESK_THRESHOLDS.breakevenElevatedPct, labelKo: "인플레 경계", labelEn: "Elevated line", tone: "warn" },
  { value: MACRO_DESK_THRESHOLDS.breakevenTargetPct, labelKo: "2% 목표선", labelEn: "2% target", tone: "info" },
];

export const MACRO_DESK_NOTES = [
  "Data timing — Yahoo Finance (^MOVE, HG=F, GC=F): intraday quotes, about 15 minutes delayed (~15m delayed). US Federal Reserve (St. Louis Fed) official daily series (T10Y2Y, DFII10, T10YIE, BAMLH0A0HYM2): business-day official closes, one to two business days behind. US Federal Reserve (St. Louis Fed) weekly series (WALCL, Fed total assets): weekly release published every Thursday. U.S. Treasury TGA: Daily Treasury Statement closing balance (daily). NY Fed ON RRP: daily operation results.",
  "Net liquidity ($T) = WALCL (weekly, millions USD → $T) − TGA − ON RRP; WALCL is carried forward to TGA/RRP dates and computed only when all three series are present. The WALCL leg updates on Thursdays; TGA and ON RRP change daily.",
  "T10Y2Y is shown in basis points (percent × 100).",
  "Copper/gold ratio = HG=F ÷ GC=F front-month futures closes from Yahoo Finance (~15m delayed), matched by date.",
  "Regime lines: ^MOVE > 110 or HY OAS > 4.0% → stress; T10Y2Y < 0 → inverted; DFII10 ≥ 2.0% → restrictive real yield, < 0 → accommodative; T10YIE ≥ 2.5% → elevated (2.0% marked as target line).",
  "Ladder bars show the share of the last-year observations at or beyond each level. They are not live order-book depth.",
] as const;

export function emptyMacroDeskPayload(error: string, fetchedAt = new Date().toISOString()): MacroDeskPayload {
  const emptySeries = (meta: MacroDeskSeriesMeta): MacroDeskSeries => failedMacroSeries(meta, error);
  const liquidity: MacroDeskIndicator = {
    id: "liquidity",
    ok: false,
    series: [
      emptySeries({ sourceId: "derived-net-liquidity", sourceUrl: MACRO_DESK_SOURCE_URLS.walcl, unit: "usd_tn", digits: 2 }),
      emptySeries({ sourceId: "fred-walcl", sourceUrl: MACRO_DESK_SOURCE_URLS.walcl, unit: "usd_tn", digits: 2 }),
      emptySeries({ sourceId: "treasury-tga", sourceUrl: MACRO_DESK_SOURCE_URLS.tga, unit: "usd_tn", digits: 3 }),
      emptySeries({ sourceId: "nyfed-rrp", sourceUrl: MACRO_DESK_SOURCE_URLS.rrp, unit: "usd_bn", digits: 1 }),
    ],
    ladders: [],
    regime: null,
    secondaryRegime: null,
  };
  const risk: MacroDeskIndicator = {
    id: "risk",
    ok: false,
    series: [
      emptySeries({ sourceId: "yahoo-move", sourceUrl: MACRO_DESK_SOURCE_URLS.move, unit: "index", digits: 1 }),
      emptySeries({ sourceId: "fred-hy-oas", sourceUrl: MACRO_DESK_SOURCE_URLS.hyOas, unit: "pct", digits: 2 }),
    ],
    ladders: [],
    regime: null,
    secondaryRegime: null,
  };
  const curve: MacroDeskIndicator = {
    id: "curve",
    ok: false,
    series: [
      emptySeries({ sourceId: "fred-t10y2y", sourceUrl: MACRO_DESK_SOURCE_URLS.t10y2y, unit: "bps", digits: 0 }),
      emptySeries({ sourceId: "fred-dfii10", sourceUrl: MACRO_DESK_SOURCE_URLS.dfii10, unit: "pct", digits: 2 }),
    ],
    ladders: [],
    regime: null,
    secondaryRegime: null,
  };
  const inflation: MacroDeskIndicator = {
    id: "inflation",
    ok: false,
    series: [
      emptySeries({ sourceId: "fred-t10yie", sourceUrl: MACRO_DESK_SOURCE_URLS.t10yie, unit: "pct", digits: 2 }),
      emptySeries({ sourceId: "derived-copper-gold", sourceUrl: MACRO_DESK_SOURCE_URLS.copper, unit: "ratio", digits: 6 }),
      emptySeries({ sourceId: "yahoo-copper", sourceUrl: MACRO_DESK_SOURCE_URLS.copper, unit: "usd", digits: 3 }),
      emptySeries({ sourceId: "yahoo-gold", sourceUrl: MACRO_DESK_SOURCE_URLS.gold, unit: "usd", digits: 1 }),
    ],
    ladders: [],
    regime: null,
    secondaryRegime: null,
  };
  return {
    ok: false,
    fetchedAt,
    indicators: [liquidity, risk, curve, inflation],
    sources: [
      { id: "fred-walcl", ok: false, error },
      { id: "fred-hy-oas", ok: false, error },
      { id: "fred-t10y2y", ok: false, error },
      { id: "fred-dfii10", ok: false, error },
      { id: "fred-t10yie", ok: false, error },
      { id: "yahoo-move", ok: false, error },
      { id: "yahoo-copper", ok: false, error },
      { id: "yahoo-gold", ok: false, error },
      { id: "treasury-tga", ok: false, error },
      { id: "nyfed-rrp", ok: false, error },
    ],
    notes: [],
  };
}

/**
 * 열 개 원천을 읽어 네 기관 매크로 지표로 묶는다.
 *
 * FRED 다섯 계열은 연속 호출 사이에 짧은 간격을 둔다(같은 IP에서 몰아 치면 Akamai가
 * 403을 준다). 나머지 다섯(Yahoo 3 + Treasury + NY Fed)은 병렬로 읽는다.
 * 하나가 실패해도 나머지는 그대로 싣는다.
 */
export async function fetchMacroDeskSignals(
  options: MacroDeskFetchOptions = {},
): Promise<MacroDeskPayload> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const now = options.now ?? new Date();
  const fredApiKey =
    options.fredApiKey !== undefined
      ? options.fredApiKey
      : process.env.FRED_API_KEY?.trim() || null;
  const spacingMs = options.fredSpacingMs ?? 120;
  const retryDelayMs = options.fredRetryDelayMs ?? 800;
  const lookbackDays = Math.max(MACRO_DESK_LOOKBACK_DAYS, options.lookbackDays ?? MACRO_DESK_LOOKBACK_DAYS);
  const cosd = shiftIsoDate(now.toISOString().slice(0, 10), -lookbackDays);
  /** 차트 구간(3년·5년·10년)을 요청했을 때만 계열 history에 싣는다 — 통계·래더 창은 그대로 */
  const chartMeta =
    options.chartWindowDays != null
      ? { chartWindowDays: options.chartWindowDays, chartHistoryLimit: options.chartHistoryLimit }
      : null;
  const withChart = (meta: MacroDeskSeriesMeta): MacroDeskSeriesMeta =>
    chartMeta ? { ...meta, ...chartMeta } : meta;

  const fredIds = [
    MACRO_DESK_FRED_SERIES.walcl,
    MACRO_DESK_FRED_SERIES.hyOas,
    MACRO_DESK_FRED_SERIES.t10y2y,
    MACRO_DESK_FRED_SERIES.dfii10,
    MACRO_DESK_FRED_SERIES.t10yie,
  ] as const;

  const fredRun = async (): Promise<Array<PromiseSettledResult<FredFetchResult>>> => {
    const results: Array<PromiseSettledResult<FredFetchResult>> = [];
    for (let index = 0; index < fredIds.length; index += 1) {
      const seriesId = fredIds[index]!;
      try {
        const value = await fetchFredObservations(fetchImpl, seriesId, { cosd, apiKey: fredApiKey, retryDelayMs });
        results.push({ status: "fulfilled", value });
      } catch (reason) {
        results.push({ status: "rejected", reason });
      }
      if (index < fredIds.length - 1) await sleep(spacingMs);
    }
    return results;
  };

  const yahooOptions = { lookbackDays, nowMs: now.getTime() };
  const [fredResults, otherResults] = await Promise.all([
    fredRun(),
    Promise.allSettled([
      fetchYahooChartPoints(fetchImpl, "^MOVE", yahooOptions),
      fetchYahooChartPoints(fetchImpl, "HG=F", yahooOptions),
      fetchYahooChartPoints(fetchImpl, "GC=F", yahooOptions),
      fetchTgaPoints(fetchImpl, macroTgaApiUrl({ lookbackDays, now })),
      fetchRrpPoints(fetchImpl, now, lookbackDays),
    ]),
  ]);

  const [walclRaw, hyRaw, t10y2yRaw, dfii10Raw, t10yieRaw] = fredResults;
  const [moveRaw, copperRaw, goldRaw, tgaRaw, rrpRaw] = otherResults;

  const sources: MacroDeskSourceStatus[] = [];
  const record = (id: MacroDeskSourceId, settled: SettledPoints) => {
    sources.push(settled.ok ? { id, ok: true } : { id, ok: false, error: settled.error });
  };

  // 1) 연준 순유동성 — WALCL($T) · TGA($T) · ON RRP($B)
  const walclSettled = fromFredSettled(walclRaw!, (points) =>
    points.map((p) => ({ date: p.date, value: p.value / 1_000_000 })),
  );
  const tgaSettled = fromSettled(tgaRaw!);
  const rrpSettled = fromSettled(rrpRaw!);
  record("fred-walcl", walclSettled);
  record("treasury-tga", tgaSettled);
  record("nyfed-rrp", rrpSettled);

  const walcl = seriesFromSettled(walclSettled, withChart({
    sourceId: "fred-walcl",
    sourceUrl: MACRO_DESK_SOURCE_URLS.walcl,
    unit: "usd_tn",
    digits: 2,
  }));
  const tga = seriesFromSettled(tgaSettled, withChart({
    sourceId: "treasury-tga",
    sourceUrl: MACRO_DESK_SOURCE_URLS.tga,
    unit: "usd_tn",
    digits: 3,
  }));
  const rrp = seriesFromSettled(rrpSettled, withChart({
    sourceId: "nyfed-rrp",
    sourceUrl: MACRO_DESK_SOURCE_URLS.rrp,
    unit: "usd_bn",
    digits: 1,
  }));

  let net: MacroDeskSeries;
  if (walcl.ok && tga.ok && rrp.ok) {
    // rrp.history는 $B — 순유동성($T) 계산에만 $T로 바꿔 넣는다.
    const rrpInTrillions = rrp.history.map((p) => ({ date: p.date, value: p.value / 1_000 }));
    const netPoints = buildNetLiquidityPoints(walcl.history, tga.history, rrpInTrillions);
    net = summarizeMacroSeries(netPoints, withChart({
      sourceId: "derived-net-liquidity",
      sourceUrl: MACRO_DESK_SOURCE_URLS.walcl,
      unit: "usd_tn",
      digits: 2,
    }));
    if (!net.ok) {
      net = failedMacroSeries(
        { sourceId: "derived-net-liquidity", sourceUrl: MACRO_DESK_SOURCE_URLS.walcl, unit: "usd_tn", digits: 2 },
        "WALCL·TGA·ON RRP 날짜를 맞추지 못했습니다",
      );
    }
  } else {
    const missing = [
      walcl.ok ? null : "WALCL",
      tga.ok ? null : "TGA",
      rrp.ok ? null : "ON RRP",
    ].filter(Boolean);
    net = failedMacroSeries(
      { sourceId: "derived-net-liquidity", sourceUrl: MACRO_DESK_SOURCE_URLS.walcl, unit: "usd_tn", digits: 2 },
      `${missing.join("·")} 없음 — 순유동성 계산 불가`,
    );
  }

  const netLadder = buildMacroDeskLadder(net, {
    labelKo: "연준 순유동성",
    labelEn: "Fed net liquidity",
    thresholds: [],
  });
  const liquidity: MacroDeskIndicator = {
    id: "liquidity",
    ok: net.ok || walcl.ok || tga.ok || rrp.ok,
    series: [net, walcl, tga, rrp],
    ladders: netLadder ? [netLadder] : [],
    regime: liquidityRegime(net),
    secondaryRegime: null,
  };

  // 2) ^MOVE · 하이일드 OAS
  const moveSettled = fromSettled(moveRaw!);
  const hySettled = fromFredSettled(hyRaw!);
  record("yahoo-move", moveSettled);
  record("fred-hy-oas", hySettled);

  const move = seriesFromSettled(moveSettled, withChart({
    sourceId: "yahoo-move",
    sourceUrl: MACRO_DESK_SOURCE_URLS.move,
    unit: "index",
    digits: 1,
  }));
  const hyOas = seriesFromSettled(hySettled, withChart({
    sourceId: "fred-hy-oas",
    sourceUrl: MACRO_DESK_SOURCE_URLS.hyOas,
    unit: "pct",
    digits: 2,
  }));
  const moveLadder = buildMacroDeskLadder(move, {
    labelKo: "^MOVE 채권 변동성",
    labelEn: "^MOVE bond volatility",
    thresholds: MOVE_THRESHOLDS,
  });
  const hyLadder = buildMacroDeskLadder(hyOas, {
    labelKo: "하이일드 OAS",
    labelEn: "High-yield OAS",
    thresholds: HY_OAS_THRESHOLDS,
  });
  const risk: MacroDeskIndicator = {
    id: "risk",
    ok: move.ok || hyOas.ok,
    series: [move, hyOas],
    ladders: [moveLadder, hyLadder].filter((l): l is MacroDeskLadder => l != null),
    regime: riskRegime(move, hyOas),
    secondaryRegime: null,
  };

  // 3) 장단기 금리차(T10Y2Y, bp) · 실질금리(DFII10)
  const t10y2ySettled = fromFredSettled(t10y2yRaw!, (points) =>
    points.map((p) => ({ date: p.date, value: round(p.value * 100, 1) })),
  );
  const dfii10Settled = fromFredSettled(dfii10Raw!);
  record("fred-t10y2y", t10y2ySettled);
  record("fred-dfii10", dfii10Settled);

  const t10y2y = seriesFromSettled(t10y2ySettled, withChart({
    sourceId: "fred-t10y2y",
    sourceUrl: MACRO_DESK_SOURCE_URLS.t10y2y,
    unit: "bps",
    digits: 0,
  }));
  const dfii10 = seriesFromSettled(dfii10Settled, withChart({
    sourceId: "fred-dfii10",
    sourceUrl: MACRO_DESK_SOURCE_URLS.dfii10,
    unit: "pct",
    digits: 2,
  }));
  const t10y2yLadder = buildMacroDeskLadder(t10y2y, {
    labelKo: "10Y–2Y 금리차",
    labelEn: "10Y–2Y spread",
    thresholds: T10Y2Y_THRESHOLDS,
  });
  const dfii10Ladder = buildMacroDeskLadder(dfii10, {
    labelKo: "10Y 실질금리 (TIPS)",
    labelEn: "10Y real yield (TIPS)",
    thresholds: DFII10_THRESHOLDS,
  });
  const curve: MacroDeskIndicator = {
    id: "curve",
    ok: t10y2y.ok || dfii10.ok,
    series: [t10y2y, dfii10],
    ladders: [t10y2yLadder, dfii10Ladder].filter((l): l is MacroDeskLadder => l != null),
    regime: curveRegime(t10y2y),
    secondaryRegime: realRateRegime(dfii10),
  };

  // 4) 기대인플레(T10YIE) · 구리/금 비율(HG=F ÷ GC=F)
  const t10yieSettled = fromFredSettled(t10yieRaw!);
  const copperSettled = fromSettled(copperRaw!);
  const goldSettled = fromSettled(goldRaw!);
  record("fred-t10yie", t10yieSettled);
  record("yahoo-copper", copperSettled);
  record("yahoo-gold", goldSettled);

  const t10yie = seriesFromSettled(t10yieSettled, withChart({
    sourceId: "fred-t10yie",
    sourceUrl: MACRO_DESK_SOURCE_URLS.t10yie,
    unit: "pct",
    digits: 2,
  }));
  const copper = seriesFromSettled(copperSettled, withChart({
    sourceId: "yahoo-copper",
    sourceUrl: MACRO_DESK_SOURCE_URLS.copper,
    unit: "usd",
    digits: 3,
  }));
  const gold = seriesFromSettled(goldSettled, withChart({
    sourceId: "yahoo-gold",
    sourceUrl: MACRO_DESK_SOURCE_URLS.gold,
    unit: "usd",
    digits: 1,
  }));

  let copperGold: MacroDeskSeries;
  if (copperSettled.ok && goldSettled.ok) {
    const ratioPoints = buildRatioPoints(copperSettled.points, goldSettled.points, 6);
    copperGold = summarizeMacroSeries(ratioPoints, withChart({
      sourceId: "derived-copper-gold",
      sourceUrl: MACRO_DESK_SOURCE_URLS.copper,
      unit: "ratio",
      digits: 6,
    }));
    if (!copperGold.ok) {
      copperGold = failedMacroSeries(
        { sourceId: "derived-copper-gold", sourceUrl: MACRO_DESK_SOURCE_URLS.copper, unit: "ratio", digits: 6 },
        "구리·금 공통 날짜 없음",
      );
    }
  } else {
    copperGold = failedMacroSeries(
      { sourceId: "derived-copper-gold", sourceUrl: MACRO_DESK_SOURCE_URLS.copper, unit: "ratio", digits: 6 },
      `${[copperSettled.ok ? null : "구리", goldSettled.ok ? null : "금"].filter(Boolean).join("·")} 없음 — 비율 계산 불가`,
    );
  }

  const t10yieLadder = buildMacroDeskLadder(t10yie, {
    labelKo: "10Y 기대인플레",
    labelEn: "10Y breakeven",
    thresholds: T10YIE_THRESHOLDS,
  });
  const copperGoldLadder = buildMacroDeskLadder(copperGold, {
    labelKo: "구리/금 비율",
    labelEn: "Copper/gold ratio",
    thresholds: [],
  });
  const inflation: MacroDeskIndicator = {
    id: "inflation",
    ok: t10yie.ok || copperGold.ok || copper.ok || gold.ok,
    series: [t10yie, copperGold, copper, gold],
    ladders: [t10yieLadder, copperGoldLadder].filter((l): l is MacroDeskLadder => l != null),
    regime: inflationRegime(t10yie),
    secondaryRegime: copperGoldMomentum(copperGold),
  };

  const indicators = [liquidity, risk, curve, inflation];
  return {
    ok: indicators.some((indicator) => indicator.ok),
    fetchedAt: new Date().toISOString(),
    indicators,
    sources,
    notes: [...MACRO_DESK_NOTES],
  };
}
