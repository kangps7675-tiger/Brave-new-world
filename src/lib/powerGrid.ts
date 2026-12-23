/**
 * 유럽·영국 전력 도매가 감시 피드.
 *
 * 키 없이 열리는 공개 엔드포인트만 읽는다.
 * - 영국: Elexon BMRS Insights Solution `balancing/pricing/market-index` (반시간 정산기간별 시장지수 £/MWh).
 *   같은 시각에 APXMIDP·N2EXMIDP 두 행이 오는데 N2EXMIDP는 가격·물량이 0으로 비어 있다.
 *   그래서 시각마다 거래량이 큰 쪽(둘 다 0이면 먼저 온 행) 하나만 쓴다.
 * - 독일: SMARD(Bundesnetzagentur) `chart_data/4169/DE/index_hour.json`에서 가장 최근 주간 묶음
 *   시각을 받아 `4169_DE_hour_<시각>.json`을 읽는다. Day-ahead 도매가 €/MWh(시간별)다.
 *   이 묶음에는 다음 날 24시간까지 미리 실려 있어, 지금 시간대(베를린)에 해당하는 값을 고른다.
 *
 * 상류가 실패하거나 빈 응답이면 그 시장을 빼고 `failures`에 남긴다. 없는 가격을 지어내지 않는다.
 * 둘 다 실패하면 `ok:false`다.
 *
 * 라이선스:
 * - Elexon BMRS 공개 데이터: 상업 이용 가능. 출처 표기 필수
 *   ("Contains BMRS data © Elexon Limited copyright and database right <연도>").
 * - SMARD: CC BY 4.0. 출처 표기 "Bundesnetzagentur | SMARD.de".
 */

export type PowerMarketId = "uk" | "de";

export type PowerGridThresholds = {
  /** 영국 스파이크 경보 기준 (GBP/MWh) */
  ukSpikeGbp: number;
  /** 독일 스파이크 경보 기준 (EUR/MWh) */
  deSpikeEur: number;
  /** 24시간 변동률 경보 기준 (%) — 절댓값이 이 값 이상이면 급변 */
  change24hPct: number;
};

export const DEFAULT_POWER_THRESHOLDS: PowerGridThresholds = {
  ukSpikeGbp: 150,
  deSpikeEur: 150,
  change24hPct: 20,
};

export type PowerGridAlertKind = "negative" | "spike" | "jump";

export type PowerGridMarket = {
  id: PowerMarketId;
  nameKo: string;
  nameEn: string;
  currency: "GBP" | "EUR";
  /** 단가 (통화/MWh) */
  price: number;
  unit: "£/MWh" | "€/MWh";
  /** 이 가격이 가리키는 시각 (UTC ISO) */
  observedAt: string;
  /** 정산기간 또는 시간대 설명 */
  periodLabel: string;
  change24h: number | null;
  change24hPct: number | null;
  high24h: number | null;
  low24h: number | null;
  alerts: PowerGridAlertKind[];
  sourceName: string;
  sourceUrl: string;
  attribution: string;
};

export type PowerGridMarketFailure = {
  id: PowerMarketId;
  error: string;
};

export type PowerGridPayload = {
  ok: boolean;
  fetchedAt: string;
  thresholds: PowerGridThresholds;
  markets: PowerGridMarket[];
  failures: PowerGridMarketFailure[];
  error?: string;
};

export const ELEXON_BMRS_BASE = "https://data.elexon.co.uk/bmrs/api/v1";
export const ELEXON_SITE = "https://bmrs.elexon.co.uk/";
export const SMARD_CHART_BASE = "https://www.smard.de/app/chart_data";
export const SMARD_SITE = "https://www.smard.de/home/marktdaten";
/** SMARD 도표 번호 — 독일 Day-ahead 도매가 (€/MWh) */
export const SMARD_DAY_AHEAD_CHART_ID = "4169";

/** 24시간 전 값을 찾을 때 허용하는 오차 — 영국 반시간 정산은 45분, 독일 시간별은 90분 */
const UK_MATCH_TOLERANCE_MS = 45 * 60_000;
const DE_MATCH_TOLERANCE_MS = 90 * 60_000;
const DAY_MS = 24 * 60 * 60_000;
/** 영국은 24시간 창에 48개 안팎 정산기간이 필요해 26시간을 받는다 */
const UK_WINDOW_MS = 26 * 60 * 60_000;
const FETCH_TIMEOUT_MS = 10_000;

export function elexonMarketIndexUrl(fromMs: number, toMs: number): string {
  const iso = (ms: number) => `${new Date(ms).toISOString().slice(0, 19)}Z`;
  return `${ELEXON_BMRS_BASE}/balancing/pricing/market-index?from=${encodeURIComponent(iso(fromMs))}&to=${encodeURIComponent(iso(toMs))}`;
}

export function smardIndexUrl(chartId: string = SMARD_DAY_AHEAD_CHART_ID): string {
  return `${SMARD_CHART_BASE}/${chartId}/DE/index_hour.json`;
}

export function smardChunkUrl(timestampMs: number, chartId: string = SMARD_DAY_AHEAD_CHART_ID): string {
  return `${SMARD_CHART_BASE}/${chartId}/DE/${chartId}_DE_hour_${Math.floor(timestampMs)}.json`;
}

export function elexonAttribution(year: number = new Date().getUTCFullYear()): string {
  return `Contains BMRS data © Elexon Limited copyright and database right ${year}`;
}

export const SMARD_ATTRIBUTION = "Bundesnetzagentur | SMARD.de · CC BY 4.0";

/* ── 파서 ─────────────────────────────────────────────── */

export type PowerPoint = {
  ms: number;
  price: number;
  /** 정산기간 등 사람이 읽는 꼬리표 (없으면 null) */
  periodLabel: string | null;
};

function finiteNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function parseTimeMs(value: unknown): number | null {
  if (typeof value !== "string" || value.trim() === "") return null;
  // RIPEstat·SMARD는 타임존 없는 문자열도 UTC로 읽는다
  const hasZone = /[zZ]|[+-]\d{2}:?\d{2}$/.test(value);
  const t = Date.parse(hasZone ? value : `${value}Z`);
  return Number.isFinite(t) ? t : null;
}

type RawElexonRow = {
  startTime: string;
  provider: string;
  settlementPeriod: number | null;
  price: number;
  volume: number;
};

/**
 * Elexon `market-index` JSON → 시각 오름차순 가격 시리즈.
 * 같은 startTime의 여러 제공자(APXMIDP·N2EXMIDP) 가운데 거래량이 큰 행 하나만 남긴다.
 */
export function parseElexonMarketIndex(json: unknown): PowerPoint[] {
  if (!json || typeof json !== "object") return [];
  const data = (json as { data?: unknown }).data;
  if (!Array.isArray(data)) return [];

  const byStart = new Map<number, RawElexonRow>();
  for (const item of data) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const ms = parseTimeMs(row.startTime);
    const price = finiteNumber(row.price);
    if (ms == null || price == null) continue;
    const volume = finiteNumber(row.volume) ?? 0;
    // 가격 0·거래량 0 행은 아직 발표되지 않은 정산기간의 빈 자리다(2026-12-18 17:00Z 정산기간 35에
    // N2EXMIDP만 0/0으로 먼저 들어와 «-100% 급락»으로 잡혔다). 진짜 가격이 아니다.
    if (price === 0 && volume <= 0) continue;
    const provider = typeof row.dataProvider === "string" ? row.dataProvider : "";
    const settlementPeriod = finiteNumber(row.settlementPeriod);
    const next: RawElexonRow = { startTime: String(row.startTime), provider, settlementPeriod, price, volume };
    const prev = byStart.get(ms);
    // 거래량이 큰 쪽을 남긴다. 둘 다 0이면 먼저 온 행을 둔다.
    if (!prev || volume > prev.volume) byStart.set(ms, next);
  }

  return [...byStart.entries()]
    .map(([ms, row]) => ({
      ms,
      price: row.price,
      periodLabel:
        row.settlementPeriod != null ? `Settlement period ${row.settlementPeriod}` : null,
    }))
    .sort((a, b) => a.ms - b.ms);
}

/** SMARD `index_hour.json` → 묶음 시작 시각 목록(ms). 마지막 값이 가장 최근 묶음이다. */
export function parseSmardIndexTimestamps(json: unknown): number[] {
  if (!json || typeof json !== "object") return [];
  const timestamps = (json as { timestamps?: unknown }).timestamps;
  if (!Array.isArray(timestamps)) return [];
  const out: number[] = [];
  for (const t of timestamps) {
    const n = finiteNumber(t);
    if (n != null) out.push(n);
  }
  return out.sort((a, b) => a - b);
}

/** SMARD 시간별 묶음 JSON → null을 뺀 가격 시리즈(오름차순). */
export function parseSmardSeries(json: unknown): PowerPoint[] {
  if (!json || typeof json !== "object") return [];
  const series = (json as { series?: unknown }).series;
  if (!Array.isArray(series)) return [];
  const parsed: PowerPoint[] = [];
  for (const row of series) {
    if (!Array.isArray(row) || row.length < 2) continue;
    const ms = finiteNumber(row[0]);
    const price = finiteNumber(row[1]);
    if (ms == null || price == null) continue;
    parsed.push({ ms, price, periodLabel: null });
  }
  return parsed.sort((a, b) => a.ms - b.ms);
}

/* ── 계산 ─────────────────────────────────────────────── */

function nearestPoint(points: PowerPoint[], targetMs: number, toleranceMs: number): PowerPoint | null {
  let best: PowerPoint | null = null;
  let bestGap = Infinity;
  for (const p of points) {
    const gap = Math.abs(p.ms - targetMs);
    if (gap <= toleranceMs && gap < bestGap) {
      best = p;
      bestGap = gap;
    }
  }
  return best;
}

function windowStats(points: PowerPoint[], endMs: number): { high: number; low: number } | null {
  const startMs = endMs - DAY_MS;
  let high = -Infinity;
  let low = Infinity;
  for (const p of points) {
    if (p.ms < startMs || p.ms > endMs) continue;
    if (p.price > high) high = p.price;
    if (p.price < low) low = p.price;
  }
  if (!Number.isFinite(high) || !Number.isFinite(low)) return null;
  return { high, low };
}

function alertsFor(price: number, pct: number | null, spikeThreshold: number, change24hPct: number): PowerGridAlertKind[] {
  const out: PowerGridAlertKind[] = [];
  if (price < 0) out.push("negative");
  if (price >= spikeThreshold) out.push("spike");
  if (pct != null && Math.abs(pct) >= change24hPct) out.push("jump");
  return out;
}

function toIso(ms: number): string {
  return new Date(ms).toISOString();
}

/** 베를린 현지 시각 "HH:00" */
export function berlinHourLabel(ms: number): string {
  try {
    const fmt = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Berlin",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    return fmt.format(new Date(ms));
  } catch {
    return new Date(ms).toISOString().slice(11, 16);
  }
}

export function buildUkMarket(points: PowerPoint[], thresholds: PowerGridThresholds): PowerGridMarket | null {
  const latest = points[points.length - 1];
  if (!latest) return null;
  const base = nearestPoint(points, latest.ms - DAY_MS, UK_MATCH_TOLERANCE_MS);
  const change = base ? latest.price - base.price : null;
  const pct = base && base.price !== 0 ? (change! / base.price) * 100 : null;
  const stats = windowStats(points, latest.ms);

  return {
    id: "uk",
    nameKo: "영국",
    nameEn: "United Kingdom",
    currency: "GBP",
    price: latest.price,
    unit: "£/MWh",
    observedAt: toIso(latest.ms),
    periodLabel: latest.periodLabel ?? "Market index",
    change24h: change,
    change24hPct: pct,
    high24h: stats?.high ?? null,
    low24h: stats?.low ?? null,
    alerts: alertsFor(latest.price, pct, thresholds.ukSpikeGbp, thresholds.change24hPct),
    sourceName: "Elexon BMRS",
    sourceUrl: ELEXON_SITE,
    attribution: elexonAttribution(new Date(latest.ms).getUTCFullYear()),
  };
}

export function buildDeMarket(
  points: PowerPoint[],
  nowMs: number,
  thresholds: PowerGridThresholds,
): PowerGridMarket | null {
  if (points.length === 0) return null;
  // 지금 시각(UTC) 이전의 마지막 시간대. 묶음에 다음 날 값까지 실려 있어 미래 값은 고르지 않는다.
  let current: PowerPoint | null = null;
  for (const p of points) {
    if (p.ms <= nowMs) current = p;
    else break;
  }
  if (!current) current = points[0]!;

  const base = nearestPoint(points, current.ms - DAY_MS, DE_MATCH_TOLERANCE_MS);
  const change = base ? current.price - base.price : null;
  const pct = base && base.price !== 0 ? (change! / base.price) * 100 : null;
  const stats = windowStats(points, current.ms);

  return {
    id: "de",
    nameKo: "독일",
    nameEn: "Germany",
    currency: "EUR",
    price: current.price,
    unit: "€/MWh",
    observedAt: toIso(current.ms),
    periodLabel: `${berlinHourLabel(current.ms)} Berlin`,
    change24h: change,
    change24hPct: pct,
    high24h: stats?.high ?? null,
    low24h: stats?.low ?? null,
    alerts: alertsFor(current.price, pct, thresholds.deSpikeEur, thresholds.change24hPct),
    sourceName: "SMARD",
    sourceUrl: SMARD_SITE,
    attribution: SMARD_ATTRIBUTION,
  };
}

/* ── 로더 ─────────────────────────────────────────────── */

async function fetchJson(fetchImpl: typeof fetch, url: string, timeoutMs: number): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": "CrossCheckGlobe/1.0 power-grid bridge",
      },
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`upstream_http_${res.status}`);
    return (await res.json()) as unknown;
  } finally {
    clearTimeout(timer);
  }
}

function reasonOf(error: unknown): string {
  if (error instanceof Error) {
    if (error.name === "AbortError") return "timeout";
    return error.message || "fetch_failed";
  }
  return String(error);
}

export async function loadUkMarket(options: {
  fetchImpl: typeof fetch;
  nowMs: number;
  thresholds: PowerGridThresholds;
  timeoutMs?: number;
}): Promise<PowerGridMarket> {
  const { fetchImpl, nowMs, thresholds, timeoutMs = FETCH_TIMEOUT_MS } = options;
  const url = elexonMarketIndexUrl(nowMs - UK_WINDOW_MS, nowMs);
  const json = await fetchJson(fetchImpl, url, timeoutMs);
  const points = parseElexonMarketIndex(json);
  const market = buildUkMarket(points, thresholds);
  if (!market) throw new Error("empty_series");
  return market;
}

export async function loadDeMarket(options: {
  fetchImpl: typeof fetch;
  nowMs: number;
  thresholds: PowerGridThresholds;
  timeoutMs?: number;
}): Promise<PowerGridMarket> {
  const { fetchImpl, nowMs, thresholds, timeoutMs = FETCH_TIMEOUT_MS } = options;
  const indexPath = smardIndexUrl();
  const indexJson = await fetchJson(fetchImpl, indexPath, timeoutMs);
  const stamps = parseSmardIndexTimestamps(indexJson);
  const latestStamp = stamps[stamps.length - 1];
  if (latestStamp == null) throw new Error("empty_index");

  const chunkJson = await fetchJson(fetchImpl, smardChunkUrl(latestStamp), timeoutMs);
  const points = parseSmardSeries(chunkJson);
  const market = buildDeMarket(points, nowMs, thresholds);
  if (!market) throw new Error("empty_series");
  return market;
}

export type LoadPowerGridOptions = {
  fetchImpl?: typeof fetch;
  /** 테스트·재현용 기준 시각. 없으면 현재 시각 */
  nowMs?: number;
  thresholds?: Partial<PowerGridThresholds>;
  timeoutMs?: number;
};

export async function loadPowerGrid(options: LoadPowerGridOptions = {}): Promise<PowerGridPayload> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const nowMs = options.nowMs ?? Date.now();
  const thresholds: PowerGridThresholds = { ...DEFAULT_POWER_THRESHOLDS, ...options.thresholds };

  const settled = await Promise.allSettled([
    loadUkMarket({ fetchImpl, nowMs, thresholds, timeoutMs: options.timeoutMs }),
    loadDeMarket({ fetchImpl, nowMs, thresholds, timeoutMs: options.timeoutMs }),
  ]);

  const ids: PowerMarketId[] = ["uk", "de"];
  const markets: PowerGridMarket[] = [];
  const failures: PowerGridMarketFailure[] = [];
  settled.forEach((result, index) => {
    const id = ids[index]!;
    if (result.status === "fulfilled") markets.push(result.value);
    else failures.push({ id, error: reasonOf(result.reason) });
  });

  return {
    ok: markets.length > 0,
    fetchedAt: new Date(nowMs).toISOString(),
    thresholds,
    markets,
    failures,
    ...(markets.length === 0 && failures.length > 0 ? { error: failures[0]!.error } : {}),
  };
}
