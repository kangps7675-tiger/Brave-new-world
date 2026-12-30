// @vitest-environment node
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import {
  BASELINE_HOURLY_RETENTION_DAYS,
  BASELINE_MAX_CELLS_PER_METRIC,
  ROLLUP_MARKER_CELL,
  ROLLUP_MARKER_METRIC,
  countByGridCell,
  isAirborneTanker,
  parseFirmsAcqMs,
  runBaselineRollup,
  selectRecentFirms,
  selectRecentNavarea,
} from "./baselineRollup";

/**
 * 시간별 격자 기준선 집계 — 실제 SQLite에 drizzle/0070 마이그레이션을 걸어 확인한다.
 *
 * 핵심 계약
 *  - 값이 0인 빈 셀은 저장하지 않고, 1시간에 1회만 쓴다(같은 시간 재실행은 표식 행을 보고 건너뜀).
 *  - 35일 지난 시간 행은 지운다.
 *  - 표가 없으면(마이그레이션 전) 예외 없이 table_missing.
 */

const NOW = Date.parse("2026-12-26T10:47:00Z");
const HOUR = 3_600_000;

function makeDb(opts: { withTable?: boolean } = {}) {
  const sqlite = new DatabaseSync(":memory:");
  if (opts.withTable !== false) {
    sqlite.exec(readFileSync("drizzle/0070_signal_baseline_hourly.sql", "utf8"));
  }
  sqlite.exec(`
    CREATE TABLE adsb_aircraft (
      hex TEXT, mode TEXT, callsign TEXT, registration TEXT,
      lat REAL, lng REAL, altitude REAL, type TEXT, db_flags INTEGER, ingested_at TEXT
    );
    CREATE TABLE ais_vessels (lat REAL, lng REAL, provider TEXT, ingested_at TEXT);
    CREATE TABLE firms_fires (lat REAL, lng REAL, acq_date TEXT, acq_time TEXT, ingested_at TEXT);
    CREATE TABLE navarea_features (lat REAL, lng REAL, warning_date TEXT);
  `);
  type Stmt = { __sql: string; __params: unknown[] };
  const db = {
    prepare(sql: string) {
      let params: unknown[] = [];
      const stmt = {
        __sql: sql,
        __params: [] as unknown[],
        bind(...args: unknown[]) {
          params = args;
          stmt.__params = args;
          return stmt;
        },
        async run() {
          const r = sqlite.prepare(sql).run(...(params as never[]));
          return { meta: { changes: Number(r.changes) } };
        },
        async first<T>() {
          return (sqlite.prepare(sql).get(...(params as never[])) as T) ?? null;
        },
        async all<T>() {
          return { results: sqlite.prepare(sql).all(...(params as never[])) as T[] };
        },
      };
      return stmt;
    },
    async batch(stmts: Stmt[]) {
      for (const s of stmts) sqlite.prepare(s.__sql).run(...(s.__params as never[]));
    },
  };
  return { sqlite, db: db as unknown as D1Database };
}

function seedSources(sqlite: DatabaseSync, now = NOW) {
  const fresh = new Date(now - 7 * 60_000).toISOString();
  const stale = new Date(now - 60 * 60_000).toISOString();
  const insertAdsb = sqlite.prepare(
    `INSERT INTO adsb_aircraft (hex, mode, callsign, registration, lat, lng, altitude, type, db_flags, ingested_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  // 군용기 3대(그중 KC-135 1대) + 다른 칸 1대 + 민간기 1대 + 오래된 스냅샷 1대 + (0,0) 1대
  insertAdsb.run("ae1", "mil", "RCH11", null, 35.7, 129.1, 25000, "KC135R", 1, fresh);
  insertAdsb.run("ae2", "mil", "RCH12", null, 35.2, 129.5, 30000, "C17", 1, fresh);
  insertAdsb.run("ae3", "mil", "RCH13", null, 37.0, 127.0, 20000, "F16", 1, fresh);
  insertAdsb.run("ae4", "mil", "RCH14", null, 51.5, -0.1, 15000, "C17", 1, fresh);
  insertAdsb.run("ae5", "civ", "KAL11", null, 35.7, 129.1, 30000, "B738", 0, fresh);
  insertAdsb.run("ae6", "mil", "OLD11", null, -20.5, -70.5, 10000, "C17", 1, stale);
  insertAdsb.run("ae7", "mil", null, null, 0, 0, 10000, "C17", 1, fresh);

  const insertAis = sqlite.prepare(
    `INSERT INTO ais_vessels (lat, lng, provider, ingested_at) VALUES (?, ?, ?, ?)`,
  );
  insertAis.run(12.1, 12.1, "aisstream", fresh);
  insertAis.run(12.9, 12.2, "aisstream", fresh);
  insertAis.run(35.3, 128.9, "aisstream", fresh);
  // datalastic 은 96시간까지, 다른 제공자는 3시간까지
  insertAis.run(51.1, -0.9, "datalastic", new Date(now - 48 * HOUR).toISOString());
  insertAis.run(-31.5, 25.5, "aisstream", new Date(now - 5 * HOUR).toISOString());

  const insertFirms = sqlite.prepare(
    `INSERT INTO firms_fires (lat, lng, acq_date, acq_time, ingested_at) VALUES (?, ?, ?, ?, ?)`,
  );
  insertFirms.run(36.2, 128.4, "2026-12-26", "0900", fresh);
  insertFirms.run(36.3, 128.5, "2026-12-20", "0900", fresh); // 24시간 밖

  const insertNavarea = sqlite.prepare(
    `INSERT INTO navarea_features (lat, lng, warning_date) VALUES (?, ?, ?)`,
  );
  insertNavarea.run(15.2, 45.3, "2026-12-24T00:00:00Z");
  insertNavarea.run(25.2, 55.3, "2026-11-01T00:00:00Z"); // 7일 밖
  insertNavarea.run(null, null, "2026-12-24T00:00:00Z");
}

function countRows(sqlite: DatabaseSync, where = "1=1"): number {
  const row = sqlite
    .prepare(`SELECT COUNT(*) AS c FROM signal_baseline_hourly WHERE ${where}`)
    .get() as { c: number };
  return Number(row.c);
}

function valueOf(sqlite: DatabaseSync, cellId: string, metric: string, hour = "2026-12-26T10"): number | null {
  const row = sqlite
    .prepare(
      `SELECT value FROM signal_baseline_hourly WHERE bucket_hour = ? AND cell_id = ? AND metric = ?`,
    )
    .get(hour, cellId, metric) as { value: number } | undefined;
  return row ? Number(row.value) : null;
}

describe("격자·시각 도우미", () => {
  it("countByGridCell — 10° 칸별로 세고, (0,0)·범위 밖은 빼며, 상한을 지킨다", () => {
    const rows = countByGridCell([
      { lat: 35.7, lng: 129.1 },
      { lat: 35.2, lng: 129.5 },
      { lat: 51.5, lng: -0.1 },
      { lat: 10.5, lng: 10.5 },
      { lat: 0, lng: 0 },
      { lat: Number.NaN, lng: 10 },
      { lat: 95, lng: 10 },
    ]);
    expect(rows).toEqual([
      { cellId: "g10:30:120", value: 2 },
      { cellId: "g10:10:10", value: 1 },
      { cellId: "g10:50:-10", value: 1 },
    ]);
    expect(countByGridCell([{ lat: 35, lng: 129 }, { lat: 45, lng: 139 }], { maxCells: 1 })).toEqual([
      { cellId: "g10:30:120", value: 1 },
    ]);
    expect(BASELINE_MAX_CELLS_PER_METRIC).toBe(400);
    expect(countByGridCell([])).toEqual([]);
  });

  it("parseFirmsAcqMs — acq_date + acq_time(UTC HHMM)을 읽는다", () => {
    expect(parseFirmsAcqMs("2026-12-26", "1047")).toBe(Date.UTC(2026, 11, 26, 10, 47));
    expect(parseFirmsAcqMs("2026-12-26", "47")).toBe(Date.UTC(2026, 11, 26, 0, 47));
    expect(parseFirmsAcqMs("2026-12-26", null)).toBe(Date.UTC(2026, 11, 26, 0, 0));
    expect(parseFirmsAcqMs(null, "1047")).toBeNull();
    expect(parseFirmsAcqMs("nope", "1047")).toBeNull();
  });

  it("selectRecentFirms — 최근 24시간 관측만 남긴다", () => {
    const now = Date.UTC(2026, 11, 26, 12, 0);
    const rows = [
      { lat: 1, lng: 1, acq_date: "2026-12-26", acq_time: "1100" },
      { lat: 1, lng: 1, acq_date: "2026-12-25", acq_time: "1200" },
      { lat: 1, lng: 1, acq_date: "2026-12-24", acq_time: "2359" },
      { lat: 1, lng: 1, acq_date: "2026-12-27", acq_time: "0100" },
    ];
    expect(selectRecentFirms(rows, now, 24)).toHaveLength(2);
  });

  it("selectRecentNavarea — 최근 7일 경고에서 좌표 있는 것만 남긴다", () => {
    const now = Date.parse("2026-12-26T12:00:00Z");
    const rows = [
      { lat: 15, lng: 45, warning_date: "2026-12-20T00:00:00Z" },
      { lat: 15, lng: 45, warning_date: "2026-12-01T00:00:00Z" },
      { lat: null, lng: 45, warning_date: "2026-12-24T00:00:00Z" },
      { lat: 15, lng: 45, warning_date: null },
    ];
    expect(selectRecentNavarea(rows, now, 7)).toHaveLength(1);
  });

  it("isAirborneTanker — 급유기이면서 공중에 있는 기체만 참", () => {
    expect(isAirborneTanker({ lat: 30, lng: 50, type: "KC135R", altitude: 25000 })).toBe(true);
    expect(isAirborneTanker({ lat: 30, lng: 50, type: "KC46", altitude: 0 })).toBe(false);
    expect(isAirborneTanker({ lat: 30, lng: 50, type: "C17", callsign: "RCH11", altitude: 25000 })).toBe(false);
    expect(isAirborneTanker({ lat: 30, lng: 50, type: "C17", callsign: "GOLD11", altitude: 25000 })).toBe(true);
  });
});

describe("runBaselineRollup", () => {
  it("이미 받아 둔 D1 자료로 격자별 활동 수를 쌓고, 빈 셀·0값은 저장하지 않는다", async () => {
    const { sqlite, db } = makeDb();
    seedSources(sqlite);

    const first = await runBaselineRollup(db, NOW);
    expect(first.ran).toBe(true);
    expect(first.bucketHour).toBe("2026-12-26T10");
    expect(first.errors).toEqual([]);
    // adsb_mil 2칸 + tanker 1칸 + ais_vessel 3칸 + firms_hotspot 1칸 + navarea 1칸 = 8행
    expect(first.cells).toBe(8);
    expect(first.rowsWritten).toBe(8);

    expect(valueOf(sqlite, "g10:30:120", "adsb_mil")).toBe(3);
    expect(valueOf(sqlite, "g10:50:-10", "adsb_mil")).toBe(1);
    expect(valueOf(sqlite, "g10:30:120", "tanker")).toBe(1);
    expect(valueOf(sqlite, "g10:10:10", "ais_vessel")).toBe(2);
    expect(valueOf(sqlite, "g10:30:120", "ais_vessel")).toBe(1);
    expect(valueOf(sqlite, "g10:50:-10", "ais_vessel")).toBe(1);
    expect(valueOf(sqlite, "g10:30:120", "firms_hotspot")).toBe(1);
    expect(valueOf(sqlite, "g10:10:40", "navarea")).toBe(1);
    // 오래된 스냅샷·민간기·(0,0)·24시간 밖 화재·7일 밖 경고는 어느 칸에도 없다
    expect(valueOf(sqlite, "g10:-30:-80", "adsb_mil")).toBeNull();
    expect(valueOf(sqlite, "g10:-40:20", "ais_vessel")).toBeNull();
    expect(valueOf(sqlite, "g10:20:50", "navarea")).toBeNull();
    // 값이 0 이하인 행은 하나도 없다
    expect(countRows(sqlite, "value <= 0")).toBe(0);
    // 표식 행이 남는다
    expect(valueOf(sqlite, ROLLUP_MARKER_CELL, ROLLUP_MARKER_METRIC)).toBe(1);
  });

  it("같은 시간에 다시 실행하면 표식 행을 보고 건너뛴다 — 1시간 1회 쓰기", async () => {
    const { sqlite, db } = makeDb();
    seedSources(sqlite);
    await runBaselineRollup(db, NOW);
    const totalAfterFirst = countRows(sqlite);
    expect(totalAfterFirst).toBe(9);

    const second = await runBaselineRollup(db, NOW + 10 * 60_000);
    expect(second.ran).toBe(false);
    expect(second.skipped).toBe("already_rolled");
    expect(second.rowsWritten).toBe(0);
    expect(countRows(sqlite)).toBe(totalAfterFirst);

    const nextHour = await runBaselineRollup(db, NOW + HOUR);
    expect(nextHour.ran).toBe(true);
    expect(nextHour.bucketHour).toBe("2026-12-26T11");
    // 한 시간 뒤에는 30분 지난 ADS-B 스냅샷이 빠져 adsb_mil·tanker 없이 ais 3 + firms 1 + navarea 1
    expect(nextHour.rowsWritten).toBe(5);
    expect(countRows(sqlite)).toBe(totalAfterFirst + 6);
  });

  it("35일 지난 시간 행은 지운다 — 경계(정확히 35일 전)는 남긴다", async () => {
    const { sqlite, db } = makeDb();
    seedSources(sqlite);
    const insert = sqlite.prepare(
      `INSERT INTO signal_baseline_hourly (bucket_hour, cell_id, metric, value, updated_at)
       VALUES (?, ?, ?, ?, ?)`,
    );
    const cutoffHour = "2026-11-21T10"; // 2026-12-26T10 기준 정확히 35일 전
    insert.run("2026-11-20T23", "g10:0:0", "adsb_mil", 5, "2026-11-20T23:00:00Z");
    insert.run(cutoffHour, "g10:0:0", "adsb_mil", 7, "2026-11-21T10:00:00Z");

    const res = await runBaselineRollup(db, NOW);
    expect(res.ran).toBe(true);
    expect(res.pruned).toBe(1);
    expect(valueOf(sqlite, "g10:0:0", "adsb_mil", "2026-11-20T23")).toBeNull();
    expect(valueOf(sqlite, "g10:0:0", "adsb_mil", cutoffHour)).toBe(7);
    expect(BASELINE_HOURLY_RETENTION_DAYS).toBe(35);
  });

  it("표가 없으면(마이그레이션 전) 예외 없이 table_missing", async () => {
    const { sqlite, db } = makeDb({ withTable: false });
    seedSources(sqlite);
    const res = await runBaselineRollup(db, NOW);
    expect(res.ran).toBe(false);
    expect(res.skipped).toBe("table_missing");
    expect(res.errors).toEqual([]);
  });

  it("원천 테이블이 비어 있어도 예외 없이 돌고 데이터 행은 0이다", async () => {
    const { sqlite, db } = makeDb();
    const res = await runBaselineRollup(db, NOW);
    expect(res.ran).toBe(true);
    expect(res.cells).toBe(0);
    expect(res.errors).toEqual([]);
    expect(countRows(sqlite)).toBe(1); // 표식 행만
  });
});
