/**
 * 드론 공격 자동기록 — 개전일(2022-02-24) 기준 년·월·일·시간 집계를 D1에 쌓는다.
 *
 *   2022-09-29 ~ 2026-11-07  발사  ua-air-defense-tracker.org CSV (우크라이나 공군 발표)
 *   2026-11-08 ~ 지금        발사  mapa.ua 공습 목록
 *   2022-02-25 ~ 지금        격추  russianwarship.rip (총참모부 일일 UAV 격추)
 *
 * 10분 크론에서 부른다. 테이블이 비어 있으면 한 번 전부 받아 채우고(쪽당 50건이라 35쪽),
 * 그 뒤로는 최근 며칠만 다시 읽는다. CSV(약 900KB)는 하루에 한 번만 다시 받는다.
 * 시간 기록은 mapa 의 공습 시작 시각과, 크론 사이에 늘어난 격추 누계를 그 시간 칸에 더한다.
 *
 * migration 0049(drone_daily_stats·drone_hourly_logs)가 없으면 아무것도 쓰지 않고 돌아간다.
 */

import {
  WAR_START_DATE,
  addDays,
  buildDroneDays,
  dayOfMs,
  fetchAirDefDays,
  fetchMapaAttacks,
  fetchRussianWarshipLatest,
  fetchRussianWarshipRange,
  hourKeyOf,
  hoursFromMapa,
  parseMapaWarNights,
  warDayOf,
  type DroneDay,
  type MapaNight,
} from "../../../src/lib/droneWarStats";
import type { IngestEnv } from "./env";

export type DroneWarIngestResult = {
  ok: boolean;
  reason?: string;
  seeded: boolean;
  daysUpserted: number;
  hoursUpserted: number;
  errors: string[];
};

const DAY_BATCH = 80;
/** 한 번에 뒤로 채우는 범위(일). 400일이면 8쪽 남짓이다. */
const SEED_BLOCK_DAYS = 400;

function dayUpsert(env: IngestEnv, day: DroneDay) {
  return env.DB.prepare(
    `INSERT INTO drone_daily_stats
      (day, war_day, uav_kills, uav_total, launched, launched_destroyed, hit_locations,
       mapa_launched, mapa_shot_down, mapa_drones, source, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(day) DO UPDATE SET
       war_day = excluded.war_day,
       uav_kills = COALESCE(excluded.uav_kills, drone_daily_stats.uav_kills),
       uav_total = COALESCE(excluded.uav_total, drone_daily_stats.uav_total),
       launched = COALESCE(excluded.launched, drone_daily_stats.launched),
       launched_destroyed = COALESCE(excluded.launched_destroyed, drone_daily_stats.launched_destroyed),
       hit_locations = COALESCE(excluded.hit_locations, drone_daily_stats.hit_locations),
       mapa_launched = COALESCE(excluded.mapa_launched, drone_daily_stats.mapa_launched),
       mapa_shot_down = COALESCE(excluded.mapa_shot_down, drone_daily_stats.mapa_shot_down),
       mapa_drones = COALESCE(excluded.mapa_drones, drone_daily_stats.mapa_drones),
       source = COALESCE(excluded.source, drone_daily_stats.source),
       updated_at = excluded.updated_at`,
  ).bind(
    day.day,
    day.warDay,
    day.uavKills,
    day.uavTotal ?? null,
    day.launched,
    day.launchedDestroyed,
    day.hitLocations,
    null,
    null,
    null,
    day.launchSource,
    new Date().toISOString(),
  );
}

async function upsertDays(env: IngestEnv, rows: DroneDay[]): Promise<number> {
  let done = 0;
  for (let i = 0; i < rows.length; i += DAY_BATCH) {
    const chunk = rows.slice(i, i + DAY_BATCH).map((d) => dayUpsert(env, d));
    if (chunk.length === 0) continue;
    try {
      await env.DB.batch(chunk);
      done += chunk.length;
    } catch (error) {
      throw new Error(
        `drone-daily upsert 실패: ${error instanceof Error ? error.message : "unknown"}`,
      );
    }
  }
  return done;
}

async function readDailyMeta(env: IngestEnv): Promise<{
  count: number;
  minDay: string | null;
  maxDay: string | null;
  maxAirdefDay: string | null;
  airdefUpdatedAt: string | null;
}> {
  const row = await env.DB.prepare(
    `SELECT COUNT(*) AS n, MIN(day) AS minDay, MAX(day) AS maxDay,
            MAX(CASE WHEN source = 'airdef' THEN day END) AS maxAirdefDay,
            MAX(CASE WHEN source = 'airdef' THEN updated_at END) AS airdefUpdatedAt
       FROM drone_daily_stats`,
  ).first<{
    n: number;
    minDay: string | null;
    maxDay: string | null;
    maxAirdefDay: string | null;
    airdefUpdatedAt: string | null;
  }>();
  return {
    count: Number(row?.n ?? 0),
    minDay: row?.minDay ?? null,
    maxDay: row?.maxDay ?? null,
    maxAirdefDay: row?.maxAirdefDay ?? null,
    airdefUpdatedAt: row?.airdefUpdatedAt ?? null,
  };
}

/**
 * 시간 기록.
 *  - mapa: 최근 6시간 안에 시작된 공습의 시작 시각 칸에 발사·격추·드론 수를 적는다.
 *  - russianwarship: 지난 기록의 누계와 지금 누계의 차이를 이번 시간 칸에 더한다.
 */
async function recordHours(
  env: IngestEnv,
  nights: MapaNight[],
  latest: { date: string; inc: number; total: number } | null,
  nowMs: number,
): Promise<{ written: number; errors: string[] }> {
  const errors: string[] = [];
  const statements: Array<ReturnType<IngestEnv["DB"]["prepare"]>> = [];

  const mapHours = hoursFromMapa(nights, nowMs - 6 * 3_600_000);
  for (const h of mapHours.values()) {
    statements.push(
      env.DB.prepare(
        `INSERT INTO drone_hourly_logs
           (hour_bucket, started_attacks, launched, launched_destroyed, hit_locations,
            uav_kills, uav_total, mapa_drones, source, recorded_at)
         VALUES (?, ?, ?, ?, ?, NULL, NULL, NULL, ?, ?)
         ON CONFLICT(hour_bucket) DO UPDATE SET
           started_attacks = MAX(drone_hourly_logs.started_attacks, excluded.started_attacks),
           launched = MAX(COALESCE(drone_hourly_logs.launched, 0), COALESCE(excluded.launched, 0)),
           launched_destroyed = COALESCE(excluded.launched_destroyed, drone_hourly_logs.launched_destroyed),
           source = excluded.source,
           recorded_at = excluded.recorded_at`,
      ).bind(
        h.hour,
        h.startedAttacks,
        h.launched,
        h.launchedDestroyed,
        h.hitLocations,
        h.source,
        new Date(nowMs).toISOString(),
      ),
    );
  }

  if (latest) {
    const last = await env.DB.prepare(
      `SELECT hour_bucket AS hourBucket, uav_total AS uavTotal, recorded_at AS recordedAt
         FROM drone_hourly_logs
        ORDER BY hour_bucket DESC LIMIT 1`,
    ).first<{ hourBucket: string; uavTotal: number | null; recordedAt: string }>();
    const lastMs = last?.recordedAt ? Date.parse(last.recordedAt) : NaN;
    const fresh = Number.isFinite(lastMs) && nowMs - lastMs < 3 * 3_600_000;
    const prevTotal = last?.uavTotal ?? null;
    const delta =
      fresh && prevTotal != null && latest.total >= prevTotal ? latest.total - prevTotal : null;
    const bucket = hourKeyOf(nowMs);
    statements.push(
      env.DB.prepare(
        `INSERT INTO drone_hourly_logs
           (hour_bucket, started_attacks, launched, launched_destroyed, hit_locations,
            uav_kills, uav_total, mapa_drones, source, recorded_at)
         VALUES (?, 0, NULL, NULL, NULL, ?, ?, NULL, 'russianwarship', ?)
         ON CONFLICT(hour_bucket) DO UPDATE SET
           uav_kills = CASE
             WHEN excluded.uav_kills IS NULL THEN drone_hourly_logs.uav_kills
             ELSE COALESCE(drone_hourly_logs.uav_kills, 0) + excluded.uav_kills
           END,
           uav_total = excluded.uav_total,
           recorded_at = excluded.recorded_at`,
      ).bind(bucket, delta ?? 0, latest.total, new Date(nowMs).toISOString()),
    );
  }

  let written = 0;
  for (let i = 0; i < statements.length; i += DAY_BATCH) {
    const chunk = statements.slice(i, i + DAY_BATCH);
    if (chunk.length === 0) continue;
    try {
      await env.DB.batch(chunk);
      written += chunk.length;
    } catch (error) {
      errors.push(
        `drone-hourly upsert 실패: ${error instanceof Error ? error.message : "unknown"}`,
      );
      break;
    }
  }
  return { written, errors };
}

export async function runDroneWarIngest(
  env: IngestEnv,
  opts?: { full?: boolean },
): Promise<DroneWarIngestResult> {
  const out: DroneWarIngestResult = {
    ok: false,
    seeded: false,
    daysUpserted: 0,
    hoursUpserted: 0,
    errors: [],
  };
  const now = new Date();
  const nowMs = now.getTime();
  const today = dayOfMs(nowMs);

  let meta: Awaited<ReturnType<typeof readDailyMeta>>;
  try {
    meta = await readDailyMeta(env);
  } catch (error) {
    out.reason = `drone_daily_stats 없음(migration 0049 필요): ${
      error instanceof Error ? error.message : "unknown"
    }`;
    return out;
  }

  // 처음 채울 때는 뒤에서부터 400일씩 채운다. 한 번에 35쪽을 받으면 같은 실행의
  // 다른 수집(AIS·ADS-B·FIRMS…)까지 합쳐 서브리퀘스트 한도에 닿기 때문이다.
  const full = opts?.full === true;
  const oldest = meta.minDay ?? today;
  const needsSeed = full || meta.count < 30 || oldest > addDays(WAR_START_DATE, 2);
  const blockFrom = full ? WAR_START_DATE : addDays(oldest, -SEED_BLOCK_DAYS);
  const seedFrom = blockFrom < WAR_START_DATE ? WAR_START_DATE : blockFrom;
  const seedTo = full ? today : addDays(oldest, -1);
  // 최근 며칠은 언제나 다시 읽는다 — 채우는 중에도 오늘 값이 비지 않게
  const recentFrom = addDays(today, -7);

  // CSV 는 발사 기록의 뿌리다. 비었거나 하루 넘게 안 읽었으면 다시 받는다.
  const airdefStale =
    !meta.maxAirdefDay ||
    !meta.airdefUpdatedAt ||
    nowMs - Date.parse(meta.airdefUpdatedAt) > 24 * 3_600_000;

  const [mapaRaw, latest, airdef] = await Promise.all([
    fetchMapaAttacks(),
    fetchRussianWarshipLatest(),
    needsSeed || airdefStale ? fetchAirDefDays() : Promise.resolve(null),
  ]);

  const nights = parseMapaWarNights(mapaRaw);
  if (!mapaRaw) out.errors.push("mapa.ua 공습 목록을 받지 못했습니다");
  if (!latest) out.errors.push("russianwarship 최신 값을 받지 못했습니다");

  const pages = full ? 40 : 10;
  const rwRecords = needsSeed && seedFrom <= seedTo
    ? await fetchRussianWarshipRange(seedFrom, seedTo, { maxPages: pages })
    : [];
  const rwRecent =
    recentFrom <= today && !(needsSeed && seedFrom <= recentFrom && seedTo >= today)
      ? await fetchRussianWarshipRange(recentFrom, today, { maxPages: 2 })
      : [];
  const rwAll = [...rwRecords, ...rwRecent];
  if (rwAll.length === 0) out.errors.push("russianwarship 구간 값을 받지 못했습니다");

  const airdefLast = airdef?.lastNight ?? meta.maxAirdefDay ?? null;
  const days = buildDroneDays({
    airdef: airdef?.days,
    mapa: nights,
    kills: new Map(rwAll.map((r) => [r.date, r.inc])),
    airdefLast,
  });

  // 기존 D1 행에 있는 발사 값은 유지한다 — 새로 받은 자료에 그 날이 없을 수 있다.
  const totals = new Map(rwAll.map((r) => [r.date, r.total]));
  for (const row of days.values()) {
    const total = totals.get(row.day);
    if (total != null) row.uavTotal = total;
  }

  const rows = [...days.values()];
  if (latest && !rows.some((d) => d.day === latest.date)) {
    // 구간 조회에서 빠진 오늘 값이 latest 로만 올 때가 있다
    rows.push({
      day: latest.date,
      warDay: warDayOf(latest.date),
      launched: null,
      launchedDestroyed: null,
      hitLocations: null,
      launchSource: null,
      uavKills: latest.inc,
    });
  }

  try {
    out.daysUpserted = await upsertDays(env, rows);
    out.seeded = needsSeed;
  } catch (error) {
    out.errors.push(error instanceof Error ? error.message : "일일 기록 저장 실패");
    return out;
  }

  const hours = await recordHours(env, nights, latest, nowMs);
  out.hoursUpserted = hours.written;
  out.errors.push(...hours.errors);

  out.ok = out.daysUpserted > 0 || out.hoursUpserted > 0;
  return out;
}
