import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { drizzle } from "drizzle-orm/sqlite-proxy";
import * as schema from "@/db/schema";
import type { AppDb } from "@/db/client";
import type { RacetrackPatternsLayerPayload } from "./route";

const mocks = vi.hoisted(() => ({ getDb: vi.fn() }));

vi.mock("@/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/db")>();
  return { ...actual, getDb: mocks.getDb };
});

type HistorySeed = {
  hex: string;
  callsign: string | null;
  type: string | null;
  lat: number;
  lng: number;
  altitude: number | null;
  track: number | null;
  sampledAt: string;
};

function makeDb(seed: { history?: HistorySeed[] | null }): AppDb {
  const sqlite = new DatabaseSync(":memory:");
  if (seed.history !== null) {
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
       VALUES (?, ?, ?, NULL, ?, ?, ?, ?, NULL, ?, NULL, ?, ?)`,
    );
    (seed.history ?? []).forEach((h, i) => {
      ins.run(
        `${h.hex}:${h.sampledAt}:${i}`,
        h.hex,
        h.callsign,
        h.type,
        h.lat,
        h.lng,
        h.altitude,
        h.track,
        h.sampledAt,
        h.sampledAt,
      );
    });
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

const CENTER = { lat: 35, lng: 127 };
const KM_PER_DEG_LAT = 111.32;

function orbitRows(opts: {
  hex: string;
  callsign?: string | null;
  type?: string | null;
  count?: number;
  loops?: number;
  radiusKm?: number;
  altitude?: number | null;
  stepMinutes?: number;
  startMs?: number;
}): HistorySeed[] {
  const count = opts.count ?? 12;
  const loops = opts.loops ?? 2;
  const radiusKm = opts.radiusKm ?? 25;
  const altitude = opts.altitude === undefined ? 25_000 : opts.altitude;
  const stepMinutes = opts.stepMinutes ?? 30;
  const startMs = opts.startMs ?? Date.now() - (count - 1) * stepMinutes * 60_000 - 60_000;
  const kmPerDegLng = KM_PER_DEG_LAT * Math.cos((CENTER.lat * Math.PI) / 180);
  const rows: HistorySeed[] = [];
  for (let i = 0; i < count; i += 1) {
    const theta = ((i / (count - 1)) * loops * 360 * Math.PI) / 180;
    rows.push({
      hex: opts.hex,
      callsign: opts.callsign ?? "TANKER01",
      type: opts.type ?? "KC-135",
      lat: CENTER.lat + (radiusKm / KM_PER_DEG_LAT) * Math.cos(theta),
      lng: CENTER.lng + (radiusKm / kmPerDegLng) * Math.sin(theta),
      altitude,
      track: null,
      sampledAt: new Date(startMs + i * stepMinutes * 60_000).toISOString(),
    });
  }
  return rows;
}

function straightRows(hex: string, count = 12): HistorySeed[] {
  const startMs = Date.now() - (count - 1) * 30 * 60_000 - 60_000;
  const kmPerDegLng = KM_PER_DEG_LAT * Math.cos((CENTER.lat * Math.PI) / 180);
  return Array.from({ length: count }, (_, i) => ({
    hex,
    callsign: "CIVIL01",
    type: "A320",
    lat: CENTER.lat,
    lng: CENTER.lng + ((i - (count - 1) / 2) * 10) / kmPerDegLng,
    altitude: 30_000,
    track: 90,
    sampledAt: new Date(startMs + i * 30 * 60_000).toISOString(),
  }));
}

function req(query = ""): Request {
  return new Request(`http://localhost/api/layers/racetrack-patterns${query}`);
}

describe("GET /api/layers/racetrack-patterns", () => {
  beforeEach(() => {
    vi.resetModules();
    mocks.getDb.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("D1 항적 이력에서 원형 체공 기체만 골라 observed_orbit으로 돌려준다", async () => {
    mocks.getDb.mockResolvedValue(
      makeDb({
        history: [
          ...orbitRows({ hex: "AE1111", callsign: "TANKER01", type: "KC-135" }),
          ...straightRows("CIV2222"),
          ...orbitRows({ hex: "LOW3333", altitude: 2_500 }), // 저고도 공항 장주
          ...orbitRows({ hex: "FEW4444", count: 5 }), // 점 5개 — 후보에서 빠진다
        ],
      }),
    );

    const { GET } = await import("./route");
    const res = await GET(req());
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("public, s-maxage=120, stale-while-revalidate=240");

    const body = (await res.json()) as RacetrackPatternsLayerPayload;
    expect(body.ok).toBe(true);
    expect(body.status).toBe("ok");
    expect(body.count).toBe(1);
    expect(body.patterns).toHaveLength(1);
    const p = body.patterns[0]!;
    expect(p.aircraftId).toBe("AE1111");
    expect(p.callsign).toBe("TANKER01");
    expect(p.type).toBe("KC-135");
    expect(p.confidence).toBe("observed_orbit");
    expect(p.cumulativeTurnDeg).toBeGreaterThanOrEqual(540);
    expect(p.pointCount).toBe(12);
    expect(p.durationMinutes).toBe(330);
    expect(p.radiusKm).toBeGreaterThan(20);
    expect(p.radiusKm).toBeLessThan(35);
    expect(body.aircraftRead).toBe(3);
    expect(body.pointsRead).toBe(36);
    expect(body.thresholds.minPoints).toBe(6);
    expect(body.thresholds.minAltitudeFt).toBe(8_000);
    expect(body.coverage).toContain("30분 버킷");
  });

  it("항적 이력 표가 없으면 no_track_history + 빈 목록이다", async () => {
    mocks.getDb.mockResolvedValue(makeDb({ history: null }));
    const { GET } = await import("./route");
    const res = await GET(req());
    expect(res.status).toBe(200);
    const body = (await res.json()) as RacetrackPatternsLayerPayload;
    expect(body.ok).toBe(true);
    expect(body.status).toBe("no_track_history");
    expect(body.patterns).toEqual([]);
    expect(body.count).toBe(0);
    expect(body.note).toContain("adsb_track_history");
  });

  it("최근 창에 6점 이상 관측된 기체가 없으면 no_track_history다", async () => {
    mocks.getDb.mockResolvedValue(makeDb({ history: orbitRows({ hex: "FEW4444", count: 5 }) }));
    const { GET } = await import("./route");
    const body = (await (await GET(req())).json()) as RacetrackPatternsLayerPayload;
    expect(body.ok).toBe(true);
    expect(body.status).toBe("no_track_history");
    expect(body.count).toBe(0);
    expect(body.patterns).toEqual([]);
  });

  it("D1을 읽지 못하면 unavailable + no-store + 빈 목록이다", async () => {
    mocks.getDb.mockRejectedValue(new Error("D1 unavailable"));
    const { GET } = await import("./route");
    const res = await GET(req());
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    const body = (await res.json()) as RacetrackPatternsLayerPayload;
    expect(body.ok).toBe(false);
    expect(body.status).toBe("unavailable");
    expect(body.count).toBe(0);
    expect(body.patterns).toEqual([]);
  });

  it("windowHours 쿼리를 1~24로 제한한다", async () => {
    mocks.getDb.mockResolvedValue(makeDb({ history: [] }));
    const { GET } = await import("./route");
    const body = (await (await GET(req("?windowHours=999"))).json()) as RacetrackPatternsLayerPayload;
    expect(body.windowHours).toBe(24);
    const fallback = (await (await GET(req("?windowHours=abc"))).json()) as RacetrackPatternsLayerPayload;
    expect(fallback.windowHours).toBe(6);
  });
});
