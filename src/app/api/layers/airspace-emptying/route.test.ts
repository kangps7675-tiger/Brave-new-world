import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { drizzle } from "drizzle-orm/sqlite-proxy";
import * as schema from "@/db/schema";
import type { AppDb } from "@/db/client";
import type { AirspaceEmptyingLayerPayload } from "./route";

const mocks = vi.hoisted(() => ({ getDb: vi.fn() }));

vi.mock("@/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/db")>();
  return { ...actual, getDb: mocks.getDb };
});

type AircraftSeed = { lat: number; lng: number; ingestedAt: string };
type BaselineSeed = { cellId: string; lat: number; lng: number; utcHour: number; day: string; count: number };

function makeDb(seed: {
  aircraft?: AircraftSeed[];
  /** null이면 기준선 표 자체가 없는 D1 */
  baselineRows?: BaselineSeed[] | null;
}): AppDb {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(`
    CREATE TABLE adsb_aircraft (
      id text PRIMARY KEY, mode text NOT NULL, lat REAL NOT NULL, lng REAL NOT NULL,
      ingested_at text NOT NULL
    );
  `);
  const insAc = sqlite.prepare(
    `INSERT INTO adsb_aircraft (id, mode, lat, lng, ingested_at) VALUES (?, 'civ', ?, ?, ?)`,
  );
  (seed.aircraft ?? []).forEach((a, i) => insAc.run(`ac-${i}`, a.lat, a.lng, a.ingestedAt));

  if (seed.baselineRows !== null) {
    sqlite.exec(`
      CREATE TABLE airspace_cell_baseline_daily (
        cell_id TEXT NOT NULL, lat REAL NOT NULL, lng REAL NOT NULL,
        utc_hour INTEGER NOT NULL, day TEXT NOT NULL, count INTEGER NOT NULL,
        updated_at TEXT NOT NULL, PRIMARY KEY (cell_id, utc_hour, day)
      );
    `);
    const insBase = sqlite.prepare(
      `INSERT INTO airspace_cell_baseline_daily (cell_id, lat, lng, utc_hour, day, count, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    (seed.baselineRows ?? []).forEach((b) => {
      insBase.run(b.cellId, b.lat, b.lng, b.utcHour, b.day, b.count, "2026-12-26T00:00:00.000Z");
    });
  }

  const db = drizzle(
    async (sql, params, method) => {
      const stmt = sqlite.prepare(sql);
      if (method === "run") {
        stmt.run(...(params as (string | number | null)[]));
        return { rows: [] };
      }
      // 원시 `db.all<Row>(sql)` 은 필드 매핑이 없어 행 객체 배열을 그대로 돌려준다
      const rows = stmt.all(...(params as (string | number | null)[])) as Record<string, unknown>[];
      return { rows };
    },
    { schema },
  );
  return db as unknown as AppDb;
}

function daysBack(n: number): string[] {
  const out: string[] = [];
  const today = new Date();
  for (let i = 1; i <= n; i += 1) {
    out.push(new Date(today.getTime() - i * 86_400_000).toISOString().slice(0, 10));
  }
  return out;
}

function dailyRows(
  cellId: string,
  lat: number,
  lng: number,
  utcHour: number,
  count: number,
  days = 20,
): BaselineSeed[] {
  return daysBack(days).map((day) => ({ cellId, lat, lng, utcHour, day, count }));
}

function req(query = ""): Request {
  return new Request(`http://localhost/api/layers/airspace-emptying${query}`);
}

describe("GET /api/layers/airspace-emptying", () => {
  beforeEach(() => {
    vi.resetModules();
    mocks.getDb.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("기준선 표가 없으면 지어내지 않고 insufficient_history + 빈 signals로 돌려준다", async () => {
    const fresh = new Date(Date.now() - 5 * 60_000).toISOString();
    mocks.getDb.mockResolvedValue(
      makeDb({
        aircraft: [
          { lat: 35.1, lng: 127.1, ingestedAt: fresh },
          { lat: 35.2, lng: 127.2, ingestedAt: fresh },
          { lat: 35.3, lng: 127.3, ingestedAt: fresh },
        ],
        baselineRows: null,
      }),
    );

    const { GET } = await import("./route");
    const res = await GET(req());
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("public, s-maxage=120, stale-while-revalidate=240");

    const body = (await res.json()) as AirspaceEmptyingLayerPayload;
    expect(body.ok).toBe(true);
    expect(body.status).toBe("insufficient_history");
    expect(body.count).toBe(0);
    expect(body.signals).toEqual([]);
    expect(body.grid).toMatchObject({ cellDeg: 2, cells: 1, aircraft: 3, aircraftTruncated: false });
    expect(body.baseline.state).toBe("missing_table");
    expect(body.stats.evaluatedCells).toBe(1);
    expect(body.stats.noBaselineCells).toBe(1);
    expect(body.excluded).toHaveLength(1);
    expect(body.excluded[0]!.status).toBe("no_baseline");
    expect(body.excluded[0]!.severity).toBeNull();
    expect(body.note).toContain("기준선");
  });

  it("표가 있어도 표본이 14일 미만이면 insufficient_history로 제외한다", async () => {
    const fresh = new Date(Date.now() - 5 * 60_000).toISOString();
    mocks.getDb.mockResolvedValue(
      makeDb({
        aircraft: [{ lat: 35.1, lng: 127.1, ingestedAt: fresh }],
        baselineRows: dailyRows("17:63", 35, 127, new Date().getUTCHours(), 40, 5),
      }),
    );
    const { GET } = await import("./route");
    const body = (await (await GET(req())).json()) as AirspaceEmptyingLayerPayload;
    expect(body.status).toBe("insufficient_history");
    expect(body.count).toBe(0);
    expect(body.baseline.state).toBe("ready");
    expect(body.stats.insufficientHistoryCells).toBe(1);
    expect(body.excluded[0]!.status).toBe("insufficient_history");
  });

  it("기준선 표본이 충분하고 급감이 크면 alert로 잡고, 정상·한산 격자는 판정하지 않는다", async () => {
    const fresh = new Date(Date.now() - 5 * 60_000).toISOString();
    const hour = new Date().getUTCHours();
    mocks.getDb.mockResolvedValue(
      makeDb({
        aircraft: [
          // 17:63 — 현재 3대, 평시 시간별 40대 → -92.5% alert
          { lat: 35.1, lng: 127.1, ingestedAt: fresh },
          { lat: 35.5, lng: 127.5, ingestedAt: fresh },
          { lat: 35.9, lng: 127.9, ingestedAt: fresh },
          // 17:62 — 현재 40대, 평시 40대 → normal
          ...Array.from({ length: 40 }, (_, i) => ({
            lat: 35.1 + (i % 10) * 0.01,
            lng: 125.1,
            ingestedAt: fresh,
          })),
          // 10:10 — 현재 0대, 평시 2.5대(한산한 바다) → quiet_baseline
        ],
        baselineRows: [
          ...dailyRows("17:63", 35, 127, hour, 40, 20),
          ...dailyRows("17:62", 35, 125, hour, 40, 20),
          ...dailyRows("10:10", 10, 10, hour, 2.5, 20),
        ],
      }),
    );

    const { GET } = await import("./route");
    const res = await GET(req());
    const body = (await res.json()) as AirspaceEmptyingLayerPayload;

    expect(body.ok).toBe(true);
    expect(body.status).toBe("ok");
    expect(body.count).toBe(1);
    expect(body.signals).toHaveLength(1);
    expect(body.signals[0]).toMatchObject({
      cellId: "17:63",
      currentCount: 3,
      baselineMean: 40,
      dropPct: -92.5,
      severity: "alert",
      status: "empty_alert",
      baselineSource: "utc_hour",
      sampleCount: 20,
    });
    expect(body.signals[0]!.center).toEqual({ lat: 35, lng: 127 });
    expect(body.stats).toMatchObject({
      evaluatedCells: 2,
      signalCells: 1,
      alertCells: 1,
      watchCells: 0,
      normalCells: 1,
      insufficientHistoryCells: 0,
    });
    expect(body.thresholds.utcHour).toBe(hour);
    expect(body.baseline.cellsWithBaseline).toBe(3);
    expect(body.note).toContain("원인은 미확인");
  });

  it("UTC 동시간대 기준선이 낮으면 전체 평균 대비 급감이어도 오탐으로 잡지 않는다", async () => {
    const fresh = new Date(Date.now() - 5 * 60_000).toISOString();
    const hour = new Date().getUTCHours();
    const otherHour = (hour + 1) % 24;
    const days = daysBack(20);
    const baselineRows: BaselineSeed[] = [
      ...days.map((day) => ({ cellId: "17:63", lat: 35, lng: 127, utcHour: hour, day, count: 3 })),
      ...days.map((day) => ({ cellId: "17:63", lat: 35, lng: 127, utcHour: otherHour, day, count: 30 })),
    ];
    mocks.getDb.mockResolvedValue(
      makeDb({
        aircraft: [
          { lat: 35.1, lng: 127.1, ingestedAt: fresh },
          { lat: 35.2, lng: 127.2, ingestedAt: fresh },
        ],
        baselineRows,
      }),
    );
    const { GET } = await import("./route");
    const body = (await (await GET(req())).json()) as AirspaceEmptyingLayerPayload;
    expect(body.count).toBe(0);
    expect(body.status).toBe("ok");
    expect(body.stats.normalCells).toBe(1);
    expect(body.stats.hourlyBaselineCells).toBe(1);
    // 전체 평균(16.5대)과 비교하면 -87.9%였을 것이지만, 같은 시각 기준선 3대와 비교해 정상으로 둔다
    expect(body.stats.signalCells).toBe(0);
  });

  it("최근 창 안에 민항 스냅숏이 없으면 insufficient_history다", async () => {
    const stale = new Date(Date.now() - 5 * 3_600_000).toISOString();
    mocks.getDb.mockResolvedValue(
      makeDb({
        aircraft: [{ lat: 35.1, lng: 127.1, ingestedAt: stale }],
        baselineRows: [],
      }),
    );
    const { GET } = await import("./route");
    const body = (await (await GET(req())).json()) as AirspaceEmptyingLayerPayload;
    expect(body.ok).toBe(true);
    expect(body.status).toBe("insufficient_history");
    expect(body.grid.aircraft).toBe(0);
    expect(body.signals).toEqual([]);
    expect(body.note).toContain("민항기 스냅숏");
  });

  it("D1을 읽지 못하면 unavailable + no-store + 빈 목록이다", async () => {
    mocks.getDb.mockRejectedValue(new Error("D1 unavailable"));
    const { GET } = await import("./route");
    const res = await GET(req());
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    const body = (await res.json()) as AirspaceEmptyingLayerPayload;
    expect(body.ok).toBe(false);
    expect(body.status).toBe("unavailable");
    expect(body.signals).toEqual([]);
    expect(body.count).toBe(0);
  });

  it("cellDeg 쿼리로 격자 크기를 바꾼다", async () => {
    const fresh = new Date(Date.now() - 5 * 60_000).toISOString();
    mocks.getDb.mockResolvedValue(
      makeDb({
        aircraft: [
          { lat: 35.1, lng: 127.1, ingestedAt: fresh },
          { lat: 33.9, lng: 127.9, ingestedAt: fresh },
        ],
        baselineRows: null,
      }),
    );
    const { GET } = await import("./route");
    const two = (await (await GET(req("?cellDeg=2"))).json()) as AirspaceEmptyingLayerPayload;
    expect(two.grid.cellDeg).toBe(2);
    expect(two.grid.cells).toBe(2); // 17:63 · 16:63

    const four = (await (await GET(req("?cellDeg=4"))).json()) as AirspaceEmptyingLayerPayload;
    expect(four.grid.cellDeg).toBe(4);
    expect(four.grid.cells).toBe(1); // 8:31 하나로 묶인다
  });
});
