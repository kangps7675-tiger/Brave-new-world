import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { drizzle } from "drizzle-orm/sqlite-proxy";
import * as schema from "@/db/schema";
import type { AppDb } from "@/db/client";

const mocks = vi.hoisted(() => ({ getDb: vi.fn(), fetch: vi.fn() }));

vi.mock("@/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/db")>();
  return { ...actual, getDb: mocks.getDb };
});

type SeedRow = {
  id: number;
  event: string;
  metaJson?: string | null;
  createdAt: string;
};

function makeDb(seeds: SeedRow[]): AppDb {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(`
    CREATE TABLE ui_events (
      id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
      event text NOT NULL,
      meta_json text,
      viewer_mode text,
      lang text,
      created_at text NOT NULL DEFAULT (datetime('now'))
    )
  `);
  const insert = sqlite.prepare(
    `INSERT INTO ui_events (id, event, meta_json, lang, created_at) VALUES (?, ?, ?, ?, ?)`,
  );
  for (const s of seeds) insert.run(s.id, s.event, s.metaJson ?? null, "ko", s.createdAt);
  const db = drizzle(
    async (sql, params, method) => {
      const stmt = sqlite.prepare(sql);
      if (method === "run") {
        stmt.run(...(params as (string | number | null)[]));
        return { rows: [] };
      }
      const rows = stmt.all(...(params as (string | number | null)[])) as Record<string, unknown>[];
      const arrays = rows.map((row) => Object.values(row));
      if (method === "get") return { rows: arrays[0] ?? [] };
      return { rows: arrays };
    },
    { schema },
  );
  return db as unknown as AppDb;
}

const SECRET = "case-editor-secret-for-pro-funnel-test";
const hash = (ch: string) => ch.repeat(64);

function sqliteTime(msAgo: number): string {
  const d = new Date(Date.now() - msAgo);
  return d.toISOString().replace("T", " ").slice(0, 19);
}

function getRequest(headers: Record<string, string> = {}) {
  return new Request("http://localhost/api/admin/pro-funnel-stats", { headers });
}

function auth(token = SECRET) {
  return { authorization: `Bearer ${token}` };
}

const SEEDS: SeedRow[] = [
  { id: 1, event: "pro_gate_click", metaJson: JSON.stringify({ feature: "macro-desk-x", visitorHash: hash("a") }), createdAt: sqliteTime(2 * 60 * 60 * 1000) },
  { id: 2, event: "pro_gate_click", metaJson: JSON.stringify({ feature: "macro-desk-x", visitorHash: hash("a") }), createdAt: sqliteTime(60 * 60 * 1000) },
  { id: 3, event: "pro_gate_click", metaJson: JSON.stringify({ feature: "liquidity-cot", visitorHash: hash("b") }), createdAt: sqliteTime(3 * 24 * 60 * 60 * 1000) },
  { id: 4, event: "pro_free_preview_click", metaJson: JSON.stringify({ feature: "macro-desk-x", visitorHash: hash("a") }), createdAt: sqliteTime(30 * 60 * 1000) },
  { id: 5, event: "pro_earlybird_modal_open", metaJson: JSON.stringify({ mode: "waitlist", visitorHash: hash("c") }), createdAt: sqliteTime(10 * 60 * 1000) },
  { id: 6, event: "pro_checkout_click", metaJson: JSON.stringify({ mode: "checkout", visitorHash: hash("d") }), createdAt: sqliteTime(5 * 60 * 1000) },
  { id: 7, event: "pro_waitlist_submit", metaJson: JSON.stringify({ mode: "waitlist", visitorHash: hash("e") }), createdAt: sqliteTime(4 * 60 * 1000) },
  { id: 8, event: "share_view_click", metaJson: JSON.stringify({ to: "globe" }), createdAt: sqliteTime(60 * 1000) },
];

beforeEach(() => {
  vi.stubEnv("CASE_EDITOR_SECRET", SECRET);
  mocks.getDb.mockReset();
  mocks.fetch.mockReset();
  vi.stubGlobal("fetch", mocks.fetch);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("GET /api/admin/pro-funnel-stats — 인증(fail-closed)", () => {
  it("토큰이 없으면 401이고 DB를 읽지 않는다", async () => {
    mocks.getDb.mockResolvedValue(makeDb(SEEDS));
    const { GET } = await import("./route");
    const res = await GET(getRequest());
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "unauthorized" });
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(mocks.getDb).not.toHaveBeenCalled();
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it("틀린 토큰이면 401", async () => {
    mocks.getDb.mockResolvedValue(makeDb(SEEDS));
    const { GET } = await import("./route");
    const res = await GET(getRequest(auth("wrong")));
    expect(res.status).toBe(401);
    expect(mocks.getDb).not.toHaveBeenCalled();
  });

  it("CASE_EDITOR_SECRET 미설정이면 개발에서도 401 — 로컬 예외 없음", async () => {
    vi.stubEnv("CASE_EDITOR_SECRET", "");
    mocks.getDb.mockResolvedValue(makeDb(SEEDS));
    const { GET } = await import("./route");
    const res = await GET(getRequest(auth("")));
    expect(res.status).toBe(401);
    expect(mocks.getDb).not.toHaveBeenCalled();
  });

  it("쿼리 파라미터의 비밀 키는 받지 않는다", async () => {
    mocks.getDb.mockResolvedValue(makeDb(SEEDS));
    const { GET } = await import("./route");
    const res = await GET(
      new Request(`http://localhost/api/admin/pro-funnel-stats?secret=${SECRET}`),
    );
    expect(res.status).toBe(401);
    expect(mocks.getDb).not.toHaveBeenCalled();
  });
});

describe("GET /api/admin/pro-funnel-stats — 집계", () => {
  it("D1에서 pro_* 만 읽어 24h / 7d / 전체 고유 인원·총 횟수·feature 분포를 돌려준다", async () => {
    mocks.getDb.mockResolvedValue(makeDb(SEEDS));
    const { GET } = await import("./route");
    const res = await GET(getRequest(auth()));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const json = (await res.json()) as {
      ok: boolean;
      source: string;
      windows: Record<
        "24h" | "7d" | "all",
        {
          totalEvents: number;
          uniqueVisitors: number;
          events: Record<string, { totalEvents: number; uniqueVisitors: number; features: unknown[] }>;
          featureClicks: Array<Record<string, unknown>>;
        }
      >;
    };
    expect(json.ok).toBe(true);
    expect(json.source).toBe("d1");

    const w24 = json.windows["24h"];
    expect(w24.totalEvents).toBe(6); // share_view_click 제외
    expect(w24.uniqueVisitors).toBe(4); // 해시 a · c · d · e
    expect(w24.events.pro_gate_click).toMatchObject({ totalEvents: 2, uniqueVisitors: 1 });
    expect(w24.events.pro_free_preview_click).toMatchObject({ totalEvents: 1, uniqueVisitors: 1 });
    expect(w24.events.pro_earlybird_modal_open).toMatchObject({ totalEvents: 1, uniqueVisitors: 1 });
    expect(w24.events.pro_checkout_click).toMatchObject({ totalEvents: 1, uniqueVisitors: 1 });
    expect(w24.events.pro_waitlist_submit).toMatchObject({ totalEvents: 1, uniqueVisitors: 1 });
    expect(w24.featureClicks).toEqual([
      {
        feature: "macro-desk-x",
        totalEvents: 3,
        uniqueVisitors: 1,
        proGateClicks: 2,
        proFreePreviewClicks: 1,
      },
    ]);

    const w7 = json.windows["7d"];
    expect(w7.totalEvents).toBe(7);
    expect(w7.events.pro_gate_click).toMatchObject({ totalEvents: 3, uniqueVisitors: 2 });
    expect(w7.featureClicks.map((c) => c.feature)).toEqual(["macro-desk-x", "liquidity-cot"]);

    expect(json.windows.all.totalEvents).toBe(7);
    expect(json.windows.all.uniqueVisitors).toBe(5);
  });

  it("D1 바인딩이 없으면 cron 워커 /pro-funnel-stats 로 폴백해 같은 집계를 낸다", async () => {
    mocks.getDb.mockRejectedValue(new Error("no D1 binding"));
    vi.stubEnv("INGEST_CRON_SECRET", "ingest-secret");
    mocks.fetch.mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          rows: SEEDS.filter((s) => s.event.startsWith("pro_")).map((s) => ({
            id: s.id,
            event: s.event,
            metaJson: s.metaJson ?? null,
            createdAt: s.createdAt,
          })),
        }),
        { status: 200 },
      ),
    );
    const { GET } = await import("./route");
    const res = await GET(getRequest(auth()));
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      ok: boolean;
      source: string;
      windows: Record<"24h" | "7d" | "all", { totalEvents: number; uniqueVisitors: number }>;
    };
    expect(json.source).toBe("ingest-worker");
    expect(json.windows["24h"].totalEvents).toBe(6);
    expect(json.windows["24h"].uniqueVisitors).toBe(4); // a · c · d · e

    const [url, init] = mocks.fetch.mock.calls[0] as [string, { headers: Record<string, string> }];
    expect(url).toContain("/pro-funnel-stats?limit=");
    expect(init.headers.Authorization).toBe("Bearer ingest-secret");
  });

  it("D1도 워커도 실패하면 503 — 0으로 꾸며내지 않는다", async () => {
    mocks.getDb.mockRejectedValue(new Error("no D1 binding"));
    mocks.fetch.mockRejectedValue(new Error("worker down"));
    const { GET } = await import("./route");
    const res = await GET(getRequest(auth()));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ ok: false, error: "stats_unavailable" });
  });
});
