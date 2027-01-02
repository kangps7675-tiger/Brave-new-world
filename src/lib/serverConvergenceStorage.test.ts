
import { readFileSync } from "node:fs";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { SQLiteSyncDialect } from "drizzle-orm/sqlite-core";
import type { SQL } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  __resetConvergenceScoringCacheForTests,
  __resetConvergenceScoringTableReadyForTests,
  loadConvergenceAccuracy,
  recordConvergenceAlerts,
} from "./convergenceScoringStore";
import { parseConvergenceAlertReport, type ConvergenceAlertRecord } from "./convergenceAlertReport";
import { PRECONFLICT_FLASHPOINTS } from "./preConflictConvergence";

const mocks = vi.hoisted(() => ({ getDb: vi.fn() }));
vi.mock("@/db", () => ({ getDb: mocks.getDb }));

const NOW = Date.parse("2026-12-26T12:00:00Z");
const dialect = new SQLiteSyncDialect();
let db: DatabaseSync;

function alert(at = NOW): ConvergenceAlertRecord {
  const parsed = parseConvergenceAlertReport({
    flashpointId: PRECONFLICT_FLASHPOINTS[0]!.id,
    triggeredAt: at,
    axisCount: 3,
    axes: ["a", "b", "c"],
  }, 0, at);
  if (!("record" in parsed)) throw new Error(parsed.reason);
  return { ...parsed.record, id: "server:" + parsed.record.id };
}

beforeEach(() => {
  db = new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("../../drizzle/0071_convergence_alert_accuracy.sql", import.meta.url), "utf8"));
  db.exec(readFileSync(new URL("../../drizzle/0073_convergence_server_alert_accuracy.sql", import.meta.url), "utf8"));
  mocks.getDb.mockResolvedValue({
    run: async (query: SQL) => {
      const q = dialect.sqlToQuery(query);
      const r = db.prepare(q.sql).run(...(q.params as SQLInputValue[]));
      return { meta: { changes: Number(r.changes) } };
    },
    all: async (query: SQL) => {
      const q = dialect.sqlToQuery(query);
      return db.prepare(q.sql).all(...(q.params as SQLInputValue[]));
    },
  });
  __resetConvergenceScoringCacheForTests();
  __resetConvergenceScoringTableReadyForTests();
});
afterEach(() => db.close());

describe("server convergence storage", () => {
  it("기존 브라우저 기록을 보존하고 공개 적중률에서는 서버 기록만 읽는다", async () => {
    const fp = PRECONFLICT_FLASHPOINTS[0]!;
    db.prepare(
      "INSERT INTO convergence_alert_records (id, flashpoint_id, triggered_at, center_lat, center_lng, axes_json, axis_count, tier, algo_version, recorded_at, outcome) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    ).run("legacy:1", fp.id, NOW - 1000, fp.lat, fp.lng, '["a","b","c"]', 3, "elevated", "old", new Date(NOW).toISOString(), "hit");
    const legacy = db.prepare("SELECT * FROM convergence_alert_records").all();

    const empty = await loadConvergenceAccuracy({ now: NOW });
    expect(empty.ok).toBe(true);
    expect(empty.status).toBe("collecting");

    expect(await recordConvergenceAlerts([alert()], NOW)).toEqual({ inserted: 1, skipped: 0, failed: 0 });
    const payload = await loadConvergenceAccuracy({ now: NOW, bypassCache: true });
    expect(payload.ok).toBe(true);
    expect(payload.recent).toHaveLength(1);
    expect(payload.recent[0]!.id).toMatch(/^server:/);
    expect(db.prepare("SELECT * FROM convergence_alert_records").all()).toEqual(legacy);
  });

  it("구간이 바뀌어도 같은 화약고의 경보는 6시간 동안 중복 저장하지 않는다", async () => {
    expect((await recordConvergenceAlerts([alert(NOW)], NOW)).inserted).toBe(1);
    const next = NOW + 60 * 60_000;
    expect(await recordConvergenceAlerts([alert(next)], next)).toEqual({ inserted: 0, skipped: 1, failed: 0 });
    const later = NOW + 6 * 60 * 60_000;
    expect((await recordConvergenceAlerts([alert(later)], later)).inserted).toBe(1);
    expect(db.prepare("SELECT COUNT(*) AS n FROM convergence_server_alert_records").get()).toMatchObject({ n: 2 });
  });
});
