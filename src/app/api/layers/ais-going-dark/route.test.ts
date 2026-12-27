import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { drizzle } from "drizzle-orm/sqlite-proxy";
import * as schema from "@/db/schema";
import type { AppDb } from "@/db/client";

const mocks = vi.hoisted(() => ({ getDb: vi.fn() }));

vi.mock("@/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/db")>();
  return { ...actual, getDb: mocks.getDb };
});

const BUCKET = 30 * 60_000;

type Seed = {
  mmsi: string;
  lat: number;
  lng: number;
  sampledAt: string;
  shipType?: number | null;
  category?: string | null;
  shipName?: string | null;
};

function iso(ms: number): string {
  return new Date(ms).toISOString();
}

function makeDb(seed: { history?: Seed[]; withHistoryTable?: boolean }): AppDb {
  const sqlite = new DatabaseSync(":memory:");
  if (seed.withHistoryTable !== false) {
    sqlite.exec(`
      CREATE TABLE ais_position_history (
        id TEXT PRIMARY KEY NOT NULL, mmsi TEXT NOT NULL, ship_name TEXT,
        lat REAL NOT NULL, lng REAL NOT NULL, sog REAL, cog REAL, category TEXT,
        sampled_at TEXT NOT NULL, ingested_at TEXT NOT NULL
      );
      CREATE TABLE ais_vessels (
        id TEXT PRIMARY KEY NOT NULL, mmsi TEXT NOT NULL, ship_name TEXT,
        lat REAL NOT NULL, lng REAL NOT NULL, ship_type INTEGER, category TEXT,
        timestamp TEXT, ingested_at TEXT NOT NULL
      );
    `);
    const insHist = sqlite.prepare(
      `INSERT INTO ais_position_history (id, mmsi, ship_name, lat, lng, sog, cog, category, sampled_at, ingested_at)
       VALUES (?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?)`,
    );
    const insVessel = sqlite.prepare(
      `INSERT OR IGNORE INTO ais_vessels (id, mmsi, ship_name, lat, lng, ship_type, category, timestamp, ingested_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const row of seed.history ?? []) {
      insHist.run(
        `${row.mmsi}:${row.sampledAt}`,
        row.mmsi,
        row.shipName ?? null,
        row.lat,
        row.lng,
        row.category ?? "other",
        row.sampledAt,
        row.sampledAt,
      );
      insVessel.run(
        row.mmsi,
        row.mmsi,
        row.shipName ?? null,
        row.lat,
        row.lng,
        row.shipType ?? null,
        row.category ?? "other",
        row.sampledAt,
        row.sampledAt,
      );
    }
  }
  const db = drizzle(
    async (sql, params, method) => {
      const stmt = sqlite.prepare(sql);
      if (method === "run") {
        stmt.run(...(params as (string | number | null)[]));
        return { rows: [] };
      }
      const rows = stmt.all(...(params as (string | number | null)[])) as Record<string, unknown>[];
      return { rows };
    },
    { schema },
  );
  return db as unknown as AppDb;
}

/** 지금 기준 '최근 닫힌 버킷'과 그 전 버킷의 시작 ms */
function closedBuckets(now = Date.now()): { currentStart: number; previousStart: number; nowStart: number } {
  const nowStart = Math.floor(now / BUCKET) * BUCKET;
  const currentStart = nowStart - BUCKET;
  return { currentStart, previousStart: currentStart - BUCKET, nowStart };
}

function cellFleet(options: {
  prefix: string;
  count: number;
  sampledAt: string;
  lat: number;
  lng: number;
  shipType?: number | null;
  category?: string | null;
}): Seed[] {
  const out: Seed[] = [];
  for (let i = 1; i <= options.count; i += 1) {
    out.push({
      mmsi: `${options.prefix}${i}`,
      lat: options.lat + (i % 10) * 0.01,
      lng: options.lng + Math.floor(i / 10) * 0.01,
      sampledAt: options.sampledAt,
      shipType: options.shipType ?? 52,
      category: options.category ?? "commercial",
    });
  }
  return out;
}

function req(query = ""): Request {
  return new Request(`http://localhost/api/layers/ais-going-dark${query}`);
}

type Payload = {
  ok: boolean;
  status: string;
  reason: string | null;
  count: number;
  note: string;
  lagMinutes: number | null;
  receiver: { healthy: boolean | null; reason: string | null; previousTotal: number; currentTotal: number };
  previousBucket: { vessels: number } | null;
  currentBucket: { vessels: number } | null;
  grid: { cellDeg: number; cellsEvaluated: number };
  stats: {
    anomalyCells: number;
    watchCells: number;
    normalCells: number;
    coverageGapCells: number;
    darkVessels: number;
  };
  signals: Array<{
    cellId: string;
    cellLat: number;
    cellLng: number;
    status: string;
    darkCount: number;
    darkRatio: number;
    movedOutCount: number;
    breakdown: Record<string, number>;
    darkMmsiList: Array<{ mmsi: string; vesselClass: string }>;
    cluster: { lat: number; lng: number; radiusKm: number; count: number } | null;
  }>;
};

describe("GET /api/layers/ais-going-dark", () => {
  beforeEach(() => {
    vi.resetModules();
    mocks.getDb.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("직전 버킷에 12척이던 격자에서 6척이 사라지면 anomaly 신호를 분류·클러스터와 함께 올린다", async () => {
    const { currentStart, previousStart } = closedBuckets();
    const prevAt = iso(previousStart + 5 * 60_000);
    const curAt = iso(currentStart + 5 * 60_000);

    const prevMain = cellFleet({ prefix: "A", count: 12, sampledAt: prevAt, lat: 25.02, lng: 55.02 });
    // A1 유조선 · A2 화물선 · A3 군함 · A4 D1분류 군함 · 나머지 기타
    prevMain[0]!.shipType = 80;
    prevMain[1]!.shipType = 70;
    prevMain[2]!.shipType = 35;
    prevMain[3]!.shipType = null;
    prevMain[3]!.category = "military";
    const curMain = prevMain.filter((v, i) => i >= 6).map((v) => ({ ...v, sampledAt: curAt })); // A7~A12만 남음 → A1~A6 사라짐
    const prevOther = cellFleet({ prefix: "B", count: 40, sampledAt: prevAt, lat: 35.02, lng: 127.02, shipType: 70 });
    const curOther = cellFleet({ prefix: "B", count: 40, sampledAt: curAt, lat: 35.02, lng: 127.02, shipType: 70 });

    mocks.getDb.mockResolvedValue(
      makeDb({ history: [...prevMain, ...prevOther, ...curMain, ...curOther] }),
    );

    const { GET } = await import("./route");
    const res = await GET(req());
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("public, s-maxage=120, stale-while-revalidate=240");

    const body = (await res.json()) as Payload;
    expect(body.ok).toBe(true);
    expect(body.status).toBe("ok");
    expect(body.reason).toBeNull();
    expect(body.receiver).toMatchObject({ healthy: true, previousTotal: 52, currentTotal: 46 });
    expect(body.previousBucket!.vessels).toBe(52);
    expect(body.currentBucket!.vessels).toBe(46);
    expect(body.grid).toEqual({ cellDeg: 10, cellsEvaluated: 2 });
    expect(body.stats).toEqual({
      anomalyCells: 1,
      watchCells: 0,
      normalCells: 1,
      coverageGapCells: 0,
      darkVessels: 6,
    });
    expect(body.count).toBe(1);

    const signal = body.signals[0]!;
    expect(signal.cellId).toBe("2:5");
    expect(signal.cellLat).toBe(25);
    expect(signal.cellLng).toBe(55);
    expect(signal.status).toBe("anomaly");
    expect(signal.darkCount).toBe(6);
    expect(signal.darkRatio).toBe(0.5);
    expect(signal.breakdown).toMatchObject({ military: 2, tanker: 1, cargo: 1, other: 2 });
    expect(signal.darkMmsiList.map((v) => v.mmsi)).toEqual([
      "A3",
      "A4",
      "A1",
      "A2",
      "A5",
      "A6",
    ]);
    expect(signal.cluster).not.toBeNull();
    expect(signal.cluster!.count).toBe(6);
    expect(signal.cluster!.lat).toBeGreaterThan(24.9);
    expect(signal.cluster!.lat).toBeLessThan(25.2);
    expect(signal.cluster!.radiusKm).toBeLessThan(15);
    expect(body.note).toContain("원인은 미확인");
  });

  it("AIS 위치 이력이 아예 없으면 지어내지 않고 insufficient_history + 빈 signals", async () => {
    mocks.getDb.mockResolvedValue(makeDb({ history: [] }));
    const { GET } = await import("./route");
    const res = await GET(req());
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("public, s-maxage=120, stale-while-revalidate=240");
    const body = (await res.json()) as Payload;
    expect(body.ok).toBe(true);
    expect(body.status).toBe("insufficient_history");
    expect(body.reason).toBe("no_history");
    expect(body.signals).toEqual([]);
    expect(body.count).toBe(0);
    expect(body.note.length).toBeGreaterThan(0);
  });

  it("직전 버킷이 없으면(이력이 한 버킷뿐) insufficient_history(no_previous_bucket)", async () => {
    const { currentStart } = closedBuckets();
    const curAt = iso(currentStart + 5 * 60_000);
    mocks.getDb.mockResolvedValue(
      makeDb({ history: cellFleet({ prefix: "A", count: 12, sampledAt: curAt, lat: 25.02, lng: 55.02 }) }),
    );
    const { GET } = await import("./route");
    const body = (await (await GET(req())).json()) as Payload;
    expect(body.status).toBe("insufficient_history");
    expect(body.reason).toBe("no_previous_bucket");
    expect(body.signals).toEqual([]);
  });

  it("\"원래 배가 없던 격자\"(직전 8척 미만이 사라짐)는 coverage_gap으로 빼고 신호로 올리지 않는다", async () => {
    const { currentStart, previousStart } = closedBuckets();
    const prevAt = iso(previousStart + 5 * 60_000);
    const curAt = iso(currentStart + 5 * 60_000);
    const tinyPrev = cellFleet({ prefix: "T", count: 3, sampledAt: prevAt, lat: 12.02, lng: 12.02 });
    const normalPrev = cellFleet({ prefix: "B", count: 10, sampledAt: prevAt, lat: 35.02, lng: 127.02 });
    const normalCur = cellFleet({ prefix: "B", count: 10, sampledAt: curAt, lat: 35.02, lng: 127.02 });

    mocks.getDb.mockResolvedValue(makeDb({ history: [...tinyPrev, ...normalPrev, ...normalCur] }));
    const { GET } = await import("./route");
    const body = (await (await GET(req())).json()) as Payload;
    expect(body.status).toBe("ok");
    expect(body.count).toBe(0);
    expect(body.signals).toEqual([]);
    expect(body.stats.coverageGapCells).toBe(1);
    expect(body.stats.normalCells).toBe(1);
    expect(body.grid.cellsEvaluated).toBe(1);
  });

  it("전역 수신은 정상이어도 격자가 25% 미만으로 무너지면 coverage_gap(수신 장애 의심)으로 둔다", async () => {
    const { currentStart, previousStart } = closedBuckets();
    const prevAt = iso(previousStart + 5 * 60_000);
    const curAt = iso(currentStart + 5 * 60_000);
    const prevMain = cellFleet({ prefix: "A", count: 12, sampledAt: prevAt, lat: 25.02, lng: 55.02 });
    const curMain = prevMain.slice(0, 2).map((v) => ({ ...v, sampledAt: curAt })); // 2/12 = 17% < 25%
    const prevOther = cellFleet({ prefix: "B", count: 40, sampledAt: prevAt, lat: 35.02, lng: 127.02 });
    const curOther = cellFleet({ prefix: "B", count: 40, sampledAt: curAt, lat: 35.02, lng: 127.02 });

    mocks.getDb.mockResolvedValue(makeDb({ history: [...prevMain, ...curMain, ...prevOther, ...curOther] }));
    const { GET } = await import("./route");
    const body = (await (await GET(req())).json()) as Payload;
    expect(body.status).toBe("ok");
    expect(body.receiver.healthy).toBe(true);
    expect(body.count).toBe(0);
    expect(body.stats.coverageGapCells).toBe(1);
    expect(body.stats.normalCells).toBe(1);
  });

  it("가장 최근 이력 버킷이 신선도 한도를 넘으면 insufficient_history(history_stale)", async () => {
    const { nowStart } = closedBuckets();
    const oldPrev = nowStart - 10 * BUCKET;
    const oldCur = nowStart - 9 * BUCKET;
    const history = [
      ...cellFleet({ prefix: "A", count: 12, sampledAt: iso(oldPrev + 5 * 60_000), lat: 25.02, lng: 55.02 }),
      ...cellFleet({ prefix: "A", count: 6, sampledAt: iso(oldCur + 5 * 60_000), lat: 25.02, lng: 55.02 }),
    ];
    mocks.getDb.mockResolvedValue(makeDb({ history }));
    const { GET } = await import("./route");
    const body = (await (await GET(req())).json()) as Payload;
    expect(body.status).toBe("insufficient_history");
    expect(body.reason).toBe("history_stale");
    expect(body.signals).toEqual([]);
    expect(body.lagMinutes).toBeGreaterThan(180);
  });

  it("이력 표를 읽지 못하면 unavailable · no-store로 답한다", async () => {
    mocks.getDb.mockResolvedValue(makeDb({ withHistoryTable: false }));
    const { GET } = await import("./route");
    const res = await GET(req());
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    const body = (await res.json()) as Payload;
    expect(body.ok).toBe(false);
    expect(body.status).toBe("unavailable");
    expect(body.reason).toBe("table_missing");
    expect(body.signals).toEqual([]);
  });

  it("같은 요청은 2분 메모리 캐시로 답한다(DB를 다시 읽지 않는다)", async () => {
    mocks.getDb.mockResolvedValue(makeDb({ history: [] }));
    const { GET } = await import("./route");
    await GET(req());
    await GET(req());
    expect(mocks.getDb).toHaveBeenCalledTimes(1);
  });

  it("minVessels를 낮추면 3척이던 격자도 판정에 들어가고, 남은 배가 없으면 여전히 coverage_gap이다", async () => {
    const { currentStart, previousStart } = closedBuckets();
    const prevAt = iso(previousStart + 5 * 60_000);
    const curAt = iso(currentStart + 5 * 60_000);
    const tinyPrev = cellFleet({ prefix: "T", count: 3, sampledAt: prevAt, lat: 12.02, lng: 12.02 });
    const normalCur = cellFleet({ prefix: "B", count: 10, sampledAt: curAt, lat: 35.02, lng: 127.02 });
    const normalPrev = cellFleet({ prefix: "B", count: 10, sampledAt: prevAt, lat: 35.02, lng: 127.02 });
    mocks.getDb.mockResolvedValue(makeDb({ history: [...tinyPrev, ...normalPrev, ...normalCur] }));

    const { GET } = await import("./route");
    const body = (await (await GET(req("?minVessels=3"))).json()) as Payload;
    expect(body.grid.cellsEvaluated).toBe(2);
    // 3척 격자가 통째로 비면 수신 확인이 없으므로 여전히 signal이 아니다
    expect(body.count).toBe(0);
    expect(body.stats.coverageGapCells).toBe(1);
  });
});
