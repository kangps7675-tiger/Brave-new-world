/**
 * 전세계 10° 격자 · 시간별 평시 기준선 집계 — `signal_baseline_hourly`(drizzle/0070).
 *
 * 크론 워커가 이미 받아 D1에 넣어 둔 자료만 읽어(추가 유료 API 호출 0원) 1시간에 한 번,
 * 격자 칸마다 활동 수를 한 줄씩 upsert 한다.
 *   - adsb_mil      : adsb_aircraft(mode='mil') 의 최근 30분 스냅샷을 칸별로 센다.
 *   - tanker        : 그중 급유기(classifyTankerVip === "tanker")이면서 공중에 있는 기체.
 *   - ais_vessel    : ais_vessels 의 최근 스냅샷(3시간, datalastic 96시간)을 칸별로 센다.
 *   - firms_hotspot : firms_fires 중 최근 24시간 안에 관측된 화재 탐지(acq_date+acq_time).
 *   - navarea       : navarea_features 중 최근 7일 안의 항행경고(좌표 있는 것).
 *
 * 지키는 것
 *  - 값이 0인 빈 셀은 저장하지 않는다. 1시간에 1회만 쓴다 — 같은 시간에 이미 집계했으면
 *    표식 행(`meta:rollup_hour`)을 보고 건너뛴다. 그 시간의 첫 실행이 실패하면 표식이 없어
 *    다음 틱(10분 뒤)에 다시 시도한다(upsert라 중복도 안전).
 *  - 지표당 셀 수 상한(BASELINE_MAX_CELLS_PER_METRIC)과 원천별 읽기 상한으로 D1 쓰기·읽기 폭탄을 막는다.
 *  - 35일 보관 — 매 집계 때 오래된 시간 행을 지운다.
 *  - 표가 없거나(마이그레이션 전) 읽기·쓰기가 실패해도 예외를 던지지 않는다 — 인제스트를 막지 않는다.
 */

import {
  GRID_CELL_DEGREES,
  gridCellIdFor,
  shiftBucketHour,
  utcBucketHourOf,
  type HourlyBaselineMetric,
} from "../../../src/lib/signalBaseline";
import { classifyTankerVip } from "../../../src/lib/tankerVipSurge";

type D1PreparedStatement = {
  bind(...values: unknown[]): D1PreparedStatement;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<{ meta?: { changes?: number } }>;
};
type D1Database = {
  prepare(query: string): D1PreparedStatement;
};
type BatchCapableDb = D1Database & {
  batch?: (statements: unknown[]) => Promise<unknown>;
};

/** 시간별 기준선 보관 일수 — 이보다 오래된 bucket_hour 행은 지운다 */
export const BASELINE_HOURLY_RETENTION_DAYS = 35;
/** 지표당 한 시간에 저장하는 격자 칸 수 상한 (활동 많은 칸부터) */
export const BASELINE_MAX_CELLS_PER_METRIC = 400;
/** 원천 테이블에서 한 시간에 읽는 최대 행 수 — 메모리·읽기량 방어 */
export const BASELINE_MAX_ROWS_PER_SOURCE = 8000;
/** 같은 시간에 이미 집계했는지 표시하는 행 — API는 이 metric을 묻지 않는다 */
export const ROLLUP_MARKER_CELL = "global";
export const ROLLUP_MARKER_METRIC = "meta:rollup_hour";

const WRITE_CHUNK = 40;

export type ClusterPoint = { lat: number; lng: number };

export type GridCountRow = { cellId: string; value: number };

/**
 * 위경도 점 목록 → 격자 칸별 개수. 범위 밖·(0,0) 점은 빼고, 값이 큰 칸부터 maxCells개만 남긴다.
 * 개수가 0인 칸은 결과에 없다(빈 셀 저장 금지).
 */
export function countByGridCell<T extends ClusterPoint>(
  points: readonly T[],
  opts: { maxCells?: number; cellDeg?: number } = {},
): GridCountRow[] {
  const maxCells =
    typeof opts.maxCells === "number" && Number.isFinite(opts.maxCells) && opts.maxCells > 0
      ? Math.floor(opts.maxCells)
      : BASELINE_MAX_CELLS_PER_METRIC;
  const counts = new Map<string, number>();
  for (const point of points) {
    if (!point) continue;
    const cellId = gridCellIdFor(point.lat, point.lng, opts.cellDeg ?? GRID_CELL_DEGREES);
    if (!cellId) continue;
    counts.set(cellId, (counts.get(cellId) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([cellId, value]) => ({ cellId, value }))
    .sort((a, b) => b.value - a.value || a.cellId.localeCompare(b.cellId))
    .slice(0, maxCells);
}

/** FIRMS acq_date(`YYYY-MM-DD`) + acq_time(`HHMM`, UTC) → epoch ms. 못 읽으면 null */
export function parseFirmsAcqMs(
  acqDate: string | null | undefined,
  acqTime: string | null | undefined,
): number | null {
  if (typeof acqDate !== "string") return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(acqDate.trim());
  if (!m) return null;
  let hour = 0;
  let minute = 0;
  const t = typeof acqTime === "string" ? acqTime.trim() : "";
  if (/^\d{1,4}$/.test(t)) {
    const num = Number(t.padStart(4, "0"));
    const h = Math.floor(num / 100);
    const min = num % 100;
    if (h <= 23 && min <= 59) {
      hour = h;
      minute = min;
    }
  }
  const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), hour, minute);
  return Number.isFinite(ms) ? ms : null;
}

export type FirmsRollupRow = {
  lat: number;
  lng: number;
  acq_date: string | null;
  acq_time: string | null;
};

/** 최근 windowHours 안에 관측된 FIRMS 탐지만 남긴다 (표기 시각이 조금 앞선 행은 6시간 여유) */
export function selectRecentFirms<T extends FirmsRollupRow>(
  rows: readonly T[],
  nowMs: number,
  windowHours = 24,
): T[] {
  const cutoff = nowMs - windowHours * 3_600_000;
  const future = nowMs + 6 * 3_600_000;
  return rows.filter((row) => {
    const ms = parseFirmsAcqMs(row.acq_date, row.acq_time);
    return ms != null && ms >= cutoff && ms <= future;
  });
}

export type NavareaRollupRow = {
  lat: number | null;
  lng: number | null;
  warning_date: string | null;
};

/** 최근 windowDays 안에 발행된 항행경고만 남긴다 (경고 날짜를 못 읽으면 뺀다) */
export function selectRecentNavarea<T extends NavareaRollupRow>(
  rows: readonly T[],
  nowMs: number,
  windowDays = 7,
): T[] {
  const cutoff = nowMs - windowDays * 86_400_000;
  const future = nowMs + windowDays * 86_400_000;
  return rows.filter((row) => {
    if (row.lat == null || row.lng == null) return false;
    const ms = Date.parse(row.warning_date ?? "");
    return Number.isFinite(ms) && ms >= cutoff && ms <= future;
  });
}

export type AdsbRollupRow = {
  hex?: string | null;
  callsign?: string | null;
  registration?: string | null;
  lat: number;
  lng: number;
  altitude?: number | null;
  type?: string | null;
  db_flags?: number | null;
};

/** 급유기이면서 공중에 있는 기체인가 — 지상(고도 0 이하)과 다른 기체는 뺀다 */
export function isAirborneTanker(row: AdsbRollupRow): boolean {
  const kind = classifyTankerVip({
    type: row.type ?? null,
    callsign: row.callsign ?? null,
    registration: row.registration ?? null,
    dbFlags: row.db_flags == null ? null : Number(row.db_flags),
  });
  if (kind !== "tanker") return false;
  if (row.altitude != null && Number.isFinite(Number(row.altitude)) && Number(row.altitude) <= 0) {
    return false;
  }
  return true;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error ?? "failed");
}

function utcDayOf(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

type MetricRow = { cellId: string; metric: HourlyBaselineMetric; value: number };

export type BaselineRollupResult = {
  ran: boolean;
  skipped?: "already_rolled" | "table_missing";
  bucketHour: string;
  /** 이번에 저장한 데이터 행 수(값 > 0인 칸) */
  cells: number;
  rowsWritten: number;
  pruned: number;
  errors: string[];
};

async function writeStatements(
  db: D1Database,
  statements: D1PreparedStatement[],
): Promise<number> {
  if (statements.length === 0) return 0;
  const batchFn = (db as BatchCapableDb).batch;
  let written = 0;
  for (let i = 0; i < statements.length; i += WRITE_CHUNK) {
    const chunk = statements.slice(i, i + WRITE_CHUNK);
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
  return written;
}

/**
 * 한 시간에 한 번 격자별 활동 수를 집계해 `signal_baseline_hourly`에 upsert 하고 35일 지난 행을 지운다.
 * 실패해도 예외를 던지지 않는다 — 결과의 errors에 담는다.
 */
export async function runBaselineRollup(
  db: D1Database,
  nowMs: number = Date.now(),
): Promise<BaselineRollupResult> {
  const bucketHour = utcBucketHourOf(nowMs);
  const errors: string[] = [];
  const result = (patch: Partial<BaselineRollupResult>): BaselineRollupResult => ({
    ran: false,
    bucketHour,
    cells: 0,
    rowsWritten: 0,
    pruned: 0,
    errors,
    ...patch,
  });

  if (!bucketHour) {
    errors.push("invalid now");
    return result({});
  }

  // 1) 이 시간에 이미 집계했는가 — 표식 행 하나로 확인한다.
  try {
    const marker = await db
      .prepare(
        `SELECT 1 AS ok FROM signal_baseline_hourly
         WHERE bucket_hour = ?1 AND cell_id = ?2 AND metric = ?3 LIMIT 1`,
      )
      .bind(bucketHour, ROLLUP_MARKER_CELL, ROLLUP_MARKER_METRIC)
      .all<{ ok: number }>();
    if ((marker.results ?? []).length > 0) {
      return result({ skipped: "already_rolled" });
    }
  } catch (error) {
    const message = errorMessage(error);
    if (/no such table/i.test(message)) {
      return result({ skipped: "table_missing" });
    }
    errors.push(`marker read: ${message}`);
    return result({});
  }

  const metricRows: MetricRow[] = [];

  // 2) adsb_aircraft (mil) — 최근 30분 스냅샷. adsb_mil + tanker 두 지표.
  try {
    const cutoff = new Date(nowMs - 30 * 60_000).toISOString();
    const adsb = await db
      .prepare(
        `SELECT hex, callsign, registration, lat, lng, altitude, type, db_flags
         FROM adsb_aircraft
         WHERE mode = 'mil' AND ingested_at >= ?1
         LIMIT ?2`,
      )
      .bind(cutoff, BASELINE_MAX_ROWS_PER_SOURCE)
      .all<AdsbRollupRow>();
    const rows = (adsb.results ?? []).map((row) => ({
      ...row,
      lat: Number(row.lat),
      lng: Number(row.lng),
    }));
    for (const cell of countByGridCell(rows)) {
      metricRows.push({ ...cell, metric: "adsb_mil" });
    }
    const tankers = rows.filter((row) => isAirborneTanker(row));
    for (const cell of countByGridCell(tankers)) {
      metricRows.push({ ...cell, metric: "tanker" });
    }
  } catch (error) {
    errors.push(`adsb: ${errorMessage(error)}`);
  }

  // 3) ais_vessels — 최근 3시간(유료 datalastic 구역은 96시간) 스냅샷.
  try {
    const cutoff = new Date(nowMs - 3 * 3_600_000).toISOString();
    const dlCutoff = new Date(nowMs - 96 * 3_600_000).toISOString();
    const ais = await db
      .prepare(
        `SELECT lat, lng FROM ais_vessels
         WHERE ingested_at >= ?1 OR (provider = 'datalastic' AND ingested_at >= ?2)
         LIMIT ?3`,
      )
      .bind(cutoff, dlCutoff, BASELINE_MAX_ROWS_PER_SOURCE)
      .all<{ lat: number; lng: number }>();
    const points = (ais.results ?? []).map((row) => ({
      lat: Number(row.lat),
      lng: Number(row.lng),
    }));
    for (const cell of countByGridCell(points)) {
      metricRows.push({ ...cell, metric: "ais_vessel" });
    }
  } catch (error) {
    errors.push(`ais: ${errorMessage(error)}`);
  }

  // 4) firms_fires — 최근 24시간 안에 관측된 화재 탐지.
  try {
    const sinceDay = utcDayOf(nowMs - 2 * 86_400_000);
    const firms = await db
      .prepare(
        `SELECT lat, lng, acq_date, acq_time FROM firms_fires
         WHERE acq_date >= ?1
         LIMIT ?2`,
      )
      .bind(sinceDay, BASELINE_MAX_ROWS_PER_SOURCE)
      .all<FirmsRollupRow>();
    const recent = selectRecentFirms(
      (firms.results ?? []).map((row) => ({
        lat: Number(row.lat),
        lng: Number(row.lng),
        acq_date: row.acq_date,
        acq_time: row.acq_time,
      })),
      nowMs,
      24,
    );
    for (const cell of countByGridCell(recent)) {
      metricRows.push({ ...cell, metric: "firms_hotspot" });
    }
  } catch (error) {
    errors.push(`firms: ${errorMessage(error)}`);
  }

  // 5) navarea_features — 최근 7일 항행경고.
  try {
    const navarea = await db
      .prepare(
        `SELECT lat, lng, warning_date FROM navarea_features
         WHERE lat IS NOT NULL AND lng IS NOT NULL
         LIMIT ?1`,
      )
      .bind(BASELINE_MAX_ROWS_PER_SOURCE)
      .all<NavareaRollupRow>();
    const recent = selectRecentNavarea(
      (navarea.results ?? []).map((row) => ({
        lat: row.lat == null ? null : Number(row.lat),
        lng: row.lng == null ? null : Number(row.lng),
        warning_date: row.warning_date,
      })),
      nowMs,
      7,
    );
    const points = recent
      .filter(
        (row): row is NavareaRollupRow & { lat: number; lng: number } =>
          row.lat != null && row.lng != null,
      )
      .map((row) => ({ lat: row.lat, lng: row.lng }));
    for (const cell of countByGridCell(points)) {
      metricRows.push({ ...cell, metric: "navarea" });
    }
  } catch (error) {
    errors.push(`navarea: ${errorMessage(error)}`);
  }

  // 값이 0인 칸은 넣지 않는다.
  const dataRows = metricRows.filter((row) => Number.isFinite(row.value) && row.value > 0);

  // 6) upsert — 데이터 행을 넣은 뒤에 표식 행을 남긴다(중간에 실패하면 다음 틱에 다시).
  const updatedAt = new Date(nowMs).toISOString();
  const statements = dataRows.map((row) =>
    db
      .prepare(
        `INSERT INTO signal_baseline_hourly (bucket_hour, cell_id, metric, value, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5)
         ON CONFLICT(bucket_hour, cell_id, metric) DO UPDATE SET
           value = excluded.value,
           updated_at = excluded.updated_at`,
      )
      .bind(bucketHour, row.cellId, row.metric, row.value, updatedAt),
  );

  let written = 0;
  try {
    written = await writeStatements(db, statements);
  } catch (error) {
    errors.push(`write: ${errorMessage(error)}`);
    return result({ cells: dataRows.length });
  }

  try {
    await db
      .prepare(
        `INSERT INTO signal_baseline_hourly (bucket_hour, cell_id, metric, value, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5)
         ON CONFLICT(bucket_hour, cell_id, metric) DO UPDATE SET
           value = excluded.value,
           updated_at = excluded.updated_at`,
      )
      .bind(bucketHour, ROLLUP_MARKER_CELL, ROLLUP_MARKER_METRIC, 1, updatedAt)
      .run();
  } catch (error) {
    errors.push(`marker write: ${errorMessage(error)}`);
  }

  // 7) 35일 지난 시간 행 정리.
  let pruned = 0;
  try {
    const cutoffHour = shiftBucketHour(bucketHour, -(BASELINE_HOURLY_RETENTION_DAYS * 24));
    const res = await db
      .prepare(`DELETE FROM signal_baseline_hourly WHERE bucket_hour < ?1`)
      .bind(cutoffHour)
      .run();
    pruned = res.meta?.changes ?? 0;
  } catch (error) {
    errors.push(`prune: ${errorMessage(error)}`);
  }

  return result({ ran: true, cells: dataRows.length, rowsWritten: written, pruned });
}
