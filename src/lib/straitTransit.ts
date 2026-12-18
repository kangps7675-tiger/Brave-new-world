/**
 * 호르무즈·홍해 해협 통과량 급감 지수 — IMF PortWatch 일일 초크포인트 통과량(실측).
 *
 * 출처: IMF PortWatch (IMF/Oxford), Daily Chokepoints Data (ArcGIS FeatureServer, 키 없음).
 *   위성 AIS 로 집계한 일일 초크포인트 통과 선박 수(n_total · n_tanker · n_cargo)를
 *   그대로 받아 쓰고, 우리는 창 평균과 변화율만 계산한다. 수치를 지어내지 않는다.
 *
 * 급감 지수의 정의
 *   · 최근 창(recent)   = 가장 최신 관측일부터 7일(달력일) 일평균 통과 수
 *   · 평소 기준선(base) = 직전 90일 일평균(최근 7일 제외)과 1년 전 같은 요일의 7일 창 일평균 중 높은 쪽
 *   · 변화율(%)         = (최근 − 기준선) / 기준선 × 100
 *   · 상태               = 변화율 ≤ −40% `severe_drop`, ≤ −20% `drop`, 그 밖은 `normal`, 자료 부족은 `unknown`
 *   전체(total)·유조선(tanker)·화물선(cargo)을 따로 계산하고, 해협 상태는 셋 중 가장 심한 쪽을 쓴다.
 *
 * 자료가 없거나 상류가 실패하면 null · unknown · 빈 배열로 둔다. 가짜 기준선을 만들지 않는다.
 */

/** IMF PortWatch Daily_Chokepoints_Data FeatureServer 0번 레이어 (키 없이 공개) */
export const PORTWATCH_CHOKEPOINT_DAILY_QUERY_URL =
  "https://services9.arcgis.com/weJ1QsnbMYJlCHdG/arcgis/rest/services/Daily_Chokepoints_Data/FeatureServer/0/query";

export const STRAIT_TRANSIT_SOURCE = "IMF PortWatch (IMF/Oxford)";
/** PortWatch 데이터셋 안내 페이지 (Daily Chokepoints Data) */
export const STRAIT_TRANSIT_SOURCE_URL =
  "https://portwatch.imf.org/datasets/42132aa4e2fc4d41bdaf9a445f688931/about";
export const STRAIT_TRANSIT_ATTRIBUTION =
  "Sources: UN Global Platform; IMF PortWatch (portwatch.imf.org)";

/** 최근 창 길이(일) — 최신 관측일부터 7일 */
export const STRAIT_TRANSIT_WINDOW_DAYS = 7;
/** 직전 기준선 길이(일) — 최근 7일을 뺀 그 앞 90일 */
export const STRAIT_TRANSIT_BASELINE_DAYS = 90;
/** 1년 전 같은 요일 창까지의 오프셋(일) — 52주 = 364일 */
export const STRAIT_TRANSIT_YEAR_OFFSET_DAYS = 364;
/** 상류 조회 창 — 90일 기준선 + 364일 전 같은 주 + 여유 */
export const STRAIT_TRANSIT_LOOKBACK_DAYS = 420;

/** 최근 창에서 최소 이만큼의 관측일이 있어야 평균을 낸다 */
export const STRAIT_TRANSIT_MIN_RECENT_DAYS = 3;
/** 직전 90일 기준선은 최소 이만큼의 관측일이 있어야 인정한다 */
export const STRAIT_TRANSIT_MIN_BASELINE_DAYS = 20;
/** 1년 전 7일 창은 최소 이만큼의 관측일이 있어야 인정한다 */
export const STRAIT_TRANSIT_MIN_YEAR_AGO_DAYS = 3;

/** 급감 경보 임계값 — 변화율(%)이 이 값 이하이면 경고 */
export const STRAIT_TRANSIT_THRESHOLDS = {
  dropPct: -20,
  severeDropPct: -40,
} as const;

export type StraitTransitStatus = "normal" | "drop" | "severe_drop" | "unknown";

export type StraitTarget = {
  id: string;
  /** PortWatch portid */
  portid: string;
  name: { ko: string; en: string };
  /** 칩처럼 좁은 자리에 쓰는 짧은 이름 */
  shortName: { ko: string; en: string };
  lat: number;
  lng: number;
  /** PortWatch 원자료의 초크 이름 */
  portname: string;
};

/**
 * 핵심 해협 — 호르무즈·바브엘만데브(홍해)가 중심이고 수에즈·말라카를 함께 본다.
 * 좌표는 `src/data/chokepoints.ts` 의 초크포인트 좌표와 같다.
 */
export const STRAIT_TARGETS: readonly StraitTarget[] = [
  {
    id: "hormuz",
    portid: "chokepoint6",
    name: { ko: "호르무즈 해협", en: "Strait of Hormuz" },
    shortName: { ko: "호르무즈", en: "Hormuz" },
    lat: 26.58,
    lng: 56.25,
    portname: "Strait of Hormuz",
  },
  {
    id: "bab-el-mandeb",
    portid: "chokepoint4",
    name: { ko: "바브엘만데브 해협 · 홍해", en: "Bab el-Mandeb · Red Sea" },
    shortName: { ko: "바브엘만데브", en: "Bab el-Mandeb" },
    lat: 12.61,
    lng: 43.35,
    portname: "Bab el-Mandeb Strait",
  },
  {
    id: "suez",
    portid: "chokepoint1",
    name: { ko: "수에즈 운하", en: "Suez Canal" },
    shortName: { ko: "수에즈", en: "Suez" },
    lat: 30.593,
    lng: 32.437,
    portname: "Suez Canal",
  },
  {
    id: "malacca",
    portid: "chokepoint5",
    name: { ko: "믈라카 해협", en: "Strait of Malacca" },
    shortName: { ko: "믈라카", en: "Malacca" },
    lat: 2.5,
    lng: 101.5,
    portname: "Malacca Strait",
  },
];

export type StraitDailyRow = {
  portid: string;
  /** YYYY-MM-DD (UTC) */
  date: string;
  total: number;
  tanker: number | null;
  cargo: number | null;
};

export type StraitTransitMetric = {
  /** 최근 7일 일평균 통과 수 */
  recentAvg: number | null;
  /** 평소 기준선 — 직전 90일 일평균과 1년 전 같은 주 일평균 중 높은 쪽 */
  baselineAvg: number | null;
  /** 기준선 대비 변화율(%) — 음수면 급감. 표시값과 상태 판정이 같은 반올림 값을 쓴다 */
  changePct: number | null;
  /** 직전 90일 일평균 (최근 7일 제외) */
  prev90Avg: number | null;
  /** 1년 전 같은 요일의 7일 창 일평균 */
  yearAgoAvg: number | null;
  /** 1년 전 대비 변화율(%) */
  yoyChangePct: number | null;
  /** 가장 최신 관측일 하루의 통과 수 */
  latestCount: number | null;
  /** 최근 7일 창 안에서 실제로 관측된 일수 */
  recentDays: number;
  status: StraitTransitStatus;
};

export type StraitTransit = {
  id: string;
  portid: string;
  name: { ko: string; en: string };
  shortName: { ko: string; en: string };
  lat: number;
  lng: number;
  /** 이 해협의 가장 최신 관측일 */
  latestDate: string | null;
  total: StraitTransitMetric;
  tanker: StraitTransitMetric;
  cargo: StraitTransitMetric;
  /** total·tanker·cargo 중 가장 심한 상태 */
  status: StraitTransitStatus;
  /** 급감 지수 0~100 — 기준선보다 가장 크게 줄어든 비율(0 = 기준선 이상, 100 = 0척) */
  dropIndex: number | null;
  source: string;
  sourceUrl: string;
};

export type StraitTransitSnapshot = {
  straits: StraitTransit[];
  /** 응답에 든 해협 가운데 가장 최근 관측일 */
  latestDate: string | null;
  /** 오늘(UTC)과 최신 관측일의 날짜 차이 */
  latestAgeDays: number | null;
  windowDays: number;
  baselineDays: number;
  thresholds: { dropPct: number; severeDropPct: number };
  source: string;
  sourceUrl: string;
  attribution: string;
};

const DAY_MS = 86_400_000;

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function roundOrNull(value: number | null): number | null {
  return value == null || !Number.isFinite(value) ? null : round1(value);
}

/** 'YYYY-MM-DD' 에서 일(UTC) 단위로 이동한 날짜 문자열 */
export function shiftIsoDate(dateIso: string, deltaDays: number): string {
  const base = Date.parse(`${dateIso}T00:00:00Z`);
  if (!Number.isFinite(base)) return dateIso;
  return new Date(base + deltaDays * DAY_MS).toISOString().slice(0, 10);
}

function toIsoDate(value: unknown): string | null {
  if (typeof value === "string") {
    const m = /^(\d{4}-\d{2}-\d{2})/.exec(value.trim());
    if (!m) return null;
    return Number.isFinite(Date.parse(`${m[1]}T00:00:00Z`)) ? m[1] : null;
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return new Date(value).toISOString().slice(0, 10);
  }
  return null;
}

function toFiniteNumber(value: unknown): number | null {
  if (value == null || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

/** IMF PortWatch Daily Chokepoints Data 조회 URL. `nowMs` 기준 그날부터 420일 전까지. */
export function buildPortWatchChokepointUrl(nowMs: number = Date.now()): string {
  const today = new Date(nowMs).toISOString().slice(0, 10);
  const since = shiftIsoDate(today, -STRAIT_TRANSIT_LOOKBACK_DAYS);
  const portIds = STRAIT_TARGETS.map((t) => `'${t.portid}'`).join(",");
  const params = new URLSearchParams({
    where: `portid IN (${portIds}) AND date >= '${since}'`,
    outFields: "portid,date,n_total,n_tanker,n_cargo",
    orderByFields: "date ASC",
    resultRecordCount: "2000",
    returnGeometry: "false",
    f: "json",
  });
  return `${PORTWATCH_CHOKEPOINT_DAILY_QUERY_URL}?${params.toString()}`;
}

/** ArcGIS FeatureServer 응답을 일일 통과량 행으로 정규화한다. 알아볼 수 없는 행은 버린다. */
export function parsePortWatchChokepointRows(json: unknown): StraitDailyRow[] {
  const features = (json as { features?: unknown } | null)?.features;
  if (!Array.isArray(features)) return [];
  const rows: StraitDailyRow[] = [];
  for (const feature of features) {
    const attrs = (feature as { attributes?: Record<string, unknown> } | null)?.attributes;
    if (!attrs) continue;
    const portid = typeof attrs.portid === "string" ? attrs.portid.trim() : "";
    const date = toIsoDate(attrs.date);
    const total = toFiniteNumber(attrs.n_total);
    if (!portid || !date || total == null) continue;
    rows.push({
      portid,
      date,
      total,
      tanker: toFiniteNumber(attrs.n_tanker),
      cargo: toFiniteNumber(attrs.n_cargo),
    });
  }
  return rows;
}

/** 변화율(%) — 기준선이 없거나 0 이하면 계산할 수 없다(null) */
export function pctChange(recent: number | null, baseline: number | null): number | null {
  if (recent == null || baseline == null) return null;
  if (!Number.isFinite(recent) || !Number.isFinite(baseline) || baseline <= 0) return null;
  return round1(((recent - baseline) / baseline) * 100);
}

export function classifyStraitTransitStatus(
  changePct: number | null,
): StraitTransitStatus {
  if (changePct == null || !Number.isFinite(changePct)) return "unknown";
  if (changePct <= STRAIT_TRANSIT_THRESHOLDS.severeDropPct) return "severe_drop";
  if (changePct <= STRAIT_TRANSIT_THRESHOLDS.dropPct) return "drop";
  return "normal";
}

export const STRAIT_STATUS_RANK: Record<StraitTransitStatus, number> = {
  unknown: 0,
  normal: 1,
  drop: 2,
  severe_drop: 3,
};

/** 해협 상태는 total·tanker·cargo 가운데 가장 심한 쪽. 셋 다 모르면 unknown */
export function worstStraitTransitStatus(
  statuses: readonly StraitTransitStatus[],
): StraitTransitStatus {
  const defined = statuses.filter((s) => s !== "unknown");
  if (defined.length === 0) return "unknown";
  return defined.reduce((worst, s) =>
    STRAIT_STATUS_RANK[s] > STRAIT_STATUS_RANK[worst] ? s : worst,
  );
}

/** 패널 목록 순서 — 상태가 심할수록, 같으면 급감 지수가 클수록 앞선다 */
export function sortStraitsBySeverity(
  straits: readonly StraitTransit[],
): StraitTransit[] {
  return [...straits].sort((a, b) => {
    const rank = STRAIT_STATUS_RANK[b.status] - STRAIT_STATUS_RANK[a.status];
    if (rank !== 0) return rank;
    return (b.dropIndex ?? -1) - (a.dropIndex ?? -1);
  });
}

/** 칩에 내보일 가장 심한 해협 하나. 목록이 비면 null */
export function mostSevereStrait(
  straits: readonly StraitTransit[],
): StraitTransit | null {
  return sortStraitsBySeverity(straits)[0] ?? null;
}

type MetricPick = (row: StraitDailyRow) => number | null;

function averageInWindow(
  byDate: Map<string, StraitDailyRow>,
  endIso: string,
  days: number,
  pick: MetricPick,
): { avg: number | null; count: number } {
  let sum = 0;
  let count = 0;
  for (let i = 0; i < days; i += 1) {
    const row = byDate.get(shiftIsoDate(endIso, -i));
    if (!row) continue;
    const value = pick(row);
    if (value == null || !Number.isFinite(value)) continue;
    sum += value;
    count += 1;
  }
  return { avg: count > 0 ? sum / count : null, count };
}

function emptyMetric(recentDays = 0): StraitTransitMetric {
  return {
    recentAvg: null,
    baselineAvg: null,
    changePct: null,
    prev90Avg: null,
    yearAgoAvg: null,
    yoyChangePct: null,
    latestCount: null,
    recentDays,
    status: "unknown",
  };
}

function computeMetric(
  byDate: Map<string, StraitDailyRow>,
  latestDate: string,
  pick: MetricPick,
): StraitTransitMetric {
  const recent = averageInWindow(byDate, latestDate, STRAIT_TRANSIT_WINDOW_DAYS, pick);
  const prev90 = averageInWindow(
    byDate,
    shiftIsoDate(latestDate, -STRAIT_TRANSIT_WINDOW_DAYS),
    STRAIT_TRANSIT_BASELINE_DAYS,
    pick,
  );
  const yearAgo = averageInWindow(
    byDate,
    shiftIsoDate(latestDate, -STRAIT_TRANSIT_YEAR_OFFSET_DAYS),
    STRAIT_TRANSIT_WINDOW_DAYS,
    pick,
  );

  const recentAvg = recent.count >= STRAIT_TRANSIT_MIN_RECENT_DAYS ? recent.avg : null;
  const prev90Avg = prev90.count >= STRAIT_TRANSIT_MIN_BASELINE_DAYS ? prev90.avg : null;
  const yearAgoAvg = yearAgo.count >= STRAIT_TRANSIT_MIN_YEAR_AGO_DAYS ? yearAgo.avg : null;

  // 평소 기준선 = 둘 중 높은 쪽. 한쪽만 있으면 있는 쪽을 쓴다. 둘 다 없으면 기준선 없음.
  let baselineRaw: number | null = null;
  if (prev90Avg != null && yearAgoAvg != null) {
    baselineRaw = Math.max(prev90Avg, yearAgoAvg);
  } else {
    baselineRaw = prev90Avg ?? yearAgoAvg;
  }

  const changePct = pctChange(recentAvg, baselineRaw);
  const latestRow = byDate.get(latestDate);
  const latestValue = latestRow ? pick(latestRow) : null;

  return {
    recentAvg: roundOrNull(recentAvg),
    baselineAvg: roundOrNull(baselineRaw),
    changePct,
    prev90Avg: roundOrNull(prev90Avg),
    yearAgoAvg: roundOrNull(yearAgoAvg),
    yoyChangePct: pctChange(recentAvg, yearAgoAvg),
    latestCount: latestValue != null && Number.isFinite(latestValue) ? latestValue : null,
    recentDays: recent.count,
    status: classifyStraitTransitStatus(changePct),
  };
}

function computeDropIndex(metrics: readonly StraitTransitMetric[]): number | null {
  const pcts = metrics
    .map((m) => m.changePct)
    .filter((v): v is number => v != null && Number.isFinite(v));
  if (pcts.length === 0) return null;
  const worst = Math.min(...pcts);
  return Math.min(100, Math.max(0, round1(-worst)));
}

function buildStrait(target: StraitTarget, rows: readonly StraitDailyRow[]): StraitTransit {
  const sorted = [...rows].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const byDate = new Map<string, StraitDailyRow>();
  for (const row of sorted) byDate.set(row.date, row);
  const latestDate = sorted.length > 0 ? sorted[sorted.length - 1]!.date : null;

  if (!latestDate) {
    const unknown = emptyMetric();
    return {
      id: target.id,
      portid: target.portid,
      name: target.name,
      shortName: target.shortName,
      lat: target.lat,
      lng: target.lng,
      latestDate: null,
      total: unknown,
      tanker: { ...unknown },
      cargo: { ...unknown },
      status: "unknown",
      dropIndex: null,
      source: STRAIT_TRANSIT_SOURCE,
      sourceUrl: STRAIT_TRANSIT_SOURCE_URL,
    };
  }

  const total = computeMetric(byDate, latestDate, (r) => r.total);
  const tanker = computeMetric(byDate, latestDate, (r) => r.tanker);
  const cargo = computeMetric(byDate, latestDate, (r) => r.cargo);

  return {
    id: target.id,
    portid: target.portid,
    name: target.name,
    shortName: target.shortName,
    lat: target.lat,
    lng: target.lng,
    latestDate,
    total,
    tanker,
    cargo,
    status: worstStraitTransitStatus([total.status, tanker.status, cargo.status]),
    dropIndex: computeDropIndex([total, tanker, cargo]),
    source: STRAIT_TRANSIT_SOURCE,
    sourceUrl: STRAIT_TRANSIT_SOURCE_URL,
  };
}

/** 정규화된 일일 행으로 해협별 급감 지수 스냅샷을 만든다. 창은 자료의 최신 관측일 기준이다. */
export function buildStraitTransitSnapshot(
  rows: readonly StraitDailyRow[],
  opts: { now?: number } = {},
): StraitTransitSnapshot {
  const byPort = new Map<string, StraitDailyRow[]>();
  for (const row of rows) {
    const bucket = byPort.get(row.portid);
    if (bucket) bucket.push(row);
    else byPort.set(row.portid, [row]);
  }

  const straits = STRAIT_TARGETS.map((target) =>
    buildStrait(target, byPort.get(target.portid) ?? []),
  );

  let latestDate: string | null = null;
  for (const s of straits) {
    if (!s.latestDate) continue;
    if (!latestDate || s.latestDate > latestDate) latestDate = s.latestDate;
  }

  let latestAgeDays: number | null = null;
  if (latestDate && opts.now != null && Number.isFinite(opts.now)) {
    const today = new Date(opts.now).toISOString().slice(0, 10);
    const diff = Date.parse(`${today}T00:00:00Z`) - Date.parse(`${latestDate}T00:00:00Z`);
    if (Number.isFinite(diff)) latestAgeDays = Math.max(0, Math.floor(diff / DAY_MS));
  }

  return {
    straits,
    latestDate,
    latestAgeDays,
    windowDays: STRAIT_TRANSIT_WINDOW_DAYS,
    baselineDays: STRAIT_TRANSIT_BASELINE_DAYS,
    thresholds: { ...STRAIT_TRANSIT_THRESHOLDS },
    source: STRAIT_TRANSIT_SOURCE,
    sourceUrl: STRAIT_TRANSIT_SOURCE_URL,
    attribution: STRAIT_TRANSIT_ATTRIBUTION,
  };
}
