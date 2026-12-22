import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { drizzle } from "drizzle-orm/sqlite-proxy";
import * as schema from "@/db/schema";
import type { AppDb } from "@/db/client";
import type { BgpRoutingPayload } from "@/lib/bgpRouting";
import { BGP_COUNTRIES } from "@/lib/bgpRouting";
import { buildSilenceBoard, type SilenceDetectionPayload } from "@/lib/silenceDetection";
import { shiftIsoDate } from "@/lib/straitTransit";

const mocks = vi.hoisted(() => ({ getDb: vi.fn(), loadBgpRouting: vi.fn() }));

vi.mock("@/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/db")>();
  return { ...actual, getDb: mocks.getDb };
});

vi.mock("@/lib/bgpRouting", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/bgpRouting")>();
  return { ...actual, loadBgpRouting: mocks.loadBgpRouting };
});

type Seed = {
  aisIngestedAt?: string | null;
  adsbIngestedAt?: string | null;
  crossings?: Array<{ zoneId: string; detectedAt: string }>;
};

function makeDb(seed: Seed): AppDb {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(`
    CREATE TABLE ais_vessels (id text PRIMARY KEY, ingested_at text NOT NULL);
    CREATE TABLE adsb_aircraft (id text PRIMARY KEY, mode text NOT NULL, ingested_at text NOT NULL);
    CREATE TABLE ais_zone_crossings (
      id text PRIMARY KEY, zone_id text NOT NULL, direction text NOT NULL,
      mmsi text NOT NULL, detected_at text NOT NULL
    );
  `);
  if (seed.aisIngestedAt) {
    sqlite.prepare(`INSERT INTO ais_vessels (id, ingested_at) VALUES (?, ?)`).run("ais-1", seed.aisIngestedAt);
  }
  if (seed.adsbIngestedAt) {
    const ins = sqlite.prepare(`INSERT INTO adsb_aircraft (id, mode, ingested_at) VALUES (?, ?, ?)`);
    for (let i = 0; i < 3; i += 1) ins.run(`mil-${i}`, "mil", seed.adsbIngestedAt);
  }
  const cross = sqlite.prepare(
    `INSERT INTO ais_zone_crossings (id, zone_id, direction, mmsi, detected_at) VALUES (?, ?, ?, ?, ?)`,
  );
  (seed.crossings ?? []).forEach((c, i) => {
    cross.run(`c-${i}`, c.zoneId, "enter", `m-${i}`, c.detectedAt);
  });

  const db = drizzle(
    async (sql, params, method) => {
      const stmt = sqlite.prepare(sql);
      if (method === "run") {
        stmt.run(...(params as (string | number | null)[]));
        return { rows: [] };
      }
      // 원시 `db.all<Row>(sql)`은 필드 매핑이 없어 행 객체 배열을 그대로 돌려준다
      const rows = stmt.all(...(params as (string | number | null)[])) as Record<string, unknown>[];
      return { rows };
    },
    { schema },
  );
  return db as unknown as AppDb;
}

function portWatchJson(nowMs: number): unknown {
  const yesterday = shiftIsoDate(new Date(nowMs).toISOString().slice(0, 10), -1);
  const features: Array<{ attributes: Record<string, unknown> }> = [];
  const push = (portid: string, date: string, n: number) =>
    features.push({ attributes: { portid, date, n_total: n, n_tanker: n, n_cargo: n } });

  // 호르무즈: 최근 7일 0척, 직전 90일 80척/일 → 침묵
  for (let i = 0; i < 7; i += 1) push("chokepoint6", shiftIsoDate(yesterday, -i), 0);
  for (let i = 7; i < 97; i += 1) push("chokepoint6", shiftIsoDate(yesterday, -i), 80);
  // 수에즈: 최근 7일 80척/일, 기준선 80척/일 → 평시
  for (let i = 0; i < 7; i += 1) push("chokepoint1", shiftIsoDate(yesterday, -i), 80);
  for (let i = 7; i < 97; i += 1) push("chokepoint1", shiftIsoDate(yesterday, -i), 80);
  // 바브엘만데브: 최근 3일만 있고 기준선 없음 → 기준선 미확보
  for (let i = 0; i < 3; i += 1) push("chokepoint4", shiftIsoDate(yesterday, -i), 50);
  return { features };
}

function bgpPayload(nowMs: number): BgpRoutingPayload {
  const base = {
    observedAt: new Date(nowMs - 30 * 60_000).toISOString(),
    stepHours: 1,
    v6: 100,
    asns: 20,
    v4Step: null,
    asnsStep: null,
    v6Change24h: null,
    asnsChange24h: null,
    alerts: [],
    sourceUrl: "https://stat.ripe.net/data/country-resource-stats/data.json?resource=UA",
  };
  return {
    ok: true,
    fetchedAt: new Date(nowMs).toISOString(),
    countries: BGP_COUNTRIES.filter((c) => c.code === "UA" || c.code === "IR").map((c) => ({
      ...base,
      code: c.code,
      nameKo: c.nameKo,
      nameEn: c.nameEn,
      lat: c.lat,
      lng: c.lng,
      v4: c.code === "UA" ? 800 : 1000,
      v4Change24h: c.code === "UA" ? { delta: -400, pct: -33.3 } : { delta: -30, pct: -3 },
    })),
    failures: BGP_COUNTRIES.filter((c) => c.code !== "UA" && c.code !== "IR").map((c) => ({
      code: c.code,
      error: "upstream_http_503",
    })),
    alertCount: 0,
    thresholds: { dropPct: -2, dropMin: 25 } as BgpRoutingPayload["thresholds"],
    sourceUrl: "https://stat.ripe.net/",
    attribution: "RIPE NCC (RIPEstat)",
    commercialNote: "비상업",
  };
}

function crossingsFor(zoneId: string, nowMs: number): Array<{ zoneId: string; detectedAt: string }> {
  const out: Array<{ zoneId: string; detectedAt: string }> = [];
  // 직전 7일: 하루 20건 × 7일 = 140건 (최근 24시간 밖)
  for (let d = 1; d <= 7; d += 1) {
    for (let k = 0; k < 20; k += 1) {
      out.push({ zoneId, detectedAt: new Date(nowMs - d * 86_400_000 - (k + 1) * 60_000).toISOString() });
    }
  }
  return out;
}

describe("GET /api/layers/silence-detection", () => {
  beforeEach(() => {
    vi.resetModules();
    mocks.getDb.mockReset();
    mocks.loadBgpRouting.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("상류 403이면 모든 신호가 수집 상태 확인 불가로 제외되고 침묵 관측은 0건이다", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("forbidden", { status: 403 }));
    vi.stubGlobal("fetch", fetchMock);
    mocks.loadBgpRouting.mockResolvedValue(null);
    mocks.getDb.mockRejectedValue(new Error("D1 unavailable"));

    const { GET } = await import("./route");
    const res = await GET();
    expect(res.status).toBe(200);
    const body = (await res.json()) as SilenceDetectionPayload;
    expect(body.ok).toBe(true);
    expect(body.signals.length).toBe(22);
    expect(body.signals.every((s) => s.feedState !== "ok")).toBe(true);

    const board = buildSilenceBoard(body.signals, Date.now());
    expect(board.observed).toHaveLength(0);
    expect(board.allExcluded).toBe(true);
    expect(board.counts.excluded).toBe(22);
  });

  it("정상 응답이면 침묵·평시·기준선 미확보·제외를 갈라서 만든다", async () => {
    const nowMs = Date.now();
    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      if (String(url).includes("arcgis.com")) {
        return new Response(JSON.stringify(portWatchJson(nowMs)), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response("unexpected", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);
    mocks.loadBgpRouting.mockResolvedValue(bgpPayload(nowMs));

    const fresh = new Date(nowMs - 5 * 60_000).toISOString();
    mocks.getDb.mockResolvedValue(
      makeDb({
        aisIngestedAt: fresh,
        adsbIngestedAt: fresh,
        crossings: [
          ...crossingsFor("hormuz", nowMs), // 최근 24시간 0건 → 침묵
          ...crossingsFor("suez", nowMs),
          ...Array.from({ length: 20 }, (_, k) => ({
            zoneId: "suez",
            detectedAt: new Date(nowMs - (k + 1) * 60_000).toISOString(),
          })), // 최근 24시간 20건 (평시 20/일) → 평시
          { zoneId: "taiwan-strait", detectedAt: new Date(nowMs - 2 * 86_400_000).toISOString() },
          { zoneId: "taiwan-strait", detectedAt: new Date(nowMs - 3 * 86_400_000).toISOString() },
        ],
      }),
    );

    const { GET } = await import("./route");
    const res = await GET();
    expect(res.headers.get("cache-control")).toBe("public, s-maxage=120, stale-while-revalidate=240");
    const body = (await res.json()) as SilenceDetectionPayload;
    expect(body.ok).toBe(true);
    expect(body.signals).toHaveLength(22);

    const board = buildSilenceBoard(body.signals, nowMs);
    const byId = new Map(board.signals.map((v) => [v.id, v]));

    expect(byId.get("strait:hormuz")!.verdict).toBe("silence");
    expect(byId.get("strait:suez")!.verdict).toBe("normal");
    expect(byId.get("strait:bab-el-mandeb")!.verdict).toBe("baseline_missing");
    expect(byId.get("strait:malacca")!.verdict).toBe("excluded_unavailable");

    expect(byId.get("ais:hormuz")!.verdict).toBe("silence");
    expect(byId.get("ais:suez")!.verdict).toBe("normal");
    expect(byId.get("ais:taiwan-strait")!.verdict).toBe("baseline_missing");
    // 기준선 미확보·제외는 침묵 관측으로 세지 않는다
    expect(byId.get("adsb:mil")!.verdict).toBe("baseline_missing");

    expect(byId.get("bgp:UA:v4")!.verdict).toBe("silence");
    expect(byId.get("bgp:IR:v4")!.verdict).toBe("normal");
    expect(byId.get("bgp:TW:v4")!.verdict).toBe("excluded_unavailable");

    expect(board.observed.map((v) => v.id).sort()).toEqual(["ais:hormuz", "bgp:UA:v4", "strait:hormuz"]);
    // 상류 실패 해협·BGP 미수신 국가는 제외 줄에만 있다
    for (const id of ["strait:malacca", "bgp:TW:v4", "bgp:RU:v4", "bgp:PS:v4", "bgp:IL:v4"]) {
      expect(byId.get(id)!.verdict).toBe("excluded_unavailable");
    }
    for (const v of board.observed) {
      expect(v.statusLabel.ko).toBe("평시 대비 신호 급감/미수신 관측 — 원인 미확인(장비·AIS 끔·통신 차단 등)");
      expect(v.lastSeenAt).not.toBeNull();
    }
  });
});
