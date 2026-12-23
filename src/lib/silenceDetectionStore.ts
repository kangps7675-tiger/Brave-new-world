/**
 * 침묵 감지 D1 읽기 — 이미 쌓인 수집 데이터에서만 최근 창·기준선 창 집계를 뽑는다(추가 유료 호출 0원).
 *
 * 읽는 것
 *  - `ais_zone_crossings`: 최근 24시간 구역별 통과 이벤트 수 vs 직전 7일 구역별 합계·관측 일수·마지막 시각
 *  - `ais_vessels`: AIS 수집기 마지막 적재 시각(수집기 생존 확인)
 *  - `adsb_aircraft`(mode='mil'): 군용기 마지막 적재 시각과 최근 25분 신선 척수
 *
 * D1을 못 읽거나 시간이 넘으면 null을 돌려주고 예외를 던지지 않는다.
 * 호출측은 null을 「수집 상태 확인 불가 · 침묵 판정 제외」로만 쓴다 — 0건으로 지어내지 않는다.
 */

import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import {
  SILENCE_ADSB_MIL_FRESH_MS,
  SILENCE_AIS_BASELINE_DAYS,
  type SilenceAisGateRollup,
  type SilenceDbRollup,
} from "@/lib/silenceDetectionSources";

/** D1 응답 대기 한도 — 넘으면 이번 요청에서는 D1 신호를 비운다 */
export const SILENCE_DB_TIMEOUT_MS = 2_500;

const DAY_MS = 86_400_000;

function withTimeout<T>(task: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("silence_db_timeout")), ms);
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

async function runQueries(nowMs: number): Promise<SilenceDbRollup> {
  const db = await getDb();
  const nowIso = new Date(nowMs).toISOString();
  const curStartIso = new Date(nowMs - DAY_MS).toISOString();
  const baseStartIso = new Date(nowMs - (1 + SILENCE_AIS_BASELINE_DAYS) * DAY_MS).toISOString();
  const adsbFreshStartIso = new Date(nowMs - SILENCE_ADSB_MIL_FRESH_MS).toISOString();

  const [aisLastRows, adsbLastRows, adsbFreshRows, curRows, baseRows, lastRows] = await Promise.all([
    db.all<{ last: string | null }>(sql`SELECT MAX(ingested_at) AS last FROM ais_vessels`),
    db.all<{ last: string | null }>(sql`SELECT MAX(ingested_at) AS last FROM adsb_aircraft WHERE mode = 'mil'`),
    db.all<{ c: number | null }>(
      sql`SELECT COUNT(*) AS c FROM adsb_aircraft WHERE mode = 'mil' AND ingested_at >= ${adsbFreshStartIso}`,
    ),
    db.all<{ zone_id: string; c: number | null }>(
      sql`SELECT zone_id, COUNT(*) AS c
          FROM ais_zone_crossings
          WHERE detected_at >= ${curStartIso} AND detected_at <= ${nowIso}
          GROUP BY zone_id`,
    ),
    db.all<{ zone_id: string; c: number | null; days: number | null }>(
      sql`SELECT zone_id, COUNT(*) AS c, COUNT(DISTINCT substr(detected_at, 1, 10)) AS days
          FROM ais_zone_crossings
          WHERE detected_at >= ${baseStartIso} AND detected_at < ${curStartIso}
          GROUP BY zone_id`,
    ),
    db.all<{ zone_id: string; last: string | null }>(
      sql`SELECT zone_id, MAX(detected_at) AS last
          FROM ais_zone_crossings
          WHERE detected_at >= ${baseStartIso}
          GROUP BY zone_id`,
    ),
  ]);

  const curMap = new Map<string, number>();
  for (const row of curRows) curMap.set(String(row.zone_id), Number(row.c ?? 0));
  const baseMap = new Map<string, { total: number; days: number }>();
  for (const row of baseRows) {
    baseMap.set(String(row.zone_id), { total: Number(row.c ?? 0), days: Number(row.days ?? 0) });
  }
  const lastMap = new Map<string, string | null>();
  for (const row of lastRows) lastMap.set(String(row.zone_id), row.last ? String(row.last) : null);

  const zoneIds = new Set<string>([...curMap.keys(), ...baseMap.keys(), ...lastMap.keys()]);
  const aisGates: SilenceAisGateRollup[] = [...zoneIds].map((zoneId) => ({
    zoneId,
    currentCount: curMap.get(zoneId) ?? 0,
    baselineTotal: baseMap.get(zoneId)?.total ?? 0,
    baselineDaysWithData: baseMap.get(zoneId)?.days ?? 0,
    lastSeenAt: lastMap.get(zoneId) ?? null,
  }));

  return {
    aisLastIngestedAt: aisLastRows[0]?.last ? String(aisLastRows[0]!.last) : null,
    adsbMilLastIngestedAt: adsbLastRows[0]?.last ? String(adsbLastRows[0]!.last) : null,
    adsbMilFreshCount: Number(adsbFreshRows[0]?.c ?? 0),
    aisGates,
  };
}

/** D1 집계 읽기. 실패·시간 초과면 null */
export async function readSilenceDbRollup(nowMs: number = Date.now()): Promise<SilenceDbRollup | null> {
  try {
    return await withTimeout(runQueries(nowMs), SILENCE_DB_TIMEOUT_MS);
  } catch {
    return null;
  }
}
