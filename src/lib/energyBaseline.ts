/**
 * 에너지 시설 열점(위성 화재)의 평시 대비 배수 — D1에 쌓는 일별 최대 FRP 표본.
 *
 * 왜 필요한가 — 정유소·LNG 터미널 주변은 늘 플레어(평시 플레어 최대 ~16MW)가 잡힌다.
 * 지금 FRP가 120MW로 튀었을 때 «평소 4MW의 30배»인지 «늘 80MW씩 나오던 곳»인지는
 * 그 시설의 일별 최대 FRP 이력이 있어야 가를 수 있다.
 *
 * 지키는 것
 *  - 추가 유료 API 호출 0원. 크론이 이미 받아 D1 `firms_fires`에 넣은 무료 FIRMS 행에서
 *    시설 반경 30km 안의 그날 최대 FRP를 하루 한 행으로 `signal_baseline_daily`에 남긴다.
 *  - 표본이 minSamples(기본 7일)보다 적으면 숫자를 만들지 않고 `collecting`(기준선 수집 중).
 *  - 기존 관측(어제·그제)은 `firms_fires` 보관(48시간) 안에 있어 첫 스냅샷부터 그대로 쌓인다.
 *  - D1을 못 읽으면 기준선을 null로 두고 숫자를 지어내지 않는다.
 *
 * 순수 함수(계산·정리)만 둔다. D1 읽기·쓰기는 호출측(worker snapshot / API route)이 맡는다.
 */

// 크론 워커(workers/cron-ingest)도 이 파일을 번들한다 — 경로 별칭(@/) 대신 상대 경로를 쓴다.
import type { EnergyAnomaly, EnergyFacility } from "./energyAnomaly";
import { ENERGY_FACILITIES, THERMAL_RADIUS_KM, haversineKm } from "./energyAnomaly";
import { computeSignalBaseline, type SignalBaseline } from "./signalBaseline";

/** D1 `signal_baseline_daily.metric` 접두사 — 시설 id가 뒤에 붙는다 */
export const ENERGY_THERMAL_BASELINE_PREFIX = "thermal_frp:";
/** 기준선 창(일) */
export const ENERGY_BASELINE_WINDOW_DAYS = 14;
/** 배수를 만들 최소 일별 표본 수 */
export const ENERGY_BASELINE_MIN_SAMPLES = 7;

export type EnergyBaselineRow = {
  metric: string;
  /** YYYY-MM-DD (UTC) */
  day: string;
  value: number;
};

export function thermalBaselineMetric(facilityId: string): string {
  return `${ENERGY_THERMAL_BASELINE_PREFIX}${facilityId}`;
}

type FirmsObservation = {
  lat: number;
  lng: number;
  frp: number | null;
  acqDate?: string | null;
  confidence?: string | null;
};

function isLowConfidence(raw: string | null | undefined): boolean {
  if (!raw) return false;
  const s = raw.trim().toLowerCase();
  return s === "low" || s === "l";
}

function isValidDay(raw: unknown): raw is string {
  return typeof raw === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw);
}

/**
 * 하루치 FIRMS 관측 → 시설별 그날 최대 FRP(MW).
 * `firms_fires` 행(frp·acq_date 포함)을 그대로 넣으면 된다.
 *  - 신뢰도 low 행은 `detectEnergyAnomalies`와 같은 기준으로 뺀다.
 *  - 시설 반경 30km 밖·frp 없음·날짜 형식 오류는 버린다.
 *  - 그날 관측이 하나도 없는 시설은 항목이 없다(0으로 채우지 않는다 — 「관측 없음」과 「0MW」는 다르다).
 */
export function computeFacilityDailyMaxFrp(
  fires: readonly FirmsObservation[],
  facilities: readonly EnergyFacility[] = ENERGY_FACILITIES,
  radiusKm: number = THERMAL_RADIUS_KM,
): Map<string, Map<string, number>> {
  // facilityId → day → max FRP
  const out = new Map<string, Map<string, number>>();
  const deg = radiusKm / 111;
  for (const fire of fires) {
    if (!fire || !Number.isFinite(fire.lat) || !Number.isFinite(fire.lng)) continue;
    if (typeof fire.frp !== "number" || !Number.isFinite(fire.frp) || fire.frp < 0) continue;
    if (isLowConfidence(fire.confidence)) continue;
    if (!isValidDay(fire.acqDate)) continue;
    const day = fire.acqDate;
    for (const facility of facilities) {
      if (Math.abs(fire.lat - facility.lat) > deg) continue;
      // 경도 1도는 위도가 높을수록 짧아진다(사베타 71°N ≈ 36km) — 넉넉히 잡고 하버사인으로 정확히 잰다
      if (Math.abs(fire.lng - facility.lng) > deg * 4) continue;
      const distanceKm = haversineKm(fire.lat, fire.lng, facility.lat, facility.lng);
      if (distanceKm > radiusKm) continue;
      let byDay = out.get(facility.id);
      if (!byDay) {
        byDay = new Map<string, number>();
        out.set(facility.id, byDay);
      }
      const prev = byDay.get(day);
      if (prev == null || fire.frp > prev) byDay.set(day, fire.frp);
    }
  }
  return out;
}

/** 시설별 일별 최대 FRP → `signal_baseline_daily`에 넣을 행 목록 */
export function thermalBaselineRowsFromMaxFrp(
  byFacility: ReadonlyMap<string, ReadonlyMap<string, number>>,
): EnergyBaselineRow[] {
  const rows: EnergyBaselineRow[] = [];
  for (const [facilityId, byDay] of byFacility) {
    const metric = thermalBaselineMetric(facilityId);
    for (const [day, value] of byDay) {
      if (!Number.isFinite(value) || value < 0) continue;
      rows.push({ metric, day, value: Math.round(value * 10) / 10 });
    }
  }
  return rows;
}

/**
 * D1 일별 표본(metric·day·value) → 각 열점 경보에 평시 대비 배수를 붙인다.
 *  - 오늘(todayUtc) 행은 기준선에서 뺀다 — 기준선은 «지난 날들»의 평시다.
 *  - 지진 경보에는 붙이지 않는다(FRP와 비교할 수 있는 지표가 아니다).
 *  - 표본이 모자라면 각 경보 baseline은 status:"collecting".
 */
export function buildEnergyAnomalyBaselines(
  anomalies: readonly EnergyAnomaly[],
  rows: readonly EnergyBaselineRow[],
  opts: { todayUtc: string; windowDays?: number; minSamples?: number },
): EnergyAnomaly[] {
  const windowDays = opts.windowDays ?? ENERGY_BASELINE_WINDOW_DAYS;
  const minSamples = opts.minSamples ?? ENERGY_BASELINE_MIN_SAMPLES;

  // metric → day → value (같은 날 행이 중복이면 마지막 값)
  const byMetric = new Map<string, Map<string, number>>();
  for (const row of rows) {
    if (!row || typeof row.metric !== "string" || !isValidDay(row.day)) continue;
    if (!Number.isFinite(row.value) || row.value < 0) continue;
    if (row.day >= opts.todayUtc) continue;
    let byDay = byMetric.get(row.metric);
    if (!byDay) {
      byDay = new Map<string, number>();
      byMetric.set(row.metric, byDay);
    }
    byDay.set(row.day, row.value);
  }

  return anomalies.map((anomaly) => {
    if (anomaly.kind !== "thermal") return anomaly;
    const byDay = byMetric.get(thermalBaselineMetric(anomaly.facilityId));
    const samples = byDay
      ? [...byDay.entries()].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).map((e) => e[1])
      : [];
    const baseline: SignalBaseline = computeSignalBaseline({
      current: anomaly.magnitudeOrFrp,
      samples,
      windowDays,
      minSamples,
    });
    return { ...anomaly, baseline };
  });
}
