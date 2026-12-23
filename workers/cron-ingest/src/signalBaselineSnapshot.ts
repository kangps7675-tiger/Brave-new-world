/**
 * 신호 기준선 일별 스냅샷 — `signal_baseline_daily`에 하루 한 행씩 쌓는다(추가 유료 호출 0원).
 *
 * 크론이 이미 FIRMS에서 받아 `firms_fires`에 넣어 둔 행(보관 48시간)을 읽어,
 * 에너지 시설 반경 30km 안의 그날 최대 FRP(MW)를 시설별·날짜별로 upsert한다.
 * 지난 날(어제·그제) 몫은 보관 기간 안에 먼저 들어가고, 오늘 몫은 실행마다 «더 큰 값»으로 갱신된다.
 *
 * D1에 테이블이 없는 경우(마이그레이션 0064 전)에는 조용히 건너뛴다 — 인제스트를 막지 않는다.
 */

import {
  computeFacilityDailyMaxFrp,
  thermalBaselineRowsFromMaxFrp,
} from "../../../src/lib/energyBaseline";
import { FIRMS_GLOBAL_24H_URL, parseFirmsCsv } from "../../../src/lib/energyAnomaly";

type D1PreparedStatement = {
  bind(...values: unknown[]): D1PreparedStatement;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<{ meta?: { changes?: number } }>;
};
type D1Database = {
  prepare(query: string): D1PreparedStatement;
};
/** Cloudflare D1Database의 batch — 최소 타입과 시그니처가 달라 느슨하게만 본다 */
type BatchCapableDb = D1Database & {
  batch?: (statements: unknown[]) => Promise<unknown>;
};

/** firms_fires 보관(48h)보다 조금 넉넉히 — 어제·오늘 관측을 빠짐없이 본다 */
const FIRMS_LOOKBACK_DAYS = 3;
/** 하루 한 번만 받는 전 지구 FIRMS 24h CSV 표식 — 전장 상자 밖 시설까지 기준선을 쌓는다 */
const GLOBAL_SNAPSHOT_METRIC = "meta:thermal_global_24h";
const GLOBAL_CSV_TIMEOUT_MS = 25_000;
const GLOBAL_FIRMS_UA = "CrossCheckGlobe/1.0 cron signal baseline (NASA FIRMS public 24h CSV)";

type BaselineRow = { metric: string; day: string; value: number };

function utcDayOf(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

type FirmsRow = {
  lat: number;
  lng: number;
  frp: number | null;
  acq_date: string | null;
  confidence: string | null;
};

export type SignalBaselineSnapshotResult = {
  rows: number;
  facilities: number;
  errors: string[];
};

export async function snapshotSignalBaselines(
  db: D1Database,
  nowMs: number = Date.now(),
): Promise<SignalBaselineSnapshotResult> {
  const errors: string[] = [];
  const since = utcDayOf(nowMs - FIRMS_LOOKBACK_DAYS * 86_400_000);
  let fires: FirmsRow[] = [];
  try {
    const res = await db
      .prepare(
        `SELECT lat, lng, frp, acq_date, confidence
         FROM firms_fires
         WHERE acq_date >= ?1`,
      )
      .bind(since)
      .all<FirmsRow>();
    fires = res.results ?? [];
  } catch (error) {
    errors.push(`firms_fires read: ${error instanceof Error ? error.message : "failed"}`);
    return { rows: 0, facilities: 0, errors };
  }

  const byFacility = computeFacilityDailyMaxFrp(
    fires.map((f) => ({
      lat: Number(f.lat),
      lng: Number(f.lng),
      frp: f.frp == null ? null : Number(f.frp),
      acqDate: f.acq_date,
      confidence: f.confidence,
    })),
  );
  const rows: BaselineRow[] = thermalBaselineRowsFromMaxFrp(byFacility);
  let written = await upsertBaselineRows(db, rows, nowMs, errors);

  // 전 지구 24h 공개 CSV(키 없음·무료)를 하루 한 번만 받아 전장 상자 밖 시설까지 채운다.
  // 실패해도 위의 firms_fires 스냅샷은 이미 저장됐다.
  try {
    const globalRes = await snapshotGlobalThermal(db, nowMs, errors);
    written += globalRes.rows;
  } catch (error) {
    errors.push(`global thermal: ${error instanceof Error ? error.message : "failed"}`);
  }
  return { rows: written, facilities: byFacility.size, errors };
}

async function upsertBaselineRows(
  db: D1Database,
  rows: readonly BaselineRow[],
  nowMs: number,
  errors: string[],
): Promise<number> {
  if (rows.length === 0) return 0;
  const updatedAt = new Date(nowMs).toISOString();
  const statements = rows.map((row) =>
    db
      .prepare(
        `INSERT INTO signal_baseline_daily (metric, day, value, updated_at)
         VALUES (?1, ?2, ?3, ?4)
         ON CONFLICT(metric, day) DO UPDATE SET
           value = CASE WHEN excluded.value > signal_baseline_daily.value
             THEN excluded.value ELSE signal_baseline_daily.value END,
           updated_at = excluded.updated_at`,
      )
      .bind(row.metric, row.day, row.value, updatedAt),
  );

  let written = 0;
  const batchFn = (db as BatchCapableDb).batch;
  try {
    for (let i = 0; i < statements.length; i += 40) {
      const chunk = statements.slice(i, i + 40);
      if (typeof batchFn === "function") {
        await batchFn.call(db, chunk);
        written += chunk.length;
      } else {
        for (const stmt of chunk) {
          await stmt.run();
          written += 1;
        }
      }
    }
  } catch (error) {
    errors.push(`signal_baseline_daily write: ${error instanceof Error ? error.message : "failed"}`);
  }
  return written;
}

/**
 * 전 지구 FIRMS 24h CSV → 모든 시설의 일별 최대 FRP. 하루 한 번만 받는다.
 * 받았다는 표식을 같은 테이블 `meta:thermal_global_24h` 행으로 남겨 다음 실행은 D1 조회 한 번으로 끝난다.
 */
async function snapshotGlobalThermal(
  db: D1Database,
  nowMs: number,
  errors: string[],
): Promise<{ rows: number }> {
  const today = utcDayOf(nowMs);
  try {
    const seen = await db
      .prepare(`SELECT value FROM signal_baseline_daily WHERE metric = ?1 AND day = ?2 LIMIT 1`)
      .bind(GLOBAL_SNAPSHOT_METRIC, today)
      .all<{ value: number }>();
    if ((seen.results ?? []).length > 0) return { rows: 0 };
  } catch (error) {
    errors.push(`global marker read: ${error instanceof Error ? error.message : "failed"}`);
    return { rows: 0 };
  }
  try {
    const res = await fetch(FIRMS_GLOBAL_24H_URL, {
      headers: { Accept: "text/csv", "User-Agent": GLOBAL_FIRMS_UA },
      signal: AbortSignal.timeout(GLOBAL_CSV_TIMEOUT_MS),
    });
    if (!res.ok) {
      errors.push(`global csv http_${res.status}`);
      return { rows: 0 };
    }
    const text = await res.text();
    if (!text || !text.toLowerCase().includes("latitude")) {
      errors.push("global csv invalid");
      return { rows: 0 };
    }
    const fires = parseFirmsCsv(text);
    const byFacility = computeFacilityDailyMaxFrp(
      fires.map((f) => ({
        lat: f.lat,
        lng: f.lng,
        frp: f.frp,
        acqDate: f.acqDate,
        confidence: f.confidence,
      })),
    );
    const rows = thermalBaselineRowsFromMaxFrp(byFacility);
    const marker: BaselineRow = { metric: GLOBAL_SNAPSHOT_METRIC, day: today, value: 1 };
    const written = await upsertBaselineRows(db, [...rows, marker], nowMs, errors);
    return { rows: written };
  } catch (error) {
    errors.push(`global fetch: ${error instanceof Error ? error.message : "failed"}`);
    return { rows: 0 };
  }
}
