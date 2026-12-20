// @vitest-environment node
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";
import { readLeadTimeRecord } from "./leadTimeRecord";
import { recordLeadTimeScan } from "./retroactiveFollowups";
import { marketFollowupEntry } from "../../../src/lib/retroactiveFollowup";

/**
 * cron 워커의 공개 선행 적중 기록 조회 — 실제 SQLite에 0062 마이그레이션을 걸어 확인한다.
 *
 * 핵심 계약
 *  - `fired_at`·`fired_news_json` 이 있는 줄만 읽는다(대기 중 신호는 0건으로 남는다).
 *  - 같은 `watch_id` 가 구독자 수만큼 쌓여도 한 건으로 센다.
 *  - 응답 어디에도 client_key·push_endpoint·행 id 가 나가지 않는다.
 *  - 표가 없으면 「0건」이 아니라 throw — 라우트가 503 unavailable 로 답한다.
 */

const T0 = Date.parse("2026-12-20T00:00:00Z");
const MIN = 60_000;

function makeDb() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(readFileSync("drizzle/0062_retroactive_followup_watches.sql", "utf8"));
  sqlite.exec(readFileSync("drizzle/0065_lead_time_scan_state.sql", "utf8"));
  const db = {
    prepare(sql: string) {
      let params: unknown[] = [];
      const stmt = {
        bind(...args: unknown[]) {
          params = args;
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
  };
  return { sqlite, db: db as unknown as D1Database };
}

function entryFor(at: number, marketId = "0xmarket1") {
  return marketFollowupEntry({
    market: {
      id: marketId,
      question: "Will the Strait of Hormuz close before January?",
      eventTitle: "Hormuz closure",
      tags: "geopolitics",
      url: "https://polymarket.com/event/hormuz",
    },
    direction: "spike",
    delta: 0.082,
    at,
  });
}

function insertWatch(
  sqlite: DatabaseSync,
  opts: {
    clientKey: string;
    watchId: string;
    entry: ReturnType<typeof entryFor>;
    firedAt: string | null;
    news?: Record<string, unknown> | null;
    endpoint?: string;
  },
) {
  sqlite
    .prepare(
      `INSERT INTO retroactive_followup_watches
         (id, client_key, watch_id, watch_json, push_endpoint, lang, enabled, fired_at, fired_news_json, expires_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'ko', 1, ?, ?, ?, ?, ?)`,
    )
    .run(
      `${opts.clientKey.slice(0, 24)}:${opts.watchId}`,
      opts.clientKey,
      opts.watchId,
      JSON.stringify(opts.entry),
      opts.endpoint ?? `https://fcm.googleapis.com/fcm/send/${opts.clientKey}`,
      opts.firedAt,
      opts.news ? JSON.stringify(opts.news) : null,
      new Date(T0 + 12 * 60 * MIN).toISOString(),
      new Date(T0).toISOString(),
      new Date(T0).toISOString(),
    );
}

function news(at: number, title = "Hormuz traffic halted after warnings") {
  return {
    id: "news-1",
    title,
    text: title,
    at,
    source: "Reuters",
    url: "https://example.com/news-1",
    publishedAt: new Date(at).toISOString(),
  };
}

describe("readLeadTimeRecord — D1 발동 줄 조회", () => {
  let sqlite: DatabaseSync;
  let db: D1Database;

  beforeEach(() => {
    const made = makeDb();
    sqlite = made.sqlite;
    db = made.db;
  });

  it("발동한 줄만 읽고, 같은 신호의 구독자 중복을 걷어내고, 개인정보를 내보내지 않는다", async () => {
    const entry = entryFor(T0);
    const watchId = entry.id;
    const clientA = "CLIENTKEY_AAAAAAAAAAAAAAAAAAAA";
    const clientB = "CLIENTKEY_BBBBBBBBBBBBBBBBBBBB";
    const endpointA = "https://fcm.googleapis.com/fcm/send/SECRET_ENDPOINT_A";

    // 같은 신호가 구독자 두 명에게서 발동 — 한 건으로 센다
    insertWatch(sqlite, {
      clientKey: clientA,
      watchId,
      entry,
      firedAt: new Date(T0 + 15 * MIN).toISOString(),
      news: news(T0 + 12 * MIN),
      endpoint: endpointA,
    });
    insertWatch(sqlite, {
      clientKey: clientB,
      watchId,
      entry,
      firedAt: new Date(T0 + 18 * MIN).toISOString(),
      news: news(T0 + 12 * MIN),
    });
    // 대기 중(pending) 줄은 읽지 않는다
    insertWatch(sqlite, {
      clientKey: "CLIENTKEY_CCCCCCCCCCCCCCCCCCCC",
      watchId: "market:0xpending:1",
      entry: entryFor(T0 + 5 * MIN, "0xpending"),
      firedAt: null,
      news: null,
    });

    const payload = await readLeadTimeRecord(db, { limit: 10, now: T0 + 60 * MIN });
    expect(payload.ok).toBe(true);
    expect(payload.status).toBe("live");
    expect(payload.total).toBe(1);
    expect(payload.cases).toHaveLength(1);
    expect(payload.cases[0]!.leadMinutes).toBe(12);
    expect(payload.cases[0]!.matchedNewsAt).toBe(T0 + 12 * MIN);
    expect(payload.cases[0]!.signalAt).toBe(T0);
    expect(payload.cases[0]!.detectedAt).toBe(T0 + 15 * MIN);
    expect(payload.summary.verifiedCount).toBe(1);
    expect(payload.summary.averageLeadMinutes).toBe(12);

    const json = JSON.stringify(payload);
    expect(json).not.toContain(clientA);
    expect(json).not.toContain(clientB);
    expect(json).not.toContain("SECRET_ENDPOINT_A");
    expect(json).not.toContain("fcm.googleapis.com");
    expect(json).not.toContain("client_key");
    expect(json).not.toContain("push_endpoint");
  });

  it("발동 줄이 없으면 0건 수집 중(collecting)으로 답한다", async () => {
    insertWatch(sqlite, {
      clientKey: "CLIENTKEY_DDDDDDDDDDDDDDDDDDDD",
      watchId: "market:0xpending:2",
      entry: entryFor(T0, "0xpending"),
      firedAt: null,
      news: null,
    });
    const payload = await readLeadTimeRecord(db, { limit: 10, now: T0 + 60 * MIN });
    expect(payload.ok).toBe(true);
    expect(payload.status).toBe("collecting");
    expect(payload.total).toBe(0);
    expect(payload.cases).toEqual([]);
    expect(payload.summary.verifiedCount).toBe(0);
    expect(payload.summary.averageLeadMinutes).toBeNull();
  });

  it("여러 신호의 선행 시차로 평균을 내고 limit 로 목록만 자른다", async () => {
    const signals = [
      { id: "0xs1", ledger: 10 },
      { id: "0xs2", ledger: 30 },
      { id: "0xs3", ledger: 20 },
    ];
    for (const s of signals) {
      const entry = entryFor(T0 + s.ledger * MIN, s.id);
      insertWatch(sqlite, {
        clientKey: `CLIENTKEY_${s.id}`.padEnd(24, "X"),
        watchId: entry.id,
        entry,
        firedAt: new Date(T0 + s.ledger * 2 * MIN + 2 * MIN).toISOString(),
        news: news(T0 + s.ledger * 2 * MIN),
      });
    }
    const payload = await readLeadTimeRecord(db, { limit: 2, now: T0 + 120 * MIN });
    expect(payload.total).toBe(3);
    expect(payload.cases).toHaveLength(2);
    expect(payload.summary.verifiedCount).toBe(3);
    expect(payload.summary.averageLeadMinutes).toBe(20);
  });

  it("표가 없으면 0건이 아니라 오류를 던진다(라우트가 503 unavailable 로 답한다)", async () => {
    const bare = new DatabaseSync(":memory:");
    const bareDb = {
      prepare(sql: string) {
        const stmt = {
          bind() {
            return stmt;
          },
          async all() {
            return { results: bare.prepare(sql).all() };
          },
        };
        return stmt;
      },
    } as unknown as D1Database;
    await expect(readLeadTimeRecord(bareDb, { limit: 10, now: T0 })).rejects.toThrow();
  });

  it("감시 중인 고유 선행신호 수(activeWatches)는 구독자 중복·만료·발동 줄을 걷어낸다", async () => {
    const entryA = entryFor(T0, "0xw1");
    const entryB = entryFor(T0, "0xw2");
    // 같은 신호를 구독자 둘이 기다린다 → 한 건
    insertWatch(sqlite, { clientKey: "CLIENTKEY_AAAAAAAAAAAAAAAAAAAA", watchId: entryA.id, entry: entryA, firedAt: null, news: null });
    insertWatch(sqlite, { clientKey: "CLIENTKEY_BBBBBBBBBBBBBBBBBBBB", watchId: entryA.id, entry: entryA, firedAt: null, news: null });
    insertWatch(sqlite, { clientKey: "CLIENTKEY_CCCCCCCCCCCCCCCCCCCC", watchId: entryB.id, entry: entryB, firedAt: null, news: null });
    // 이미 발동한 신호는 감시 중이 아니다
    const fired = entryFor(T0, "0xfired");
    insertWatch(sqlite, {
      clientKey: "CLIENTKEY_DDDDDDDDDDDDDDDDDDDD",
      watchId: fired.id,
      entry: fired,
      firedAt: new Date(T0 + 15 * MIN).toISOString(),
      news: news(T0 + 12 * MIN),
    });

    const payload = await readLeadTimeRecord(db, { limit: 10, now: T0 + 60 * MIN });
    expect(payload.ok).toBe(true);
    expect(payload.loop?.activeWatches).toBe(2);
    expect(payload.loop?.scanIntervalMinutes).toBe(5);
    expect(payload.loop?.lastScanAt).toBeNull(); // 아직 크론이 기록하지 않았다
    expect(payload.baseline?.state).toBe("unavailable"); // 0064 표 없음

    // 만료 시각을 지나면 감시 중에서 빠진다
    sqlite.prepare(`UPDATE retroactive_followup_watches SET expires_at = ? WHERE watch_id = ?`).run(
      new Date(T0 + 61 * MIN).toISOString(),
      entryB.id,
    );
    const later = await readLeadTimeRecord(db, { limit: 10, now: T0 + 62 * MIN });
    expect(later.loop?.activeWatches).toBe(1);

    // 응답 어디에도 개인정보가 없다
    const json = JSON.stringify(later);
    expect(json).not.toContain("CLIENTKEY_");
    expect(json).not.toContain("fcm.googleapis.com");
    expect(json).not.toContain("client_key");
    expect(json).not.toContain("push_endpoint");
  });

  it("크론이 스캔 시각을 남기면 lastScanAt 으로 돌려주고, 표가 없어도 크론은 멈추지 않는다", async () => {
    await recordLeadTimeScan(db, T0 + 55 * MIN);
    const payload = await readLeadTimeRecord(db, { limit: 10, now: T0 + 60 * MIN });
    expect(payload.loop?.lastScanAt).toBe(new Date(T0 + 55 * MIN).toISOString());
    // 같은 줄을 덮어쓴다
    await recordLeadTimeScan(db, T0 + 60 * MIN);
    const second = await readLeadTimeRecord(db, { limit: 10, now: T0 + 61 * MIN });
    expect(second.loop?.lastScanAt).toBe(new Date(T0 + 60 * MIN).toISOString());

    // 0065 표가 없는 DB에서도 던지지 않는다
    const bare = new DatabaseSync(":memory:");
    const bareDb = {
      prepare(sql: string) {
        const stmt = {
          bind() {
            return stmt;
          },
          async run() {
            return bare.prepare(sql).run();
          },
        };
        return stmt;
      },
    } as unknown as D1Database;
    await expect(recordLeadTimeScan(bareDb, T0)).resolves.toBeUndefined();
  });

  it("기준선 표가 있으면 적재 상태(rows·metrics·latestDay·state)를 함께 돌려준다", async () => {
    sqlite.exec(readFileSync("drizzle/0064_signal_baseline_daily.sql", "utf8"));
    sqlite
      .prepare(`INSERT INTO signal_baseline_daily (metric, day, value, updated_at) VALUES (?, ?, ?, ?)`)
      .run("thermal_frp:a", "2026-12-19", 12.5, "2026-12-19T23:00:00Z");
    sqlite
      .prepare(`INSERT INTO signal_baseline_daily (metric, day, value, updated_at) VALUES (?, ?, ?, ?)`)
      .run("thermal_frp:b", "2026-12-19", 3.2, "2026-12-19T23:00:00Z");
    sqlite
      .prepare(`INSERT INTO signal_baseline_daily (metric, day, value, updated_at) VALUES (?, ?, ?, ?)`)
      .run("thermal_frp:a", "2026-12-18", 9.1, "2026-12-18T23:00:00Z");

    const payload = await readLeadTimeRecord(db, { limit: 10, now: Date.parse("2026-12-20T06:00:00Z") });
    expect(payload.baseline).toEqual({
      state: "active",
      rows: 3,
      metrics: 2,
      firstDay: "2026-12-18",
      latestDay: "2026-12-19",
      lastWrittenAt: "2026-12-19T23:00:00Z",
    });

    // 적재가 오래되면 stale
    const old = await readLeadTimeRecord(db, { limit: 10, now: Date.parse("2026-12-25T06:00:00Z") });
    expect(old.baseline?.state).toBe("stale");
  });

  it("기준선 표가 있고 0행이면 collecting 이다", async () => {
    sqlite.exec(readFileSync("drizzle/0064_signal_baseline_daily.sql", "utf8"));
    const payload = await readLeadTimeRecord(db, { limit: 10, now: T0 + 60 * MIN });
    expect(payload.baseline?.state).toBe("collecting");
    expect(payload.baseline?.rows).toBe(0);
  });
});
