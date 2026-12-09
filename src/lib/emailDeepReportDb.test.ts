// @vitest-environment node
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  changeDeepCategories,
  confirmEmail,
  subscribeEmail,
  unsubscribeEmail,
} from "../../workers/cron-ingest/src/emailSub";

/** D1 흉내 — 실제 SQLite에 마이그레이션을 그대로 적용해, 해지가 서로를 건드리지 않는지 진짜 SQL로 확인한다. */
function makeDb() {
  const sqlite = new DatabaseSync(":memory:");
  for (const f of ["0034_email_subscribers", "0046_email_subscriber_country", "0050_email_deep_report"]) {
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
      };
      return stmt;
    },
  };
  return { sqlite, db: db as unknown as D1Database };
}

const env = (db: D1Database) =>
  ({ DB: db, RESEND_API_KEY: "k", EMAIL_FROM: "a@b.test", EMAIL_PUBLIC_BASE: "https://w.test" }) as never;
const req = () => new Request("https://w.test/email/subscribe");

let mails: { to: string[]; text: string }[] = [];
beforeEach(() => {
  mails = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init: { body: string }) => {
      mails.push(JSON.parse(init.body));
      return new Response("{}", { status: 200 });
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

function tokenFromLastMail(): string {
  return mails[mails.length - 1]!.text.match(/token=([a-f0-9]{64})/)![1]!;
}

async function signUp(db: D1Database, email: string, deep: boolean, cats: string[] = []) {
  const res = await subscribeEmail(env(db), { email, consent: true, lang: "ko", deepReport: deep, deepCategories: cats }, req());
  expect(res.status).toBe(200);
  return confirmEmail(db, tokenFromLastMail());
}

describe("심층 보고서 신청·해지", () => {
  it("심층 보고서는 분야를 하나도 안 고르면 신청되지 않는다", async () => {
    const { db } = makeDb();
    const res = await subscribeEmail(env(db), { email: "a@x.test", consent: true, deepReport: true, deepCategories: [] }, req());
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("categories_required");
    expect(mails).toHaveLength(0);
  });

  it("확인 링크를 누르면 고른 분야와 심층 해지 열쇠가 생긴다", async () => {
    const { db, sqlite } = makeDb();
    const done = await signUp(db, "a@x.test", true, ["nuclear", "bogus", "diplomacy"]);
    expect(done.deepToken).toMatch(/^[a-f0-9]{64}$/);
    expect(done.deepCategories).toEqual(["diplomacy", "nuclear"]);
    const row = sqlite.prepare("SELECT status, deep_report, deep_categories FROM email_subscribers").get() as Record<string, unknown>;
    expect(row).toMatchObject({ status: "active", deep_report: 1, deep_categories: "diplomacy,nuclear" });
  });

  it("심층 해지 링크는 심층만, 일간 해지 링크는 일간만 멈춘다", async () => {
    const { db, sqlite } = makeDb();
    const done = await signUp(db, "a@x.test", true, ["military"]);

    const deepOff = await unsubscribeEmail(db, done.deepToken!);
    expect(deepOff).toMatchObject({ state: "unsubscribed", kind: "deep" });
    let row = sqlite.prepare("SELECT status, deep_report, deep_categories FROM email_subscribers").get() as Record<string, unknown>;
    expect(row).toMatchObject({ status: "active", deep_report: 0, deep_categories: "" });

    const done2 = await signUp(db, "b@x.test", true, ["military"]);
    const dailyOff = await unsubscribeEmail(db, done2.unsubToken!);
    expect(dailyOff).toMatchObject({ state: "unsubscribed", kind: "daily" });
    row = sqlite.prepare("SELECT status, deep_report, deep_categories FROM email_subscribers WHERE email='b@x.test'").get() as Record<string, unknown>;
    expect(row).toMatchObject({ status: "unsubscribed", deep_report: 1, deep_categories: "military" });
  });

  it("분야를 바꿀 수 있고, 다 끄는 저장은 거절한다", async () => {
    const { db, sqlite } = makeDb();
    const done = await signUp(db, "a@x.test", true, ["military"]);
    const saved = await changeDeepCategories(db, done.deepToken!, ["politics", "nuclear"]);
    expect(saved.state).toBe("saved");
    expect(saved.categories).toEqual(["nuclear", "politics"]);
    const empty = await changeDeepCategories(db, done.deepToken!, []);
    expect(empty.state).toBe("empty");
    const row = sqlite.prepare("SELECT deep_categories FROM email_subscribers").get() as { deep_categories: string };
    expect(row.deep_categories).toBe("nuclear,politics");
  });

  it("이미 구독 중인 사람이 나중에 심층을 신청해도 확인 전에는 켜지지 않는다", async () => {
    const { db, sqlite } = makeDb();
    await signUp(db, "a@x.test", false);
    sqlite.prepare("UPDATE email_subscribers SET confirm_sent_at = NULL").run();
    await subscribeEmail(env(db), { email: "a@x.test", consent: true, lang: "ko", deepReport: true, deepCategories: ["domains"] }, req());
    let row = sqlite.prepare("SELECT deep_report, deep_report_pending FROM email_subscribers").get() as Record<string, unknown>;
    expect(row).toMatchObject({ deep_report: 0, deep_report_pending: 1 });
    const done = await confirmEmail(db, tokenFromLastMail());
    expect(done.deepCategories).toEqual(["domains"]);
    row = sqlite.prepare("SELECT deep_report, deep_report_pending FROM email_subscribers").get() as Record<string, unknown>;
    expect(row).toMatchObject({ deep_report: 1, deep_report_pending: 0 });
  });
});
