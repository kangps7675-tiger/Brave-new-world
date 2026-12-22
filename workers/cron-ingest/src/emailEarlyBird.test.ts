// @vitest-environment node
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { confirmEmail, handleEmailRequest, normalizeSubscriberTier, subscribeEmail } from "./emailSub";

/**
 * 베타 얼리버드 예약 — 진짜 SQLite(D1 흉내)에 마이그레이션을 그대로 걸어 본다.
 * 여기서 보는 것: 예약 표(tier·earlybird_reserved_at)가 새 주소·기존 주소 모두에 남는가 ·
 * 운영자 알림은 첫 예약에 한 번만 가는가 · 받는 주소가 없거나 칸이 없어도 구독은 살아 있는가.
 */

const BASE_MIGRATIONS = [
  "0034_email_subscribers",
  "0046_email_subscriber_country",
  "0050_email_deep_report",
  "0051_email_welcome_sent",
  "0063_trader_mail",
];
const ALL_MIGRATIONS = [...BASE_MIGRATIONS, "0068_email_subscriber_earlybird"];

function makeDb(migrations: string[] = ALL_MIGRATIONS) {
  const sqlite = new DatabaseSync(":memory:");
  for (const f of migrations) sqlite.exec(readFileSync(`drizzle/${f}.sql`, "utf8"));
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

const env = (db: D1Database, extra: Record<string, unknown> = {}) =>
  ({
    DB: db,
    RESEND_API_KEY: "k",
    EMAIL_FROM: "digest@vg.test",
    EMAIL_PUBLIC_BASE: "https://w.test",
    ...extra,
  }) as never;
const req = () => new Request("https://w.test/email/subscribe");

type Mail = { to: string[]; subject: string; text: string; html: string };
let mails: Mail[] = [];
let idemKeys: (string | null)[] = [];
let resendStatus = 200;
let warnSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  mails = [];
  idemKeys = [];
  resendStatus = 200;
  warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: { body?: string; headers?: Record<string, string> }) => {
      if (new URL(String(url)).hostname !== "api.resend.com") return new Response("{}", { status: 200 });
      if (resendStatus !== 200) return new Response("upstream", { status: resendStatus });
      mails.push(JSON.parse(String(init?.body)) as Mail);
      idemKeys.push(new Headers(init?.headers).get("idempotency-key"));
      return new Response("{}", { status: 200 });
    }),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const operatorMails = () => mails.filter((m) => m.subject.includes("얼리버드 예약"));
const confirmMails = () => mails.filter((m) => m.subject.includes("구독 확인해 주세요"));
function confirmToken(): string {
  return confirmMails()[confirmMails().length - 1]!.text.match(/token=([a-f0-9]{64})/)![1]!;
}

describe("베타 얼리버드 예약 저장·운영자 알림", () => {
  it("새 주소가 얼리버드로 예약하면 tier·예약 시각을 저장하고 운영자에게 한 통 보낸다", async () => {
    const { db, sqlite } = makeDb();
    const res = await subscribeEmail(
      env(db, { EARLYBIRD_NOTIFY_EMAIL: "ops@vg.test" }),
      { email: "bird@x.test", consent: true, lang: "ko", country: "KR", tier: "earlybird" },
      req(),
    );
    expect(res.status).toBe(200);

    const row = sqlite
      .prepare("SELECT tier, earlybird_reserved_at, status FROM email_subscribers WHERE email = 'bird@x.test'")
      .get() as Record<string, unknown>;
    expect(row.tier).toBe("earlybird");
    expect(row.earlybird_reserved_at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    expect(row.status).toBe("pending");

    const ops = operatorMails();
    expect(ops).toHaveLength(1);
    expect(ops[0]!.to).toEqual(["ops@vg.test"]);
    expect(ops[0]!.subject).toContain("bird@x.test");
    expect(ops[0]!.text).toContain("예약 주소: bird@x.test");
    expect(ops[0]!.text).toContain("언어: ko");
    expect(ops[0]!.text).toContain("국가: KR");
    expect(ops[0]!.text).toMatch(/\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} KST/);
    expect(ops[0]!.text).toMatch(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z/);
    expect(ops[0]!.html).toContain("bird@x.test");
    expect(ops[0]!.html).toContain("한국어 · KR 브리핑");

    // 멱등 키는 주소 해시로 만들고, 원문 주소를 싣지 않는다
    const opsKey = idemKeys[mails.indexOf(ops[0]!)];
    expect(opsKey).toMatch(/^earlybird-notify-[a-f0-9]{32}$/);
    expect(opsKey).not.toContain("bird@x.test");

    // 모닝 브리핑 확인 메일 흐름은 그대로다
    expect(confirmMails()).toHaveLength(1);
    expect(confirmMails()[0]!.to).toEqual(["bird@x.test"]);
  });

  it("이미 구독 중이던 일반 구독자가 얼리버드로 예약하면 tier가 바뀌고 알림은 한 번만 간다", async () => {
    const { db, sqlite } = makeDb();
    const e = env(db, { EARLYBIRD_NOTIFY_EMAIL: "ops@vg.test" });
    await subscribeEmail(e, { email: "reg@x.test", consent: true, lang: "ko" }, req());
    await confirmEmail(db, confirmToken());
    let row = sqlite.prepare("SELECT tier, earlybird_reserved_at, status FROM email_subscribers").get() as Record<string, unknown>;
    expect(row).toMatchObject({ tier: "", earlybird_reserved_at: null, status: "active" });
    expect(operatorMails()).toHaveLength(0);

    const first = await subscribeEmail(e, { email: "reg@x.test", consent: true, lang: "ko", tier: "earlybird" }, req());
    expect(first.status).toBe(200);
    row = sqlite.prepare("SELECT tier, earlybird_reserved_at FROM email_subscribers").get() as Record<string, unknown>;
    expect(row.tier).toBe("earlybird");
    const reservedAt = row.earlybird_reserved_at;
    expect(reservedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(operatorMails()).toHaveLength(1);

    // 같은 주소가 다시 예약을 눌러도 두 번 알리지 않고, 예약 시각도 첫 값 그대로다
    const before = mails.length;
    const again = await subscribeEmail(e, { email: "reg@x.test", consent: true, lang: "ko", tier: "earlybird" }, req());
    expect(again.status).toBe(200);
    expect(operatorMails()).toHaveLength(1);
    expect(mails).toHaveLength(before);
    row = sqlite.prepare("SELECT tier, earlybird_reserved_at FROM email_subscribers").get() as Record<string, unknown>;
    expect(row).toMatchObject({ tier: "earlybird", earlybird_reserved_at: reservedAt });
  });

  it("얼리버드 예약자가 나중에 모닝 브리핑·심층 보고서를 다시 신청해도 얼리버드 표는 유지된다", async () => {
    const { db, sqlite } = makeDb();
    const e = env(db, { EARLYBIRD_NOTIFY_EMAIL: "ops@vg.test" });
    await subscribeEmail(e, { email: "bird@x.test", consent: true, lang: "ko", tier: "earlybird" }, req());
    await confirmEmail(db, confirmToken());
    const reservedAt = (
      sqlite.prepare("SELECT earlybird_reserved_at FROM email_subscribers").get() as Record<string, unknown>
    ).earlybird_reserved_at;
    expect(operatorMails()).toHaveLength(1);

    // 모닝 브리핑 재신청(쿨다운 해제) — tier를 안 보내도 얼리버드가 유지된다
    sqlite.prepare("UPDATE email_subscribers SET confirm_sent_at = NULL").run();
    await subscribeEmail(e, { email: "bird@x.test", consent: true, lang: "ko" }, req());
    let row = sqlite.prepare("SELECT tier, earlybird_reserved_at FROM email_subscribers").get() as Record<string, unknown>;
    expect(row).toMatchObject({ tier: "earlybird", earlybird_reserved_at: reservedAt });

    // 심층 보고서 신청 — 마찬가지로 tier가 내려가지 않는다
    sqlite.prepare("UPDATE email_subscribers SET confirm_sent_at = NULL").run();
    await subscribeEmail(e, { email: "bird@x.test", consent: true, lang: "ko", deepReport: true, deepCategories: ["nuclear"] }, req());
    row = sqlite.prepare("SELECT tier, earlybird_reserved_at FROM email_subscribers").get() as Record<string, unknown>;
    expect(row).toMatchObject({ tier: "earlybird", earlybird_reserved_at: reservedAt });
    expect(operatorMails()).toHaveLength(1);
  });

  it("EARLYBIRD_NOTIFY_EMAIL이 없으면 알림만 건너뛰고 예약 저장·200 응답은 그대로다", async () => {
    const { db, sqlite } = makeDb();
    const res = await subscribeEmail(env(db), { email: "bird@x.test", consent: true, lang: "ko", tier: "earlybird" }, req());
    expect(res.status).toBe(200);
    const row = sqlite.prepare("SELECT tier, earlybird_reserved_at FROM email_subscribers").get() as Record<string, unknown>;
    expect(row.tier).toBe("earlybird");
    expect(row.earlybird_reserved_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(operatorMails()).toHaveLength(0);
    expect(confirmMails()).toHaveLength(1);
    expect(warnSpy.mock.calls.some((args: unknown[]) => String(args[0]).includes("EARLYBIRD_NOTIFY_EMAIL"))).toBe(true);
  });

  it("모르는 tier 문자열은 조용히 무시한다", async () => {
    const { db, sqlite } = makeDb();
    const e = env(db, { EARLYBIRD_NOTIFY_EMAIL: "ops@vg.test" });
    for (const tier of ["platinum", "", 123, null, { earlybird: true }]) {
      const res = await subscribeEmail(e, { email: "plain@x.test", consent: true, lang: "ko", tier }, req());
      expect(res.status).toBe(200);
    }
    const row = sqlite.prepare("SELECT tier, earlybird_reserved_at FROM email_subscribers").get() as Record<string, unknown>;
    expect(row).toMatchObject({ tier: "", earlybird_reserved_at: null });
    expect(operatorMails()).toHaveLength(0);
    expect(normalizeSubscriberTier(" EarlyBird ")).toBe("earlybird");
    expect(normalizeSubscriberTier("early-bird")).toBeNull();
  });

  it("0068 이전 DB(칸 없음)에서도 얼리버드 예약 요청이 구독을 깨지 않는다", async () => {
    const { db } = makeDb(BASE_MIGRATIONS);
    const res = await subscribeEmail(
      env(db, { EARLYBIRD_NOTIFY_EMAIL: "ops@vg.test" }),
      { email: "bird@x.test", consent: true, lang: "ko", tier: "earlybird" },
      req(),
    );
    expect(res.status).toBe(200);
    expect(confirmMails()).toHaveLength(1);
    expect(operatorMails()).toHaveLength(0);
  });

  it("운영자 알림 발송이 실패해도 예약 저장과 사용자 확인 메일은 그대로다", async () => {
    const { db, sqlite } = makeDb();
    const e = env(db, { EARLYBIRD_NOTIFY_EMAIL: "ops@vg.test" });
    // 첫 발송(운영자 알림)만 실패시키고, 이어지는 확인 메일은 통과시킨다
    let calls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: { body?: string; headers?: Record<string, string> }) => {
        calls += 1;
        if (calls === 1) return new Response("upstream", { status: 500 });
        mails.push(JSON.parse(String(init?.body)) as Mail);
        idemKeys.push(new Headers(init?.headers).get("idempotency-key"));
        return new Response("{}", { status: 200 });
      }),
    );
    const res = await subscribeEmail(e, { email: "bird@x.test", consent: true, lang: "ko", tier: "earlybird" }, req());
    expect(res.status).toBe(200);
    const row = sqlite.prepare("SELECT tier, earlybird_reserved_at FROM email_subscribers").get() as Record<string, unknown>;
    expect(row.tier).toBe("earlybird");
    expect(confirmMails()).toHaveLength(1);
    expect(warnSpy.mock.calls.some((args: unknown[]) => String(args[0]).includes("operator notification failed"))).toBe(true);

    // 다시 눌러도 예약 시각이 이미 있어 알림을 또 보내지 않는다
    await subscribeEmail(e, { email: "bird@x.test", consent: true, lang: "ko", tier: "earlybird" }, req());
    expect(mails.filter((m) => m.subject.includes("얼리버드 예약"))).toHaveLength(0);
  });

  it("워커 HTTP 경로가 본문의 tier를 subscribeEmail로 넘긴다", async () => {
    const { db, sqlite } = makeDb();
    const e = env(db, { EARLYBIRD_NOTIFY_EMAIL: "ops@vg.test" });
    const url = "https://w.test/email/subscribe";
    const request = new Request(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "http@x.test", consent: true, lang: "en", country: "US", tier: "earlybird" }),
    });
    const res = await handleEmailRequest(request, e, new URL(url));
    expect(res?.status).toBe(200);
    const row = sqlite.prepare("SELECT tier, earlybird_reserved_at FROM email_subscribers").get() as Record<string, unknown>;
    expect(row.tier).toBe("earlybird");
    expect(operatorMails()).toHaveLength(1);
    expect(operatorMails()[0]!.text).toContain("언어: en");
    expect(operatorMails()[0]!.text).toContain("국가: US");
  });
});
