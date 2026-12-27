// @vitest-environment node
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { IngestEnv } from "./env";

const sendPush = vi.fn();
vi.mock("./push", () => ({ sendPushToSubscription: (...args: unknown[]) => sendPush(...args) }));

import {
  STAR_MAX_PER_CLIENT,
  composeStarPush,
  decideStarPush,
  listFlashStars,
  removeFlashStar,
  runStarAlerts,
  subscribeFlashStar,
} from "./starAlerts";

function makeDb() {
  const sqlite = new DatabaseSync(":memory:");
  for (const f of ["0011_push_subscriptions", "0072_flash_star_subscriptions"]) {
    sqlite.exec(readFileSync(`drizzle/${f}.sql`, "utf8"));
  }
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

const CLIENT = "a1b2c3d4e5f6a7b8c9d0e1f2";
const ENDPOINT = "https://fcm.googleapis.com/fcm/send/abc123";
const NOW = Date.parse("2026-12-27T03:00:00Z");

function seedPush(sqlite: DatabaseSync) {
  const cols = sqlite.prepare(`PRAGMA table_info(push_subscriptions)`).all() as Array<{ name: string }>;
  const names = cols.map((c) => c.name);
  const row: Record<string, unknown> = {
    endpoint: ENDPOINT,
    p256dh: "p",
    auth: "a",
    lang: "ko",
    created_at: new Date(NOW).toISOString(),
    updated_at: new Date(NOW).toISOString(),
  };
  const use = names.filter((n) => n in row);
  sqlite
    .prepare(`INSERT INTO push_subscriptions (${use.join(",")}) VALUES (${use.map(() => "?").join(",")})`)
    .run(...(use.map((n) => row[n]) as never[]));
}

function streamWith(id: string, verdict: string) {
  return {
    hero: null,
    flashHeroes: [],
    verified: [
      { id, title: "Strike hits port", pubDate: "2026-12-27T02:00:00Z", trustTier: 1, verdict: { verdict } },
    ],
    stateMedia: [],
  };
}

function envFor(db: D1Database): IngestEnv {
  return { DB: db, EMAIL_PUBLIC_BASE: "https://vg.test" } as unknown as IngestEnv;
}

function fetchOf(payload: unknown): typeof fetch {
  return (async () => new Response(JSON.stringify(payload), { status: 200 })) as unknown as typeof fetch;
}

describe("decideStarPush", () => {
  it("기준이 없으면 지금 판정을 기준으로 잡고 알리지 않는다", () => {
    expect(decideStarPush({ baseline: null, notified: -1, current: 1 })).toEqual({ action: "baseline", rank: 1 });
  });
  it("기준보다 올라가면 알린다", () => {
    expect(decideStarPush({ baseline: 1, notified: -1, current: 2 })).toEqual({ action: "push", rank: 2 });
  });
  it("같은 판정은 다시 알리지 않고, 이미 알린 순위 이하도 알리지 않는다", () => {
    expect(decideStarPush({ baseline: 1, notified: 2, current: 2 }).action).toBe("none");
    expect(decideStarPush({ baseline: 1, notified: 3, current: 2 }).action).toBe("none");
  });
  it("내려간 판정은 알리지 않는다", () => {
    expect(decideStarPush({ baseline: 2, notified: -1, current: 1 }).action).toBe("none");
  });
  it("지금 판정을 모르면 아무것도 하지 않는다", () => {
    expect(decideStarPush({ baseline: 1, notified: -1, current: null }).action).toBe("none");
  });
});

describe("composeStarPush", () => {
  it("판정이 독립 매체 수 기준이라는 말을 싣고 사실이라고 하지 않는다", () => {
    const ko = composeStarPush({ title: "항구 피격", to: "confirmed", lang: "ko" });
    expect(ko.title).toContain("확인");
    expect(ko.body).toContain("독립 매체 수로 센 판정");
    expect(ko.body).toContain("사실이라는 뜻은 아닙니다");
    const en = composeStarPush({ title: "Port hit", to: "likely", lang: "en" });
    expect(en.title).toContain("Likely");
    expect(en.body).toContain("does not say the report is true");
  });
  it("긴 제목은 자른다", () => {
    const out = composeStarPush({ title: "가".repeat(200), to: "likely", lang: "ko" });
    expect(out.body.length).toBeLessThan(200);
  });
});

describe("별표 구독", () => {
  beforeEach(() => sendPush.mockReset());

  it("푸시 구독이 없으면 거절한다", async () => {
    const { db } = makeDb();
    const res = await subscribeFlashStar(db, { clientKey: CLIENT, newsId: "n1", title: "t", pushEndpoint: ENDPOINT });
    expect(res.status).toBe(400);
  });

  it("허용하지 않은 호스트의 endpoint는 거절한다", async () => {
    const { db } = makeDb();
    const res = await subscribeFlashStar(db, {
      clientKey: CLIENT,
      newsId: "n1",
      title: "t",
      pushEndpoint: "https://evil.example.com/x",
    });
    expect(res.body.error).toBe("invalid pushEndpoint");
  });

  it("켜고 목록에서 보고 끈다", async () => {
    const { sqlite, db } = makeDb();
    seedPush(sqlite);
    const on = await subscribeFlashStar(db, { clientKey: CLIENT, newsId: "n1", title: "t", pushEndpoint: ENDPOINT }, NOW);
    expect(on.status).toBe(200);
    expect((await listFlashStars(db, CLIENT, NOW)).body.newsIds).toEqual(["n1"]);
    await removeFlashStar(db, { clientKey: CLIENT, newsId: "n1" }, NOW);
    expect((await listFlashStars(db, CLIENT, NOW)).body.newsIds).toEqual([]);
  });

  it(`별표는 ${STAR_MAX_PER_CLIENT}개까지`, async () => {
    const { sqlite, db } = makeDb();
    seedPush(sqlite);
    for (let i = 0; i < STAR_MAX_PER_CLIENT; i += 1) {
      const ok = await subscribeFlashStar(db, { clientKey: CLIENT, newsId: `n${i}`, title: "t", pushEndpoint: ENDPOINT }, NOW);
      expect(ok.status).toBe(200);
    }
    const over = await subscribeFlashStar(db, { clientKey: CLIENT, newsId: "extra", title: "t", pushEndpoint: ENDPOINT }, NOW);
    expect(over.status).toBe(409);
  });
});

describe("runStarAlerts", () => {
  beforeEach(() => sendPush.mockReset());

  async function setup() {
    const { sqlite, db } = makeDb();
    seedPush(sqlite);
    await subscribeFlashStar(db, { clientKey: CLIENT, newsId: "n1", title: "항구 피격", pushEndpoint: ENDPOINT }, NOW);
    return { sqlite, db };
  }

  it("처음에는 기준만 잡고 푸시를 보내지 않는다", async () => {
    const { db } = await setup();
    const out = await runStarAlerts(envFor(db), { now: NOW, fetchImpl: fetchOf(streamWith("n1", "solo")) });
    expect(out.baselined).toBe(1);
    expect(out.pushSent).toBe(0);
    expect(sendPush).not.toHaveBeenCalled();
  });

  it("기준보다 올라가면 푸시를 보내고, 같은 판정은 다시 보내지 않는다", async () => {
    const { db } = await setup();
    await runStarAlerts(envFor(db), { now: NOW, fetchImpl: fetchOf(streamWith("n1", "solo")) });
    sendPush.mockResolvedValue("sent");
    const up = await runStarAlerts(envFor(db), { now: NOW + 60_000, fetchImpl: fetchOf(streamWith("n1", "likely")) });
    expect(up.pushSent).toBe(1);
    expect(sendPush).toHaveBeenCalledTimes(1);
    const again = await runStarAlerts(envFor(db), { now: NOW + 120_000, fetchImpl: fetchOf(streamWith("n1", "likely")) });
    expect(again.pushSent).toBe(0);
    expect(sendPush).toHaveBeenCalledTimes(1);
  });

  it("확인까지 오르면 구독을 끈다", async () => {
    const { sqlite, db } = await setup();
    await runStarAlerts(envFor(db), { now: NOW, fetchImpl: fetchOf(streamWith("n1", "solo")) });
    sendPush.mockResolvedValue("sent");
    await runStarAlerts(envFor(db), { now: NOW + 60_000, fetchImpl: fetchOf(streamWith("n1", "confirmed")) });
    const row = sqlite.prepare(`SELECT enabled FROM flash_star_subscriptions`).get() as { enabled: number };
    expect(row.enabled).toBe(0);
  });

  it("보내지 못하면 알린 순위를 올리지 않아 다음에 다시 시도한다", async () => {
    const { sqlite, db } = await setup();
    await runStarAlerts(envFor(db), { now: NOW, fetchImpl: fetchOf(streamWith("n1", "solo")) });
    sendPush.mockResolvedValue("failed");
    const out = await runStarAlerts(envFor(db), { now: NOW + 60_000, fetchImpl: fetchOf(streamWith("n1", "likely")) });
    expect(out.failed).toBe(1);
    const row = sqlite.prepare(`SELECT notified_rank, enabled FROM flash_star_subscriptions`).get() as {
      notified_rank: number;
      enabled: number;
    };
    expect(row).toEqual({ notified_rank: -1, enabled: 1 });
  });

  it("72시간이 지난 별표는 만료한다", async () => {
    const { sqlite, db } = await setup();
    const out = await runStarAlerts(envFor(db), { now: NOW + 73 * 3_600_000, fetchImpl: fetchOf(streamWith("n1", "likely")) });
    expect(out.expired).toBe(1);
    const row = sqlite.prepare(`SELECT enabled FROM flash_star_subscriptions`).get() as { enabled: number };
    expect(row.enabled).toBe(0);
  });

  it("속보 사본을 못 받으면 아무것도 바꾸지 않는다", async () => {
    const { sqlite, db } = await setup();
    const out = await runStarAlerts(envFor(db), {
      now: NOW,
      fetchImpl: (async () => new Response("x", { status: 500 })) as unknown as typeof fetch,
    });
    expect(out.skipped).toBe("no_news");
    const row = sqlite.prepare(`SELECT baseline_rank FROM flash_star_subscriptions`).get() as { baseline_rank: number | null };
    expect(row.baseline_rank).toBeNull();
  });
});
