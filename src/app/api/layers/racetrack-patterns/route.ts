/**
 * 「원형 체공(Racetrack / Holding Pattern)」 레이어 — 같은 상공을 반복해 도는 군용기를
 * D1 항적 이력에서 찾는다.
 *
 * 추가 유료 API 호출 0건 · LLM 0원. 읽는 것은 이미 수집된 `adsb_track_history`(군용기, 30분 버킷)뿐이다.
 *  - 최근 `windowHours`(기본 6시간) 안에 `minPoints`(6)점 이상 관측된 기체만 골라
 *    `detectRacetrackPatterns`(`src/lib/racetrackDetector.ts`)로 회전량·반경·고도를 본다.
 *  - 시계열이 없거나 표가 없으면 지어내지 않고 `status: "no_track_history"` + 빈 목록으로 돌려준다.
 */
import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { cachedFetchJson } from "@/lib/apiCache";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import {
  RACETRACK_DEFAULTS,
  detectRacetrackPatterns,
  resolveRacetrackOptions,
  type RacetrackPattern,
  type RacetrackPoint,
} from "@/lib/racetrackDetector";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CACHE_TTL_MS = 2 * 60_000;
const LAYER_HEADERS = publicCacheHeaders({ sMaxAge: 120, swr: 240 });
const DB_TIMEOUT_MS = 5_000;

const DEFAULT_WINDOW_HOURS = 6;
const MAX_WINDOW_HOURS = 24;
/** 한 번에 평가할 후보 기체 상한 — 점이 많은 기체부터 */
const MAX_CANDIDATE_AIRCRAFT = 400;
const MAX_POINT_ROWS = 20_000;

const COVERAGE = "D1 adsb_track_history · 군용기(mode='mil')만 · 30분 버킷당 기체 1점";

const LIMITATIONS = [
  "읽는 항적은 adsb_track_history의 군용기(mode='mil')뿐이다. 민항기 항적 이력은 쌓이지 않는다.",
  "시계열이 30분 버킷당 기체 1점이라, 주기가 30분보다 짧은 선회는 점 사이로 빠져 회전량이 작게 계산될 수 있다.",
  "고도 8,000ft 미만 점은 공항 이착륙 장주(場周) 오탐을 막으려고 버린다.",
  "이 신호는 관측 궤적만 말한다. 공중급유 대기·정찰 같은 임무 종류나 기체 소속은 판정하지 않는다.",
];

export type RacetrackPatternsLayerStatus = "ok" | "no_track_history" | "unavailable";

export type RacetrackPatternsLayerPayload = {
  ok: boolean;
  status: RacetrackPatternsLayerStatus;
  generatedAt: string;
  source: "d1:adsb_track_history";
  windowHours: number;
  coverage: string;
  pointsRead: number;
  aircraftRead: number;
  count: number;
  patterns: RacetrackPattern[];
  thresholds: {
    minPoints: number;
    minDurationMinutes: number;
    minAltitudeFt: number;
    minCumulativeTurnDeg: number;
    observedTurnDeg: number;
    maxRadiusKm: number;
    minRadiusKm: number;
    maxGapMinutes: number;
  };
  note: string;
  limitations: string[];
};

type TrackPointRow = {
  hex: string;
  callsign: string | null;
  type: string | null;
  lat: number;
  lng: number;
  altitude: number | null;
  track: number | null;
  sampled_at: string;
};

function withTimeout<T>(task: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("racetrack_patterns_db_timeout")), ms);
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

function isNoSuchTable(error: unknown): boolean {
  // drizzle이 DrizzleQueryError로 감싸므로 cause 사슬까지 본다
  const parts: string[] = [];
  let cur: unknown = error;
  for (let i = 0; i < 4 && cur != null; i += 1) {
    if (cur instanceof Error) {
      parts.push(cur.message);
      cur = (cur as { cause?: unknown }).cause;
    } else {
      parts.push(String(cur));
      break;
    }
  }
  return /no such table/i.test(parts.join(" | "));
}

function parseWindowHours(searchParams: URLSearchParams): number {
  const raw = searchParams.get("windowHours");
  if (raw == null || raw.trim() === "") return DEFAULT_WINDOW_HOURS;
  const n = Number(raw);
  if (!Number.isFinite(n)) return DEFAULT_WINDOW_HOURS;
  return Math.min(MAX_WINDOW_HOURS, Math.max(1, Math.round(n)));
}

function emptyPayload(
  nowMs: number,
  windowHours: number,
  overrides: Partial<RacetrackPatternsLayerPayload> & {
    ok: boolean;
    status: RacetrackPatternsLayerStatus;
    note: string;
  },
): RacetrackPatternsLayerPayload {
  return {
    generatedAt: new Date(nowMs).toISOString(),
    source: "d1:adsb_track_history",
    windowHours,
    coverage: COVERAGE,
    pointsRead: 0,
    aircraftRead: 0,
    count: 0,
    patterns: [],
    thresholds: {
      minPoints: RACETRACK_DEFAULTS.minPoints,
      minDurationMinutes: RACETRACK_DEFAULTS.minDurationMinutes,
      minAltitudeFt: RACETRACK_DEFAULTS.minAltitudeFt,
      minCumulativeTurnDeg: RACETRACK_DEFAULTS.minCumulativeTurnDeg,
      observedTurnDeg: RACETRACK_DEFAULTS.observedTurnDeg,
      maxRadiusKm: RACETRACK_DEFAULTS.maxRadiusKm,
      minRadiusKm: RACETRACK_DEFAULTS.minRadiusKm,
      maxGapMinutes: RACETRACK_DEFAULTS.maxGapMinutes,
    },
    limitations: [...LIMITATIONS],
    ...overrides,
  };
}

async function buildPayload(
  nowMs: number,
  windowHours: number,
): Promise<RacetrackPatternsLayerPayload> {
  const resolved = resolveRacetrackOptions({});
  const cutoffIso = new Date(nowMs - windowHours * 3_600_000).toISOString();

  const db = await getDb();

  let candidateRows: Array<{ hex: string; n: number | null }>;
  try {
    candidateRows = await db.all<{ hex: string; n: number | null }>(
      sql`SELECT hex, COUNT(*) AS n
          FROM adsb_track_history
          WHERE sampled_at >= ${cutoffIso}
          GROUP BY hex
          HAVING COUNT(*) >= ${resolved.minPoints}
          ORDER BY n DESC, hex ASC
          LIMIT ${MAX_CANDIDATE_AIRCRAFT}`,
    );
  } catch (error) {
    if (isNoSuchTable(error)) {
      return emptyPayload(nowMs, windowHours, {
        ok: true,
        status: "no_track_history",
        note: "항적 이력 표(adsb_track_history)가 아직 없어 판정하지 않았습니다. 군용기 항적이 30분 버킷으로 쌓이면 자동으로 판정을 시작합니다.",
      });
    }
    throw error;
  }

  if (candidateRows.length === 0) {
    return emptyPayload(nowMs, windowHours, {
      ok: true,
      status: "no_track_history",
      note: `최근 ${windowHours}시간 안에 ${resolved.minPoints}점 이상 관측된 군용기 항적이 없어 판정하지 않았습니다.`,
    });
  }

  const hexes = candidateRows.map((r) => String(r.hex));
  const inList = sql.join(
    hexes.map((h) => sql`${h}`),
    sql`, `,
  );
  const pointRows = await db.all<TrackPointRow>(
    sql`SELECT hex, callsign, type, lat, lng, altitude, track, sampled_at
        FROM adsb_track_history
        WHERE sampled_at >= ${cutoffIso} AND hex IN (${inList})
        ORDER BY hex, sampled_at
        LIMIT ${MAX_POINT_ROWS}`,
  );

  if (pointRows.length === 0) {
    return emptyPayload(nowMs, windowHours, {
      ok: true,
      status: "no_track_history",
      note: "후보 기체의 항적 점을 읽지 못해 판정하지 않았습니다.",
      aircraftRead: hexes.length,
    });
  }

  const byAircraft: Record<string, RacetrackPoint[]> = {};
  for (const row of pointRows) {
    const hex = String(row.hex);
    const list = (byAircraft[hex] ??= []);
    list.push({
      lat: Number(row.lat),
      lng: Number(row.lng),
      timestamp: String(row.sampled_at),
      heading: row.track == null ? null : Number(row.track),
      altitude: row.altitude == null ? null : Number(row.altitude),
      callsign: row.callsign ?? null,
      type: row.type ?? null,
    });
  }

  const patterns = detectRacetrackPatterns(byAircraft, {});
  const aircraftRead = Object.keys(byAircraft).length;
  const note =
    patterns.length > 0
      ? `최근 ${windowHours}시간 군용기 ${aircraftRead}대의 항적 ${pointRows.length}점을 봤고, 원형 체공 ${patterns.length}건이 관측됐습니다.`
      : `최근 ${windowHours}시간 군용기 ${aircraftRead}대의 항적 ${pointRows.length}점을 봤고, 원형 체공은 관측되지 않았습니다.`;

  return {
    ok: true,
    status: "ok",
    generatedAt: new Date(nowMs).toISOString(),
    source: "d1:adsb_track_history",
    windowHours,
    coverage: COVERAGE,
    pointsRead: pointRows.length,
    aircraftRead,
    count: patterns.length,
    patterns,
    thresholds: {
      minPoints: resolved.minPoints,
      minDurationMinutes: resolved.minDurationMinutes,
      minAltitudeFt: resolved.minAltitudeFt,
      minCumulativeTurnDeg: resolved.minCumulativeTurnDeg,
      observedTurnDeg: resolved.observedTurnDeg,
      maxRadiusKm: resolved.maxRadiusKm,
      minRadiusKm: resolved.minRadiusKm,
      maxGapMinutes: resolved.maxGapMs / 60_000,
    },
    note,
    limitations: [...LIMITATIONS],
  };
}

export async function GET(request: Request) {
  const nowMs = Date.now();
  const searchParams = new URL(request.url).searchParams;
  const windowHours = parseWindowHours(searchParams);

  const cacheKey = `layers:racetrack-patterns:v1:${windowHours}`;
  try {
    const { data } = await cachedFetchJson<RacetrackPatternsLayerPayload>(
      cacheKey,
      CACHE_TTL_MS,
      () => withTimeout(buildPayload(nowMs, windowHours), DB_TIMEOUT_MS),
    );
    return NextResponse.json(data, {
      headers: data.ok ? LAYER_HEADERS : NO_STORE_HEADERS,
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "unknown";
    return NextResponse.json(
      emptyPayload(nowMs, windowHours, {
        ok: false,
        status: "unavailable",
        note: `D1을 읽지 못해 항적 이력을 확인하지 못했습니다 (${reason}).`,
      }),
      { headers: NO_STORE_HEADERS },
    );
  }
}
