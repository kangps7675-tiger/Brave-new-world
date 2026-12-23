/**
 * /api/drone-attacks 의 '개전일 기준' 묶음 — D1 자동기록을 먼저 읽고,
 * 아직 마이그레이션 전이거나 비어 있으면 원본에서 바로 모아 만든다.
 *
 * D1(drone_daily_stats·drone_hourly_logs)이 있으면 그걸 쓰고, 없으면
 *   격추  미리 받아 둔 씨앗값 + 씨앗 이후 구간(russianwarship.rip)
 *   발사  공군 발표 CSV(ua-air-defense-tracker.org) + mapa.ua 최근 공습
 * 로 계산한다. 어느 쪽이든 없는 날은 null 로 두고 0으로 채우지 않는다.
 */

import { desc } from "drizzle-orm";
import { getDb } from "@/db";
import { droneDailyStats, droneHourlyLogs } from "@/db/schema";
import { getCached, setCached } from "@/lib/apiCache";
import {
  WAR_START_DATE,
  addDays,
  buildDroneDays,
  buildDroneWarPayload,
  dayOfMs,
  fetchAirDefDays,
  fetchMapaAttacks,
  fetchRussianWarshipRange,
  hoursFromMapa,
  parseMapaWarNights,
  readUavKillsSeed,
  uavKillsSeedEnd,
  type DroneDay,
  type DroneHour,
  type DroneWarPayload,
} from "@/lib/droneWarStats";

const DB_TTL_MS = 5 * 60_000;
const LIVE_TTL_MS = 30 * 60_000;

function daysFromRows(
  rows: Array<{
    day: string;
    uavKills: number | null;
    launched: number | null;
    launchedDestroyed: number | null;
    hitLocations: number | null;
    source: string | null;
  }>,
): Map<string, DroneDay> {
  const out = new Map<string, DroneDay>();
  for (const row of rows) {
    out.set(row.day, {
      day: row.day,
      warDay: null,
      launched: row.launched,
      launchedDestroyed: row.launchedDestroyed,
      hitLocations: row.hitLocations,
      launchSource:
        row.source === "airdef" || row.source === "mapa" || row.source === "mapa-site"
          ? row.source
          : null,
      uavKills: row.uavKills,
    });
  }
  return out;
}

async function readFromD1(nowMs: number): Promise<DroneWarPayload | null> {
  const cached = getCached<DroneWarPayload>("drone:war:db");
  if (cached) return cached;
  try {
    const db = await getDb();
    const daily = await db.select().from(droneDailyStats).orderBy(droneDailyStats.day);
    if (daily.length < 30) return null;
    // 크론이 뒤에서부터 채우는 중이면(개전 얼마 뒤부터만 있으면) 원본으로 보여 준다.
    // 반쯤 빈 그래프보다 완전한 그래프가 낫고, 채우고 나면 이 갈래로 넘어온다.
    if ((daily[0]?.day ?? "") > addDays(WAR_START_DATE, 30)) return null;
    const recentHours = await db
      .select()
      .from(droneHourlyLogs)
      .orderBy(desc(droneHourlyLogs.hourBucket))
      .limit(72);
    const hours = new Map<string, DroneHour>();
    for (const h of recentHours) {
      hours.set(h.hourBucket, {
        hour: h.hourBucket,
        startedAttacks: h.startedAttacks ?? 0,
        launched: h.launched,
        launchedDestroyed: h.launchedDestroyed,
        hitLocations: h.hitLocations,
        uavKills: h.uavKills,
        source:
          h.source === "airdef" || h.source === "mapa" || h.source === "mapa-site"
            ? h.source
            : null,
      });
    }
    const airdefLast = daily.filter((d) => d.source === "airdef").at(-1)?.day ?? null;
    const payload = buildDroneWarPayload({
      days: daysFromRows(daily),
      hours,
      autoRecordEnabled: recentHours.length > 0,
      airdefLastNight: airdefLast,
      db: {
        dailyRows: daily.length,
        hourlyRows: recentHours.length,
        latestHour: recentHours[0]?.hourBucket ?? null,
      },
      nowMs,
    });
    setCached("drone:war:db", payload, DB_TTL_MS);
    return payload;
  } catch {
    // 테이블이 없거나 D1 에 붙지 못했다 — 아래 원본 조회로 넘어간다
    return null;
  }
}

async function readFromSources(nowMs: number): Promise<DroneWarPayload> {
  const cached = getCached<DroneWarPayload>("drone:war:live");
  if (cached) return cached;

  const today = dayOfMs(nowMs);
  const seed = readUavKillsSeed();
  const seedEnd = uavKillsSeedEnd();
  const from = seedEnd ? addDays(seedEnd, 1) : "2022-02-24";

  const [airdef, mapaRaw, fresh] = await Promise.all([
    fetchAirDefDays(),
    fetchMapaAttacks(),
    from <= today ? fetchRussianWarshipRange(from, today) : Promise.resolve([]),
  ]);

  const kills = new Map(seed);
  for (const rec of fresh) kills.set(rec.date, rec.inc);
  const nights = parseMapaWarNights(mapaRaw);

  const days = buildDroneDays({
    airdef: airdef?.days,
    mapa: nights,
    kills,
    airdefLast: airdef?.lastNight ?? null,
  });

  const payload = buildDroneWarPayload({
    days,
    hours: hoursFromMapa(nights, nowMs - 48 * 3_600_000),
    autoRecordEnabled: false,
    airdefLastNight: airdef?.lastNight ?? null,
    partial: !airdef,
    nowMs,
  });
  // 발사(공군 발표)를 못 받았으면 그 사실을 화면이 알 수 있게 남긴다
  if (!airdef) payload.reason = "airdef_unavailable";
  setCached("drone:war:live", payload, LIVE_TTL_MS);
  return payload;
}

export async function loadDroneWar(nowMs = Date.now()): Promise<DroneWarPayload> {
  const fromDb = await readFromD1(nowMs);
  if (fromDb) return fromDb;
  try {
    return await readFromSources(nowMs);
  } catch {
    return {
      ...buildDroneWarPayload({ days: new Map(), nowMs }),
      available: false,
      reason: "error",
    };
  }
}
