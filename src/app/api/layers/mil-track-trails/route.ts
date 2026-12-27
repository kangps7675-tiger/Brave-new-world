/**
 * 「군용기·해군 함정 페이드아웃 항적」 — D1에 이미 쌓이고 있는 위치 이력만 읽는다.
 * 추가 유료 API 호출 0건 · LLM 0원.
 *
 *  - `adsb_track_history`   : 군용기(mode='mil') 30분 버킷당 1점 (cron ingest 가 적재)
 *  - `ais_position_history` : AIS 관측 좌표 30분 버킷당 1점 — 현재 스냅숏 표(`ais_vessels`)의
 *    category='military' mmsi 만 골라 그 배들의 이력만 읽는다 (mmsi+sampled_at 인덱스 사용)
 *
 * 응답은 트랙별 관측 점(최대 48점 = 24시간 × 30분 버킷)만 내려 준다.
 * 선분 끊기(시간·속도 갭) · 시간 감쇠(opacity) · 대치/근접 링 판정은 `src/lib/milTrackTrails.ts`
 * 순수 함수가 화면 쪽에서 한다.
 */
import { classifyAisVessel, isPlausibleMmsi } from "@/lib/aisVesselClass";
import { nonMilitaryReason } from "@/lib/milAircraftSanity";
import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { NO_STORE_HEADERS, publicCacheHeaders } from "@/lib/httpCacheHeaders";
import { milTrailsQuerySchema, parseSearchParams } from "@/lib/apiQuerySchemas";
import {
  MIL_TRAIL_MAX_HISTORY_POINTS,
  groupAircraftHistoryRows,
  groupShipHistoryRows,
  type MilAircraftTrack,
  type MilShipTrack,
} from "@/lib/milTrackTrails";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TRAIL_CDN = publicCacheHeaders({ sMaxAge: 120, swr: 240 });
const DB_TIMEOUT_MS = 6_000;

/** 한 요청에서 읽는 군용기 이력 행 상한 — 24시간 창이면 보통 수백 행이다 */
const AIR_ROW_LIMIT = 20_000;
/** D1 바인딩 파라미터 상한(100)을 넘지 않게 mmsi IN 목록을 잘라 묻는다 */
const SHIP_MMSI_CHUNK = 50;
const SHIP_MMSI_MAX = 200;
const SHIP_ROW_LIMIT = 6_000;

const LIMITATIONS = [
  "군용기 궤적은 adsb_track_history(30분 버킷당 기체 1점)만 읽는다. 민항기 이력은 쌓지 않는다.",
  "함정 궤적은 AIS 로 좌표가 확인된 군함(category='military')의 ais_position_history 뿐이다. 항모 시드처럼 공개 보도 기반 위치는 시간 이력이 없어 선을 긋지 않는다.",
  "점 사이 시간·속도 갭이 임계값을 넘으면 선을 끊는다 — 없는 구간을 직선으로 잇지 않는다.",
  "이 응답은 위치 관측 이력이다. 교전·요격 같은 사건을 확인하지 않는다.",
];

type TrailStatus = "ok" | "partial" | "no_history" | "unavailable";

type AirHistoryRowRaw = {
  hex: string;
  callsign: string | null;
  registration: string | null;
  type: string | null;
  lat: number;
  lng: number;
  sampled_at: string;
};

type ShipHistoryRowRaw = {
  mmsi: string;
  ship_name: string | null;
  lat: number;
  lng: number;
  sampled_at: string;
};

function withTimeout<T>(task: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("mil_trails_db_timeout")), ms);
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

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const parsed = parseSearchParams(searchParams, milTrailsQuerySchema);
  if (!parsed.ok) {
    return NextResponse.json(
      { ok: false, error: parsed.error, issues: parsed.issues, aircraft: [], ships: [] },
      { status: 400 },
    );
  }
  const hours = parsed.data.hours;
  const nowMs = Date.now();
  const sinceIso = new Date(nowMs - hours * 3_600_000).toISOString();

  let aircraft: MilAircraftTrack[] = [];
  let ships: MilShipTrack[] = [];
  let airOk = false;
  let shipsOk = false;
  let anyNoTable = false;

  try {
    const db = await getDb();

    // ① 군용기 이력 — ingested_at 인덱스로 최근 창만 읽는다 (워커는 ingested_at=sampled_at 로 적재)
    try {
      const airRaw = await withTimeout(
        db.all<AirHistoryRowRaw>(sql`
          SELECT hex, callsign, registration, type, lat, lng, sampled_at
          FROM adsb_track_history
          WHERE ingested_at >= ${sinceIso} AND sampled_at >= ${sinceIso}
          ORDER BY sampled_at DESC
          LIMIT ${AIR_ROW_LIMIT}
        `),
        DB_TIMEOUT_MS,
      );
      // 35차 점검: 가짜 식별번호(000001·445566)·지상 송신기·항공사 편명·경비행기 이력은 군용기 항적에서 뺀다
      aircraft = groupAircraftHistoryRows(
        airRaw.filter((r) => nonMilitaryReason({ hex: r.hex, callsign: r.callsign, registration: r.registration, type: r.type }) == null).map((r) => ({
          hex: r.hex,
          callsign: r.callsign,
          registration: r.registration,
          type: r.type,
          lat: r.lat,
          lng: r.lng,
          sampledAt: r.sampled_at,
        })),
        MIL_TRAIL_MAX_HISTORY_POINTS,
      );
      airOk = true;
    } catch (error) {
      if (isNoSuchTable(error)) anyNoTable = true;
    }

    // ② 함정 이력 — 현재 스냅숏에서 군함 mmsi만 골라 mmsi+sampled_at 인덱스로 묻는다
    try {
      const mmsiRows = await withTimeout(
        db.all<{ mmsi: string; ship_type: number | null; ship_name: string | null }>(sql`
          SELECT mmsi, MAX(ship_type) AS ship_type, MAX(ship_name) AS ship_name FROM ais_vessels
          WHERE category = 'military'
          GROUP BY mmsi
          LIMIT ${SHIP_MMSI_MAX}
        `),
        DB_TIMEOUT_MS,
      );
      // 35차 점검: 저장된 category가 이름만 보고 군함이라 한 요트·화물선(PLAN B·HAGLAND CARRIER)과
      // 가짜 MMSI(200000000)는 지금 규칙으로 다시 가른다
      const mmsis = mmsiRows
        .filter((r) => {
          if (!isPlausibleMmsi(r?.mmsi)) return false;
          // 선종·선명이 다 비면 다시 가를 근거가 없다 — 저장된 판정을 따른다
          if (r?.ship_type == null && !String(r?.ship_name ?? "").trim()) return true;
          return (
            classifyAisVessel({ shipType: r?.ship_type ?? null, shipName: r?.ship_name ?? null, mmsi: r?.mmsi ?? null }) ===
            "military"
          );
        })
        .map((r) => String(r?.mmsi ?? "").trim())
        .filter((m) => m !== "")
        .slice(0, SHIP_MMSI_MAX);

      const shipRaw: ShipHistoryRowRaw[] = [];
      for (
        let i = 0;
        i < mmsis.length && shipRaw.length < SHIP_ROW_LIMIT;
        i += SHIP_MMSI_CHUNK
      ) {
        const chunk = mmsis.slice(i, i + SHIP_MMSI_CHUNK);
        const inList = sql.join(
          chunk.map((m) => sql`${m}`),
          sql`, `,
        );
        const rows = await withTimeout(
          db.all<ShipHistoryRowRaw>(sql`
            SELECT mmsi, ship_name, lat, lng, sampled_at
            FROM ais_position_history
            WHERE mmsi IN (${inList}) AND sampled_at >= ${sinceIso}
            ORDER BY sampled_at DESC
            LIMIT ${SHIP_ROW_LIMIT - shipRaw.length}
          `),
          DB_TIMEOUT_MS,
        );
        shipRaw.push(...rows);
      }
      ships = groupShipHistoryRows(
        shipRaw.map((r) => ({
          mmsi: r.mmsi,
          shipName: r.ship_name,
          lat: r.lat,
          lng: r.lng,
          sampledAt: r.sampled_at,
        })),
        MIL_TRAIL_MAX_HISTORY_POINTS,
      );
      shipsOk = true;
    } catch (error) {
      if (isNoSuchTable(error)) anyNoTable = true;
    }
  } catch {
    // getDb 실패 — D1 미연결·타임아웃 등
  }

  const aircraftPoints = aircraft.reduce((n, t) => n + t.points.length, 0);
  const shipPoints = ships.reduce((n, t) => n + t.points.length, 0);
  const ok = airOk || shipsOk;
  const status: TrailStatus = ok
    ? airOk && shipsOk
      ? "ok"
      : "partial"
    : anyNoTable
      ? "no_history"
      : "unavailable";

  const body = {
    ok,
    status,
    generatedAt: new Date(nowMs).toISOString(),
    windowHours: hours,
    source: "d1:adsb_track_history+ais_position_history",
    aircraft,
    ships,
    counts: {
      aircraft: aircraft.length,
      aircraftPoints,
      ships: ships.length,
      shipPoints,
    },
    note: ok
      ? null
      : anyNoTable
        ? "위치 이력 표(migration 0031)가 없어 궤적을 그리지 않았습니다."
        : "D1 이력을 읽지 못해 궤적을 그리지 않았습니다.",
    limitations: LIMITATIONS,
  };

  return NextResponse.json(body, { headers: ok ? TRAIL_CDN : NO_STORE_HEADERS });
}
