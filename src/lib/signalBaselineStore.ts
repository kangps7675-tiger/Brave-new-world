/**
 * 신호 기준선 저장소(D1) 읽기 — API 라우트가 평시 대비 배수를 붙일 때 쓴다.
 *
 * 테이블 `signal_baseline_daily`(drizzle/0064)는 크론 워커가 이미 수집한 무료 자료
 * (FIRMS 시설 반경 최대 FRP 등)에서 하루 한 행씩 쌓는다. 이 모듈은 지난 날들만 읽어
 * `computeSignalBaseline`으로 배수·Z를 만든다.
 *
 * 지키는 것
 *  - D1을 못 읽거나 시간이 넘으면 기준선을 null로 두고 숫자를 지어내지 않는다(예외를 던지지 않는다).
 *  - 오늘(UTC) 행은 기준선 표본에서 뺀다 — 표본은 «지난 날들»의 평시다.
 *  - 추가 유료 호출 0원. 조회는 D1 한 번이다.
 */

import { and, gte, inArray, lt } from "drizzle-orm";
import { getDb } from "@/db";
import { signalBaselineDaily } from "@/db/schema";
import type { EnergyAnomaly } from "@/lib/energyAnomaly";
import {
  ENERGY_BASELINE_MIN_SAMPLES,
  ENERGY_BASELINE_WINDOW_DAYS,
  buildEnergyAnomalyBaselines,
  thermalBaselineMetric,
  type EnergyBaselineRow,
} from "@/lib/energyBaseline";

/** D1 응답을 기다리는 한도 — 넘으면 그 요청에서는 기준선을 비운다 */
export const SIGNAL_BASELINE_DB_TIMEOUT_MS = 1_500;

/** epoch ms → YYYY-MM-DD (UTC) */
export function utcDayOf(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** YYYY-MM-DD에서 days만큼 이동 */
export function shiftUtcDay(day: string, days: number): string {
  const base = Date.parse(`${day}T00:00:00Z`);
  if (!Number.isFinite(base)) return day;
  return new Date(base + days * 86_400_000).toISOString().slice(0, 10);
}

function withTimeout<T>(task: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("signal_baseline_timeout")), ms);
    task.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/** D1에서 지표별 지난 날 표본을 읽는다. 실패·시간 초과면 null */
export async function readSignalBaselineRows(
  metrics: readonly string[],
  todayUtc: string,
  windowDays: number,
): Promise<EnergyBaselineRow[] | null> {
  if (metrics.length === 0) return [];
  const startDay = shiftUtcDay(todayUtc, -(windowDays + 1));
  try {
    const rows = await withTimeout(
      (async () => {
        const db = await getDb();
        return db
          .select({
            metric: signalBaselineDaily.metric,
            day: signalBaselineDaily.day,
            value: signalBaselineDaily.value,
          })
          .from(signalBaselineDaily)
          .where(
            and(
              inArray(signalBaselineDaily.metric, [...metrics]),
              gte(signalBaselineDaily.day, startDay),
              lt(signalBaselineDaily.day, todayUtc),
            ),
          );
      })(),
      SIGNAL_BASELINE_DB_TIMEOUT_MS,
    );
    return rows.map((row) => ({
      metric: String(row.metric),
      day: String(row.day),
      value: Number(row.value),
    }));
  } catch {
    return null;
  }
}

export type AttachEnergyBaselineOptions = {
  nowMs?: number;
  windowDays?: number;
  minSamples?: number;
  /** 테스트용 — 기본은 D1 조회(readSignalBaselineRows) */
  loadRows?: (
    metrics: readonly string[],
    todayUtc: string,
    windowDays: number,
  ) => Promise<EnergyBaselineRow[] | null>;
};

/**
 * 에너지 시설 이상 목록에 평시 대비 배수를 붙인다.
 * 지진 경보는 그대로 두고, 열점 경보에만 baseline을 단다.
 * D1을 못 읽으면 열점 baseline은 null(숫자를 지어내지 않는다).
 */
export async function attachEnergyAnomalyBaselines(
  anomalies: readonly EnergyAnomaly[],
  opts: AttachEnergyBaselineOptions = {},
): Promise<EnergyAnomaly[]> {
  const nowMs = opts.nowMs ?? Date.now();
  const windowDays = opts.windowDays ?? ENERGY_BASELINE_WINDOW_DAYS;
  const minSamples = opts.minSamples ?? ENERGY_BASELINE_MIN_SAMPLES;
  const thermal = anomalies.filter((a) => a.kind === "thermal");
  if (thermal.length === 0) return [...anomalies];

  const todayUtc = utcDayOf(nowMs);
  const metrics = [...new Set(thermal.map((a) => thermalBaselineMetric(a.facilityId)))];
  const loadRows = opts.loadRows ?? readSignalBaselineRows;
  const rows = await loadRows(metrics, todayUtc, windowDays);
  if (rows === null) {
    return anomalies.map((a) => (a.kind === "thermal" ? { ...a, baseline: null } : a));
  }
  return buildEnergyAnomalyBaselines(anomalies, rows, { todayUtc, windowDays, minSamples });
}
