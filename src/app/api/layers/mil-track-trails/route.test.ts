import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { drizzle } from "drizzle-orm/sqlite-proxy";
import * as schema from "@/db/schema";
import type { AppDb } from "@/db/client";
import type { MilAircraftTrack, MilShipTrack } from "@/lib/milTrackTrails";

const mocks = vi.hoisted(() => ({ getDb: vi.fn() }));

vi.mock("@/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/db")>();
  return { ...actual, getDb: mocks.getDb };
});

type AirSeed = {
  hex: string;
  callsign?: string | null;
  registration?: string | null;
  type?: string | null;
  lat: number;
  lng: number;
  sampledAt: string;
};

type ShipSeed = {
  mmsi: string;
  shipName?: string | null;
  lat: number;
  lng: number;
  sampledAt: string;
  category?: string | null;
};

type VesselSeed = { mmsi: string; category: string };

type Seed = {
  airHistory?: AirSeed[] | null;
  shipHistory?: ShipSeed[] | null;
  vessels?: VesselSeed[] | null;
};

function makeDb(seed: Seed): AppDb {
  const sqlite = new DatabaseSync(":memory:");

  if (seed.airHistory !== null) {
    sqlite.exec(`
      CREATE TABLE adsb_track_history (
        id TEXT PRIMARY KEY NOT NULL,
        hex TEXT NOT NULL,
        callsign TEXT,
        registration TEXT,
        type TEXT,
        lat REAL NOT NULL,
        lng REAL NOT NULL,
        altitude REAL,
        ground_speed REAL,
        track REAL,
        squawk TEXT,
        sampled_at TEXT NOT NULL,
        ingested_at TEXT NOT NULL
      );
    `);
    const ins = sqlite.prepare(
      `INSERT INTO adsb_track_history
        (id, hex, callsign, registration, type, lat, lng, altitude, ground_speed, track, squawk, sampled_at, ingested_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, NULL, ?, ?)`,
    );
    (seed.airHistory ?? []).forEach((h, i) => {
      ins.run(
        `${h.hex}:${h.sampledAt}:${i}`,
        h.hex,
        h.callsign ?? null,
        h.registration ?? null,
        h.type ?? null,
        h.lat,
        h.lng,
        h.sampledAt,
        h.sampledAt,
      );
    });
  }

  if (seed.shipHistory !== null) {
    sqlite.exec(`
      CREATE TABLE ais_position_history (
        id TEXT PRIMARY KEY NOT NULL,
        mmsi TEXT NOT NULL,
        ship_name TEXT,
        lat REAL NOT NULL,
        lng REAL NOT NULL,
        sog REAL,
        cog REAL,
        category TEXT,
        sampled_at TEXT NOT NULL,
        ingested_at TEXT NOT NULL
      );
    `);
    const ins = sqlite.prepare(
      `INSERT INTO ais_position_history
        (id, mmsi, ship_name, lat, lng, sog, cog, category, sampled_at, ingested_at)
       VALUES (?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?)`,
    );
    (seed.shipHistory ?? []).forEach((s, i) => {
      ins.run(
        `${s.mmsi}:${s.sampledAt}:${i}`,
        s.mmsi,
        s.shipName ?? null,
        s.lat,
        s.lng,
        s.category ?? "military",
        s.sampledAt,
        s.sampledAt,
      );
    });
  }

  if (seed.vessels !== null) {
    sqlite.exec(`
      CREATE TABLE ais_vessels (
        id TEXT PRIMARY KEY NOT NULL,
        mmsi TEXT NOT NULL,
        ship_name TEXT,
        lat REAL NOT NULL,
        lng REAL NOT NULL,
        sog REAL,
        cog REAL,
        true_heading REAL,
        ship_type INTEGER,
        ship_type_label TEXT,
        category TEXT NOT NULL DEFAULT 'other',
        provider TEXT,
        timestamp TEXT,
        ingested_at TEXT NOT NULL
      );
    `);
    const ins = sqlite.prepare(
      `INSERT INTO ais_vessels
        (id, mmsi, ship_name, lat, lng, category, ingested_at)
       VALUES (?, ?, NULL, 0, 0, ?, ?)`,
    );
    for (const v of seed.vessels ?? []) {
      ins.run(v.mmsi, v.mmsi, v.category, new Date().toISOString());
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

type TrailBody = {
  ok: boolean;
  status: string;
  generatedAt: string;
  windowHours: number;
  source: string;
  aircraft: MilAircraftTrack[];
  ships: MilShipTrack[];
  counts: { aircraft: number; aircraftPoints: number; ships: number; shipPoints: number };
  note: string | null;
  limitations: string[];
};

const NOW = Date.now();
const isoAgo = (ms: number) => new Date(NOW - ms).toISOString();
const HOUR = 3_600_000;

function req(query = ""): Request {
  return new Request(`http://localhost/api/layers/mil-track-trails${query}`);
}

describe("GET /api/layers/mil-track-trails", () => {
  beforeEach(() => {
    vi.resetModules();
    mocks.getDb.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("군용기 이력은 hex 별 트랙으로, 함정 이력은 군함 mmsi만 묶어 돌려준다", async () => {
    mocks.getDb.mockResolvedValue(
      makeDb({
        airHistory: [
          { hex: "AE0001", callsign: "RHINO01", registration: "N123AB", type: "F16", lat: 30, lng: 125, sampledAt: isoAgo(60 * 60_000) },
          { hex: "ae0001", callsign: "RHINO01", registration: "N123AB", type: "F16", lat: 30.1, lng: 125, sampledAt: isoAgo(30 * 60_000) },
          { hex: "AE0002", callsign: "TURBO02", registration: null, type: "KC-135", lat: 10, lng: 10, sampledAt: isoAgo(30 * 60_000) },
        ],
        shipHistory: [
          { mmsi: "369872000", shipName: "USS ARLEIGH BURKE", lat: 20, lng: 130, sampledAt: isoAgo(60 * 60_000), category: "military" },
          { mmsi: "369872000", shipName: "USS ARLEIGH BURKE", lat: 20.02, lng: 130, sampledAt: isoAgo(30 * 60_000), category: "military" },
          { mmsi: "412000001", shipName: "PLAN TEST", lat: 22, lng: 128, sampledAt: isoAgo(30 * 60_000), category: "military" },
          // 상선 이력 — 군함 mmsi 목록에 없으니 내려오면 안 된다
          { mmsi: "636000111", shipName: "CARGO SHIP", lat: 1, lng: 100, sampledAt: isoAgo(30 * 60_000), category: "commercial" },
        ],
        vessels: [
          { mmsi: "369872000", category: "military" },
          { mmsi: "412000001", category: "military" },
          { mmsi: "636000111", category: "commercial" },
        ],
      }),
    );

    const { GET } = await import("./route");
    const res = await GET(req());
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("public, s-maxage=120, stale-while-revalidate=240");

    const body = (await res.json()) as TrailBody;
    expect(body.ok).toBe(true);
    expect(body.status).toBe("ok");
    expect(body.windowHours).toBe(24);
    expect(body.source).toBe("d1:adsb_track_history+ais_position_history");

    expect(body.counts.aircraft).toBe(2);
    expect(body.counts.aircraftPoints).toBe(3);
    expect(body.counts.ships).toBe(2);
    expect(body.counts.shipPoints).toBe(3);

    const ae = body.aircraft.find((t) => t.hex === "ae0001")!;
    expect(ae.callsign).toBe("RHINO01");
    expect(ae.registration).toBe("N123AB");
    expect(ae.points).toHaveLength(2);
    expect(ae.points[0]!.at < ae.points[1]!.at).toBe(true);

    const usShip = body.ships.find((s) => s.mmsi === "369872000")!;
    expect(usShip.shipName).toBe("USS ARLEIGH BURKE");
    expect(usShip.points).toHaveLength(2);
    // 상선 mmsi 는 군함 목록에 없으므로 포함되지 않는다
    expect(body.ships.some((s) => s.mmsi === "636000111")).toBe(false);
  });

  it("창(hours) 밖의 이력 행은 내려 주지 않는다", async () => {
    mocks.getDb.mockResolvedValue(
      makeDb({
        airHistory: [
          { hex: "ae0100", lat: 30, lng: 125, sampledAt: isoAgo(30 * HOUR) }, // 30시간 전
          { hex: "ae0100", lat: 30.1, lng: 125, sampledAt: isoAgo(2 * HOUR) },
        ],
        shipHistory: [],
        vessels: [],
      }),
    );
    const { GET } = await import("./route");
    const body = (await (await GET(req("?hours=24"))).json()) as TrailBody;
    expect(body.aircraft).toHaveLength(1);
    expect(body.aircraft[0]!.points).toHaveLength(1);
    expect(body.aircraft[0]!.points[0]!.at).toBe(isoAgo(2 * HOUR));
  });

  it("이력 표가 없으면 no_history + 빈 목록 + no-store 다", async () => {
    mocks.getDb.mockResolvedValue(makeDb({ airHistory: null, shipHistory: null, vessels: null }));
    const { GET } = await import("./route");
    const res = await GET(req());
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    const body = (await res.json()) as TrailBody;
    expect(body.ok).toBe(false);
    expect(body.status).toBe("no_history");
    expect(body.aircraft).toEqual([]);
    expect(body.ships).toEqual([]);
    expect(body.note).toContain("0031");
  });

  it("군용기 이력 표만 있고 함정 표가 없으면 partial 로 군용기 트랙은 살린다", async () => {
    mocks.getDb.mockResolvedValue(
      makeDb({
        airHistory: [{ hex: "ae0200", lat: 30, lng: 125, sampledAt: isoAgo(60_000) }],
        shipHistory: null,
        vessels: null,
      }),
    );
    const { GET } = await import("./route");
    const body = (await (await GET(req())).json()) as TrailBody;
    expect(body.ok).toBe(true);
    expect(body.status).toBe("partial");
    expect(body.aircraft).toHaveLength(1);
    expect(body.ships).toEqual([]);
  });

  it("이력이 비어 있으면 ok · 빈 배열이다", async () => {
    mocks.getDb.mockResolvedValue(makeDb({ airHistory: [], shipHistory: [], vessels: [] }));
    const { GET } = await import("./route");
    const body = (await (await GET(req())).json()) as TrailBody;
    expect(body.ok).toBe(true);
    expect(body.status).toBe("ok");
    expect(body.counts).toEqual({ aircraft: 0, aircraftPoints: 0, ships: 0, shipPoints: 0 });
  });

  it("D1을 읽지 못하면 unavailable + no-store + 빈 목록이다", async () => {
    mocks.getDb.mockRejectedValue(new Error("D1 unavailable"));
    const { GET } = await import("./route");
    const res = await GET(req());
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    const body = (await res.json()) as TrailBody;
    expect(body.ok).toBe(false);
    expect(body.status).toBe("unavailable");
    expect(body.aircraft).toEqual([]);
    expect(body.ships).toEqual([]);
  });

  it("hours 쿼리는 1~24만 허용한다 (그 밖은 400)", async () => {
    mocks.getDb.mockResolvedValue(makeDb({ airHistory: [], shipHistory: [], vessels: [] }));
    const { GET } = await import("./route");
    const tooBig = await GET(req("?hours=999"));
    expect(tooBig.status).toBe(400);
    const zero = await GET(req("?hours=0"));
    expect(zero.status).toBe(400);
    const ok = await GET(req("?hours=6"));
    expect(ok.status).toBe(200);
    expect(((await ok.json()) as TrailBody).windowHours).toBe(6);
  });
});
