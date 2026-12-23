// @vitest-environment node
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runWeeklyDeepReports, type WeeklyDeepReportOptions } from "../../../src/lib/insight/deepReportWeekly";
import type { OutgoingMail } from "../../../src/lib/insight/dailyBriefingDispatch";
import { d1DeepDraftStore } from "../../../src/lib/insight/deepReportDraftCache";
import { memoryDeepDigestStore } from "../../../src/lib/insight/morningDeepDigest";

/**
 * 요일별 정기 심층 보고서를 **진짜 SQLite(D1 흉내)** 로 끝까지 돌린다.
 * 여기서 보는 것: 오늘 요일 분야를 고른 사람에게만 가는가 · 같은 날 두 번 나가지 않는가 ·
 * 원천을 못 받으면 아무것도 안 가는가 · 자료가 없으면 지어내지 않고 없다고 적는가 ·
 * 해지 열쇠(심층 전용)와 하루 1통 잠금(장부 + Resend 키)이 실제로 걸리는가.
 */

const MIGRATIONS = [
  "0034_email_subscribers",
  "0046_email_subscriber_country",
  "0050_email_deep_report",
  "0051_deep_report_cron",
  "0053_deep_report_drafts",
  "0063_trader_mail",
];

/** 2026-12-10 22:30 UTC = 2026-12-11(금) 07:30 KST → 오늘 분야는 nuclear(핵·군비통제) */
const FRI = Date.parse("2026-12-10T22:30:00Z");
/** 2026-12-09 22:30 UTC = 2026-12-10(목) 07:30 KST → battlefield(전장·분쟁) */
const THU = Date.parse("2026-12-09T22:30:00Z");
const HOURS = 3_600_000;
const DAYS = 24 * HOURS;
/** 심층 전용 해지 열쇠 — 실제와 같은 64자 hex(주소마다 다르다) */
const tokenFor = (email: string) => createHash("sha256").update(`deep:${email}`).digest("hex");

const NEWS = {
  ko: {
    verified: [
      {
        id: "n-nuclear",
        title: "North Korea expands uranium enrichment, IAEA says",
        titleKo: "북한, 우라늄 농축 시설 확장…IAEA 밝혀",
        link: "https://news.test/nuclear",
        source: "Reuters",
        pubDate: new Date(FRI - 5 * DAYS).toISOString(), // 닷새 전 — 주간 창(7일) 안
        theater: "korea",
        trustTier: 1,
      },
      {
        id: "n-diplo",
        title: "Foreign ministers meet for summit talks",
        titleKo: "외교장관 회담…정상회담 의제 조율",
        link: "https://news.test/diplo",
        source: "AP",
        pubDate: new Date(FRI - 2 * HOURS).toISOString(),
        theater: "global",
        trustTier: 1,
      },
    ],
    stateMedia: [],
  },
  en: {
    verified: [
      {
        id: "n-nuclear-en",
        title: "North Korea expands uranium enrichment, IAEA says",
        link: "https://news.test/nuclear-en",
        source: "Reuters",
        pubDate: new Date(FRI - 5 * DAYS).toISOString(),
        theater: "korea",
        trustTier: 1,
      },
    ],
    stateMedia: [],
  },
};

const DOCS = {
  docs: [
    {
      id: "d-nuclear",
      issuerId: "iaea",
      kind: "statement",
      weight: "one-side",
      title: "IAEA statement on enrichment",
      titleKo: "IAEA, 농축 관련 성명",
      url: "https://docs.test/nuclear",
      summary: "The Agency confirms enrichment activity at the declared site.",
      tags: "topic:nuclear",
      feed: "f",
      agency: "IAEA",
      publishedAt: new Date(FRI - 2 * DAYS).toISOString(),
    },
  ],
};

function makeDb() {
  const sqlite = new DatabaseSync(":memory:");
  for (const f of MIGRATIONS) sqlite.exec(readFileSync(`drizzle/${f}.sql`, "utf8"));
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
  return { sqlite, db: db as unknown as WeeklyDeepReportOptions["db"] };
}

function seed(
  sqlite: DatabaseSync,
  row: {
    email: string;
    lang?: string;
    country?: string;
    categories?: string;
    deep?: number;
    status?: string;
    token?: string | null;
  },
) {
  sqlite
    .prepare(
      `INSERT INTO email_subscribers
        (email, lang, country, status, unsub_token, created_at, confirm_sent_at, consent_at,
         deep_report, deep_categories, deep_unsub_token)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      row.email,
      row.lang ?? "ko",
      row.country ?? "KR",
      row.status ?? "active",
      createHash("sha256").update(row.email).digest("hex"),
      "2026-12-01T00:00:00.000Z",
      "2026-12-01T00:00:00.000Z",
      "2026-12-01T00:00:00.000Z",
      row.deep ?? 1,
      row.categories ?? "nuclear",
      row.token === undefined ? tokenFor(row.email) : row.token,
    );
}

let mails: OutgoingMail[] = [];
let feedCalls: string[] = [];

function stubFetch(opts: { failNews?: boolean } = {}) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string) => {
      const url = String(input);
      feedCalls.push(url);
      if (url.includes("/api/news-stream")) {
        if (opts.failNews) return new Response("boom", { status: 503 });
        const lang = url.includes("lang=en") ? "en" : "ko";
        return Response.json(NEWS[lang]);
      }
      if (url.includes("/api/official-docs")) return Response.json(DOCS);
      return new Response("not found", { status: 404 });
    }),
  );
}

function options(db: WeeklyDeepReportOptions["db"], over: Partial<WeeklyDeepReportOptions> = {}) {
  return {
    db,
    publicBase: "https://cv.test",
    canSend: true,
    send: async (mail: OutgoingMail) => {
      mails.push(mail);
      return { ok: true };
    },
    now: FRI,
    retryDelayMs: 0,
    ...over,
  } satisfies WeeklyDeepReportOptions;
}

beforeEach(() => {
  mails = [];
  feedCalls = [];
  stubFetch();
});
afterEach(() => vi.unstubAllGlobals());

describe("요일별 정기 심층 보고서 — 실제 D1로 끝까지", () => {
  it("금요일에는 핵·군비통제를 고른 사람에게만 한 통씩 — 다른 분야·심층 끈 사람·확인 전은 빠진다", async () => {
    const { db, sqlite } = makeDb();
    seed(sqlite, { email: "ko@x.test", categories: "nuclear" });
    seed(sqlite, { email: "en@x.test", lang: "en", country: "US", categories: "nuclear" });
    seed(sqlite, { email: "diplo@x.test", categories: "diplomacy" });
    seed(sqlite, { email: "off@x.test", categories: "nuclear", deep: 0 });
    // 심층 보고서는 확인 링크를 누르기 전에는 켜지지 않는다 — 신청만 해 둔 사람에게는 가지 않는다
    seed(sqlite, { email: "pending@x.test", categories: "nuclear", deep: 0, status: "pending" });
    seed(sqlite, { email: "never@x.test", categories: "", deep: 0, status: "unsubscribed" });

    const result = await runWeeklyDeepReports(options(db));

    expect(result).toMatchObject({
      skipped: false,
      reason: "sent",
      dateKey: "2026-12-11",
      weekday: 5,
      category: "nuclear",
      recipients: 2,
      sent: 2,
      failed: 0,
    });
    expect(mails.map((m) => m.to).sort()).toEqual(["en@x.test", "ko@x.test"]);
    // 한국어 판은 한국어 제목, 영어 판은 영어 제목
    const ko = mails.find((m) => m.to === "ko@x.test")!;
    const en = mails.find((m) => m.to === "en@x.test")!;
    expect(ko.subject).toContain("핵·군비통제");
    expect(ko.subject).toContain("소식 1건");
    expect(en.subject).toContain("Nuclear & arms control");
    // 주간 창(7일) — 닷새 전 소식을 싣고, 창을 넓혔다는 문장 대신 창을 밝힌다
    expect(ko.html).toContain("https://news.test/nuclear");
    expect(ko.html).toContain("확인 창은 최근 7일입니다");
    expect(ko.html).not.toContain("넓혀서");
    // 그날 분야가 아닌 소식은 싣지 않는다
    expect(ko.html).not.toContain("https://news.test/diplo");
    // 심층 전용 해지 열쇠 + 분야 변경 링크
    expect(ko.html).toContain("https://cv.test/email/unsubscribe?token=");
    expect(ko.html).toContain("https://cv.test/email/deep-prefs?token=");
    expect(ko.headers["List-Unsubscribe"]).toContain("/email/unsubscribe?token=");

    // Resend 키는 deep-weekly-{날짜}-{분야}-{구독자키}
    for (const mail of mails) {
      expect(mail.idempotencyKey).toMatch(/^deep-weekly-2026-12-11-nuclear-[a-f0-9]{32}$/);
    }
    expect(new Set(mails.map((m) => m.idempotencyKey)).size).toBe(2);

    // D1 장부: 실행 1줄(끝남) + 발송 2줄
    const run = sqlite.prepare("SELECT * FROM deep_report_runs").get() as Record<string, unknown>;
    expect(run).toMatchObject({ date_key: "2026-12-11", category: "nuclear", sent: 2, failed: 0, news_count: 1 });
    expect(run.finished_at).toBeTruthy();
    const ledger = sqlite.prepare("SELECT email_key, idempotency_key FROM deep_report_sends").all() as Record<string, string>[];
    expect(ledger).toHaveLength(2);
    for (const row of ledger) expect(row.idempotency_key).toMatch(/^deep-weekly-2026-12-11-nuclear-[a-f0-9]{32}$/);
  });

  it("모닝 브리핑을 해지해도 심층 보고서는 계속 온다 — 신청·해지는 따로다", async () => {
    const { db, sqlite } = makeDb();
    // 모닝 브리핑만 해지한 사람 — 심층 보고서는 그대로 받는다
    seed(sqlite, { email: "brief-off@x.test", categories: "nuclear", status: "unsubscribed" });
    // 모닝 브리핑을 다시 확인하는 중인 사람 — 이미 켜진 심층 보고서는 그대로 온다
    seed(sqlite, { email: "brief-pending@x.test", categories: "nuclear", status: "pending" });
    // 심층만 해지한 사람 — 오지 않는다
    seed(sqlite, { email: "deep-off@x.test", categories: "", deep: 0 });

    const result = await runWeeklyDeepReports(options(db));
    expect(result).toMatchObject({ reason: "sent", recipients: 2, sent: 2 });
    expect(mails.map((m) => m.to).sort()).toEqual(["brief-off@x.test", "brief-pending@x.test"]);
  });

  it("같은 날 두 번 돌아도 두 번째는 아무것도 보내지 않는다 — 실행 잠금과 발송 장부 두 겹", async () => {
    const { db, sqlite } = makeDb();
    seed(sqlite, { email: "ko@x.test", categories: "nuclear" });

    await runWeeklyDeepReports(options(db));
    expect(mails).toHaveLength(1);

    // 07:30 크론이 한 번 더 돌아도(또는 10분 크론이 이어서 하려 해도) 두 통이 되지 않는다
    const again = await runWeeklyDeepReports(options(db));
    expect(again).toMatchObject({ skipped: true, reason: "already-sent" });
    expect(mails).toHaveLength(1);

    // 실행 기록만 지우고 장부를 남긴 채 다시 돌아도(잠금이 풀린 상황) 장부가 막는다
    sqlite.prepare("DELETE FROM deep_report_runs").run();
    const ledgerOnly = await runWeeklyDeepReports(options(db));
    expect(ledgerOnly.sent).toBe(0);
    expect(mails).toHaveLength(1);
  });

  it("force면 그 날짜·분야를 지우고 한 번 더 보낸다(수동 재발송)", async () => {
    const { db, sqlite } = makeDb();
    seed(sqlite, { email: "ko@x.test", categories: "nuclear" });
    await runWeeklyDeepReports(options(db));
    expect(mails).toHaveLength(1);

    const resent = await runWeeklyDeepReports(options(db, { force: true }));
    expect(resent.sent).toBe(1);
    expect(mails).toHaveLength(2);
    expect(mails[0]!.idempotencyKey).toBe(mails[1]!.idempotencyKey);
  });

  it("다른 요일에는 다른 분야가 나간다 — 목요일은 전장·분쟁", async () => {
    const { db, sqlite } = makeDb();
    seed(sqlite, { email: "mil@x.test", categories: "military,battlefield" });
    seed(sqlite, { email: "nuc@x.test", categories: "nuclear" });

    const result = await runWeeklyDeepReports(options(db, { now: THU }));
    expect(result).toMatchObject({ dateKey: "2026-12-10", weekday: 4, category: "battlefield", sent: 1 });
    expect(mails.map((m) => m.to)).toEqual(["mil@x.test"]);
    // 전장 분야에 핵 소식은 싣지 않는다
    expect(mails[0]!.html).not.toContain("https://news.test/nuclear");
  });

  it("그 분야에 확인된 것이 없으면 지어내지 않고 「현재 확인된 신규 항목 없음」이라고 적어 보낸다", async () => {
    vi.unstubAllGlobals();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string) => {
        const url = String(input);
        if (url.includes("/api/news-stream")) return Response.json({ verified: [], stateMedia: [] });
        if (url.includes("/api/official-docs")) return Response.json({ docs: [] });
        return new Response("not found", { status: 404 });
      }),
    );
    const { db, sqlite } = makeDb();
    seed(sqlite, { email: "ko@x.test", categories: "nuclear" });

    const result = await runWeeklyDeepReports(options(db));
    expect(result.sent).toBe(1);
    expect(mails[0]!.subject).toContain("신규 없음");
    expect(mails[0]!.html).toContain("현재 확인된 신규 항목 없음");
    expect(mails[0]!.html).not.toContain("https://news.test/");
  });

  it("소식 원천을 아예 못 받으면 아무도 받지 않는다 — 못 받은 것을 '신규 없음'으로 적지 않는다", async () => {
    vi.unstubAllGlobals();
    stubFetch({ failNews: true });
    const { db, sqlite } = makeDb();
    seed(sqlite, { email: "ko@x.test", categories: "nuclear" });

    const result = await runWeeklyDeepReports(options(db));
    expect(result).toMatchObject({ reason: "feed_unavailable", sent: 0, failed: 0 });
    expect(mails).toHaveLength(0);
    const run = sqlite.prepare("SELECT * FROM deep_report_runs").get() as Record<string, unknown>;
    expect(run.finished_at).toBeNull(); // 끝나지 않은 실행 → 10분 크론이 이어서 시도한다
    expect(String(run.error)).toContain("news feed unavailable");
  });

  it("보낼 사람이 없어도 실행 기록을 남겨 같은 날 되풀이하지 않는다", async () => {
    const { db, sqlite } = makeDb();
    seed(sqlite, { email: "off@x.test", categories: "nuclear", deep: 0 });

    const result = await runWeeklyDeepReports(options(db));
    expect(result).toMatchObject({ reason: "no-recipients", recipients: 0 });
    expect(mails).toHaveLength(0);
    const run = sqlite.prepare("SELECT finished_at FROM deep_report_runs").get() as { finished_at: string | null };
    expect(run.finished_at).toBeTruthy();
    // 소식 원천은 부르지도 않는다(받는 사람 0명)
    expect(feedCalls).toHaveLength(0);
  });

  it("dryRun은 누구에게 무엇이 갈지만 보여 주고, 보내지도 기록하지도 않는다", async () => {
    const { db, sqlite } = makeDb();
    seed(sqlite, { email: "ko@x.test", categories: "nuclear" });
    seed(sqlite, { email: "en@x.test", lang: "en", country: "US", categories: "nuclear" });

    const result = await runWeeklyDeepReports(options(db, { dryRun: true }));
    expect(result).toMatchObject({ reason: "dry-run", category: "nuclear", recipients: 2, sent: 0 });
    expect(result.preview?.map((p) => p.lang).sort()).toEqual(["en", "ko"]);
    expect(mails).toHaveLength(0);
    expect(sqlite.prepare("SELECT COUNT(*) AS c FROM deep_report_runs").get()).toMatchObject({ c: 0 });
    expect(sqlite.prepare("SELECT COUNT(*) AS c FROM deep_report_sends").get()).toMatchObject({ c: 0 });
  });

  it("한 통이 실패하면 장부에 남기지 않아 다음 재시도가 그 사람에게만 다시 보낸다", async () => {
    const { db, sqlite } = makeDb();
    seed(sqlite, { email: "ok@x.test", categories: "nuclear" });
    seed(sqlite, { email: "bad@x.test", categories: "nuclear" });
    let first = true;
    const send = async (mail: OutgoingMail) => {
      if (mail.to === "bad@x.test" && first) return { ok: false, error: "resend 429" };
      mails.push(mail);
      return { ok: true };
    };

    const firstRun = await runWeeklyDeepReports(options(db, { send }));
    expect(firstRun).toMatchObject({ sent: 1, failed: 1, reason: "partial" });
    expect(sqlite.prepare("SELECT COUNT(*) AS c FROM deep_report_sends").get()).toMatchObject({ c: 1 });

    // 15분이 지난 뒤 10분 크론이 이어서 한다 — 끝난 실행이 아니라 started_at만 갱신하고 다시 돈다
    first = false;
    const retry = await runWeeklyDeepReports(options(db, { send, now: FRI + 20 * 60_000, retryOnly: true }));
    expect(retry).toMatchObject({ sent: 1, failed: 0 });
    expect(mails.map((m) => m.to)).toEqual(["ok@x.test", "bad@x.test"]);
    expect(sqlite.prepare("SELECT COUNT(*) AS c FROM deep_report_sends").get()).toMatchObject({ c: 2 });
  });

  it("같은 날·분야·언어의 원고는 한 번만 쓴다 — 구독자가 둘이어도 모델 호출은 1번", async () => {
    const { db, sqlite } = makeDb();
    seed(sqlite, { email: "a@x.test", categories: "nuclear" });
    seed(sqlite, { email: "b@x.test", categories: "nuclear" });
    let calls = 0;
    const narrativeWriter = async () => {
      calls += 1;
      const sections: Record<string, string[]> = {};
      for (const key of ["what", "analysis", "divide", "consensus", "inference"]) {
        sections[key] = [`${key} 절은 첨부한 보도와 공식 문서만 보고 쓴 문단입니다[[1]]. 근거 밖의 수치나 날짜는 넣지 않았습니다.`];
      }
      return JSON.stringify({
        summary: "이번 주 핵 분야에서는 농축 시설 확장 보도가 나왔고, 공식 문서가 그 뒤를 받았습니다[[1]]. 독립 기관 인용은 원문 그대로 2번 절에 실었습니다.",
        sections,
      });
    };
    const result = await runWeeklyDeepReports(
      options(db, { narrativeWriter, draftStore: d1DeepDraftStore(db) }),
    );
    expect(result).toMatchObject({ reason: "sent", sent: 2 });
    expect(calls).toBe(1);
    for (const mail of mails) expect(mail.html).toContain("농축 시설 확장 보도가 나왔고");
    // 원고는 날짜·분야·언어 하나에 한 줄만 남는다
    const drafts = sqlite.prepare("SELECT date_key, category, lang FROM deep_report_drafts").all() as Record<string, string>[];
    expect(drafts).toEqual([{ date_key: "2026-12-11", category: "nuclear", lang: "ko" }]);
  });

  it("10분 크론의 재시도는 저장해 둔 원고를 다시 쓴다 — 모델을 두 번 부르지 않는다", async () => {
    const { db, sqlite } = makeDb();
    seed(sqlite, { email: "ok@x.test", categories: "nuclear" });
    seed(sqlite, { email: "bad@x.test", categories: "nuclear" });
    let calls = 0;
    const narrativeWriter = async () => {
      calls += 1;
      const sections: Record<string, string[]> = {};
      for (const key of ["what", "analysis", "divide", "consensus", "inference"]) {
        sections[key] = [`${key} 절은 첨부한 자료만 보고 쓴 문단입니다[[1]]. 모델이 쓴 글이라는 표시를 남깁니다.`];
      }
      return JSON.stringify({ summary: "첫 번째 호출에서 쓴 요약입니다. 보도 한 건과 문서 한 건을 견주어 정리했습니다[[1]].", sections });
    };
    const store = d1DeepDraftStore(db);
    let first = true;
    const send = async (mail: OutgoingMail) => {
      if (mail.to === "bad@x.test" && first) return { ok: false, error: "resend 429" };
      mails.push(mail);
      return { ok: true };
    };
    const firstRun = await runWeeklyDeepReports(options(db, { send, narrativeWriter, draftStore: store }));
    expect(firstRun).toMatchObject({ sent: 1, failed: 1 });
    expect(calls).toBe(1);

    first = false;
    const retry = await runWeeklyDeepReports(
      options(db, { send, narrativeWriter, draftStore: store, now: FRI + 20 * 60_000, retryOnly: true }),
    );
    expect(retry).toMatchObject({ sent: 1, failed: 0 });
    expect(calls).toBe(1);
    expect(mails.at(-1)!.html).toContain("첫 번째 호출에서 쓴 요약입니다");
  });

  it("모델 호출이 실패하면 규칙 조립으로 가고, 5번 절에 해설이 빠진 이유를 적는다", async () => {
    const { db, sqlite } = makeDb();
    seed(sqlite, { email: "ko@x.test", categories: "nuclear" });
    const result = await runWeeklyDeepReports(
      options(db, { narrativeWriter: async () => null }),
    );
    expect(result).toMatchObject({ sent: 1 });
    expect(mails[0]!.html).toContain("호출이 실패해");
    expect(mails[0]!.html).not.toContain("앞으로 볼 신호는 셋");
    // 실패한 원고는 저장하지 않는다 — 다음 실행이 다시 쓴다
    expect(sqlite.prepare("SELECT COUNT(*) AS c FROM deep_report_drafts").get()).toMatchObject({ c: 0 });
  });
});

describe("아침 1통 통합(consolidateActive) — 모닝 브리핑 active 구독자는 따로 보내지 않고 요약을 남긴다", () => {
  it("active 구독자는 발송에서 빠지고(대신 요약·다이제스트), 모닝 브리핑을 끈 심층 전용 구독자만 따로 한 통을 받는다", async () => {
    const { db, sqlite } = makeDb();
    seed(sqlite, { email: "ko-active@x.test", categories: "nuclear", status: "active" });
    seed(sqlite, { email: "en-active@x.test", lang: "en", country: "US", categories: "nuclear", status: "active" });
    seed(sqlite, { email: "ko-deep-only@x.test", categories: "nuclear", status: "unsubscribed" });
    const digestStore = memoryDeepDigestStore();

    const result = await runWeeklyDeepReports(
      options(db, { consolidateActive: true, digestStore }),
    );

    // 따로 나간 한 통은 모닝 브리핑을 끈 사람에게만 — active 2명은 아침 한 통(모닝 브리핑)으로 옮겨진다
    expect(mails.map((m) => m.to)).toEqual(["ko-deep-only@x.test"]);
    expect(result).toMatchObject({
      reason: "sent",
      recipients: 3,
      sent: 1,
      failed: 0,
      embedded: 2,
    });
    // 한국어·영어 두 판 모두 아침 한 통이 읽을 다이제스트가 남는다(영어는 따로 보낼 사람이 없어도 만들어야 한다)
    expect(digestStore.keys().sort()).toEqual(["2026-12-11|nuclear|en", "2026-12-11|nuclear|ko"]);
    const koDigest = await digestStore.get("2026-12-11", "nuclear", "ko");
    expect(koDigest).toMatchObject({ title: "핵·군비통제", sections: 6, lang: "ko" });
    expect(koDigest!.summary.length).toBeGreaterThan(10);
    const enDigest = await digestStore.get("2026-12-11", "nuclear", "en");
    expect(enDigest).toMatchObject({ title: "Nuclear & arms control", sections: 6, lang: "en" });
    // 발송 장부에는 실제로 따로 나간 한 통만 남는다
    const ledger = sqlite.prepare("SELECT COUNT(*) AS c FROM deep_report_sends").get() as { c: number };
    expect(ledger.c).toBe(1);
    const run = sqlite.prepare("SELECT recipient_count, sent FROM deep_report_runs").get() as { recipient_count: number; sent: number };
    expect(run).toEqual({ recipient_count: 3, sent: 1 });
  });

  it("기본값(consolidateActive 없음)은 지금처럼 active 구독자에게도 따로 보낸다", async () => {
    const { db, sqlite } = makeDb();
    seed(sqlite, { email: "ko-active@x.test", categories: "nuclear", status: "active" });
    const result = await runWeeklyDeepReports(options(db));
    expect(result).toMatchObject({ sent: 1, recipients: 1 });
    expect(mails.map((m) => m.to)).toEqual(["ko-active@x.test"]);
    expect(result.embedded).toBeUndefined();
  });
});
