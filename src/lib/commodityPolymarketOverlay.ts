/**
 * 원자재·실물 시세 × 연관 폴리마켓 확률 — 겹침 그래프의 순수 계산과 서버 수집.
 *
 * 두 시계열을 같은 시간축(UTC 일)에 맞춰 이중축으로 겹친다.
 *  - 왼쪽 축: Yahoo Finance 일봉 종가(CL=F·BZ=F·GC=F·DX-Y.NYB·^TNX)
 *  - 오른쪽 축: 그 자산과 걸린 Polymarket Yes 확률(Gamma로 마켓 토큰을 찾고 Data API 시계열)
 *
 * 지키는 것 — 없는 시계열을 지어내지 않는다.
 *  - 한쪽이라도 못 받으면 그 사실을 `unavailable`에 남기고 `ok:false`로 돌려준다.
 *    점을 0이나 임의 값으로 채우지 않고, 화면은 「미확인」을 띄운다.
 *  - 두 선의 최근 괴리는 실제 정렬된 점의 처음·끝만 비교한다.
 *  - `polarity`는 시장 질문의 방향을 맞춘다. 「금 $3,500 하회」처럼 하락에 Yes가 걸린
 *    마켓은 확률 상승이 원자재 하락과 같은 쪽이므로 -1이다.
 *
 * 순수 계산(파싱·정렬·정규화·괴리)과 서버 fetch를 한 모듈에 둔다. React는 없다.
 *
 * COMMERCIAL-WARNING(yahoo-finance) — 노란불 4. Yahoo Finance 일봉은 비상업 약관 소스라
 * 상업 티어에서도 일부로 끄지 않는다(시장 보드 유지). 유료 출시 전에 상업 시세 라이선스로 교체할 것.
 * @see src/lib/commercial/yahooFinanceNotice.ts · docs/commercial-licensing.md
 */

import { formatChangePoints } from "@/lib/polymarket/format";

export type CommodityOverlaySymbol = "CL=F" | "BZ=F" | "GC=F" | "DX-Y.NYB" | "^TNX";

export type CommodityOverlayConfig = {
  symbol: CommodityOverlaySymbol;
  name: { ko: string; en: string };
  unit: { ko: string; en: string };
  polymarket: {
    /** Gamma 이벤트 slug */
    eventSlug: string;
    /** Gamma 마켓 groupItemTitle — 이 이름의 열린 마켓을 고른다 */
    marketTitle: string;
    /** +1: 확률 상승이 원자재 상승과 같은 방향, -1: 확률 상승이 원자재 하락과 같은 방향 */
    polarity: 1 | -1;
    /** 사람이 읽는 짧은 이름 */
    label: { ko: string; en: string };
  };
};

/**
 * 다섯 쌍 — 기존 `/api/stock-tickers`가 받아 오는 심볼과 같은 Yahoo 심볼이다.
 * 연결 마켓은 2026-12-18에 Gamma 공개 검색으로 확인한 열린 마켓이다.
 */
export const COMMODITY_OVERLAY_CONFIGS: readonly CommodityOverlayConfig[] = [
  {
    symbol: "CL=F",
    name: { ko: "WTI 원유", en: "WTI crude" },
    unit: { ko: "$/배럴", en: "$/bbl" },
    polymarket: {
      eventSlug: "what-price-will-wti-hit-in-december-2026",
      marketTitle: "↑ $85",
      polarity: 1,
      label: { ko: "WTI 12월 $85 터치", en: "WTI hits $85 in December" },
    },
  },
  {
    symbol: "BZ=F",
    name: { ko: "브렌트유", en: "Brent crude" },
    unit: { ko: "$/배럴", en: "$/bbl" },
    polymarket: {
      eventSlug: "crude-oil-all-time-high-by",
      marketTitle: "December 31, 2027",
      polarity: 1,
      label: { ko: "WTI 사상 최고($147.27) 2027년 말까지", en: "WTI all-time high ($147.27) by end-2027" },
    },
  },
  {
    symbol: "GC=F",
    name: { ko: "금 선물", en: "Gold futures" },
    unit: { ko: "$/온스", en: "$/oz" },
    polymarket: {
      eventSlug: "what-will-gold-gc-hit-by-end-of-december",
      marketTitle: "↓ $3,500",
      polarity: -1,
      label: { ko: "금 12월 $3,500 하회", en: "Gold falls to $3,500 in December" },
    },
  },
  {
    symbol: "DX-Y.NYB",
    name: { ko: "달러 인덱스", en: "US Dollar Index" },
    unit: { ko: "지수", en: "index" },
    polymarket: {
      eventSlug: "what-price-will-dxy-hit-in-december-2026",
      marketTitle: "↑ 107.00",
      polarity: 1,
      label: { ko: "DXY 12월 107 터치", en: "DXY hits 107 in December" },
    },
  },
  {
    symbol: "^TNX",
    name: { ko: "미 10년물 금리", en: "US 10Y yield" },
    unit: { ko: "%", en: "%" },
    polymarket: {
      eventSlug: "how-low-will-10-year-treasury-yield-get-before-2027",
      marketTitle: "Below 4.8%",
      polarity: -1,
      label: { ko: "미 10년물 2027년 전 4.8% 하회", en: "US 10Y falls below 4.8% before 2027" },
    },
  },
];

export function commodityOverlayConfig(symbol: string | null | undefined): CommodityOverlayConfig | null {
  if (!symbol) return null;
  return COMMODITY_OVERLAY_CONFIGS.find((config) => config.symbol === symbol) ?? null;
}

export function isCommodityOverlaySymbol(symbol: string | null | undefined): boolean {
  return commodityOverlayConfig(symbol) != null;
}

// ── 시계열 타입과 파싱 ──────────────────────────────────────────────

/** epoch 초(sec) 시각과 값 */
export type TimePoint = { t: number; v: number };
export type AlignedPoint = { t: number; commodity: number; probability: number };
export type SeriesAxis = { min: number; max: number };
export type DualAxisPoint = AlignedPoint & { commodityNorm: number; probabilityNorm: number };
export type DualAxis = {
  points: DualAxisPoint[];
  commodityAxis: SeriesAxis;
  probabilityAxis: SeriesAxis;
};

function finiteNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function toSeconds(raw: number): number {
  return Math.round(raw > 1e12 ? raw / 1000 : raw);
}

/**
 * Yahoo Finance chart API 응답 → 종가 시계열.
 * `chart.result[0].timestamp`와 `indicators.quote[0].close`를 같은 인덱스로 읽는다.
 * 종가가 null·0 이하인 봉은 버린다.
 */
export function parseYahooChart(raw: unknown): TimePoint[] {
  const result = (raw as { chart?: { result?: unknown } } | null)?.chart?.result;
  const first = Array.isArray(result) ? (result[0] as Record<string, unknown> | undefined) : undefined;
  const timestamps = first?.timestamp;
  const indicators = first?.indicators as { quote?: Array<{ close?: unknown }> } | undefined;
  const closes = indicators?.quote?.[0]?.close;
  if (!Array.isArray(timestamps) || !Array.isArray(closes)) return [];

  const byTime = new Map<number, number>();
  const len = Math.min(timestamps.length, closes.length);
  for (let i = 0; i < len; i += 1) {
    const t = finiteNumber(timestamps[i]);
    const close = finiteNumber(closes[i]);
    if (t == null || close == null || close <= 0) continue;
    byTime.set(toSeconds(t), close);
  }
  return Array.from(byTime.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([t, v]) => ({ t, v }));
}

/**
 * Polymarket Data API prices-history 응답 → 확률 시계열(0~1).
 * `{ data: [{ timestamp, price }] }`, `{ history: [...] }`, 또는 배열을 받는다.
 * 0~1 밖의 값은 버린다 — 142%짜리 확률을 그래프에 그리지 않는다.
 */
export function parsePolymarketHistory(raw: unknown): TimePoint[] {
  let rows: unknown[] = [];
  if (Array.isArray(raw)) rows = raw;
  else if (raw && typeof raw === "object") {
    const obj = raw as { data?: unknown; history?: unknown };
    if (Array.isArray(obj.data)) rows = obj.data;
    else if (Array.isArray(obj.history)) rows = obj.history;
  }
  const byTime = new Map<number, number>();
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const rec = row as { timestamp?: unknown; t?: unknown; price?: unknown; p?: unknown };
    const rawT = rec.timestamp ?? rec.t;
    const rawP = rec.price ?? rec.p;
    if (typeof rawT !== "number" || !Number.isFinite(rawT)) continue;
    const price = finiteNumber(rawP);
    if (price == null || price < 0 || price > 1) continue;
    byTime.set(toSeconds(rawT), price);
  }
  return Array.from(byTime.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([t, v]) => ({ t, v }));
}

// ── 같은 시간축 정렬 ───────────────────────────────────────────────

const DAY_SEC = 86_400;

/** UTC 날짜(일 번호)마다 그날 마지막 값을 남긴다 */
export function bucketByUtcDay(points: readonly TimePoint[]): Map<number, number> {
  const out = new Map<number, number>();
  const sorted = [...points].sort((a, b) => a.t - b.t);
  for (const point of sorted) {
    if (!Number.isFinite(point.t) || !Number.isFinite(point.v)) continue;
    out.set(Math.floor(point.t / DAY_SEC), point.v);
  }
  return out;
}

/**
 * 두 시계열을 UTC 일 단위로 맞춘다.
 * 둘 다 값을 가진 날만 남기고, 시각은 그날 00:00 UTC(epoch 초)로 통일한다.
 */
export function alignDailySeries(
  commodity: readonly TimePoint[],
  polymarket: readonly TimePoint[],
): AlignedPoint[] {
  const commodityDays = bucketByUtcDay(commodity);
  const probabilityDays = bucketByUtcDay(polymarket);
  const days = Array.from(commodityDays.keys())
    .filter((day) => probabilityDays.has(day))
    .sort((a, b) => a - b);
  const out: AlignedPoint[] = [];
  for (const day of days) {
    const c = commodityDays.get(day);
    const p = probabilityDays.get(day);
    if (c == null || p == null) continue;
    out.push({ t: day * DAY_SEC, commodity: c, probability: p });
  }
  return out;
}

// ── 이중축 정규화 ──────────────────────────────────────────────────

export function seriesAxis(values: readonly number[]): SeriesAxis | null {
  const finite = values.filter((value) => typeof value === "number" && Number.isFinite(value));
  if (finite.length === 0) return null;
  let min = Infinity;
  let max = -Infinity;
  for (const value of finite) {
    if (value < min) min = value;
    if (value > max) max = value;
  }
  return { min, max };
}

/** 축 범위 안 정규화 값(0=최소, 1=최대). 범위가 0이면 가운데(0.5)에 둔다 */
export function normalizeToAxis(value: number, axis: SeriesAxis): number {
  const span = axis.max - axis.min;
  if (!(span > 0)) return 0.5;
  const norm = (value - axis.min) / span;
  return Math.min(1, Math.max(0, norm));
}

export function buildDualAxis(aligned: readonly AlignedPoint[]): DualAxis | null {
  if (aligned.length === 0) return null;
  const commodityAxis = seriesAxis(aligned.map((point) => point.commodity));
  const probabilityAxis = seriesAxis(aligned.map((point) => point.probability));
  if (!commodityAxis || !probabilityAxis) return null;
  return {
    commodityAxis,
    probabilityAxis,
    points: aligned.map((point) => ({
      ...point,
      commodityNorm: normalizeToAxis(point.commodity, commodityAxis),
      probabilityNorm: normalizeToAxis(point.probability, probabilityAxis),
    })),
  };
}

// ── 최근 괴리 요약 ────────────────────────────────────────────────

/** 이만큼(절댓값) 움직였으면 «움직였다»고 본다 */
export const DIVERGENCE_COMMODITY_MIN_PCT = 1.0;
export const DIVERGENCE_PROBABILITY_MIN_PP = 2.0;

export type DivergenceKind =
  | "opposite"
  | "commodity_only"
  | "probability_only"
  | "aligned"
  | "flat"
  | "insufficient";

export type DivergenceSummary = {
  kind: DivergenceKind;
  /** 정렬 구간 처음 → 끝 원자재 가격 변동 % */
  commodityChangePct: number | null;
  /** 같은 구간 Polymarket Yes 확률 변동(퍼센트 포인트, 예: -12.5) */
  probabilityChangePp: number | null;
  /** 원자재 방향으로 환산한 확률 변동 = probabilityChangePp × polarity */
  impliedProbabilityChangePp: number | null;
  ko: string;
  en: string;
};

function signedPct(value: number): string {
  return `${value > 0 ? "+" : ""}${value.toFixed(1)}%`;
}

export function summarizeDivergence(
  aligned: readonly AlignedPoint[],
  polarity: 1 | -1,
): DivergenceSummary {
  if (aligned.length < 2) {
    return {
      kind: "insufficient",
      commodityChangePct: null,
      probabilityChangePp: null,
      impliedProbabilityChangePp: null,
      ko: "겹치는 시계열이 부족해 괴리를 판단할 수 없습니다",
      en: "Not enough overlapping data to judge divergence",
    };
  }
  const first = aligned[0]!;
  const last = aligned[aligned.length - 1]!;
  const commodityChangePct =
    first.commodity !== 0 ? ((last.commodity - first.commodity) / first.commodity) * 100 : null;
  const probabilityDelta = last.probability - first.probability;
  const probabilityChangePp = probabilityDelta * 100;
  const impliedProbabilityChangePp = probabilityChangePp * polarity;
  if (commodityChangePct == null || !Number.isFinite(commodityChangePct)) {
    return {
      kind: "insufficient",
      commodityChangePct: null,
      probabilityChangePp: null,
      impliedProbabilityChangePp: null,
      ko: "겹치는 시계열이 부족해 괴리를 판단할 수 없습니다",
      en: "Not enough overlapping data to judge divergence",
    };
  }

  const cBig = Math.abs(commodityChangePct) >= DIVERGENCE_COMMODITY_MIN_PCT;
  const pBig = Math.abs(impliedProbabilityChangePp) >= DIVERGENCE_PROBABILITY_MIN_PP;
  const c = signedPct(commodityChangePct);
  const p = formatChangePoints(probabilityDelta);

  let kind: DivergenceKind;
  let ko: string;
  let en: string;
  if (cBig && pBig) {
    const sameDirection = Math.sign(commodityChangePct) === Math.sign(impliedProbabilityChangePp);
    if (sameDirection) {
      kind = "aligned";
      ko = `원자재 ${c} · 폴리마켓 확률 ${p} — 같은 방향`;
      en = `Commodity ${c} · Polymarket probability ${p} — same direction`;
    } else {
      kind = "opposite";
      ko = `원자재 ${c} · 폴리마켓 확률 ${p} — 방향이 엇갈립니다`;
      en = `Commodity ${c} · Polymarket probability ${p} — moving in opposite directions`;
    }
  } else if (cBig) {
    kind = "commodity_only";
    ko = `원자재는 ${c} 움직였는데 폴리마켓 확률은 ${p} — 정체`;
    en = `Commodity moved ${c} while Polymarket probability held near flat (${p})`;
  } else if (pBig) {
    kind = "probability_only";
    ko = `원자재는 ${c}로 잠잠한데 폴리마켓 확률만 ${p} 먼저 움직였습니다`;
    en = `Commodity was quiet (${c}) while Polymarket probability moved first (${p})`;
  } else {
    kind = "flat";
    ko = `두 선 모두 최근 변동이 작습니다 (원자재 ${c} · 확률 ${p})`;
    en = `Both lines were quiet recently (commodity ${c} · probability ${p})`;
  }
  return {
    kind,
    commodityChangePct,
    probabilityChangePp,
    impliedProbabilityChangePp,
    ko,
    en,
  };
}

// ── API 응답 모양 ─────────────────────────────────────────────────

/** epoch 초 → YYYY-MM-DD (UTC) */
export function utcDateOf(sec: number): string {
  return new Date(sec * 1000).toISOString().slice(0, 10);
}

/** 정렬된 점의 첫날·마지막날 (UTC 날짜). 점이 없으면 null */
export function alignedRangeOf(aligned: readonly AlignedPoint[]): { from: string; to: string } | null {
  if (aligned.length === 0) return null;
  const first = aligned[0]!;
  const last = aligned[aligned.length - 1]!;
  return { from: utcDateOf(first.t), to: utcDateOf(last.t) };
}

/** 시간순으로 정리된 시계열의 실제 마지막 점 */
export function lastPointOf(points: readonly TimePoint[]): TimePoint | null {
  let best: TimePoint | null = null;
  for (const point of points) {
    if (!Number.isFinite(point.t) || !Number.isFinite(point.v)) continue;
    if (!best || point.t >= best.t) best = point;
  }
  return best;
}


export type CommodityOverlayUnavailable = "yahoo" | "polymarket" | "alignment";

export type CommodityOverlayPayload = {
  ok: boolean;
  symbol: string;
  name: { ko: string; en: string } | null;
  unit: { ko: string; en: string } | null;
  generatedAt: string;
  commodity: {
    symbol: string;
    source: "yahoo";
    points: TimePoint[];
  } | null;
  polymarket: {
    eventSlug: string;
    marketId: string | null;
    marketTitle: string;
    question: string | null;
    tokenId: string | null;
    polarity: 1 | -1;
    label: { ko: string; en: string };
    url: string | null;
    source: "data-api";
    points: TimePoint[];
  } | null;
  aligned: AlignedPoint[];
  /** 정렬 구간(겹친 UTC 일의 첫날·마지막날, YYYY-MM-DD) — "정렬 구간(12/14~12/18)" 표기 */
  alignedRange?: { from: string; to: string } | null;
  /**
   * 원계열의 실제 최신값과 시각.
   * `aligned`의 마지막 점은 주말·휴장에 며칠 낡은 금요일 값일 수 있어, 실시간 원계열과 구분해 둔다.
   */
  latest?: {
    commodity: { value: number; at: string } | null;
    polymarket: { probability: number; at: string } | null;
  } | null;
  axes: { commodity: SeriesAxis; probability: SeriesAxis } | null;
  divergence: DivergenceSummary | null;
  unavailable: CommodityOverlayUnavailable[];
  notes: string[];
};

// ── 서버 fetch ────────────────────────────────────────────────────

export type FetchJson = (url: string) => Promise<unknown | null>;

const YAHOO_CHART_BASE = "https://query1.finance.yahoo.com/v8/finance/chart";
const GAMMA_EVENT_BASE = "https://gamma-api.polymarket.com/events";
const DATA_API_HISTORY = "https://data-api.polymarket.com/v2/prices-history";

export const YAHOO_USER_AGENT =
  "Mozilla/5.0 (compatible; CrossCheckGlobe/0.2; +https://www.crosscheckglobe.com)";

export function yahooChartUrl(symbol: string): string {
  return `${YAHOO_CHART_BASE}/${encodeURIComponent(symbol)}?range=1mo&interval=1d`;
}

export function gammaEventUrl(slug: string): string {
  return `${GAMMA_EVENT_BASE}?slug=${encodeURIComponent(slug)}`;
}

export function polymarketHistoryUrl(tokenId: string): string {
  return `${DATA_API_HISTORY}?interval=1m&tokenId=${encodeURIComponent(tokenId)}`;
}

export async function defaultFetchJson(url: string): Promise<unknown | null> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": YAHOO_USER_AGENT, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) return null;
    return (await res.json()) as unknown;
  } catch {
    return null;
  }
}

async function safeFetch(fetchJson: FetchJson, url: string): Promise<unknown | null> {
  try {
    return await fetchJson(url);
  } catch {
    return null;
  }
}

export type LinkedPolymarketMarket = {
  id: string | null;
  question: string | null;
  tokenId: string;
};

/** Gamma 이벤트 응답에서 `marketTitle`과 이름이 같은 열린 마켓의 Yes 토큰을 찾는다 */
export function selectLinkedMarket(
  gammaRaw: unknown,
  marketTitle: string,
): LinkedPolymarketMarket | null {
  const events = Array.isArray(gammaRaw) ? gammaRaw : gammaRaw ? [gammaRaw] : [];
  const wanted = marketTitle.trim().toLowerCase();
  for (const event of events) {
    if (!event || typeof event !== "object") continue;
    const markets = (event as { markets?: unknown }).markets;
    if (!Array.isArray(markets)) continue;
    for (const market of markets) {
      if (!market || typeof market !== "object") continue;
      const row = market as {
        id?: unknown;
        question?: unknown;
        groupItemTitle?: unknown;
        closed?: unknown;
        clobTokenIds?: unknown;
      };
      if (row.closed === true) continue;
      const title = typeof row.groupItemTitle === "string" ? row.groupItemTitle.trim().toLowerCase() : "";
      if (title !== wanted) continue;
      const token = firstClobToken(row.clobTokenIds);
      if (!token) continue;
      return {
        id: typeof row.id === "string" || typeof row.id === "number" ? String(row.id) : null,
        question: typeof row.question === "string" ? row.question.trim() || null : null,
        tokenId: token,
      };
    }
  }
  return null;
}

function firstClobToken(raw: unknown): string | null {
  let parsed: unknown = raw;
  if (typeof raw === "string") {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!Array.isArray(parsed)) return null;
  const first = parsed.find((value): value is string => typeof value === "string" && /^\d{20,90}$/.test(value.trim()));
  return first ? first.trim() : null;
}

export function invalidOverlayPayload(symbol: string, generatedAt: string): CommodityOverlayPayload {
  return {
    ok: false,
    symbol,
    name: null,
    unit: null,
    generatedAt,
    commodity: null,
    polymarket: null,
    aligned: [],
    alignedRange: null,
    latest: null,
    axes: null,
    divergence: null,
    unavailable: ["yahoo", "polymarket"],
    notes: ["unknown_symbol"],
  };
}

/**
 * 한 심볼의 겹침 페이로드를 조립한다.
 * fetchJson을 주입받으므로 테스트가 네트워크 없이 실패·성공을 확인할 수 있다.
 */
export async function buildCommodityOverlay(
  symbol: string,
  options: { fetchJson?: FetchJson; now?: number } = {},
): Promise<CommodityOverlayPayload> {
  const generatedAt = new Date(options.now ?? Date.now()).toISOString();
  const config = commodityOverlayConfig(symbol);
  if (!config) return invalidOverlayPayload(symbol, generatedAt);

  const fetchJson = options.fetchJson ?? defaultFetchJson;
  const unavailable: CommodityOverlayUnavailable[] = [];
  const notes: string[] = [];

  const [yahooRaw, gammaRaw] = await Promise.all([
    safeFetch(fetchJson, yahooChartUrl(config.symbol)),
    safeFetch(fetchJson, gammaEventUrl(config.polymarket.eventSlug)),
  ]);

  const commodityPoints = parseYahooChart(yahooRaw);
  if (commodityPoints.length === 0) unavailable.push("yahoo");

  const linkedMarket = selectLinkedMarket(gammaRaw, config.polymarket.marketTitle);
  let polymarketPoints: TimePoint[] = [];
  if (linkedMarket) {
    const historyRaw = await safeFetch(fetchJson, polymarketHistoryUrl(linkedMarket.tokenId));
    polymarketPoints = parsePolymarketHistory(historyRaw);
  }
  if (!linkedMarket) notes.push("linked_market_not_found");
  else if (polymarketPoints.length === 0) notes.push("polymarket_history_empty");
  if (polymarketPoints.length === 0) unavailable.push("polymarket");

  const aligned =
    commodityPoints.length > 0 && polymarketPoints.length > 0
      ? alignDailySeries(commodityPoints, polymarketPoints)
      : [];

  const alignedRange = alignedRangeOf(aligned);
  const latestCommodity = lastPointOf(commodityPoints);
  const latestPolymarket = lastPointOf(polymarketPoints);

  if (unavailable.length === 0 && aligned.length < 2) unavailable.push("alignment");

  const payload: CommodityOverlayPayload = {
    ok: unavailable.length === 0,
    symbol: config.symbol,
    name: config.name,
    unit: config.unit,
    generatedAt,
    commodity:
      commodityPoints.length > 0
        ? { symbol: config.symbol, source: "yahoo", points: commodityPoints }
        : null,
    polymarket:
      linkedMarket && polymarketPoints.length > 0
        ? {
            eventSlug: config.polymarket.eventSlug,
            marketId: linkedMarket.id,
            marketTitle: config.polymarket.marketTitle,
            question: linkedMarket.question,
            tokenId: linkedMarket.tokenId,
            polarity: config.polymarket.polarity,
            label: config.polymarket.label,
            url: `https://polymarket.com/event/${config.polymarket.eventSlug}`,
            source: "data-api",
            points: polymarketPoints,
          }
        : null,
    aligned,
    alignedRange,
    latest:
      latestCommodity || latestPolymarket
        ? {
            commodity: latestCommodity
              ? { value: latestCommodity.v, at: new Date(latestCommodity.t * 1000).toISOString() }
              : null,
            polymarket: latestPolymarket
              ? { probability: latestPolymarket.v, at: new Date(latestPolymarket.t * 1000).toISOString() }
              : null,
          }
        : null,
    axes: null,
    divergence: null,
    unavailable,
    notes,
  };

  if (payload.ok) {
    const dual = buildDualAxis(aligned);
    if (dual) payload.axes = { commodity: dual.commodityAxis, probability: dual.probabilityAxis };
    payload.divergence = summarizeDivergence(aligned, config.polymarket.polarity);
  }
  return payload;
}

// ── 창 상태(전역 하나) ────────────────────────────────────────────// `breakingMarketFocus`와 같은 모양 — 배너·시세 띠 어디서든 같은 창을 연다.

export type CommodityOverlayFocus = { symbol: string; seq: number };

let focusState: CommodityOverlayFocus | null = null;
let focusSeq = 0;
const focusListeners = new Set<() => void>();

function emitFocus(): void {
  for (const listener of focusListeners) listener();
}

export function openCommodityOverlay(symbol: string): void {
  const trimmed = symbol.trim();
  if (!commodityOverlayConfig(trimmed)) return;
  focusSeq += 1;
  focusState = { symbol: trimmed, seq: focusSeq };
  emitFocus();
}

export function closeCommodityOverlay(): void {
  if (focusState === null) return;
  focusState = null;
  emitFocus();
}

export function getCommodityOverlayFocus(): CommodityOverlayFocus | null {
  return focusState;
}

export function subscribeCommodityOverlayFocus(listener: () => void): () => void {
  focusListeners.add(listener);
  return () => {
    focusListeners.delete(listener);
  };
}

/** 테스트 전용 */
export function resetCommodityOverlayFocus(): void {
  focusState = null;
  focusSeq = 0;
  focusListeners.clear();
}
