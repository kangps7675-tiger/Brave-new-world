/**
 * 「작전 기상 창(Operational Weather Window)」 — 관측·예보 기상값과 달 위상으로
 * 「지금 이 좌표가 작전에 유리한 어둡고 잔잔한 창인지」를 판정하는 필터의 순수 모듈.
 *
 * 확률 예측이 아니다. 훈련 경고·부대 이동 같은 신호에 곱해 쓸 신뢰도 보조 배수
 * (`signalConfidenceModifier`)를 투명하게 계산할 뿐이고, 신호를 만들거나 지우지 않는다.
 *
 * 1) 달 위상 — 외부 API 0건, 순수 천문 계산
 *    - Meeus 《Astronomical Algorithms》의 저정밀도 달 황경 주기항(주요 39항)과 태양 황경으로
 *      달−태양 황경차(elongation)를 구한다. 조명 비율 = (1 − cos(황경차)) / 2.
 *    - 위상 이름은 황경차 45° 구간(신월 337.5°~22.5°)으로 정하고, `lowLightAdvantage` 는
 *      조명 비율이 기준(기본 15%) 이하면 참이다.
 *    - 지평선 위 달의 고도, 월출·월몰, 구름에 따른 실제 어둠은 계산하지 않는다.
 *
 * 2) 기상 — Open-Meteo(무인증 키 없이 부를 수 있는 무료 엔드포인트)
 *    - 예보 `https://api.open-meteo.com/v1/forecast` current=wind_speed_10m,precipitation,cloud_cover,visibility
 *    - 해상 `https://marine-api.open-meteo.com/v1/marine` current=wave_height
 *    - 해외 좌표에는 해상 격자가 없거나 내륙이라 파고가 null 일 수 있다. 그때 파고는 판정에서 빠진다.
 *    - 조회 실패·값 없음이면 기상을 `unknown` 으로 두고 달 위상만 정직하게 낸다(가중치 1.00).
 *
 * 약관 메모(2026-12-26 확인)
 *    - Open-Meteo 무료 티어는 비상업 용도 전용이고 CC BY 4.0 출처 표기가 필요하다. 구독·광고가 있는
 *      상업 서비스는 유료 라이선스(API Standard 등)가 필요하다. 환경변수 OPEN_METEO_API_KEY 가 있으면
 *      요금제 고객용 호스트(customer-api.open-meteo.com)로 apikey 와 함께 보내도록 코드에 길을 두었다.
 *      키가 없을 때는 평가·프로토타입용 무료 호스트를 쓴다.
 *    - 2026-12-26 이 환경에서 무료 호스트 2곳(api.open-meteo.com/v1/forecast, marine-api.open-meteo.com/v1/marine)은
 *      키 없이 실접속해 응답을 받았다. 고객 호스트는 키가 없어 실제로 불러 보지 못했다 — Open-Meteo 문서가
 *      "문법은 무료 티어와 같고 도메인·apikey 만 다르다"고 적고 요금제 표에 Marine API 를 포함하지만,
 *      실호출로 확인한 것은 아니다.
 *
 * 문턱값·가중치(OPS_WEATHER_THRESHOLDS)는 시작값이지 실측 적중률로 맞춘 값이 아니다.
 * React·저장소 없음. 네트워크는 `fetchOpenMeteoWeather` 한 함수에만 있다.
 */

const DEG = Math.PI / 180;
const MS_PER_DAY = 86_400_000;
const J2000_JD = 2_451_545.0;
const UNIX_EPOCH_JD = 2_440_587.5;

/** 삭망월(평균 회합월) 길이(일) */
export const SYNODIC_MONTH_DAYS = 29.530588853;

export const MOON_PHASE_NAMES = [
  "new_moon",
  "waxing_crescent",
  "first_quarter",
  "waxing_gibbous",
  "full_moon",
  "waning_gibbous",
  "last_quarter",
  "waning_crescent",
] as const;

export type MoonPhaseName = (typeof MOON_PHASE_NAMES)[number];

export const MOON_PHASE_KO: Record<MoonPhaseName, string> = {
  new_moon: "신월",
  waxing_crescent: "초승달",
  first_quarter: "상현달",
  waxing_gibbous: "차오르는 달",
  full_moon: "만월",
  waning_gibbous: "기우는 달",
  last_quarter: "하현달",
  waning_crescent: "그믐달",
};

export const OPEN_METEO_ATTRIBUTION = "Weather data by Open-Meteo.com (CC BY 4.0)";

export const OPS_WEATHER_THRESHOLDS = {
  /** 풍속(km/h) — 이하면 양호, 넘으면 한계, 이보다 크면 악화 */
  windGoodKmh: 25,
  windBadKmh: 45,
  /** 강수(mm, Open-Meteo current 15분 값) — 미만 양호, 이하 한계, 초과 악화 */
  precipitationGoodMm: 0.1,
  precipitationBadMm: 2.5,
  /** 시정(m) — 이상 양호, 이상 한계, 미만 악화 */
  visibilityGoodM: 8000,
  visibilityBadM: 3000,
  /** 파고(m) — 이하 양호, 이하 한계, 초과 악화 */
  waveGoodM: 1.25,
  waveBadM: 2.5,
  /** 달 조명(%) — 이하면 저조도 이점(lowLightAdvantage) */
  lowLightMaxPct: 15,
  /** 달 조명(%) — 이상이면 밝은 달로 보고 가중치를 깎는다 */
  brightMoonMinPct: 60,
  /** 신뢰도 배수에 더하는 값 */
  weatherFavorableDelta: 0.1,
  weatherMarginalDelta: -0.05,
  weatherDegradedDelta: -0.25,
  moonLowLightDelta: 0.05,
  moonBrightDelta: -0.1,
  minModifier: 0.6,
  maxModifier: 1.2,
} as const;

export type OpsWeatherThresholds = { -readonly [K in keyof typeof OPS_WEATHER_THRESHOLDS]: number };

export type MoonIllumination = {
  /** 계산 시각(UTC ISO) */
  at: string;
  /** 조명 비율(%) 0~100, 소수 첫째 자리 */
  illuminationPct: number;
  phaseName: MoonPhaseName;
  phaseNameKo: string;
  /** 달−태양 황경차(0~360°, 0=신월, 90=상현, 180=만월, 270=하현) */
  phaseAngleDeg: number;
  /** 신월 이후 지난 날짜(황경차를 삭망월로 환산한 값, 일) */
  phaseAgeDays: number;
  isWaxing: boolean;
  lowLightAdvantage: boolean;
  lowLightMaxPct: number;
};

export type WeatherObservation = {
  source: "open-meteo";
  observedAt: string | null;
  windSpeedKmh: number | null;
  precipitationMm: number | null;
  cloudCoverPct: number | null;
  visibilityM: number | null;
  waveHeightM: number | null;
  waveObservedAt: string | null;
  /** 예보 API 가 돌려준 격자 좌표 */
  gridLat: number | null;
  gridLng: number | null;
  /** 해상 API 가 돌려준 격자 좌표 */
  waveGridLat: number | null;
  waveGridLng: number | null;
};

export type OpsWeatherCondition = "favorable" | "marginal" | "degraded" | "unknown";

/** 0 = 양호, 1 = 한계, 2 = 악화 */
export type OpsWeatherGrade = 0 | 1 | 2;

export type OpsWeatherWindowInput = {
  lat: number;
  lng: number;
  /** 기준 시각. 기본은 지금(Date.now()) */
  at?: Date | string | number;
  /** 없거나 null 이면 기상 미확인(unknown)으로 둔다 */
  weather?: WeatherObservation | null;
  /** 기상 조회 실패 사유(호출측이 넘긴다) */
  weatherError?: string | null;
  thresholds?: Partial<OpsWeatherThresholds>;
};

export type OpsWeatherWindow = {
  lat: number;
  lng: number;
  evaluatedAt: string;
  moon: MoonIllumination;
  weather: {
    status: "ok" | "partial" | "unavailable";
    source: "open-meteo" | null;
    observedAt: string | null;
    windSpeedKmh: number | null;
    precipitationMm: number | null;
    cloudCoverPct: number | null;
    visibilityM: number | null;
    waveHeightM: number | null;
    waveObservedAt: string | null;
    gridLat: number | null;
    gridLng: number | null;
    waveGridLat: number | null;
    waveGridLng: number | null;
    missing: string[];
    error: string | null;
  };
  condition: OpsWeatherCondition;
  grades: {
    wind: OpsWeatherGrade | null;
    precipitation: OpsWeatherGrade | null;
    visibility: OpsWeatherGrade | null;
    wave: OpsWeatherGrade | null;
  };
  /** 신호 신뢰도에 곱하는 배수(기본 1.00). 기상 미확인이면 1.00 */
  signalConfidenceModifier: number;
  /** 배수를 만든 근거(값과 문턱값을 한국어로 적는다) */
  modifierFactors: string[];
  interpretation: string;
  attribution: string;
  limitations: string[];
};

// ---------------------------------------------------------------------------
// 달 위상 — Meeus 저정밀도 달 황경 주기항
// ---------------------------------------------------------------------------

type LunarTerm = readonly [number, number, number, number, number];

/** Meeus 표 47.A 의 달 황경 주기항 중 큰 것 39개 [계수(1e-6 도), D, M, M', F] */
const LUNAR_LONGITUDE_TERMS: readonly LunarTerm[] = [
  [6288774, 0, 0, 1, 0],
  [1274027, 2, 0, -1, 0],
  [658314, 2, 0, 0, 0],
  [213618, 0, 0, 2, 0],
  [-185116, 0, 1, 0, 0],
  [-114332, 0, 0, 0, 2],
  [58793, 2, 0, -2, 0],
  [57066, 2, -1, -1, 0],
  [53322, 2, 0, 1, 0],
  [45758, 2, -1, 0, 0],
  [-40923, 0, 1, -1, 0],
  [-34720, 1, 0, 0, 0],
  [-30383, 0, 1, 1, 0],
  [15327, 2, 0, 0, -2],
  [-12528, 0, 0, 1, 2],
  [10980, 0, 0, 1, -2],
  [10675, 4, 0, -1, 0],
  [10034, 0, 0, 3, 0],
  [8548, 4, 0, -2, 0],
  [-7888, 2, 1, -1, 0],
  [-6766, 2, 1, 0, 0],
  [-5163, 1, 0, -1, 0],
  [4987, 1, 1, 0, 0],
  [4036, 2, -1, 1, 0],
  [3994, 2, 0, 2, 0],
  [3861, 4, 0, 0, 0],
  [3665, 2, 0, -3, 0],
  [-2689, 0, 1, -2, 0],
  [-2602, 2, 0, -1, 2],
  [2390, 2, -1, -2, 0],
  [-2348, 1, 0, 1, 0],
  [2236, 2, -2, 0, 0],
  [-2120, 0, 1, 2, 0],
  [-2069, 0, 2, 0, 0],
  [2048, 2, -2, -1, 0],
  [-1773, 2, 0, 1, -2],
  [-1595, 2, 0, 0, 2],
  [1215, 4, -1, -1, 0],
  [-1110, 0, 0, 2, 2],
];

function norm360(deg: number): number {
  const wrapped = ((deg % 360) + 360) % 360;
  return wrapped === 360 ? 0 : wrapped;
}

function unixMsToJulianDay(ms: number): number {
  return ms / MS_PER_DAY + UNIX_EPOCH_JD;
}

/**
 * 임의의 UTC 시각(epoch ms)의 달−태양 황경차(0~360°).
 * Meeus 달 황경(저정밀도) − Meeus 태양 황경(저정밀도). 외부 호출 없음.
 */
export function moonSunElongationDeg(ms: number): number {
  const jd = unixMsToJulianDay(ms);
  const t = (jd - J2000_JD) / 36525;
  const t2 = t * t;
  const t3 = t2 * t;
  const t4 = t3 * t;

  // 달 궤도 요소(도)
  const lp =
    218.3164477 + 481267.88123421 * t - 0.0015786 * t2 + t3 / 538841 - t4 / 65194000;
  const d =
    297.8501921 + 445267.1114034 * t - 0.0018819 * t2 + t3 / 545868 - t4 / 113065000;
  const m = 357.5291092 + 35999.0502909 * t - 0.0001536 * t2 + t3 / 24490000;
  const mp =
    134.9633964 + 477198.8675055 * t + 0.0087414 * t2 + t3 / 69699 - t4 / 14712000;
  const f =
    93.272095 + 483202.0175233 * t - 0.0036539 * t2 - t3 / 3526000 + t4 / 863310000;
  const e = 1 - 0.002516 * t - 0.0000074 * t2;

  let sigma = 0;
  for (const [coefficient, cd, cm, cmp, cf] of LUNAR_LONGITUDE_TERMS) {
    let coef = coefficient;
    if (Math.abs(cm) === 1) coef *= e;
    else if (Math.abs(cm) === 2) coef *= e * e;
    sigma += coef * Math.sin((cd * d + cm * m + cmp * mp + cf * f) * DEG);
  }
  const moonLongitude = lp + sigma / 1e6;

  // 태양 황경(저정밀도)
  const l0 = 280.46646 + 36000.76983 * t + 0.0003032 * t2;
  const sunMeanAnomaly = 357.52911 + 35999.05029 * t - 0.0001537 * t2;
  const center =
    (1.914602 - 0.004817 * t - 0.000014 * t2) * Math.sin(sunMeanAnomaly * DEG) +
    (0.019993 - 0.000101 * t) * Math.sin(2 * sunMeanAnomaly * DEG) +
    0.000289 * Math.sin(3 * sunMeanAnomaly * DEG);
  const sunLongitude = l0 + center;

  return norm360(moonLongitude - sunLongitude);
}

function roundTo(value: number, digits: number): number {
  const factor = 10 ** digits;
  const rounded = Math.round(value * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function phaseNameFromAngle(deg: number): MoonPhaseName {
  if (deg < 22.5 || deg >= 337.5) return "new_moon";
  if (deg < 67.5) return "waxing_crescent";
  if (deg < 112.5) return "first_quarter";
  if (deg < 157.5) return "waxing_gibbous";
  if (deg < 202.5) return "full_moon";
  if (deg < 247.5) return "waning_gibbous";
  if (deg < 292.5) return "last_quarter";
  return "waning_crescent";
}

function toEpochMs(at: Date | string | number): number {
  if (typeof at === "number") return at;
  if (at instanceof Date) return at.getTime();
  return Date.parse(at);
}

/** 주어진 시각의 달 조명 비율·위상. 외부 API 없이 천문 계산만 한다. */
export function computeMoonIllumination(
  at: Date | string | number,
  options: { lowLightMaxPct?: number } = {},
): MoonIllumination {
  const ms = toEpochMs(at);
  if (!Number.isFinite(ms)) throw new RangeError("ops_weather_invalid_time");

  const lowLightMaxPct =
    typeof options.lowLightMaxPct === "number" && Number.isFinite(options.lowLightMaxPct)
      ? options.lowLightMaxPct
      : OPS_WEATHER_THRESHOLDS.lowLightMaxPct;

  const phaseAngle = moonSunElongationDeg(ms);
  const illuminationPct = roundTo(((1 - Math.cos(phaseAngle * DEG)) / 2) * 100, 1);
  const phaseName = phaseNameFromAngle(phaseAngle);

  return {
    at: new Date(ms).toISOString(),
    illuminationPct,
    phaseName,
    phaseNameKo: MOON_PHASE_KO[phaseName],
    phaseAngleDeg: roundTo(phaseAngle, 2),
    phaseAgeDays: roundTo((phaseAngle / 360) * SYNODIC_MONTH_DAYS, 2),
    isWaxing: phaseAngle > 0 && phaseAngle < 180,
    lowLightAdvantage: illuminationPct <= lowLightMaxPct,
    lowLightMaxPct,
  };
}

// ---------------------------------------------------------------------------
// 기상 판정
// ---------------------------------------------------------------------------

function toNonNegFinite(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return null;
  return value;
}

function resolveThresholds(partial?: Partial<OpsWeatherThresholds>): OpsWeatherThresholds {
  const merged: OpsWeatherThresholds = { ...OPS_WEATHER_THRESHOLDS };
  if (partial) {
    for (const key of Object.keys(OPS_WEATHER_THRESHOLDS) as Array<keyof OpsWeatherThresholds>) {
      const value = partial[key];
      if (typeof value === "number" && Number.isFinite(value)) merged[key] = value;
    }
  }
  return merged;
}

function gradeWind(kmh: number, t: OpsWeatherThresholds): OpsWeatherGrade {
  if (kmh <= t.windGoodKmh) return 0;
  if (kmh <= t.windBadKmh) return 1;
  return 2;
}

function gradePrecipitation(mm: number, t: OpsWeatherThresholds): OpsWeatherGrade {
  if (mm < t.precipitationGoodMm) return 0;
  if (mm <= t.precipitationBadMm) return 1;
  return 2;
}

function gradeVisibility(meters: number, t: OpsWeatherThresholds): OpsWeatherGrade {
  if (meters >= t.visibilityGoodM) return 0;
  if (meters >= t.visibilityBadM) return 1;
  return 2;
}

function gradeWave(meters: number, t: OpsWeatherThresholds): OpsWeatherGrade {
  if (meters <= t.waveGoodM) return 0;
  if (meters <= t.waveBadM) return 1;
  return 2;
}

function fmtNum(value: number): string {
  if (Number.isInteger(value)) return String(value);
  return String(roundTo(value, 2));
}

const GRADE_KO: Record<OpsWeatherGrade, string> = { 0: "양호", 1: "한계", 2: "악화" };

const CONDITION_KO: Record<OpsWeatherCondition, string> = {
  favorable: "양호",
  marginal: "한계",
  degraded: "악화",
  unknown: "미확인",
};

function clampNum(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** 이 필터의 한계 문구. 문턱값이 바뀌면 숫자도 함께 바뀐다. */
export function opsWeatherLimitations(t: OpsWeatherThresholds = resolveThresholds()): string[] {
  return [
    "확률 예측이 아니라 관측·예보 기상값과 달 위상으로 계산한 필터다. 실제 작전 여부나 적중률은 말하지 않는다.",
    "달 조명·위상은 저정밀도 천문 궤도식(Meeus)으로 계산한다. 지평선 위 달의 고도, 월출·월몰, 구름에 따른 실제 어둠은 계산하지 않는다.",
    "Open-Meteo 공개 엔드포인트는 비상업 용도 전용(CC BY 4.0)이다. 구독·광고가 있는 상업 서비스에서 상시 호출하려면 Open-Meteo 유료 라이선스가 필요하다. OPEN_METEO_API_KEY 가 있으면 customer-api.open-meteo.com 으로 보낸다.",
    "Open-Meteo 격자 해상도(기종·지역에 따라 약 1~25 km) 때문에 요청 좌표와 응답 격자 좌표(gridLat·gridLng)가 다를 수 있다.",
    "해상 파고는 marine API 격자 값이다. 내륙 좌표이거나 해상 자료가 없으면 null 이고 파고는 판정에서 빠진다.",
    "강수는 Open-Meteo current 값(15분 모델 자료, mm)이며 시간 합산 강수량과 다르다.",
    `문턱값(풍속 ${t.windGoodKmh}/${t.windBadKmh} km/h, 강수 ${t.precipitationGoodMm}/${t.precipitationBadMm} mm, 시정 ${t.visibilityGoodM}/${t.visibilityBadM} m, 파고 ${t.waveGoodM}/${t.waveBadM} m, 저조도 ${t.lowLightMaxPct}%, 밝은 달 ${t.brightMoonMinPct}%)과 가중치(양호 ${t.weatherFavorableDelta}, 한계 ${t.weatherMarginalDelta}, 악화 ${t.weatherDegradedDelta}, 저조도 +${t.moonLowLightDelta}, 밝은 달 ${t.moonBrightDelta})는 시작값이다. 실측 적중률로 맞춘 값이 아니다.`,
    "달 조명이 낮아도 강풍·높은 파고·낮은 시정은 판정을 악화 쪽으로 끌어내린다. 반대로 달이 밝아도 기상이 양호하면 가중치가 1.00 아래로만 조금 내려간다.",
  ];
}

/**
 * 기상 관측값과 달 위상으로 작전 기상 창을 판정한다. 순수 함수 — 네트워크를 쓰지 않는다.
 */
export function evaluateOpsWeatherWindow(input: OpsWeatherWindowInput): OpsWeatherWindow {
  const t = resolveThresholds(input.thresholds);
  const atMs = toEpochMs(input.at ?? Date.now());
  if (!Number.isFinite(atMs)) throw new RangeError("ops_weather_invalid_time");
  const evaluatedAt = new Date(atMs).toISOString();
  const moon = computeMoonIllumination(atMs, { lowLightMaxPct: t.lowLightMaxPct });

  const w = input.weather ?? null;
  const windSpeedKmh = w ? toNonNegFinite(w.windSpeedKmh) : null;
  const precipitationMm = w ? toNonNegFinite(w.precipitationMm) : null;
  const cloudCoverPct = w ? toNonNegFinite(w.cloudCoverPct) : null;
  const visibilityM = w ? toNonNegFinite(w.visibilityM) : null;
  const waveHeightM = w ? toNonNegFinite(w.waveHeightM) : null;

  const grades: OpsWeatherWindow["grades"] = {
    wind: windSpeedKmh == null ? null : gradeWind(windSpeedKmh, t),
    precipitation: precipitationMm == null ? null : gradePrecipitation(precipitationMm, t),
    visibility: visibilityM == null ? null : gradeVisibility(visibilityM, t),
    wave: waveHeightM == null ? null : gradeWave(waveHeightM, t),
  };

  const missing: string[] = [];
  if (windSpeedKmh == null) missing.push("wind");
  if (precipitationMm == null) missing.push("precipitation");
  if (visibilityM == null) missing.push("visibility");
  if (waveHeightM == null) missing.push("wave");

  const corePresent =
    (windSpeedKmh == null ? 0 : 1) +
    (precipitationMm == null ? 0 : 1) +
    (visibilityM == null ? 0 : 1);

  let status: "ok" | "partial" | "unavailable";
  if (w == null || corePresent === 0) status = "unavailable";
  else if (corePresent === 3) status = "ok";
  else status = "partial";

  const presentGrades = [grades.wind, grades.precipitation, grades.visibility, grades.wave].filter(
    (g): g is OpsWeatherGrade => g != null,
  );

  let condition: OpsWeatherCondition;
  if (status === "unavailable") condition = "unknown";
  else if (presentGrades.some((g) => g === 2)) condition = "degraded";
  else if (presentGrades.some((g) => g === 1)) condition = "marginal";
  else if (corePresent === 3) condition = "favorable";
  // 핵심 지표(풍속·강수·시정)가 비어 있으면 양호를 단정하지 않는다.
  else condition = "marginal";

  let weatherDelta = 0;
  if (condition === "favorable") weatherDelta = t.weatherFavorableDelta;
  else if (condition === "marginal") weatherDelta = t.weatherMarginalDelta;
  else if (condition === "degraded") weatherDelta = t.weatherDegradedDelta;

  let moonDelta = 0;
  if (condition !== "unknown") {
    if (moon.lowLightAdvantage) moonDelta = t.moonLowLightDelta;
    else if (moon.illuminationPct >= t.brightMoonMinPct) moonDelta = t.moonBrightDelta;
  }

  const rawModifier = condition === "unknown" ? 1 : 1 + weatherDelta + moonDelta;
  const signalConfidenceModifier = roundTo(clampNum(rawModifier, t.minModifier, t.maxModifier), 2);

  const factors: string[] = [];
  if (grades.wind != null && windSpeedKmh != null) {
    factors.push(
      `풍속 ${fmtNum(windSpeedKmh)} km/h — ${GRADE_KO[grades.wind]} (양호 ${t.windGoodKmh} 이하, 악화 ${t.windBadKmh} 초과)`,
    );
  }
  if (grades.precipitation != null && precipitationMm != null) {
    factors.push(
      `강수 ${fmtNum(precipitationMm)} mm — ${GRADE_KO[grades.precipitation]} (양호 ${t.precipitationGoodMm} 미만, 악화 ${t.precipitationBadMm} 초과)`,
    );
  }
  if (grades.visibility != null && visibilityM != null) {
    factors.push(
      `시정 ${fmtNum(visibilityM)} m — ${GRADE_KO[grades.visibility]} (양호 ${t.visibilityGoodM} 이상, 악화 ${t.visibilityBadM} 미만)`,
    );
  }
  if (grades.wave != null && waveHeightM != null) {
    factors.push(
      `파고 ${fmtNum(waveHeightM)} m — ${GRADE_KO[grades.wave]} (양호 ${t.waveGoodM} 이하, 악화 ${t.waveBadM} 초과)`,
    );
  }
  if (cloudCoverPct != null) {
    factors.push(`구름량 ${fmtNum(cloudCoverPct)}% — 판정에 쓰지 않고 참고값으로만 싣는다`);
  }
  const missingKo: string[] = [];
  if (windSpeedKmh == null) missingKo.push("풍속");
  if (precipitationMm == null) missingKo.push("강수");
  if (visibilityM == null) missingKo.push("시정");
  if (waveHeightM == null) missingKo.push("파고");
  if (missingKo.length > 0) {
    factors.push(`${missingKo.join("·")} 값 없음`);
  }
  if (corePresent > 0 && corePresent < 3) {
    factors.push("핵심 지표(풍속·강수·시정)가 모두 있지 않아 양호로 판정하지 않았다");
  }

  if (condition === "unknown") {
    factors.push(`기상 자료 없음 — 기상 가중치 조정 없음, 최종 ${signalConfidenceModifier.toFixed(2)}`);
    factors.push(
      `달 조명 ${moon.illuminationPct}% (${moon.phaseNameKo}) — 기상 미확인이라 달 가중치도 적용하지 않았다`,
    );
  } else {
    factors.push(
      `기상 ${CONDITION_KO[condition]}(${condition}) — 가중치 ${weatherDelta >= 0 ? "+" : ""}${weatherDelta.toFixed(2)}`,
    );
    if (moon.lowLightAdvantage) {
      factors.push(
        `달 조명 ${moon.illuminationPct}% (${moon.phaseNameKo}) — 저조도 이점(기준 ${t.lowLightMaxPct}% 이하), 가중치 +${t.moonLowLightDelta.toFixed(2)}`,
      );
    } else if (moon.illuminationPct >= t.brightMoonMinPct) {
      factors.push(
        `달 조명 ${moon.illuminationPct}% (${moon.phaseNameKo}) — 밝은 달(기준 ${t.brightMoonMinPct}% 이상), 가중치 ${t.moonBrightDelta.toFixed(2)}`,
      );
    } else {
      factors.push(
        `달 조명 ${moon.illuminationPct}% (${moon.phaseNameKo}) — 달 가중치 없음 (${t.lowLightMaxPct}% 초과 ${t.brightMoonMinPct}% 미만)`,
      );
    }
    factors.push(`최종 신뢰도 가중치 ${signalConfidenceModifier.toFixed(2)}`);
  }

  const interpretation =
    condition === "unknown"
      ? `기상 자료가 없어 작전 기상 창을 판정하지 않았다(unknown). 달은 ${moon.phaseNameKo}(조명 ${moon.illuminationPct}%). 신뢰도 가중치 ${signalConfidenceModifier.toFixed(2)}.`
      : `기상 ${CONDITION_KO[condition]}(${condition})·달 ${moon.phaseNameKo}(조명 ${moon.illuminationPct}%) — 작전 기상 창 ${CONDITION_KO[condition]}, 신뢰도 가중치 ${signalConfidenceModifier.toFixed(2)}.`;

  return {
    lat: input.lat,
    lng: input.lng,
    evaluatedAt,
    moon,
    weather: {
      status,
      source: w ? "open-meteo" : null,
      observedAt: w?.observedAt ?? null,
      windSpeedKmh,
      precipitationMm,
      cloudCoverPct,
      visibilityM,
      waveHeightM,
      waveObservedAt: w?.waveObservedAt ?? null,
      gridLat: w?.gridLat ?? null,
      gridLng: w?.gridLng ?? null,
      waveGridLat: w?.waveGridLat ?? null,
      waveGridLng: w?.waveGridLng ?? null,
      missing,
      error: input.weatherError ? String(input.weatherError).slice(0, 300) : null,
    },
    condition,
    grades,
    signalConfidenceModifier,
    modifierFactors: factors,
    interpretation,
    attribution: OPEN_METEO_ATTRIBUTION,
    limitations: opsWeatherLimitations(t),
  };
}

// ---------------------------------------------------------------------------
// Open-Meteo 조회 (유일하게 네트워크를 쓰는 부분)
// ---------------------------------------------------------------------------

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export type FetchOpenMeteoOptions = {
  fetchImpl?: FetchLike;
  timeoutMs?: number;
  /** 기본은 process.env.OPEN_METEO_API_KEY */
  apiKey?: string | null;
};

export type OpenMeteoFetchResult = {
  weather: WeatherObservation | null;
  errors: string[];
};

type OpenMeteoForecastResponse = {
  latitude?: unknown;
  longitude?: unknown;
  current?: {
    time?: unknown;
    wind_speed_10m?: unknown;
    precipitation?: unknown;
    cloud_cover?: unknown;
    visibility?: unknown;
  } | null;
};

type OpenMeteoMarineResponse = {
  latitude?: unknown;
  longitude?: unknown;
  current?: {
    time?: unknown;
    wave_height?: unknown;
  } | null;
};

const DEFAULT_FETCH_TIMEOUT_MS = 4_000;
const FREE_FORECAST_HOST = "https://api.open-meteo.com";
const FREE_MARINE_HOST = "https://marine-api.open-meteo.com";
const CUSTOMER_HOST = "https://customer-api.open-meteo.com";

/** Open-Meteo 의 "2026-12-26T11:00" 같은 UTC 시각을 ISO(UTC)로 바꾼다. 해석 불가면 null. */
export function normalizeOpenMeteoTime(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const raw = value.trim();
  if (raw === "") return null;
  let candidate = raw;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(raw)) candidate = `${raw}:00Z`;
  else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(raw)) candidate = `${raw}Z`;
  const ms = Date.parse(candidate);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms).toISOString();
}

function asFiniteNumberOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function describeFetchError(err: unknown): string {
  const name =
    typeof err === "object" && err !== null && "name" in err
      ? String((err as { name?: unknown }).name ?? "")
      : "";
  const message =
    err instanceof Error
      ? err.message
      : typeof err === "object" && err !== null && "message" in err
        ? String((err as { message?: unknown }).message ?? "")
        : String(err);
  if (name === "TimeoutError" || name === "AbortError" || /timeout|aborted/i.test(message)) {
    return "timeout";
  }
  if (name === "SyntaxError") return "invalid_json";
  const text = message || name || "error";
  return text.slice(0, 120);
}

async function fetchOpenMeteoJson(
  fetchImpl: FetchLike,
  url: string,
  timeoutMs: number,
): Promise<unknown> {
  const signal =
    typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
      ? AbortSignal.timeout(timeoutMs)
      : undefined;
  const res = await fetchImpl(url, {
    cache: "no-store",
    headers: { Accept: "application/json" },
    signal,
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as unknown;
}

/**
 * Open-Meteo 에서 현재 기상(풍속·강수·구름량·시정)과 해상 파고를 받아 온다.
 * 예보가 실패하면 weather 는 null. 해상만 실패하면 파고만 null 이고 weather 는 산다.
 * 오류 문구에는 URL·키를 넣지 않는다("forecast: HTTP 503", "marine: timeout").
 */
export async function fetchOpenMeteoWeather(
  lat: number,
  lng: number,
  options: FetchOpenMeteoOptions = {},
): Promise<OpenMeteoFetchResult> {
  const fetchImpl: FetchLike =
    options.fetchImpl ?? ((input, init) => fetch(input, init));
  const timeoutMs =
    typeof options.timeoutMs === "number" && Number.isFinite(options.timeoutMs) && options.timeoutMs > 0
      ? options.timeoutMs
      : DEFAULT_FETCH_TIMEOUT_MS;
  const envKey = typeof process !== "undefined" ? process.env.OPEN_METEO_API_KEY : undefined;
  const apiKey = (options.apiKey ?? envKey ?? "").trim();
  const forecastHost = apiKey ? CUSTOMER_HOST : FREE_FORECAST_HOST;
  const marineHost = apiKey ? CUSTOMER_HOST : FREE_MARINE_HOST;
  const coords = `latitude=${lat}&longitude=${lng}`;
  const keyParam = apiKey ? `&apikey=${encodeURIComponent(apiKey)}` : "";
  const forecastUrl = `${forecastHost}/v1/forecast?${coords}&current=wind_speed_10m,precipitation,cloud_cover,visibility&timezone=UTC${keyParam}`;
  const marineUrl = `${marineHost}/v1/marine?${coords}&current=wave_height&timezone=UTC${keyParam}`;

  const errors: string[] = [];
  const [forecastOutcome, marineOutcome] = await Promise.allSettled([
    fetchOpenMeteoJson(fetchImpl, forecastUrl, timeoutMs),
    fetchOpenMeteoJson(fetchImpl, marineUrl, timeoutMs),
  ]);

  let weather: WeatherObservation | null = null;
  if (forecastOutcome.status === "fulfilled") {
    const data = (forecastOutcome.value ?? {}) as OpenMeteoForecastResponse;
    const cur = data.current ?? null;
    if (cur && typeof cur === "object") {
      weather = {
        source: "open-meteo",
        observedAt: normalizeOpenMeteoTime(cur.time),
        windSpeedKmh: asFiniteNumberOrNull(cur.wind_speed_10m),
        precipitationMm: asFiniteNumberOrNull(cur.precipitation),
        cloudCoverPct: asFiniteNumberOrNull(cur.cloud_cover),
        visibilityM: asFiniteNumberOrNull(cur.visibility),
        waveHeightM: null,
        waveObservedAt: null,
        gridLat: asFiniteNumberOrNull(data.latitude),
        gridLng: asFiniteNumberOrNull(data.longitude),
        waveGridLat: null,
        waveGridLng: null,
      };
    } else {
      errors.push("forecast: current 없음");
    }
  } else {
    errors.push(`forecast: ${describeFetchError(forecastOutcome.reason)}`);
  }

  if (marineOutcome.status === "fulfilled") {
    const data = (marineOutcome.value ?? {}) as OpenMeteoMarineResponse;
    const cur = data.current ?? null;
    if (weather) {
      weather.waveHeightM = cur && typeof cur === "object" ? asFiniteNumberOrNull(cur.wave_height) : null;
      weather.waveObservedAt =
        cur && typeof cur === "object" ? normalizeOpenMeteoTime(cur.time) : null;
      weather.waveGridLat = asFiniteNumberOrNull(data.latitude);
      weather.waveGridLng = asFiniteNumberOrNull(data.longitude);
    }
  } else {
    errors.push(`marine: ${describeFetchError(marineOutcome.reason)}`);
  }

  return { weather, errors };
}
