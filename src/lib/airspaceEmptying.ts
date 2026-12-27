/**
 * 「공역 텅 빔(Airspace Emptying)」 — 평시 민항기가 꾸준히 지나가던 격자 공역이 급격히 비는 현상을
 * 관측 사실로 계산하는 순수 모듈.
 *
 * 아이디어: 평시 평균 40대가 지나가던 격자가 지금 3대(-92.5%)로 떨어졌다면, 그 공역에서
 * 무언가(NOTAM 폐쇄·미사일 위험·분쟁 등)가 일어났을 가능성이 있다는 «관측»이다.
 * 이 모듈은 감소율만 계산하고 원인은 판정하지 않는다.
 *
 * 안전장치
 *  - 과거 표본이 부족하면(`sampleCount < minSamples`) 판정하지 않는다 — `insufficient_history`.
 *  - 평시 원래 한산한 공역(바다·사막, `baselineMean < minBaselineCount`)은 제외한다 — `quiet_baseline`.
 *  - 기준선이 0 이하이거나 유한하지 않으면 나눗셈을 하지 않는다 — `dropPct: null`, `quiet_baseline`.
 *  - 야간 저수요 오탐: UTC 시간별 기준선(`hourlyMeans`)이 있고 그 시간 표본이 충분하면
 *    전체 평균 대신 같은 UTC 시각의 기준선과 비교한다. 없으면 전체 평균으로 비교하고
 *    `baselineSource: "overall"`로 남긴다 — 한계는 API 안내 문구가 밝힌다.
 *
 * 국가·지역 하드코딩 없음. React·네트워크·저장소 없음 — 입력은 호출측이 넘긴다.
 */

/** 격자 한 변의 기본 크기(위도·경도 도). 전 세계 같은 값으로 자른다. */
export const AIRSPACE_GRID_DEFAULT_DEG = 2;

/**
 * 격자·UTC 시별 일일 민항기 수 기준선을 두는 선택 표(아직 수집기가 없다).
 * 행이 쌓이면 `/api/layers/airspace-emptying`이 자동으로 읽는다. 없으면 insufficient_history다.
 *
 *   CREATE TABLE IF NOT EXISTS airspace_cell_baseline_daily (
 *     cell_id TEXT NOT NULL,
 *     lat REAL NOT NULL,
 *     lng REAL NOT NULL,
 *     utc_hour INTEGER NOT NULL,   -- 0..23 UTC
 *     day TEXT NOT NULL,           -- YYYY-MM-DD (UTC)
 *     count INTEGER NOT NULL,      -- 그 시각 그 격자의 민항기 수
 *     updated_at TEXT NOT NULL,
 *     PRIMARY KEY (cell_id, utc_hour, day)
 *   );
 */
export const AIRSPACE_BASELINE_TABLE = "airspace_cell_baseline_daily";

export const AIRSPACE_EMPTYING_DEFAULTS = {
  /** 기준선 인정 최소 표본 수(일) */
  minSamples: 14,
  /** 평시 한산 공역 제외 기준 — 기준선 평균이 이보다 작으면 제외 */
  minBaselineCount: 8,
  /** 급감률(%)이 이 값 이하이면 alert. 음수 = 감소 */
  alertDropPct: -70,
  /** 급감률(%)이 이 값 이하이면 watch. 음수 = 감소 */
  watchDropPct: -50,
  /** 급감률이 커도 실제로 이만큼은 줄어야 판정한다 */
  minAbsoluteDrop: 4,
  /** 동시간대 기준선 표본 수 하한 — 미달이면 전체 평균으로 비교 */
  minHourlySamples: 14,
  preferUtcHourBaseline: true,
} as const;

export type AirspaceCenter = { lat: number; lng: number };

/** 현재 스냅숏에서 격자 하나에 잡힌 민항기 수 */
export type AirspaceCurrentCell = {
  cellId: string;
  lat: number;
  lng: number;
  currentCount: number;
};

/** 과거 기준선 — 격자별 전체 평균과 표본 수, 선택으로 UTC 시별 평균·표본 수 */
export type AirspaceBaseline = {
  cellId: string;
  baselineMean: number;
  sampleCount: number;
  /** 길이 24(UTC 시). 없거나 null인 시각은 시간별 비교에 쓰지 않는다 */
  hourlyMeans?: ReadonlyArray<number | null> | null;
  /** 길이 24(UTC 시) — 그 시각의 표본 수 */
  hourlySampleCounts?: ReadonlyArray<number | null> | null;
  updatedAt?: string | null;
};

export type AirspaceEmptyingOptions = {
  minSamples?: number;
  minBaselineCount?: number;
  /** 양수·음수 모두 받는다. 양수 70이면 -70(70% 감소)으로 해석 */
  alertDropPct?: number;
  watchDropPct?: number;
  minAbsoluteDrop?: number;
  /** 현재 관측 시각의 UTC 시(0~23). 주면 시간별 기준선 비교를 시도한다 */
  utcHour?: number | null;
  minHourlySamples?: number;
  preferUtcHourBaseline?: boolean;
};

export type AirspaceEmptyingStatus =
  | "empty_alert"
  | "empty_watch"
  | "normal"
  | "insufficient_history"
  | "quiet_baseline"
  | "no_baseline";

export type AirspaceEmptyingSignal = {
  cellId: string;
  center: AirspaceCenter;
  currentCount: number;
  baselineMean: number | null;
  /** (현재 - 기준선) / 기준선 × 100, 소수 첫째 자리. 감소는 음수. 계산 불가면 null */
  dropPct: number | null;
  /** 판정된 급감만 "alert" | "watch". 판정하지 않은 격자는 null */
  severity: "alert" | "watch" | null;
  status: AirspaceEmptyingStatus;
  sampleCount: number;
  baselineSource: "utc_hour" | "overall" | null;
  /** 기준선 평균 - 현재 수 (대). 계산 불가면 null */
  absoluteDrop: number | null;
};

export type ResolvedAirspaceEmptyingOptions = {
  minSamples: number;
  minBaselineCount: number;
  alertDropPct: number;
  watchDropPct: number;
  minAbsoluteDrop: number;
  utcHour: number | null;
  minHourlySamples: number;
  preferUtcHourBaseline: boolean;
};

function finiteOr(value: unknown, fallback: number): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function positiveOr(value: unknown, fallback: number): number {
  const n = finiteOr(value, fallback);
  return n > 0 ? n : fallback;
}

/** 감소율 임계는 음수로 정규화한다 — 70이든 -70이든 "70% 감소" */
function dropThreshold(value: unknown, fallback: number): number {
  const n = finiteOr(value, fallback);
  return n > 0 ? -n : n;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function normalizeGridDeg(cellDeg: unknown): number {
  const n = finiteOr(cellDeg, AIRSPACE_GRID_DEFAULT_DEG);
  if (n < 0.25 || n > 30) return AIRSPACE_GRID_DEFAULT_DEG;
  return n;
}

export function resolveAirspaceEmptyingOptions(
  options: AirspaceEmptyingOptions = {},
): ResolvedAirspaceEmptyingOptions {
  const minSamples = positiveOr(options.minSamples, AIRSPACE_EMPTYING_DEFAULTS.minSamples);
  const alertDropPct = dropThreshold(
    options.alertDropPct,
    AIRSPACE_EMPTYING_DEFAULTS.alertDropPct,
  );
  let watchDropPct = dropThreshold(options.watchDropPct, AIRSPACE_EMPTYING_DEFAULTS.watchDropPct);
  // watch는 alert보다 느슨해야 한다 — alert보다 엄격하면 alert와 같게 맞춘다
  if (watchDropPct < alertDropPct) watchDropPct = alertDropPct;
  const rawHour = options.utcHour;
  const utcHour =
    typeof rawHour === "number" && Number.isInteger(rawHour) && rawHour >= 0 && rawHour <= 23
      ? rawHour
      : null;
  return {
    minSamples,
    minBaselineCount: positiveOr(options.minBaselineCount, AIRSPACE_EMPTYING_DEFAULTS.minBaselineCount),
    alertDropPct,
    watchDropPct,
    minAbsoluteDrop: positiveOr(options.minAbsoluteDrop, AIRSPACE_EMPTYING_DEFAULTS.minAbsoluteDrop),
    utcHour,
    minHourlySamples: positiveOr(options.minHourlySamples, Math.max(minSamples, AIRSPACE_EMPTYING_DEFAULTS.minHourlySamples)),
    preferUtcHourBaseline: options.preferUtcHourBaseline !== false,
  };
}

/** 위도·경도 → 격자 id. `latIdx:lngIdx` (음수 좌표는 내림) */
export function airspaceCellId(
  lat: number,
  lng: number,
  cellDeg: number = AIRSPACE_GRID_DEFAULT_DEG,
): string {
  const deg = normalizeGridDeg(cellDeg);
  return `${Math.floor(lat / deg)}:${Math.floor(lng / deg)}`;
}

/** 격자 id → 격자 중심 좌표. 형식이 아니면 null */
export function airspaceCellCenter(
  cellId: string,
  cellDeg: number = AIRSPACE_GRID_DEFAULT_DEG,
): AirspaceCenter | null {
  const m = /^(-?\d+):(-?\d+)$/.exec(String(cellId).trim());
  if (!m) return null;
  const deg = normalizeGridDeg(cellDeg);
  return { lat: (Number(m[1]) + 0.5) * deg, lng: (Number(m[2]) + 0.5) * deg };
}

/** 민항기 좌표 목록 → 격자별 현재 수(많은 순). 잘못된 좌표는 버린다 */
export function countAircraftByCell(
  aircraft: ReadonlyArray<{ lat?: number | null; lng?: number | null }>,
  cellDeg: number = AIRSPACE_GRID_DEFAULT_DEG,
): AirspaceCurrentCell[] {
  const deg = normalizeGridDeg(cellDeg);
  const map = new Map<string, { lat: number; lng: number; currentCount: number }>();
  for (const ac of aircraft) {
    if (!ac) continue;
    if (ac.lat == null || ac.lng == null) continue;
    const lat = Number(ac.lat);
    const lng = Number(ac.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) continue;
    const cellId = airspaceCellId(lat, lng, deg);
    const hit = map.get(cellId);
    if (hit) {
      hit.currentCount += 1;
    } else {
      map.set(cellId, {
        lat: (Math.floor(lat / deg) + 0.5) * deg,
        lng: (Math.floor(lng / deg) + 0.5) * deg,
        currentCount: 1,
      });
    }
  }
  return [...map.entries()]
    .map(([cellId, v]) => ({ cellId, lat: v.lat, lng: v.lng, currentCount: v.currentCount }))
    .sort((a, b) => b.currentCount - a.currentCount || (a.cellId < b.cellId ? -1 : 1));
}

/** 기준선 표(`airspace_cell_baseline_daily`)의 한 행 */
export type AirspaceBaselineDailyRow = {
  cell_id: string;
  lat?: number | null;
  lng?: number | null;
  utc_hour: number;
  day: string;
  count: number;
};

/**
 * 하루·UTC 시별 카운트 행을 격자 기준선으로 묶는다.
 * `baselineMean`은 행 전체 평균, `sampleCount`는 서로 다른 날 수다.
 * 시간별 평균·표본 수는 24칸 배열(UTC 시)로 만든다.
 */
export function summarizeAirspaceBaselineRows(
  rows: ReadonlyArray<AirspaceBaselineDailyRow>,
): AirspaceBaseline[] {
  type Acc = {
    total: number;
    n: number;
    days: Set<string>;
    hourSum: number[];
    hourN: number[];
    hourDays: Array<Set<string>>;
  };
  const acc = new Map<string, Acc>();
  for (const row of rows) {
    if (!row || typeof row.cell_id !== "string" || row.cell_id.length === 0) continue;
    const hour = Number(row.utc_hour);
    if (!Number.isInteger(hour) || hour < 0 || hour > 23) continue;
    const day = typeof row.day === "string" ? row.day.slice(0, 10) : "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
    const count = Number(row.count);
    if (!Number.isFinite(count) || count < 0) continue;
    let a = acc.get(row.cell_id);
    if (!a) {
      a = {
        total: 0,
        n: 0,
        days: new Set<string>(),
        hourSum: new Array<number>(24).fill(0),
        hourN: new Array<number>(24).fill(0),
        hourDays: Array.from({ length: 24 }, () => new Set<string>()),
      };
      acc.set(row.cell_id, a);
    }
    a.total += count;
    a.n += 1;
    a.days.add(day);
    a.hourSum[hour] += count;
    a.hourN[hour] += 1;
    a.hourDays[hour].add(day);
  }

  const out: AirspaceBaseline[] = [];
  for (const [cellId, a] of acc) {
    if (a.n === 0) continue;
    const hourlyMeans: Array<number | null> = a.hourSum.map((sum, h) =>
      a.hourN[h] > 0 ? round2(sum / a.hourN[h]) : null,
    );
    const hourlySampleCounts: Array<number | null> = a.hourDays.map((days) =>
      days.size > 0 ? days.size : null,
    );
    out.push({
      cellId,
      baselineMean: round2(a.total / a.n),
      sampleCount: a.days.size,
      hourlyMeans,
      hourlySampleCounts,
    });
  }
  return out;
}

/** 현재 격자별 민항기 수 → 기준선 표에 넣을 하루·UTC 시 행(수집기가 쓰는 형식) */
export function airspaceBaselineRowsFromSnapshot(
  cells: ReadonlyArray<AirspaceCurrentCell>,
  nowMs: number = Date.now(),
): AirspaceBaselineDailyRow[] {
  const d = new Date(nowMs);
  const day = d.toISOString().slice(0, 10);
  const utcHour = d.getUTCHours();
  return cells.map((c) => ({
    cell_id: c.cellId,
    lat: c.lat,
    lng: c.lng,
    utc_hour: utcHour,
    day,
    count: c.currentCount,
  }));
}

function normalizeCurrentCells(
  input:
    | ReadonlyArray<AirspaceCurrentCell>
    | Readonly<Record<string, Omit<AirspaceCurrentCell, "cellId">>>,
): AirspaceCurrentCell[] {
  if (Array.isArray(input)) {
    return (input as ReadonlyArray<AirspaceCurrentCell>).filter(
      (c): c is AirspaceCurrentCell => Boolean(c && typeof c.cellId === "string"),
    );
  }
  const record = input as Readonly<Record<string, Omit<AirspaceCurrentCell, "cellId">>>;
  return Object.entries(record ?? {}).map(([cellId, c]) => ({
    cellId,
    lat: Number(c?.lat ?? 0),
    lng: Number(c?.lng ?? 0),
    currentCount: Number(c?.currentCount ?? 0),
  }));
}

function normalizeBaselines(
  input:
    | ReadonlyArray<AirspaceBaseline>
    | Readonly<Record<string, Omit<AirspaceBaseline, "cellId">>>,
): AirspaceBaseline[] {
  if (Array.isArray(input)) {
    return (input as ReadonlyArray<AirspaceBaseline>).filter(
      (b): b is AirspaceBaseline => Boolean(b && typeof b.cellId === "string"),
    );
  }
  const record = input as Readonly<Record<string, Omit<AirspaceBaseline, "cellId">>>;
  return Object.entries(record ?? {}).map(([cellId, b]) => ({
    cellId,
    baselineMean: Number(b?.baselineMean),
    sampleCount: Number(b?.sampleCount ?? 0),
    hourlyMeans: b?.hourlyMeans ?? null,
    hourlySampleCounts: b?.hourlySampleCounts ?? null,
    updatedAt: b?.updatedAt ?? null,
  }));
}

function hourlyValue(
  series: ReadonlyArray<number | null> | null | undefined,
  hour: number,
): number | null {
  if (!Array.isArray(series) || hour < 0 || hour >= series.length) return null;
  const v = series[hour];
  if (v == null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function assessCell(
  cell: AirspaceCurrentCell,
  baseline: AirspaceBaseline | null,
  opts: ResolvedAirspaceEmptyingOptions,
): AirspaceEmptyingSignal {
  const center: AirspaceCenter = { lat: cell.lat, lng: cell.lng };
  const currentCount = Math.max(0, finiteOr(cell.currentCount, 0));

  if (!baseline) {
    return {
      cellId: cell.cellId,
      center,
      currentCount,
      baselineMean: null,
      dropPct: null,
      severity: null,
      status: "no_baseline",
      sampleCount: 0,
      baselineSource: null,
      absoluteDrop: null,
    };
  }

  // 전체 평균은 「평시 한산한 공역인가」를 가리는 데, 시간별 평균은 같은 UTC 시각과 견주는 데 쓴다
  const overallMean = finiteOr(baseline.baselineMean, NaN);
  let mean = overallMean;
  let samples = Math.max(0, finiteOr(baseline.sampleCount, 0));
  let source: "overall" | "utc_hour" = "overall";

  if (opts.preferUtcHourBaseline && opts.utcHour != null) {
    const hourlyMean = hourlyValue(baseline.hourlyMeans, opts.utcHour);
    const hourlySamples = hourlyValue(baseline.hourlySampleCounts, opts.utcHour);
    const hourlyN = hourlySamples ?? 0;
    if (hourlyMean != null && hourlyN >= opts.minHourlySamples) {
      mean = hourlyMean;
      samples = hourlyN;
      source = "utc_hour";
    }
  }

  const meanValid = Number.isFinite(mean) && mean > 0;
  const dropPct = meanValid ? round1(((currentCount - mean) / mean) * 100) : null;
  const absoluteDrop = meanValid ? round2(mean - currentCount) : null;
  const base = {
    cellId: cell.cellId,
    center,
    currentCount,
    baselineMean: Number.isFinite(mean) ? round2(mean) : null,
    dropPct,
    sampleCount: Math.round(samples),
    baselineSource: source,
    absoluteDrop,
  };

  // 표본 부족은 다른 어떤 판정보다 먼저 — 표본이 얇으면 오탐 위험이 크다
  if (samples < opts.minSamples) {
    return { ...base, severity: null, status: "insufficient_history" };
  }
  // 평시 한산한 공역(바다·사막)은 시간대와 무관하게 제외한다 — 전체 평균으로 가린다
  if (!Number.isFinite(overallMean) || overallMean < opts.minBaselineCount) {
    return { ...base, severity: null, status: "quiet_baseline" };
  }
  // 같은 시각 기준선이 0이면 나눗셈을 하지 않고 「감소 없음」으로 둔다
  if (!meanValid) {
    return { ...base, severity: null, status: "normal" };
  }

  if (
    dropPct != null &&
    absoluteDrop != null &&
    absoluteDrop >= opts.minAbsoluteDrop &&
    dropPct <= opts.alertDropPct
  ) {
    return { ...base, severity: "alert", status: "empty_alert" };
  }
  if (
    dropPct != null &&
    absoluteDrop != null &&
    absoluteDrop >= opts.minAbsoluteDrop &&
    dropPct <= opts.watchDropPct
  ) {
    return { ...base, severity: "watch", status: "empty_watch" };
  }
  return { ...base, severity: null, status: "normal" };
}

function compareSignals(a: AirspaceEmptyingSignal, b: AirspaceEmptyingSignal): number {
  const aFlag = a.severity != null ? 0 : 1;
  const bFlag = b.severity != null ? 0 : 1;
  if (aFlag !== bFlag) return aFlag - bFlag;
  if (a.dropPct != null && b.dropPct != null && a.dropPct !== b.dropPct) {
    return a.dropPct - b.dropPct; // 급감률이 큰(더 음수) 순
  }
  if (a.dropPct != null && b.dropPct == null) return -1;
  if (a.dropPct == null && b.dropPct != null) return 1;
  return a.cellId < b.cellId ? -1 : a.cellId > b.cellId ? 1 : 0;
}

/**
 * 격자별 현재 민항기 수와 과거 기준선을 맞대어 「공역 텅 빔」 관측을 계산한다.
 *
 * 반환은 모든 현재 격자를 `status`와 함께 담고, 판정된 급감(`severity` 있음)을
 * 맨 앞에 급감률이 큰 순으로 세운다. 판정하지 않은 격자(`insufficient_history`·
 * `quiet_baseline`·`no_baseline`·`normal`)는 `severity: null`이다.
 */
export function detectAirspaceEmptying(
  currentCountsByCell:
    | ReadonlyArray<AirspaceCurrentCell>
    | Readonly<Record<string, Omit<AirspaceCurrentCell, "cellId">>>,
  historicalBaselinesByCell:
    | ReadonlyArray<AirspaceBaseline>
    | Readonly<Record<string, Omit<AirspaceBaseline, "cellId">>>,
  options: AirspaceEmptyingOptions = {},
): AirspaceEmptyingSignal[] {
  const opts = resolveAirspaceEmptyingOptions(options);
  const currents = normalizeCurrentCells(currentCountsByCell);
  const baselineMap = new Map<string, AirspaceBaseline>();
  for (const b of normalizeBaselines(historicalBaselinesByCell)) {
    baselineMap.set(b.cellId, b);
  }
  const out = currents.map((cell) => assessCell(cell, baselineMap.get(cell.cellId) ?? null, opts));
  out.sort(compareSignals);
  return out;
}
