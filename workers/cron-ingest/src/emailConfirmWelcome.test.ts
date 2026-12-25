// @vitest-environment node
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { confirmEmail, handleEmailRequest, sendConfirmWelcome, subscribeEmail } from "./emailSub";

/**
 * 확인 직후 1회 발송 — 진짜 SQLite(D1 흉내)에 마이그레이션을 그대로 걸어 본다.
 * 여기서 보는 것: 확인 한 번에 브리핑 1통 + 고른 분야 1통씩 · 두 번 눌러도 두 통이 되지 않는가 ·
 * 이미 구독 중이던 사람에게 브리핑을 중복 발송하지 않는가 · 발송이 실패해도 구독은 살아 있는가.
 */

function makeDb(migrations: string[] = ["0034_email_subscribers", "0046_email_subscriber_country", "0050_email_deep_report", "0051_email_welcome_sent", "0063_trader_mail"]) {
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

const env = (db: D1Database) =>
  ({ DB: db, RESEND_API_KEY: "k", EMAIL_FROM: "a@b.test", EMAIL_PUBLIC_BASE: "https://w.test" }) as never;
const req = () => new Request("https://w.test/email/subscribe");

const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();

const feeds = {
  news: {
    fetchedAt: new Date().toISOString(),
    hero: null,
    verified: [
      {
        id: "n1",
        title: "North Korea uranium enrichment site expands, IAEA says",
        titleKo: "북한 우라늄 농축 시설 확장, IAEA 밝혀",
        link: "https://news.test/n1",
        source: "Reuters",
        pubDate: ago(2),
        theater: "korea",
        trustTier: 1,
      },
      {
        id: "n2",
        title: "Summit readout issued after talks",
        titleKo: "정상회담 공동 발표",
        link: "https://news.test/n2",
        source: "Reuters",
        pubDate: ago(3),
        theater: "china-taiwan",
        trustTier: 1,
      },
    ],
    stateMedia: [],
    stats: { total: 2, tier1: 2, tier2: 0, tier3: 0, theaters: {} },
  },
  docs: {
    docs: [
      {
        id: "d1",
        issuerId: "us",
        kind: "statement",
        title: "Statement on the DPRK nuclear program",
        url: "https://docs.test/d1",
        publishedAt: ago(4),
        summary: "Denuclearization remains the goal.",
        tags: "topic:geopolitics",
        agency: "State Department",
      },
    ],
  },
};

type Mail = { to: string[]; subject: string; html: string; text: string };
let mails: Mail[] = [];
let resendStatus = 200;

beforeEach(() => {
  mails = [];
  resendStatus = 200;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: { body?: string }) => {
      const parsed = new URL(String(url));
      if (parsed.hostname === "api.resend.com") {
        if (resendStatus !== 200) return new Response("upstream", { status: resendStatus });
        mails.push(JSON.parse(String(init?.body)) as Mail);
        return new Response("{}", { status: 200 });
      }
      if (parsed.pathname.includes("official-docs")) return new Response(JSON.stringify(feeds.docs), { status: 200 });
      if (parsed.pathname.includes("news-stream")) return new Response(JSON.stringify(feeds.news), { status: 200 });
      return new Response(JSON.stringify({}), { status: 200 });
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

function confirmTokenFromLastMail(): string {
  return mails[mails.length - 1]!.text.match(/token=([a-f0-9]{64})/)![1]!;
}

/** 확인 링크에 실려 온 분야 — 이미 심층 보고서를 받는 사람의 재신청에만 붙는다 */
function catsFromLastMail(): string | undefined {
  const hit = mails[mails.length - 1]!.text.match(/[?&]cats=([a-zA-Z0-9%,]*)&?/);
  return hit ? decodeURIComponent(hit[1]!) : undefined;
}

const briefingMails = () => mails.filter((m) => m.subject.includes("매일 브리핑"));
const deepMails = () => mails.filter((m) => m.subject.includes("심층 보고서 —"));

describe("확인 직후 1회 발송", () => {
  it("확인 한 번에 아침 브리핑 1통과 고른 분야 심층 보고서를 1통씩 보낸다", async () => {
    const { db, sqlite } = makeDb();
    await subscribeEmail(env(db), { email: "a@x.test", consent: true, lang: "ko", deepReport: true, deepCategories: ["nuclear", "diplomacy"] }, req());
    const token = confirmTokenFromLastMail();

    const confirm = await confirmEmail(db, token);
    expect(confirm).toMatchObject({ state: "confirmed", firstConfirm: true, email: "a@x.test" });
    const welcome = await sendConfirmWelcome(env(db), confirm);

    expect(welcome.briefing.state).toBe("sent");
    expect(welcome.deep).toMatchObject({ state: "sent", sent: 2, failed: 0 });
    expect(briefingMails()).toHaveLength(1);
    expect(briefingMails()[0]!.to).toEqual(["a@x.test"]);
    expect(deepMails().map((m) => m.subject)).toEqual([
      expect.stringContaining("외교·동맹"),
      expect.stringContaining("핵·군비통제"),
    ]);
    // 심층 보고서 한 통은 실제로 받아 온 소식·문서 링크를 싣는다
    expect(deepMails()[1]!.html).toContain("https://news.test/n1");
    expect(deepMails()[1]!.html).toContain("https://docs.test/d1");

    const row = sqlite.prepare("SELECT status, welcome_sent_at, deep_welcome_at FROM email_subscribers").get() as Record<string, unknown>;
    expect(row.status).toBe("active");
    expect(row.welcome_sent_at).toBeTruthy();
    expect(row.deep_welcome_at).toBeTruthy();
  });

  it("확인 링크를 두 번 눌러도 두 통이 되지 않는다", async () => {
    const { db } = makeDb();
    await subscribeEmail(env(db), { email: "a@x.test", consent: true, lang: "ko" }, req());
    const token = confirmTokenFromLastMail();

    const first = await confirmEmail(db, token);
    await sendConfirmWelcome(env(db), first);
    expect(briefingMails()).toHaveLength(1);

    // 두 번째 클릭 — 확인 토큰은 이미 지워졌다
    const second = await confirmEmail(db, token);
    expect(second.state).toBe("invalid");
    await sendConfirmWelcome(env(db), second);
    expect(briefingMails()).toHaveLength(1);
  });

  it("같은 확인이 동시에 처리돼도 잠금 때문에 한 통만 나간다", async () => {
    const { db } = makeDb();
    await subscribeEmail(env(db), { email: "a@x.test", consent: true, lang: "ko" }, req());
    const confirm = await confirmEmail(db, confirmTokenFromLastMail());
    // 첫 요청과 같은 결과를 두 번 넘긴다(레이스 상황을 흉내)
    const [a, b] = await Promise.all([sendConfirmWelcome(env(db), confirm), sendConfirmWelcome(env(db), confirm)]);
    expect([a.briefing.state, b.briefing.state].filter((s) => s === "sent")).toHaveLength(1);
    expect(briefingMails()).toHaveLength(1);
  });

  it("이미 구독 중이던 사람이 심층만 더하면 브리핑은 다시 보내지 않는다", async () => {
    const { db, sqlite } = makeDb();
    await subscribeEmail(env(db), { email: "a@x.test", consent: true, lang: "ko" }, req());
    await confirmEmail(db, confirmTokenFromLastMail());
    // 실제로는 30분 뒤에 다시 신청한다 — 여기서는 그 잠금만 풒새로 푼다
    sqlite.prepare("UPDATE email_subscribers SET confirm_sent_at = NULL").run();
    await subscribeEmail(env(db), { email: "a@x.test", consent: true, lang: "ko", deepReport: true, deepCategories: ["politics"] }, req());
    const confirm = await confirmEmail(db, confirmTokenFromLastMail());
    await sendConfirmWelcome(env(db), confirm);

    expect(confirm.firstConfirm).toBe(false);
    expect(briefingMails()).toHaveLength(0);
    expect(deepMails()).toHaveLength(1);
    expect(deepMails()[0]!.subject).toContain("국내정치");
  });

  it("이미 심층 보고서를 받는 사람이 분야를 다시 고르면, 확인 뒤 새 분야로 1회 체험 발송이 다시 나간다", async () => {
    const { db, sqlite } = makeDb();
    await subscribeEmail(env(db), { email: "a@x.test", consent: true, lang: "ko", deepReport: true, deepCategories: ["nuclear"] }, req());
    const first = await confirmEmail(db, confirmTokenFromLastMail());
    await sendConfirmWelcome(env(db), first);
    expect(briefingMails()).toHaveLength(1);
    expect(deepMails()).toHaveLength(1);

    // 한 시간 뒤에 다른 분야를 골라 다시 신청한다
    sqlite.prepare("UPDATE email_subscribers SET deep_report_at = ?1").run(ago(1));
    await subscribeEmail(env(db), { email: "a@x.test", consent: true, lang: "ko", deepReport: true, deepCategories: ["politics", "military"] }, req());
    const again = await confirmEmail(db, confirmTokenFromLastMail(), catsFromLastMail());
    expect(again).toMatchObject({ state: "confirmed", firstConfirm: false, dailyActive: true });
    await sendConfirmWelcome(env(db), again);

    // 브리핑은 그대로 한 통, 심층은 새로 고른 두 분야가 한 통씩 더
    expect(briefingMails()).toHaveLength(1);
    expect(deepMails()).toHaveLength(3);
    expect(deepMails().slice(1).map((m) => m.subject)).toEqual([
      expect.stringContaining("군사력·무기"),
      expect.stringContaining("국내정치"),
    ]);
  });

  it("모닝 브리핑을 해지한 사람이 심층만 신청해 확인하면 브리핑은 보내지 않고 심층만 보낸다", async () => {
    const { db, sqlite } = makeDb();
    await subscribeEmail(env(db), { email: "a@x.test", consent: true, lang: "ko" }, req());
    const first = await confirmEmail(db, confirmTokenFromLastMail());
    await sendConfirmWelcome(env(db), first);
    expect(briefingMails()).toHaveLength(1);
    sqlite.prepare("UPDATE email_subscribers SET status = 'unsubscribed', unsubscribed_at = ?1").run(ago(1));

    await subscribeEmail(env(db), { email: "a@x.test", consent: true, lang: "ko", deepReport: true, deepCategories: ["nuclear"] }, req());
    const confirm = await confirmEmail(db, confirmTokenFromLastMail());
    expect(confirm).toMatchObject({ state: "confirmed", firstConfirm: false, dailyActive: false });
    const welcome = await sendConfirmWelcome(env(db), confirm);

    expect(welcome.briefing.state).toBe("skipped");
    expect(briefingMails()).toHaveLength(1);
    expect(deepMails()).toHaveLength(1);
    expect(deepMails()[0]!.to).toEqual(["a@x.test"]);
    const row = sqlite.prepare("SELECT status, deep_report FROM email_subscribers").get() as Record<string, unknown>;
    expect(row).toMatchObject({ status: "unsubscribed", deep_report: 1 });
  });

  it("발송이 실패해도 구독은 active로 남는다", async () => {
    const { db, sqlite } = makeDb();
    await subscribeEmail(env(db), { email: "a@x.test", consent: true, lang: "ko", deepReport: true, deepCategories: ["nuclear"] }, req());
    resendStatus = 500;
    const confirm = await confirmEmail(db, confirmTokenFromLastMail());
    const welcome = await sendConfirmWelcome(env(db), confirm);

    expect(welcome.briefing.state).toBe("failed");
    expect(welcome.deep.state).toBe("failed");
    const row = sqlite.prepare("SELECT status, welcome_sent_at, deep_welcome_at FROM email_subscribers").get() as Record<string, unknown>;
    expect(row.status).toBe("active");
    // 한 통도 못 나갔으니 잠금은 돌려준다 — 「보냈다」로 남기지 않는다
    expect(row.welcome_sent_at).toBeNull();
    expect(row.deep_welcome_at).toBeNull();
  });

  it("0051 이전 DB(칸 없음)라도 확인은 깨지지 않고 발송만 건너뛴다", async () => {
    const { db, sqlite } = makeDb(["0034_email_subscribers", "0046_email_subscriber_country", "0050_email_deep_report"]);
    await subscribeEmail(env(db), { email: "a@x.test", consent: true, lang: "ko" }, req());
    const confirm = await confirmEmail(db, confirmTokenFromLastMail());
    const welcome = await sendConfirmWelcome(env(db), confirm);
    expect(welcome.briefing).toMatchObject({ state: "skipped", reason: "already-sent" });
    expect(briefingMails()).toHaveLength(0);
    const row = sqlite.prepare("SELECT status FROM email_subscribers").get() as Record<string, unknown>;
    expect(row.status).toBe("active");
  });

  it("심층 보고서만 신청한 사람의 확인 응답은 kind=deep — 사이트가 브리핑이 온다고 적지 않게 한다", async () => {
    const { db } = makeDb();
    await subscribeEmail(env(db), { email: "a@x.test", consent: true, lang: "ko", deepReport: true, daily: false, deepCategories: ["nuclear"] }, req());
    const token = confirmTokenFromLastMail();
    const url = `https://w.test/email/confirm?token=${token}&format=json`;
    const res = await handleEmailRequest(new Request(url, { headers: { accept: "application/json" } }), env(db), new URL(url));
    const json = (await res!.json()) as { state?: string; kind?: string };
    expect(json).toMatchObject({ state: "confirmed", kind: "deep" });
    expect(briefingMails()).toHaveLength(0);
  });

  it("워커의 확인 주소는 결과 쪽지를 그대로 돌려주고, 그 문구가 바로 발송을 안내한다", async () => {
    const { db } = makeDb();
    await subscribeEmail(env(db), { email: "a@x.test", consent: true, lang: "ko" }, req());
    const token = confirmTokenFromLastMail();
    const res = await handleEmailRequest(new Request(`https://w.test/email/confirm?token=${token}`), env(db), new URL(`https://w.test/email/confirm?token=${token}`));
    expect(res?.status).toBe(200);
    const html = await res!.text();
    expect(html).toContain("구독이 확인되었습니다");
    expect(html).toContain("한 통씩 보내 드립니다");
    // 가독성 다크 시안 — #02040a 터미널 머리띠 + #111827 다크 카드
    expect(html).toContain(">CROSSCHECKGLOBE<");
    expect(html).toContain(">MORNING BRIEF<");
    expect(html).toContain("background:#02040a");
    expect(html).toContain("background:#111827");
    expect(briefingMails()).toHaveLength(1);
  });

  it("확인 메일도 같은 터미널 머리띠를 쓰고, 한 통에 담기는 것에 트레이더 인텔리전스 내용을 적는다", async () => {
    const { db } = makeDb();
    await subscribeEmail(env(db), { email: "new@x.test", consent: true, lang: "ko" }, req());
    const confirm = mails[mails.length - 1]!;
    expect(confirm.subject).toContain("구독 확인해 주세요");
    expect(confirm.html).toContain(">CROSSCHECKGLOBE<");
    expect(confirm.html).toContain(">MORNING BRIEF<");
    expect(confirm.html).toContain("background:#02040a");
    expect(confirm.html).toContain("예측시장 24시간 급변");
    expect(confirm.html).toContain("1차 공식 원문");
    expect(confirm.html).toContain("전선별 새 소식");
  });

  it("심층 보고서 확인 메일은 WEEKLY INTEL 배지를 단다", async () => {
    const { db } = makeDb();
    await subscribeEmail(
      env(db),
      { email: "deep@x.test", consent: true, lang: "ko", deepReport: true, deepCategories: ["nuclear"] },
      req(),
    );
    const confirm = mails[mails.length - 1]!;
    expect(confirm.subject).toContain("심층 보고서 신청");
    expect(confirm.html).toContain(">WEEKLY INTEL<");
    expect(confirm.html).not.toContain(">MORNING BRIEF<");
  });
});

describe("워커 확인 처리의 서버 오류 — 무효 토큰(invalid)과 가른다", () => {
  const brokenDb = (message: string): D1Database =>
    ({
      prepare() {
        throw new Error(message);
      },
    }) as unknown as D1Database;

  it("DB 오류면 JSON 500 {ok:false, state:'error'}를 돌려주고, 로그에 토큰 원문은 남기지 않는다", async () => {
    const token = "b".repeat(64);
    const url = `https://w.test/email/confirm?token=${token}&format=json`;
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const res = await handleEmailRequest(
        new Request(url, { headers: { accept: "application/json" } }),
        env(brokenDb("D1_ERROR: no such column: deep_report_at")),
        new URL(url),
      );
      expect(res?.status).toBe(500);
      expect(await res!.json()).toMatchObject({ ok: false, state: "error" });
      expect(errorSpy).toHaveBeenCalled();
      const logged = errorSpy.mock.calls.flat().map(String).join(" ");
      expect(logged).toContain("no such column");
      expect(logged).not.toContain(token);
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("format=json이 아닌 직접 링크 요청에도 500과 오류 안내를 돌려준다", async () => {
    const token = "c".repeat(64);
    const url = `https://w.test/email/confirm?token=${token}`;
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const res = await handleEmailRequest(
        new Request(url),
        env(brokenDb("D1_ERROR: database is locked")),
        new URL(url),
      );
      expect(res?.status).toBe(500);
      const html = await res!.text();
      expect(html).toContain("일시적인 서버 오류로 확인을 마치지 못했습니다");
      expect(html).toContain("잠시 뒤 같은 링크를 다시 열어 주세요");
      expect(html).not.toContain("링크가 유효하지 않습니다");
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("행이 없는 진짜 무효 토큰은 지금처럼 200 state:invalid다", async () => {
    const { db } = makeDb();
    const token = "d".repeat(64);
    const url = `https://w.test/email/confirm?token=${token}&format=json`;
    const res = await handleEmailRequest(
      new Request(url, { headers: { accept: "application/json" } }),
      env(db),
      new URL(url),
    );
    expect(res?.status).toBe(200);
    expect(await res!.json()).toMatchObject({ ok: false, state: "invalid" });
  });
});

describe("워커→사이트 내부 인증 — 확인 직후 브리핑이 /api 읽기 가드를 통과한다", () => {
  it("INGEST_CRON_SECRET 을 Authorization: Bearer 로 붙여 브리핑 본문이 나간다(없으면 403 으로 브리핑 실패)", async () => {
    const siteCalls: { path: string; authorization: string | null }[] = [];
    const resendCalls: (string | null)[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: { headers?: Record<string, string>; body?: string }) => {
        const parsed = new URL(String(url));
        const headers = new Headers(init?.headers);
        if (parsed.hostname === "api.resend.com") {
          resendCalls.push(headers.get("authorization"));
          mails.push(JSON.parse(String(init?.body)) as Mail);
          return new Response("{}", { status: 200 });
        }
        siteCalls.push({ path: parsed.pathname, authorization: headers.get("authorization") });
        // 사이트 프로덕션 읽기 가드와 같은 규칙
        if (headers.get("authorization") !== "Bearer worker-secret") {
          return Response.json({ error: "api_access_denied" }, { status: 403, headers: { "X-Api-Guard": "read-session" } });
        }
        if (parsed.pathname.includes("official-docs")) return Response.json(feeds.docs);
        if (parsed.pathname.includes("news-stream")) return Response.json(feeds.news);
        return Response.json({});
      }),
    );

    // 1) 시크릿이 설정된 워커 — 모든 사이트 호출에 Bearer 가 붙고 브리핑이 나간다
    {
      const { db, sqlite } = makeDb();
      const withSecret = { ...(env(db) as Record<string, unknown>), INGEST_CRON_SECRET: "worker-secret" } as never;
      await subscribeEmail(withSecret, { email: "ok@x.test", consent: true, lang: "ko" }, req());
      const confirm = await confirmEmail(db, confirmTokenFromLastMail());
      const welcome = await sendConfirmWelcome(withSecret, confirm);
      expect(welcome.briefing.state).toBe("sent");
      expect(siteCalls.length).toBeGreaterThan(0);
      expect(siteCalls.every((call) => call.authorization === "Bearer worker-secret")).toBe(true);
      expect(siteCalls.map((c) => c.path)).toEqual(expect.arrayContaining(["/api/news-stream", "/api/official-docs"]));
      expect(resendCalls.every((value) => value !== "Bearer worker-secret")).toBe(true);
      const row = sqlite.prepare("SELECT status FROM email_subscribers").get() as Record<string, unknown>;
      expect(row.status).toBe("active");
    }

    // 2) 시크릿이 없는 워커 — Authorization 헤더를 붙이지 않고, 403 이면 브리핑을 못 만든다
    siteCalls.length = 0;
    mails = [];
    {
      const { db } = makeDb([
        "0016_ukmto_incidents",
        "0017_navarea_features",
        "0032_ukmto_first_seen",
        "0032_war_risk_quotes",
        "0034_email_subscribers",
        "0046_email_subscriber_country",
        "0050_email_deep_report",
        "0051_email_welcome_sent",
        "0063_trader_mail",
      ]);
      const noSecret = env(db);
      await subscribeEmail(noSecret, { email: "nok@x.test", consent: true, lang: "ko" }, req());
      const confirm = await confirmEmail(db, confirmTokenFromLastMail());
      const welcome = await sendConfirmWelcome(noSecret, confirm);
      expect(welcome.briefing).toMatchObject({ state: "failed", reason: "brief_unavailable" });
      expect(siteCalls.length).toBeGreaterThan(0);
      expect(siteCalls.every((call) => call.authorization === null)).toBe(true);
    }
  });
});
