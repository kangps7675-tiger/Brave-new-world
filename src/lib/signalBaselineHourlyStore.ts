/**
 * 시간별 격자 기준선 저장소(D1) 읽기 — `/api/baseline` 이 「지금 값 ÷ 평시」를 만들 때 쓴다.
 *
 * 테이블 `signal_baseline_hourly`(drizzle/0070)는 크론 워커가 이미 받아 둔 D1 자료에서
 * 1시간에 한 번 격자별 활동 수를 쌓는다. 이 모듈은 한 격자·한 지표의 최근 창(시간)만 읽는다.
 *
 * 지키는 것
 *  - D1을 못 읽거나(표 미적용 포함) 시간이 넘으면 null을 돌려준다 — 숫자를 지어내지 않는다.
 *  - 추가 유료 호출 0원. 조회는 D1 한 번(인덱스 idx_signal_baseline_hourly_cell).
 *  - 응답에 쓰지 않는 내부 표식 행(`meta:rollup_hour`)은 부르는 쪽 metric 으로 걸러지지 않는다.
 */

import { and, asc, eq, gte, lte } from "drizzle-orm";
import { getDb } from "@/db";
import { signalBaselineHourly } from "@/db/schema";
import { shiftBucketHour, utcBucketHourOf } from "@/lib/signalBaseline";

/** D1 응답을 기다리는 한도 — 넘으면 그 요청에서는 기준선을 비운다 */
export const HOURLY_BASELINE_DB_TIMEOUT_MS = 1_500;

export type HourlyBaselineRow = {
  /** YYYY-MM-DDTHH (UTC) */
  bucketHour: string;
  value: number;
};

export type LoadHourlyBaselineParams = {
  cellId: string;
  metric: string;
  windowDays: number;
  nowMs?: number;
};

function withTimeout<T>(task: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("signal_baseline_hourly_timeout")), ms);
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

/**
 * 한 격자·한 지표의 최근 `windowDays`일 시간별 행(오름차순).
 * 실패(테이블 없음·D1 오류·시간 초과)면 null.
 */
export async function loadHourlyBaselineRows(
  params: LoadHourlyBaselineParams,
): Promise<HourlyBaselineRow[] | null> {
  const nowMs = params.nowMs ?? Date.now();
  const currentHour = utcBucketHourOf(nowMs);
  if (!currentHour) return null;
  const startHour = shiftBucketHour(currentHour, -Math.max(1, Math.round(params.windowDays)) * 24);
  try {
    const rows = await withTimeout(
      (async () => {
        const db = await getDb();
        return db
          .select({
            bucketHour: signalBaselineHourly.bucketHour,
            value: signalBaselineHourly.value,
          })
          .from(signalBaselineHourly)
          .where(
            and(
              eq(signalBaselineHourly.cellId, params.cellId),
              eq(signalBaselineHourly.metric, params.metric),
              gte(signalBaselineHourly.bucketHour, startHour),
              lte(signalBaselineHourly.bucketHour, currentHour),
            ),
          )
          .orderBy(asc(signalBaselineHourly.bucketHour))
          .limit(900);
      })(),
      HOURLY_BASELINE_DB_TIMEOUT_MS,
    );
    return rows.map((row) => ({
      bucketHour: String(row.bucketHour),
      value: Number(row.value),
    }));
  } catch {
    return null;
  }
}
