// @vitest-environment node
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { IngestEnv } from "./env";
import {
  CONDITIONAL_ALERT_COOLDOWN_MS,
  buildConditionalAlertFeedFromResponses,
  composeConditionalAlertMessage,
  conditionalFeedNeedsForRules,
  disableConditionalAlerts,
  fetchConditionalAlertFeed,
  listConditionalAlerts,
  renderConditionalAlertEmail,
  runConditionalAlerts,
  subscribeConditionalAlert,
  unsubscribeConditionalAlert,
} from "./conditionalAlerts";
import {
  createConditionalRule,
  evaluateConditionalRule,
  type ConditionalRule,
} from "../../../src/lib/conditionalAlertRules";

/** D1 흉내 — 실제 SQLite에 마이그레이션을 그대로 적용해 진짜 SQL로 확인한다. */
function makeDb() {
  const sqlite = new DatabaseSync(":memory:");
  for (const f of ["0011_push_subscriptions", "0061_conditional_alert_subscriptions"]) {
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

const WEB_BASE = "https://vg.test";
const PUSH_ENDPOINT = "https://fcm.googleapis.com/fcm/send/abc123";
const CLIENT_KEY = "a1b2c3d4e5f6a7b8c9d0e1f2";

async function makeVapid(): Promise<{ publicKey: string; privateKey: string }> {
  const kp = (await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"],
  )) as CryptoKeyPair;
  const jwk = (await crypto.subtle.exportKey("jwk", kp.privateKey)) as JsonWebKey;
  const b64u = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64url");
  const x = Uint8Array.from(Buffer.from(jwk.x!, "base64url"));
  const y = Uint8Array.from(Buffer.from(jwk.y!, "base64url"));
  const pub = new Uint8Array(65);
  pub[0] = 4;
  pub.set(x, 1);
  pub.set(y, 33);
  const d = Uint8Array.from(Buffer.from(jwk.d!, "base64url"));
  return { publicKey: b64u(pub), privateKey: b64u(d) };
}

const VAPID = await makeVapid();

/** 구독자의 P-256 공개키(p256dh)와 16바이트 auth — 진짜 푸시 암호화가 통과하는 값 */
async function makeClientKeys(): Promise<{ p256dh: string; auth: string }> {
  const kp = (await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"],
  )) as CryptoKeyPair;
  const jwk = (await crypto.subtle.exportKey("jwk", kp.publicKey)) as JsonWebKey;
  const x = Uint8Array.from(Buffer.from(jwk.x!, "base64url"));
  const y = Uint8Array.from(Buffer.from(jwk.y!, "base64url"));
  const pub = new Uint8Array(65);
  pub[0] = 4;
  pub.set(x, 1);
  pub.set(y, 33);
  const auth = crypto.getRandomValues(new Uint8Array(16));
  return {
    p256dh: Buffer.from(pub).toString("base64url"),
    auth: Buffer.from(auth).toString("base64url"),
  };
}
const CLIENT_KEYS = await makeClientKeys();

function makeEnv(db: D1Database): IngestEnv {
  return {
    DB: db,
    VAPID_PUBLIC_KEY: VAPID.publicKey,
    VAPID_PRIVATE_KEY: VAPID.privateKey,
    VAPID_SUBJECT: "mailto:test@vg.test",
    RESEND_API_KEY: "re_test",
    EMAIL_FROM: "CrossCheckGlobe <alerts@vg.test>",
    EMAIL_PUBLIC_BASE: WEB_BASE,
    CONDITIONAL_ALERT_FEED_BASE: WEB_BASE,
  } as unknown as IngestEnv;
}

function addPushSub(sqlite: DatabaseSync, endpoint = PUSH_ENDPOINT) {
  sqlite
    .prepare(
      `INSERT INTO push_subscriptions (endpoint, p256dh, auth, lang) VALUES (?, ?, ?, ?)`,
    )
    .run(endpoint, CLIENT_KEYS.p256dh, CLIENT_KEYS.auth, "ko");
}

const HORMUZ_RULE: ConditionalRule = {
  ...createConditionalRule({
    label: "호르무즈 봉쇄 신호",
    legs: [
      { kind: "strait", straitId: "hormuz", op: "<=", thresholdPct: -20 },
      { kind: "market", marketId: null, keywords: ["iran", "hormuz"], op: ">=", thresholdPct: 55 },
    ],
    now: 1_800_000_000_000,
  }),
  id: "rule-hormuz",
};

type FetchPlan = {
  straightStatus?: number;
  marketStatus?: number;
  pushStatus?: number;
  calls?: string[];
  mails?: Array<{ to: string[]; subject: string; text: string; html: string; headers?: Record<string, string> }>;
  pushCalls?: Array<{ url: string; status: number }>;
};

function stubFetch(plan: FetchPlan = {}) {
  const calls = (plan.calls = plan.calls ?? []);
  const mails = (plan.mails = plan.mails ?? []);
  const pushCalls = (plan.pushCalls = plan.pushCalls ?? []);
  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push(url);
    if (url.startsWith("https://api.resend.com/emails")) {
      mails.push(JSON.parse(String(init?.body)));
      return new Response("{}", { status: 200 });
    }
    if (url === PUSH_ENDPOINT) {
      const status = plan.pushStatus ?? 201;
      pushCalls.push({ url, status });
      return new Response("", { status });
    }
    if (url.startsWith(`${WEB_BASE}/api/layers/strait-transit`)) {
      const status = plan.straightStatus ?? 200;
      if (status !== 200) return new Response("error", { status });
      return Response.json({
        ok: true,
        straits: [
          { id: "hormuz", latestDate: "2026-12-16", status: "severe_drop", total: { changePct: -41.2 } },
          { id: "suez", latestDate: "2026-12-16", status: "normal", total: { changePct: 2.1 } },
        ],
      });
    }
    if (url.startsWith(`${WEB_BASE}/api/polymarket`)) {
      const status = plan.marketStatus ?? 200;
      if (status !== 200) return new Response("error", { status });
      return Response.json({
        ok: true,
        markets: [
          { id: "m1", question: "Will Iran close the Strait of Hormuz?", probability: 0.58, change24h: 0.03, tags: "iran", eventTitle: "Hormuz" },
          { id: "m2", question: "Ukraine ceasefire?", probability: 0.2, change24h: -0.01, tags: "", eventTitle: "" },
        ],
      });
    }
    if (url.startsWith(`${WEB_BASE}/api/power-grid`)) {
      return Response.json({ ok: true, markets: [{ id: "uk", price: 171.5, change24hPct: 31.2, observedAt: "2026-12-19T09:00:00Z" }] });
    }
    if (url.startsWith(`${WEB_BASE}/api/eu-gas-storage`)) {
      return Response.json({
        ok: true,
        eu: { fillPct: 44.5, fillChangePctPt: -1.2, gasDay: "2026-12-18" },
        countries: [{ code: "DE", fillPct: 51.1, fillChangePctPt: -0.6, gasDay: "2026-12-18" }],
      });
    }
    if (url.startsWith(`${WEB_BASE}/api/macro-desk`)) {
      return Response.json({
        indicators: [
          { series: [{ sourceId: "yahoo-move", value: 112.4, date: "2026-12-18" }] },
          { series: [{ sourceId: "derived-net-liquidity", value: 5.72, date: "2026-12-17" }] },
        ],
      });
    }
    if (url.startsWith(`${WEB_BASE}/api/stock-tickers`)) {
      return Response.json({ tickers: [{ symbol: "ITA", changePercent: 3.4 }, { symbol: "GC=F", changePercent: -0.4 }] });
    }
    if (url.startsWith(`${WEB_BASE}/api/official-records`)) {
      return Response.json({
        ok: true,
        records: [
          { id: "bis-1", title: "Export controls on advanced chips", publishedAt: new Date().toISOString(), source: "Federal Register", sourceId: "bis", bisExportControl: { matched: true } },
          { id: "ofac-1", title: "Sanctions designation", publishedAt: new Date().toISOString(), source: "U.S. Treasury OFAC", sourceId: "ofac" },
          { id: "other-1", title: "Notice", publishedAt: new Date().toISOString(), source: "Federal Register", sourceId: "fr" },
        ],
      });
    }
    if (url.startsWith(`${WEB_BASE}/api/dsca-fms`)) {
      return Response.json({
        ok: true,
        items: [{ id: "arms-1", system: "Patriot", title: "Arms sale", purchaser: "Gov of X", publishedDate: new Date().toISOString() }],
      });
    }
    if (url.startsWith(`${WEB_BASE}/api/conditional-alerts/unsubscribe`)) {
      return new Response("<html>unsub</html>", { status: 200, headers: { "content-type": "text/html" } });
    }
    return new Response("not found", { status: 404 });
  });
  vi.stubGlobal("fetch", fn);
  return { calls, mails, pushCalls };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("교차 조건 경보 구독 저장", () => {
  it("푸시 구독을 저장하고 목록에 보인다 — 모르는 푸시 서비스·없는 구독은 거절한다", async () => {
    const { db, sqlite } = makeDb();
    addPushSub(sqlite);
    const ok = await subscribeConditionalAlert(db, {
      clientKey: CLIENT_KEY,
      rule: HORMUZ_RULE,
      channel: "push",
      pushEndpoint: PUSH_ENDPOINT,
      lang: "ko",
    });
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ ok: true, ruleId: "rule-hormuz", channel: "push" });

    const list = await listConditionalAlerts(db, CLIENT_KEY);
    expect(list.status).toBe(200);
    expect(list.body.subscriptions).toHaveLength(1);
    expect(list.body.subscriptions).toEqual([
      expect.objectContaining({ ruleId: "rule-hormuz", channel: "push", push: true, email: null }),
    ]);

    const badHost = await subscribeConditionalAlert(db, {
      clientKey: CLIENT_KEY,
      rule: HORMUZ_RULE,
      channel: "push",
      pushEndpoint: "https://evil.example.com/push",
    });
    expect(badHost.status).toBe(400);

    const missing = await subscribeConditionalAlert(db, {
      clientKey: CLIENT_KEY,
      rule: { ...HORMUZ_RULE, id: "rule-2" },
      channel: "push",
      pushEndpoint: "https://fcm.googleapis.com/fcm/send/other",
    });
    expect(missing.body.error).toBe("push_subscription_missing");
  });

  it("같은 규칙을 다시 올리면 행을 늘리지 않고 id·해지 열쇠를 지킨다", async () => {
    const { db, sqlite } = makeDb();
    const first = await subscribeConditionalAlert(db, {
      clientKey: CLIENT_KEY,
      rule: HORMUZ_RULE,
      channel: "email",
      email: "Trader@Example.com",
      lang: "ko",
    });
    const second = await subscribeConditionalAlert(db, {
      clientKey: CLIENT_KEY,
      rule: { ...HORMUZ_RULE, label: "호르무즈 봉쇄 신호 v2" },
      channel: "email",
      email: "trader@example.com",
      lang: "en",
    });
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(second.body.id).toBe(first.body.id);
    const rows = sqlite.prepare(`SELECT COUNT(*) AS c, MIN(email) AS email, MAX(lang) AS lang FROM conditional_alert_subscriptions`).get() as { c: number; email: string; lang: string };
    expect(rows.c).toBe(1);
    expect(rows.email).toBe("trader@example.com");
    expect(rows.lang).toBe("en");
    const row = sqlite.prepare(`SELECT unsubscribe_token, rule_json FROM conditional_alert_subscriptions`).get() as { unsubscribe_token: string; rule_json: string };
    expect(row.unsubscribe_token).toMatch(/^[a-f0-9]{64}$/);
    expect(row.rule_json).toContain("호르무즈 봉쇄 신호 v2");
  });

  it("구독자당 활성 규칙 5개까지 — 6번째는 409, 하나를 끄면 다시 자리가 난다", async () => {
    const { db } = makeDb();
    for (let i = 1; i <= 5; i += 1) {
      const res = await subscribeConditionalAlert(db, {
        clientKey: CLIENT_KEY,
        rule: { ...HORMUZ_RULE, id: `rule-${i}` },
        channel: "email",
        email: "x@example.com",
      });
      expect(res.status).toBe(200);
    }
    const sixth = await subscribeConditionalAlert(db, {
      clientKey: CLIENT_KEY,
      rule: { ...HORMUZ_RULE, id: "rule-6" },
      channel: "email",
      email: "x@example.com",
    });
    expect(sixth.status).toBe(409);
    expect(sixth.body.error).toBe("limit_reached");

    const off = await disableConditionalAlerts(db, { clientKey: CLIENT_KEY, ruleId: "rule-1" });
    expect(off.body).toMatchObject({ ok: true, changes: 1 });
    const again = await subscribeConditionalAlert(db, {
      clientKey: CLIENT_KEY,
      rule: { ...HORMUZ_RULE, id: "rule-6" },
      channel: "email",
      email: "x@example.com",
    });
    expect(again.status).toBe(200);
    const list = await listConditionalAlerts(db, CLIENT_KEY);
    expect(list.body.subscriptions).toHaveLength(5);
  });

  it("잘못된 입력은 400 — clientKey · 규칙 · 채널 · 이메일", async () => {
    const { db } = makeDb();
    expect((await subscribeConditionalAlert(db, { clientKey: "short", rule: HORMUZ_RULE, channel: "email", email: "a@b.test" })).status).toBe(400);
    expect((await subscribeConditionalAlert(db, { clientKey: CLIENT_KEY, rule: { id: "x", legs: [] }, channel: "email", email: "a@b.test" })).status).toBe(400);
    expect((await subscribeConditionalAlert(db, { clientKey: CLIENT_KEY, rule: HORMUZ_RULE, channel: "sms", email: "a@b.test" })).status).toBe(400);
    expect((await subscribeConditionalAlert(db, { clientKey: CLIENT_KEY, rule: HORMUZ_RULE, channel: "email", email: "not-an-email" })).status).toBe(400);
  });

  it("원클릭 해지 열쇠는 그 구독 하나만 끄고, 모르는 열쇠는 invalid다", async () => {
    const { db, sqlite } = makeDb();
    await subscribeConditionalAlert(db, { clientKey: CLIENT_KEY, rule: HORMUZ_RULE, channel: "email", email: "a@x.test" });
    await subscribeConditionalAlert(db, { clientKey: CLIENT_KEY, rule: { ...HORMUZ_RULE, id: "rule-b" }, channel: "email", email: "a@x.test" });
    const token = (sqlite.prepare(`SELECT unsubscribe_token FROM conditional_alert_subscriptions WHERE rule_id='rule-hormuz'`).get() as { unsubscribe_token: string }).unsubscribe_token;
    const off = await unsubscribeConditionalAlert(db, token);
    expect(off).toMatchObject({ state: "unsubscribed", lang: "ko", ruleLabel: "호르무즈 봉쇄 신호" });
    const rows = sqlite.prepare(`SELECT rule_id, enabled FROM conditional_alert_subscriptions ORDER BY rule_id`).all() as Array<{ rule_id: string; enabled: number }>;
    expect(rows).toEqual([
      { rule_id: "rule-b", enabled: 1 },
      { rule_id: "rule-hormuz", enabled: 0 },
    ]);
    expect((await unsubscribeConditionalAlert(db, "0".repeat(64))).state).toBe("invalid");
    expect((await unsubscribeConditionalAlert(db, "nope")).state).toBe("invalid");
    const list = await listConditionalAlerts(db, CLIENT_KEY);
    expect(list.body.subscriptions).toHaveLength(1);
  });
});

describe("크론 판정·발송", () => {
  it("조건이 맞으면 이메일이 한 통 가고 6시간 쿨다운이 걸린다", async () => {
    const { db, sqlite } = makeDb();
    await subscribeConditionalAlert(db, { clientKey: CLIENT_KEY, rule: HORMUZ_RULE, channel: "email", email: "trader@example.com", lang: "ko" });
    const now = Date.parse("2026-12-19T10:00:00Z");
    const plan: FetchPlan = {};
    stubFetch(plan);

    const first = await runConditionalAlerts(makeEnv(db), { now });
    expect(first).toMatchObject({ evaluated: 1, triggered: 1, emailSent: 1, failed: 0 });
    expect(plan.mails).toHaveLength(1);
    const mail = plan.mails![0]!;
    expect(mail.to).toEqual(["trader@example.com"]);
    expect(mail.subject).toContain("조건 발동");
    expect(mail.html).toContain("#02040a"); // 다크 터미널 헤더
    expect(mail.html).toContain("#111827"); // 다크 가독성 카드
    expect(mail.html).toContain("호르무즈 봉쇄 신호");
    expect(mail.html).toContain("−41.2%");
    expect(mail.html).toContain("58.0%");
    const unsubUrl = mail.headers?.["List-Unsubscribe"] ?? "";
    expect(unsubUrl).toMatch(/^<https:\/\/vg\.test\/api\/conditional-alerts\/unsubscribe\?token=[a-f0-9]{64}>$/);
    expect(mail.headers?.["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    expect(mail.text).toContain("https://vg.test/api/conditional-alerts/unsubscribe?token=");

    const row = sqlite.prepare(`SELECT last_triggered_at, cooldown_until, enabled FROM conditional_alert_subscriptions`).get() as { last_triggered_at: string; cooldown_until: string; enabled: number };
    expect(row.last_triggered_at).toBe(new Date(now).toISOString());
    expect(row.cooldown_until).toBe(new Date(now + CONDITIONAL_ALERT_COOLDOWN_MS).toISOString());
    expect(row.enabled).toBe(1);

    // 1시간 뒤 — 아직 쉬는 중이라 평가 대상에 오르지 않는다
    const early = await runConditionalAlerts(makeEnv(db), { now: now + 60 * 60_000 });
    expect(early.evaluated).toBe(0);
    expect(plan.mails).toHaveLength(1);

    // 7시간 뒤 — 다시 울린다
    const later = await runConditionalAlerts(makeEnv(db), { now: now + 7 * 60 * 60_000 });
    expect(later).toMatchObject({ evaluated: 1, triggered: 1, emailSent: 1 });
    expect(plan.mails).toHaveLength(2);
  });

  it("자료를 못 받은 갈래가 있으면 울리지 않는다 — «안 맞음»이 아니라 «판단 불가»", async () => {
    const { db, sqlite } = makeDb();
    await subscribeConditionalAlert(db, { clientKey: CLIENT_KEY, rule: HORMUZ_RULE, channel: "email", email: "trader@example.com" });
    const plan: FetchPlan = { straightStatus: 500 };
    stubFetch(plan);
    const res = await runConditionalAlerts(makeEnv(db), { now: Date.parse("2026-12-19T10:00:00Z") });
    expect(res).toMatchObject({ evaluated: 1, triggered: 0, emailSent: 0 });
    expect(plan.mails).toHaveLength(0);
    const row = sqlite.prepare(`SELECT cooldown_until, last_triggered_at FROM conditional_alert_subscriptions`).get() as { cooldown_until: string | null; last_triggered_at: string | null };
    expect(row.cooldown_until).toBeNull();
    expect(row.last_triggered_at).toBeNull();
  });

  it("웹 푸시는 구독 하나에만 보내고, 410 만료는 구독을 지우고 서버 구독을 끈다", async () => {
    const { db, sqlite } = makeDb();
    addPushSub(sqlite);
    await subscribeConditionalAlert(db, {
      clientKey: CLIENT_KEY,
      rule: HORMUZ_RULE,
      channel: "push",
      pushEndpoint: PUSH_ENDPOINT,
      lang: "ko",
    });
    const sentPlan: FetchPlan = {};
    stubFetch(sentPlan);
    const now = Date.parse("2026-12-19T10:00:00Z");
    const sent = await runConditionalAlerts(makeEnv(db), { now });
    expect(sent).toMatchObject({ evaluated: 1, triggered: 1, pushSent: 1, failed: 0 });
    expect(sentPlan.pushCalls).toHaveLength(1);
    const row = sqlite.prepare(`SELECT last_triggered_at, cooldown_until FROM conditional_alert_subscriptions`).get() as { last_triggered_at: string; cooldown_until: string };
    expect(row.cooldown_until).toBe(new Date(now + CONDITIONAL_ALERT_COOLDOWN_MS).toISOString());

    // 이제 푸시 서비스가 410 Gone — 구독 정리
    const { db: db2, sqlite: sqlite2 } = makeDb();
    addPushSub(sqlite2);
    await subscribeConditionalAlert(db2, { clientKey: CLIENT_KEY, rule: HORMUZ_RULE, channel: "push", pushEndpoint: PUSH_ENDPOINT });
    const gonePlan: FetchPlan = { pushStatus: 410 };
    stubFetch(gonePlan);
    const gone = await runConditionalAlerts(makeEnv(db2), { now });
    expect(gone).toMatchObject({ triggered: 1, pushSent: 0, pushGone: 1, disabled: 1 });
    expect((sqlite2.prepare(`SELECT COUNT(*) AS c FROM push_subscriptions`).get() as { c: number }).c).toBe(0);
    expect((sqlite2.prepare(`SELECT enabled FROM conditional_alert_subscriptions`).get() as { enabled: number }).enabled).toBe(0);
  });

  it("한 번 발동 규칙(cooldownMs=0)은 보낸 뒤 구독을 끄고, 깨진 규칙·없는 푸시 구독도 정리한다", async () => {
    const { db, sqlite } = makeDb();
    addPushSub(sqlite);
    const onceRule: ConditionalRule = { ...HORMUZ_RULE, id: "rule-once", cooldownMs: 0 };
    await subscribeConditionalAlert(db, { clientKey: CLIENT_KEY, rule: onceRule, channel: "push", pushEndpoint: PUSH_ENDPOINT });
    await subscribeConditionalAlert(db, { clientKey: "b".repeat(24), rule: { ...HORMUZ_RULE, id: "rule-corrupt" }, channel: "email", email: "c@example.com" });
    await subscribeConditionalAlert(db, { clientKey: "c".repeat(24), rule: { ...HORMUZ_RULE, id: "rule-orphan" }, channel: "push", pushEndpoint: PUSH_ENDPOINT });
    sqlite.prepare(`UPDATE conditional_alert_subscriptions SET rule_json = 'not-json' WHERE rule_id = 'rule-corrupt'`).run();
    sqlite.prepare(`DELETE FROM push_subscriptions`).run(); // 푸시 구독이 사라진 경우

    const plan: FetchPlan = {};
    stubFetch(plan);
    const res = await runConditionalAlerts(makeEnv(db), { now: Date.parse("2026-12-19T10:00:00Z") });
    expect(res.corrupt).toBe(1);
    expect(res.disabled).toBe(2); // 깨진 규칙 1 + 푸시 구독 없는 행 1
    expect(res.pushSent).toBe(0);
    const rows = sqlite.prepare(`SELECT rule_id, enabled FROM conditional_alert_subscriptions ORDER BY rule_id`).all() as Array<{ rule_id: string; enabled: number }>;
    expect(rows.every((row) => row.enabled === 0)).toBe(true);

    // 한 번 발동 규칙은 푸시가 나간 뒤 꺼진다
    const { db: db2, sqlite: sqlite2 } = makeDb();
    addPushSub(sqlite2);
    await subscribeConditionalAlert(db2, { clientKey: CLIENT_KEY, rule: onceRule, channel: "push", pushEndpoint: PUSH_ENDPOINT });
    stubFetch({});
    const fired = await runConditionalAlerts(makeEnv(db2), { now: Date.parse("2026-12-19T10:00:00Z") });
    expect(fired).toMatchObject({ triggered: 1, pushSent: 1 });
    const row = sqlite2.prepare(`SELECT enabled, cooldown_until FROM conditional_alert_subscriptions`).get() as { enabled: number; cooldown_until: string | null };
    expect(row.enabled).toBe(0);
    expect(row.cooldown_until).toBeNull();
  });

  it("활성 구독이 없으면 사이트 API를 한 번도 부르지 않는다", async () => {
    const { db } = makeDb();
    const plan: FetchPlan = {};
    stubFetch(plan);
    const res = await runConditionalAlerts(makeEnv(db), { now: Date.parse("2026-12-19T10:00:00Z") });
    expect(res.evaluated).toBe(0);
    expect(plan.calls).toHaveLength(0);
  });
});

describe("피드·문구", () => {
  it("규칙이 쓰는 갈래만 받는다 — 해협 규칙 하나면 해협 API만 부른다", async () => {
    const rule: ConditionalRule = {
      ...HORMUZ_RULE,
      id: "rule-strait-only",
      legs: [{ kind: "strait", straitId: "hormuz", op: "<=", thresholdPct: -20 }],
    };
    const needs = conditionalFeedNeedsForRules([rule]);
    expect(needs).toEqual({
      markets: false,
      straits: true,
      power: false,
      gas: false,
      macro: false,
      assets: false,
      official: false,
      arms: false,
    });
    const plan: FetchPlan = {};
    stubFetch(plan);
    const feed = await fetchConditionalAlertFeed(WEB_BASE, needs);
    expect(plan.calls).toEqual([`${WEB_BASE}/api/layers/strait-transit`]);
    expect(feed.received.straits).toBe(true);
    expect(feed.received.markets).toBe(false);
    expect(feed.straits.find((row) => row.id === "hormuz")?.changePct).toBe(-41.2);
    const evaluation = evaluateConditionalRule(
      { ...rule, enabled: true, lastTriggeredAt: null },
      feed,
      Date.parse("2026-12-19T10:00:00Z"),
    );
    expect(evaluation.met).toBe(true);
  });

  it("공식 공고·DSCA 응답을 화면 감시자와 같은 모양으로 옮긴다", () => {
    const nowIso = new Date().toISOString();
    const feed = buildConditionalAlertFeedFromResponses({
      markets: { markets: [{ id: "m1", question: "Q?", probability: 0.6, change24h: null, tags: "", eventTitle: "T" }] },
      straits: { ok: true, straits: [{ id: "hormuz", latestDate: "2026-12-16", status: "normal", total: { changePct: -1 } }] },
      power: { ok: true, markets: [{ id: "uk", price: 171.5, change24hPct: 3 }] },
      gas: { ok: true, eu: { fillPct: 44.5, fillChangePctPt: -1.2, gasDay: "2026-12-18" }, countries: [{ code: "DE", fillPct: 51.1, fillChangePctPt: -0.6, gasDay: "2026-12-18" }] },
      macro: { indicators: [{ series: [{ sourceId: "yahoo-move", value: 112.4, date: "2026-12-18" }] }, { series: [{ sourceId: "derived-net-liquidity", value: 5.72, date: "2026-12-17" }] }] },
      stocks: { tickers: [{ symbol: "ITA", changePercent: 3.4 }] },
      official: {
        records: [
          { id: "bis-1", title: "Chips", publishedAt: nowIso, source: "Federal Register", sourceId: "bis", bisExportControl: { matched: true } },
          { id: "ofac-1", title: "Sanctions", publishedAt: nowIso, source: "U.S. Treasury OFAC", sourceId: "ofac" },
          { id: "other-1", title: "Notice", publishedAt: nowIso, source: "Federal Register", sourceId: "fr" },
        ],
      },
      arms: { ok: true, items: [{ id: "arms-1", system: "Patriot", title: "Arms sale", purchaser: "Gov of X", publishedDate: nowIso }] },
    });
    expect(feed.received).toMatchObject({
      markets: true,
      straits: true,
      power: true,
      gas: true,
      macro: true,
      assets: true,
      dispatches: true,
      officialDispatches: true,
      armsDispatches: true,
    });
    expect(feed.dispatches.map((row) => row.topic).sort()).toEqual(["arms", "bis", "ofac"]);
    expect(feed.gas.map((row) => row.scope).sort()).toEqual(["DE", "eu"]);
    expect(feed.macro.map((row) => row.series).sort()).toEqual(["move", "net_liquidity"]);
  });

  it("영어 규칙은 영어 문구로, 메일에는 해지 링크가 들어간다", () => {
    const rule: ConditionalRule = { ...HORMUZ_RULE, label: "Hormuz blockade <signal>" };
    const feed = buildConditionalAlertFeedFromResponses({
      markets: { markets: [{ id: "m1", question: "Will Iran close the Strait of Hormuz?", probability: 0.58, change24h: null }] },
      straits: { ok: true, straits: [{ id: "hormuz", latestDate: "2026-12-16", status: "severe_drop", total: { changePct: -41.2 } }] },
      power: null,
      gas: null,
      macro: null,
      stocks: null,
      official: null,
      arms: null,
    });
    const now = Date.parse("2026-12-19T10:00:00Z");
    const evaluation = evaluateConditionalRule(
      { ...rule, enabled: true, lastTriggeredAt: null, cooldownMs: 4 * 3600_000 },
      feed,
      now,
    );
    const message = composeConditionalAlertMessage(rule, evaluation, "en");
    expect(message.pushTitle).toContain("Condition triggered");
    expect(message.pushTitle).toContain("Hormuz blockade <signal>");
    expect(message.text).toContain("Hormuz transit change ≤ −20%");

    const mail = renderConditionalAlertEmail({
      rule,
      evaluation,
      lang: "en",
      publicBase: WEB_BASE,
      unsubscribeUrl: `${WEB_BASE}/api/conditional-alerts/unsubscribe?token=${"a".repeat(64)}`,
      now,
    });
    expect(mail.subject).toContain("[CrossCheckGlobe] Condition triggered");
    expect(mail.html).toContain("Hormuz blockade &lt;signal&gt;");
    expect(mail.html).not.toContain("Hormuz blockade <signal>");
    expect(mail.html).toContain(`token=${"a".repeat(64)}`);
    expect(mail.html).toContain("Unsubscribe from this alert");
    expect(mail.text).toContain("Unsubscribe: https://vg.test/api/conditional-alerts/unsubscribe?token=");
  });
});
