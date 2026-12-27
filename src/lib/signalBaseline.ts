/**
 * 평시 대비 이상 배수(베이스라인) — 「지금 값이 평소의 몇 배인가」를 계산하는 순수 모듈.
 *
 * 왜 필요한가 — 열점·GPS 재밍·예측시장 급등락·선행신호 카드는 «값이 튀었다»만 말한다.
 * 정유소 평시 플레어처럼 늘 있는 열원(«반도체 풀가동일 수도 있음»)과 통계적으로 튄 이상은
 * 같은 숫자로 보인다. 이 모듈은 같은 거점·지표의 최근 7~30일 표본 평균·중앙값·표준편차를
 * 구해 «평시 대비 ×2.8 · 14일 기준 · Z +3.1»처럼 비교할 수 있게 한다.
 *
 * 지키는 것
 *  - 추가 유료 API 호출 0원. 호출측이 이미 받아 둔 일별 이력(D1·GPSJam CSV·폴리마켓 시계열·
 *    포트워치 기준선 등)에서 표본 배열만 넘긴다.
 *  - 표본이 minSamples 미만이면 숫자를 지어내지 않고 `collecting`(「기준선 수집 중」)을 돌려준다.
 *  - 0 나눗셈·0 분산·음수·NaN·극단값을 방어한다. 평균이 0에 가까우면 배수를 만들지 않고,
 *    표준편차가 0에 가까우면 Z를 만들지 않는다. 그래도 둘 다 못 만들면 `insufficient`.
 *  - Z는 ±Z_CAP(9.9)로 자르고, 표시 배수는 MULTIPLE_CAP(99.9)을 넘으면 «×99.9+»로 적는다.
 *    큰 값을 «∞»나 «NaN»으로 보여 주지 않는다.
 *
 * 순수 함수만 둔다(React·네트워크·저장소 없음).
 */

export type BaselineLanguage = "ko" | "en";

/** 기본 기준선 창(일) — 30일 이력이 있으면 더 길게 넘겨도 된다 */
export const DEFAULT_BASELINE_WINDOW_DAYS = 14;
/** 기본 최소 표본 수 — 이보다 적으면 «기준선 수집 중» */
export const DEFAULT_BASELINE_MIN_SAMPLES = 7;
/** 표본 평균이 이보다 작으면 0으로 본다 — 배수(0 나눗셈)를 만들지 않는다 */
export const BASELINE_MIN_MEAN = 1e-9;
/** 표본 표준편차가 이보다 작으면 0으로 본다 — Z(0 나눗셈)를 만들지 않는다 */
export const BASELINE_MIN_STD = 1e-9;
/** Z-score 표시 상한 — 한두 표본에 수천 σ가 튀는 것을 막는다 */
export const BASELINE_Z_CAP = 9.9;
/** 배수 표시 상한 — 넘으면 «×99.9+»로 적는다 */
export const BASELINE_MULTIPLE_CAP = 99.9;
/** 표본 최대 사용 수 — 오래된 것부터 버린다 */
export const BASELINE_MAX_SAMPLES = 120;

/** 기준선이 얼마나 튀었는지 — UI 색 강조용(단정 아님) */
export type BaselineLevel = "normal" | "elevated" | "extreme";

export type SignalBaselineOk = {
  status: "ok";
  /** 현재 / 기준선 평균. 평균이 0에 가까우면 null */
  multiple: number | null;
  /** (현재 − 평균) / 표준편차. 표준편차가 0에 가까우면 null */
  zScore: number | null;
  /** 기준선 평균·중앙값·표준편차(늘 유한한 수) */
  mean: number;
  median: number;
  stdDev: number;
  /** 비교한 현재 값 */
  current: number;
  /** 기준선에 쓴 유효 표본 수 */
  sampleCount: number;
  /** 기준선 창(일) */
  windowDays: number;
  /** collecting 판정에 쓴 최소 표본 수 */
  minSamples: number;
  /** 강조 수준 — Z(있으면) 또는 배수(없으면) 기준 */
  level: BaselineLevel;
};

export type SignalBaselineCollecting = {
  status: "collecting";
  sampleCount: number;
  minSamples: number;
  windowDays: number;
};

export type SignalBaselineInsufficient = {
  status: "insufficient";
  reason: "invalid-current" | "zero-baseline" | "zero-variance";
  sampleCount: number;
  minSamples: number;
  windowDays: number;
};

export type SignalBaseline =
  | SignalBaselineOk
  | SignalBaselineCollecting
  | SignalBaselineInsufficient;

export type ComputeSignalBaselineInput = {
  /** 지금 값 — 유한한 0 이상 수여야 한다 */
  current: unknown;
  /** 과거 표본 — 오래된 것 → 최신 순. 유한하고 0 이상인 값만 센다 */
  samples: readonly unknown[];
  /** 기준선 창(일). 기본 14 */
  windowDays?: number;
  /** 최소 표본 수. 기본 7 */
  minSamples?: number;
  /** 쓸 표본 상한(최신 것부터). 기본 120 */
  maxSamples?: number;
};

function isFiniteNonNegative(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function normalizeWindowDays(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return DEFAULT_BASELINE_WINDOW_DAYS;
  return Math.min(90, Math.max(1, Math.round(value)));
}

function normalizeMinSamples(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return DEFAULT_BASELINE_MIN_SAMPLES;
  return Math.min(90, Math.max(1, Math.round(value)));
}

function roundTo(value: number, digits: number): number {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
}

function medianOf(sorted: readonly number[]): number {
  const n = sorted.length;
  if (n === 0) return 0;
  const mid = n >> 1;
  return n % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

function stdDevOf(values: readonly number[], mean: number): number {
  const n = values.length;
  if (n < 2) return 0;
  let sumSq = 0;
  for (const v of values) {
    const d = v - mean;
    sumSq += d * d;
  }
  // 표본 표준편차(n−1) — 기준선을 «표본»으로 보고 새 관측의 Z를 잰다
  return Math.sqrt(sumSq / (n - 1));
}

function clampZ(z: number): number {
  if (!Number.isFinite(z)) return z > 0 ? BASELINE_Z_CAP : -BASELINE_Z_CAP;
  return Math.max(-BASELINE_Z_CAP, Math.min(BASELINE_Z_CAP, z));
}

function levelOf(multiple: number | null, zScore: number | null): BaselineLevel {
  if (zScore != null) {
    if (zScore >= 3) return "extreme";
    if (zScore >= 2) return "elevated";
    return "normal";
  }
  if (multiple != null) {
    if (multiple >= 5) return "extreme";
    if (multiple >= 1.5) return "elevated";
  }
  return "normal";
}

/**
 * 표본 배열 → 기준선.
 *
 * 판정 순서
 *  1) 현재 값이 유한한 0 이상 수가 아니면 `insufficient(invalid-current)`.
 *  2) 유효 표본(유한·0 이상)이 minSamples 미만이면 `collecting`(표본 0개 포함).
 *  3) 평균·중앙값·표본 표준편차를 구한다.
 *     - 평균이 0에 가까우면 multiple=null (0 나눗셈 방어).
 *     - 표준편차가 0에 가까우면 zScore=null.
 *  4) 둘 다 null이면 `insufficient(zero-baseline | zero-variance)`.
 */
export function computeSignalBaseline(input: ComputeSignalBaselineInput): SignalBaseline {
  const windowDays = normalizeWindowDays(input.windowDays);
  const minSamples = normalizeMinSamples(input.minSamples);
  const maxSamples =
    typeof input.maxSamples === "number" && Number.isFinite(input.maxSamples) && input.maxSamples > 0
      ? Math.min(BASELINE_MAX_SAMPLES, Math.round(input.maxSamples))
      : BASELINE_MAX_SAMPLES;

  const rawSamples = Array.isArray(input.samples) ? input.samples : [];
  const clean = rawSamples.filter(isFiniteNonNegative).slice(-maxSamples);
  const sampleCount = clean.length;

  if (!isFiniteNonNegative(input.current)) {
    return {
      status: "insufficient",
      reason: "invalid-current",
      sampleCount,
      minSamples,
      windowDays,
    };
  }
  const current = input.current;

  if (sampleCount < minSamples) {
    return { status: "collecting", sampleCount, minSamples, windowDays };
  }

  let sum = 0;
  for (const v of clean) sum += v;
  const mean = sum / sampleCount;
  const sorted = [...clean].sort((a, b) => a - b);
  const median = medianOf(sorted);
  const stdDev = stdDevOf(clean, mean);

  const multiple = mean > BASELINE_MIN_MEAN ? roundTo(current / mean, 3) : null;
  const zRaw = stdDev > BASELINE_MIN_STD ? (current - mean) / stdDev : null;
  const zScore = zRaw != null && Number.isFinite(zRaw) ? roundTo(clampZ(zRaw), 2) : null;

  if (multiple == null && zScore == null) {
    return {
      status: "insufficient",
      reason: mean <= BASELINE_MIN_MEAN ? "zero-baseline" : "zero-variance",
      sampleCount,
      minSamples,
      windowDays,
    };
  }

  return {
    status: "ok",
    multiple: multiple != null && Number.isFinite(multiple) ? multiple : null,
    zScore,
    mean: roundTo(mean, 4),
    median: roundTo(median, 4),
    stdDev: roundTo(stdDev, 4),
    current: roundTo(current, 4),
    sampleCount,
    windowDays,
    minSamples,
    level: levelOf(multiple, zScore),
  };
}

export type BaselineFromSummaryInput = {
  /** 지금 값 */
  current: unknown;
  /** 평시 평균 — 이미 일평균 등으로 계산된 값(예: PortWatch 30일 평균) */
  mean: unknown;
  /** 평시 표준편차 — 없으면 null. 있으면 Z도 만든다 */
  stdDev?: unknown;
  /** 평균의 표본 수(일 수). 없으면 windowDays로 본다 */
  sampleCount?: unknown;
  windowDays?: number;
  minSamples?: number;
};

/**
 * 일별 원자료 없이 «평시 평균»만 있는 자료(예: IMF PortWatch 최근 7일 vs 30일 평균)의 기준선.
 * 표본 수가 minSamples 미만이면 collecting, 평균이 0에 가까우면 insufficient.
 */
export function computeBaselineFromMean(input: BaselineFromSummaryInput): SignalBaseline {
  const windowDays = normalizeWindowDays(input.windowDays);
  const minSamples = normalizeMinSamples(input.minSamples);
  const sampleCount =
    typeof input.sampleCount === "number" && Number.isFinite(input.sampleCount) && input.sampleCount >= 0
      ? Math.round(input.sampleCount)
      : windowDays;

  if (!isFiniteNonNegative(input.current)) {
    return {
      status: "insufficient",
      reason: "invalid-current",
      sampleCount,
      minSamples,
      windowDays,
    };
  }
  if (sampleCount < minSamples) {
    return { status: "collecting", sampleCount, minSamples, windowDays };
  }
  if (!isFiniteNonNegative(input.mean) || input.mean <= BASELINE_MIN_MEAN) {
    return {
      status: "insufficient",
      reason: "zero-baseline",
      sampleCount,
      minSamples,
      windowDays,
    };
  }

  const current = input.current;
  const mean = input.mean;
  const stdDev =
    typeof input.stdDev === "number" && Number.isFinite(input.stdDev) && input.stdDev >= 0
      ? input.stdDev
      : null;
  const multiple = roundTo(current / mean, 3);
  const zRaw = stdDev != null && stdDev > BASELINE_MIN_STD ? (current - mean) / stdDev : null;
  const zScore = zRaw != null && Number.isFinite(zRaw) ? roundTo(clampZ(zRaw), 2) : null;

  return {
    status: "ok",
    multiple: Number.isFinite(multiple) ? multiple : null,
    zScore,
    mean: roundTo(mean, 4),
    median: roundTo(mean, 4),
    stdDev: stdDev != null ? roundTo(stdDev, 4) : 0,
    current: roundTo(current, 4),
    sampleCount,
    windowDays,
    minSamples,
    level: levelOf(Number.isFinite(multiple) ? multiple : null, zScore),
  };
}

/** 배수 표시 — ×2.8 / ×0.7 / ×99.9+ (상한 넘으면 +) */
export function formatBaselineMultiple(multiple: number): string {
  if (!Number.isFinite(multiple) || multiple < 0) return "—";
  if (multiple > BASELINE_MULTIPLE_CAP) return `×${BASELINE_MULTIPLE_CAP.toFixed(1)}+`;
  return `×${multiple.toFixed(1)}`;
}

/** Z 표시 — +3.1 / −1.4 / 0.0 */
export function formatBaselineZ(zScore: number): string {
  if (!Number.isFinite(zScore)) return "—";
  const clamped = clampZ(zScore);
  const abs = Math.abs(clamped).toFixed(1);
  if (clamped > 0) return `+${abs}`;
  if (clamped < 0) return `−${abs}`;
  return "0.0";
}

/**
 * 화면에 붙이는 한 줄 칩 문구.
 *  - ok: `평시 대비 ×2.8 · Z +3.1 · 14일 기준` (en: `2.8× vs baseline · Z +3.1 · 14d baseline`)
 *  - collecting: `기준선 수집 중 · 3/7` (en: `Collecting baseline · 3/7d`)
 *  - insufficient: `표본 부족 · 미확인` (en: `Insufficient sample · unverified`)
 * 배수·Z가 모두 없는 ok는 있을 수 없다(compute가 insufficient로 돌려준다).
 */
export function formatBaselineChip(
  baseline: SignalBaseline | null | undefined,
  lang: BaselineLanguage = "ko",
): string | null {
  if (!baseline) return null;
  const en = lang === "en";
  if (baseline.status === "collecting") {
    return en
      ? `Collecting baseline · ${baseline.sampleCount}/${baseline.minSamples}d`
      : `기준선 수집 중 · ${baseline.sampleCount}/${baseline.minSamples}일`;
  }
  if (baseline.status === "insufficient") {
    return en ? "Insufficient sample · unverified" : "표본 부족 · 미확인";
  }
  const parts: string[] = [];
  if (baseline.multiple != null) {
    if (en) {
      parts.push(
        baseline.multiple > BASELINE_MULTIPLE_CAP
          ? `>${BASELINE_MULTIPLE_CAP.toFixed(1)}× vs baseline`
          : `${baseline.multiple.toFixed(1)}× vs baseline`,
      );
    } else {
      parts.push(`평시 대비 ${formatBaselineMultiple(baseline.multiple)}`);
    }
  } else {
    parts.push(en ? "vs baseline" : "평시 대비");
  }
  if (baseline.zScore != null) {
    parts.push(`Z ${formatBaselineZ(baseline.zScore)}`);
  }
  const windowText = en
    ? baseline.windowDays >= 1
      ? `${baseline.windowDays}d baseline`
      : "baseline"
    : `${baseline.windowDays}일 기준`;
  parts.push(windowText);
  return parts.join(" · ");
}

/** 강조 색 — extreme은 빨강, elevated는 호박, collecting/insufficient는 흐림 */
export type BaselineChipTone = "normal" | "elevated" | "extreme" | "muted";

export function baselineChipTone(baseline: SignalBaseline | null | undefined): BaselineChipTone {
  if (!baseline || baseline.status !== "ok") return "muted";
  return baseline.level;
}

/**
 * 밖에서 온 JSON(API 응답·localStorage)을 기준선 모양으로 정리한다.
 * 모양이 어긋나면 null — 화면이 깨지거나 숫자를 지어내지 않는다.
 */
export function normalizeSignalBaseline(raw: unknown): SignalBaseline | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const windowDays = normalizeWindowDays(o.windowDays);
  const minSamples = normalizeMinSamples(o.minSamples);
  const sampleCount =
    typeof o.sampleCount === "number" && Number.isFinite(o.sampleCount) && o.sampleCount >= 0
      ? Math.round(o.sampleCount)
      : 0;

  if (o.status === "collecting") {
    return { status: "collecting", sampleCount, minSamples, windowDays };
  }
  if (o.status === "insufficient") {
    const reason =
      o.reason === "invalid-current" || o.reason === "zero-baseline" || o.reason === "zero-variance"
        ? o.reason
        : "zero-baseline";
    return { status: "insufficient", reason, sampleCount, minSamples, windowDays };
  }
  if (o.status !== "ok") return null;

  const num = (v: unknown): number | null =>
    typeof v === "number" && Number.isFinite(v) ? v : null;
  const multipleRaw = num(o.multiple);
  const zRaw = num(o.zScore);
  if (multipleRaw == null && zRaw == null) return null;
  const multiple = multipleRaw != null && multipleRaw >= 0 ? roundTo(multipleRaw, 3) : null;
  const zScore = zRaw != null ? roundTo(clampZ(zRaw), 2) : null;
  const level = o.level === "extreme" || o.level === "elevated" || o.level === "normal"
    ? o.level
    : levelOf(multiple, zScore);
  return {
    status: "ok",
    multiple,
    zScore,
    mean: num(o.mean) ?? 0,
    median: num(o.median) ?? 0,
    stdDev: num(o.stdDev) ?? 0,
    current: num(o.current) ?? 0,
    sampleCount,
    windowDays,
    minSamples,
    level,
  };
}

// ─────────────────────────────────────────────────────────────
// 전세계 10° 격자 · 시간별 기준선(signal_baseline_hourly, drizzle/0070)
//
// 시설별 일별 기준선(위 computeSignalBaseline)과는 따로 쓰는 두 번째 기준선이다.
// 크론 워커가 1시간에 한 번 격자별 활동 수(군용기·급유기·선박·열점·항행경고)를 한 줄씩 남기고,
// 이 격자의 지난 시간들을 평시 표본으로 삼아 «지금 값 ÷ 평시»를 계산한다.
//
// 지키는 것
//  - 표본이 minSamples(기본 24시간) 미만이면 숫자를 지어내지 않고 insufficient_history.
//    화면 문구는 「기준선 수집 중 (표본 N시간)」.
//  - 평시 평균이 0이면 0 나눗셈을 막으려 비율을 만들지 않는다(ratio: null).
//  - 판정 기준은 투명하게 고정: 현재 값 ≥ 3 이고 비율 ≥ 2.5 → elevated, ≥ 5 → surge.
//    현재 값이 3 미만이면 비율이 커도 normal (1대·2대 변동은 이상 급증으로 부르지 않는다).
//  - 격자 칸은 남서 모서리 기준 10° 라운드 버킷 `g10:<lat>:<lng>` (전세계 좌표 — 국가 하드코딩 없음).
// ─────────────────────────────────────────────────────────────

/** 워커가 집계하는 시간별 지표 — D1에 이미 쌓인 자료만 쓴다(추가 유료 호출 0원) */
export const HOURLY_BASELINE_METRICS = [
  "adsb_mil",
  "tanker",
  "ais_vessel",
  "firms_hotspot",
  "navarea",
] as const;

export type HourlyBaselineMetric = (typeof HOURLY_BASELINE_METRICS)[number];

export function isHourlyBaselineMetric(value: unknown): value is HourlyBaselineMetric {
  return typeof value === "string" && (HOURLY_BASELINE_METRICS as readonly string[]).includes(value);
}

/** 격자 한 변(도) — 10°면 전세계 648칸 */
export const GRID_CELL_DEGREES = 10;
/** 시간별 기준선 표본 최소 수 — 24시간이 모여야 평시라고 부른다 */
export const HOURLY_BASELINE_MIN_SAMPLES = 24;
/** 기본 창(일) — 보관 기간 35일 안에서만 읽는다 */
export const HOURLY_BASELINE_WINDOW_DAYS = 14;
export const HOURLY_BASELINE_MAX_WINDOW_DAYS = 35;
/** 비율 판정 문턱 — elevated 2.5배, surge 5배 */
export const HOURLY_BASELINE_ELEVATED_RATIO = 2.5;
export const HOURLY_BASELINE_SURGE_RATIO = 5;
/** 비율이 커도 이 값 미만이면 급증이라 부르지 않는다 */
export const HOURLY_BASELINE_MIN_CURRENT_COUNT = 3;

export type GridCellPoint = { lat: number; lng: number };

function normalizeCellDeg(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return GRID_CELL_DEGREES;
  const deg = Math.round(value);
  return deg >= 1 && deg <= 90 ? deg : GRID_CELL_DEGREES;
}

/**
 * 위경도 → 격자 칸 id `g10:<남서 모서리 위도>:<남서 모서리 경도>`.
 * 범위 밖·NaN·(0,0)(좌표 없는 행)은 null — 엉뚱한 칸에 세지 않는다.
 */
export function gridCellIdFor(
  lat: unknown,
  lng: unknown,
  cellDeg: number = GRID_CELL_DEGREES,
): string | null {
  if (typeof lat !== "number" || typeof lng !== "number") return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  if (lat === 0 && lng === 0) return null;
  const deg = normalizeCellDeg(cellDeg);
  const south = Math.min(Math.floor(lat / deg) * deg, 90 - deg);
  const west = Math.min(Math.floor(lng / deg) * deg, 180 - deg);
  return `g${deg}:${south}:${west}`;
}

/** 격자 칸 id → 남서 모서리. 모양이 어긋나면 null (10° 격자만 받는다) */
export function parseGridCellId(cellId: unknown): GridCellPoint | null {
  if (typeof cellId !== "string") return null;
  const m = /^g10:(-?\d{1,3}):(-?\d{1,3})$/.exec(cellId.trim());
  if (!m) return null;
  const lat = Number(m[1]);
  const lng = Number(m[2]);
  if (!Number.isInteger(lat) || !Number.isInteger(lng)) return null;
  if (lat < -90 || lat > 80 || lng < -180 || lng > 170) return null;
  if (lat % GRID_CELL_DEGREES !== 0 || lng % GRID_CELL_DEGREES !== 0) return null;
  return { lat, lng };
}

/** epoch ms → UTC `YYYY-MM-DDTHH` (signal_baseline_hourly.bucket_hour) */
export function utcBucketHourOf(ms: number): string {
  const d = new Date(ms);
  if (!Number.isFinite(d.getTime())) return "";
  return d.toISOString().slice(0, 13);
}

/** `YYYY-MM-DDTHH`에서 deltaHours만큼 이동 */
export function shiftBucketHour(hour: string, deltaHours: number): string {
  const base = Date.parse(`${hour}:00:00Z`);
  if (!Number.isFinite(base) || !Number.isFinite(deltaHours)) return hour;
  return new Date(base + Math.round(deltaHours) * 3_600_000).toISOString().slice(0, 13);
}

export type HourlyBaselineStatus = "insufficient_history" | "normal" | "elevated" | "surge";

export type HourlyBaselineVerdict = {
  status: HourlyBaselineStatus;
  sampleCount: number;
  baselineMean: number | null;
  baselineStd: number | null;
  ratio: number | null;
  zScore: number | null;
};

export type HourlyBaselineOptions = {
  elevatedRatio?: number;
  surgeRatio?: number;
  minCurrentCount?: number;
};

function normalizeHourlyMinSamples(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return HOURLY_BASELINE_MIN_SAMPLES;
  return Math.min(HOURLY_BASELINE_MAX_WINDOW_DAYS * 24, Math.max(1, Math.round(value)));
}

function positiveOption(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : fallback;
}

/**
 * 현재 값과 과거 시간별 값들 → 평시 기준선 판정.
 *
 *  - 현재 값이 유효하지 않거나 표본이 minSamples 미만 → insufficient_history (숫자 null).
 *  - 평시 평균이 0에 가까우면 ratio 는 null (0 나눗셈 금지).
 *  - 현재 값 ≥ minCurrentCount 이고 비율 ≥ 5 → surge, ≥ 2.5 → elevated, 그 밖은 normal.
 *    평시 평균이 0이어도 표본이 충분하고 현재 값이 minCurrentCount 이상이면 surge 로 본다.
 */
export function evaluateHourlyBaseline(
  currentValue: unknown,
  historicalHourlyValues: readonly unknown[],
  minSamples: number = HOURLY_BASELINE_MIN_SAMPLES,
  options: HourlyBaselineOptions = {},
): HourlyBaselineVerdict {
  const required = normalizeHourlyMinSamples(minSamples);
  const clean = (Array.isArray(historicalHourlyValues) ? historicalHourlyValues : []).filter(
    isFiniteNonNegative,
  );
  const sampleCount = clean.length;

  if (!isFiniteNonNegative(currentValue) || sampleCount < required) {
    return {
      status: "insufficient_history",
      sampleCount,
      baselineMean: null,
      baselineStd: null,
      ratio: null,
      zScore: null,
    };
  }

  const current = currentValue;
  let sum = 0;
  for (const v of clean) sum += v;
  const mean = sum / sampleCount;
  const std = stdDevOf(clean, mean);
  const elevatedRatio = positiveOption(options.elevatedRatio, HOURLY_BASELINE_ELEVATED_RATIO);
  const surgeRatio = Math.max(
    elevatedRatio,
    positiveOption(options.surgeRatio, HOURLY_BASELINE_SURGE_RATIO),
  );
  const minCount = positiveOption(options.minCurrentCount, HOURLY_BASELINE_MIN_CURRENT_COUNT);

  if (mean <= BASELINE_MIN_MEAN) {
    return {
      status: current >= minCount ? "surge" : "normal",
      sampleCount,
      baselineMean: 0,
      baselineStd: roundTo(std, 4),
      ratio: null,
      zScore: null,
    };
  }

  const ratio = roundTo(current / mean, 3);
  const zRaw = std > BASELINE_MIN_STD ? (current - mean) / std : null;
  const zScore = zRaw != null && Number.isFinite(zRaw) ? roundTo(clampZ(zRaw), 2) : null;
  const status: HourlyBaselineStatus =
    current >= minCount && ratio >= surgeRatio
      ? "surge"
      : current >= minCount && ratio >= elevatedRatio
        ? "elevated"
        : "normal";

  return {
    status,
    sampleCount,
    baselineMean: roundTo(mean, 4),
    baselineStd: roundTo(std, 4),
    ratio: Number.isFinite(ratio) ? ratio : null,
    zScore,
  };
}

function formatBaselineCount(value: number): string {
  if (!Number.isFinite(value)) return "—";
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
}

export type HourlyBaselineMessageInput = {
  status: HourlyBaselineStatus | "unavailable";
  sampleCount: number;
  minSamples: number;
  baselineMean?: number | null;
  ratio?: number | null;
};

/** 시간별 기준선을 화면·API에 붙이는 한 줄 안내 문구 */
export function formatHourlyBaselineMessage(
  input: HourlyBaselineMessageInput,
  lang: BaselineLanguage = "ko",
): string {
  const en = lang === "en";
  const mean = input.baselineMean != null && Number.isFinite(input.baselineMean)
    ? formatBaselineCount(input.baselineMean)
    : null;
  const ratio = input.ratio != null && Number.isFinite(input.ratio) ? input.ratio : null;

  if (input.status === "unavailable") {
    return en ? "Baseline data is unavailable right now" : "기준선 데이터를 지금 읽을 수 없음";
  }
  if (input.status === "insufficient_history") {
    return en
      ? `Collecting baseline (${input.sampleCount}h sample, ${input.minSamples}h minimum)`
      : `기준선 수집 중 (표본 ${input.sampleCount}시간, 최소 ${input.minSamples}시간 필요)`;
  }
  if (input.status === "surge") {
    if (ratio != null && mean != null) {
      return en
        ? `${ratio}× the hourly baseline of ${mean} · surge (${input.sampleCount}h sample)`
        : `평시 시간당 ${mean}건의 ${ratio}배 급증 (표본 ${input.sampleCount}시간)`;
    }
    return en
      ? `Activity where the baseline was zero · surge (${input.sampleCount}h sample)`
      : `평시 0건이던 격자에서 관측 · 급증 (표본 ${input.sampleCount}시간)`;
  }
  if (input.status === "elevated") {
    return en
      ? `${ratio ?? "—"}× the hourly baseline of ${mean ?? "—"} (${input.sampleCount}h sample)`
      : `평시 시간당 ${mean ?? "—"}건의 ${ratio ?? "—"}배 (표본 ${input.sampleCount}시간)`;
  }
  if (ratio != null && mean != null) {
    return en
      ? `Near baseline (${mean}/h, ${ratio}×) · ${input.sampleCount}h sample`
      : `평시 수준 · 평시 시간당 ${mean}건의 ${ratio}배 (표본 ${input.sampleCount}시간)`;
  }
  return en
    ? `Near baseline · ${input.sampleCount}h sample`
    : `평시 수준 (표본 ${input.sampleCount}시간)`;
}
