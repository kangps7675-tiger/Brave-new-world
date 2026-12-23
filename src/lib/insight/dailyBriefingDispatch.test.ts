import { describe, expect, it } from "vitest";
import {
  runDailyBriefing,
  sendWelcomeBriefing,
  type DispatchDb,
  type DispatchStmt,
  type OutgoingMail,
} from "./dailyBriefingDispatch";
import type { NewsStreamItem } from "@/lib/news/types";
import { memoryTraderSummaryStore } from "./traderTerminalSummary";

/**
 * 하루 한 번 발송의 순서를 가짜 D1·가짜 Resend로 끝까지 돌린다.
 * 여기서 보는 것: 하루 두 번 나가지 않는가 · 브리핑이 본문인가 · 못 만들면 해상 요약인가 ·
 * 빈 날은 보내지 않는가 · 구독자마다 해지 링크와 헤더가 붙는가.
 */

const NOW = Date.parse("2026-12-07T22:00:00Z"); // 2026-12-08 07:00 KST
const iso = (ms: number) => new Date(ms).toISOString();

type Sub = {
  email: string;
  lang: string;
  status: string;
  unsub_token: string;
  country?: string | null;
  plan?: string | null;
  desk_watchlist?: string | null;
  deep_report?: number | null;
  deep_categories?: string | null;
};
const TOKEN_KO = "a".repeat(64);
const TOKEN_EN = "b".repeat(64);

class FakeDb implements DispatchDb {
  runs = new Map<string, { window_date: string; started_at: string; finished_at: string | null; error?: string | null }>();
  subs: Sub[];
  quotes: Record<string, unknown>[] = [];
  ukmto: Record<string, unknown>[] = [];
  nga: Record<string, unknown>[] = [];
  digests = new Map<string, Record<string, unknown>>();

  constructor(subs: Sub[]) {
    this.subs = subs;
  }

  prepare(sql: string): DispatchStmt {
    return new FakeStmt(this, sql.replace(/\s+/g, " ").trim());
  }

  run(sql: string, args: unknown[]): number {
    if (sql.startsWith("INSERT INTO email_digest_runs")) {
      const key = String(args[0]);
      if (this.runs.has(key)) return 0;
      this.runs.set(key, { window_date: key, started_at: String(args[1]), finished_at: null });
      return 1;
    }
    if (sql.startsWith("DELETE FROM email_digest_runs")) {
      return this.runs.delete(String(args[0])) ? 1 : 0;
    }
    const row = this.runs.get(String(args[args.length - 1]));
    if (sql.includes("'gave-up'")) {
      if (!row) return 0;
      row.finished_at = String(args[0]);
      row.error = "gave-up";
      return 1;
    }
    if (sql.includes("SET started_at")) {
      if (!row) return 0;
      row.started_at = String(args[0]);
      row.error = null;
      return 1;
    }
    if (sql.includes("SET finished_at = ?1, incident_count")) {
      if (!row) return 0;
      row.finished_at = args[0] === null ? null : String(args[0]);
      row.error = (args[5] as string | null) ?? null;
      return 1;
    }
    throw new Error(`unhandled run: ${sql}`);
  }

  first(sql: string, args: unknown[]): Record<string, unknown> | null {
    if (sql.includes("FROM email_digest_runs")) return this.runs.get(String(args[0])) ?? null;
    if (sql.includes("FROM trader_mail_deep_digests")) {
      return this.digests.get(`${String(args[0])}|${String(args[1])}|${String(args[2])}`) ?? null;
    }
    throw new Error(`unhandled first: ${sql}`);
  }

  all(sql: string): Record<string, unknown>[] {
    if (sql.includes("FROM email_subscribers")) return this.subs.filter((s) => s.status === "active");
    if (sql.includes("FROM ukmto_incidents")) return this.ukmto;
    if (sql.includes("FROM navarea_features")) return this.nga;
    if (sql.includes("FROM war_risk_quotes")) return this.quotes;
    throw new Error(`unhandled all: ${sql}`);
  }
}

class FakeStmt implements DispatchStmt {
  private args: unknown[] = [];
  constructor(private db: FakeDb, private sql: string) {}
  bind(...values: unknown[]): DispatchStmt {
    this.args = values;
    return this;
  }
  async first<T>(): Promise<T | null> {
    return this.db.first(this.sql, this.args) as T | null;
  }
  async all<T>(): Promise<{ results?: T[] }> {
    return { results: this.db.all(this.sql) as T[] };
  }
  async run(): Promise<{ meta?: { changes?: number } }> {
    return { meta: { changes: this.db.run(this.sql, this.args) } };
  }
}

const news = (o: Partial<NewsStreamItem> = {}): NewsStreamItem => ({
  id: "n1",
  title: "Tanker traffic halted near Hormuz",
  link: "https://news.test/n1",
  source: "Reuters",
  pubDate: iso(NOW - 2 * 3_600_000),
  theater: "middle-east",
  trustTier: 1,
  ...o,
});

const briefFeeds = () => ({
  "news-stream": {
    fetchedAt: iso(NOW),
    hero: null,
    verified: [news()],
    stateMedia: [],
    stats: { total: 1, tier1: 1, tier2: 0, tier3: 0, theaters: {} },
  },
  "official-docs": {
    docs: [
      {
        id: "d1",
        issuerId: "us",
        kind: "factsheet",
        title: "Fact sheet on Korea and Japan",
        url: "https://www.state.gov/fact-sheet-korea",
        publishedAt: iso(NOW - 20 * 3_600_000),
        summary: "Summary",
        tags: "",
        feed: "f",
        agency: "State",
      },
    ],
  },
});

/** 사이트의 두 읽기 API만 흉내 낸다. 그 밖의 주소로 가면 테스트가 실패한다 */
function feedFetch(ok: boolean): typeof fetch {
  const payload = briefFeeds();
  return (async (input: RequestInfo | URL) => {
    if (!ok) throw new Error("feed down");
    const url = new URL(String(input));
    const body = url.pathname.includes("official-docs") ? payload["official-docs"] : payload["news-stream"];
    return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  }) as unknown as typeof fetch;
}


/**
 * 사이트 읽기 API와 Anthropic 번역을 함께 흉내 낸다.
 * 번역 호출은 세어 두고, 번역문은 `ja:`/`de:` 접두사를 붙여 원문과 구분한다.
 */
function localeFetch(options: { lang?: string; fail?: boolean } = {}) {
  const calls: { language: string; count: number }[] = [];
  const impl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.startsWith("https://api.anthropic.com")) {
      const body = JSON.parse(String(init?.body ?? "{}")) as {
        messages?: { content?: string }[];
      };
      const user = JSON.parse(body.messages?.[0]?.content ?? "{}") as { language?: string; strings?: string[] };
      calls.push({ language: user.language ?? "", count: user.strings?.length ?? 0 });
      if (options.fail) return new Response("upstream error", { status: 500 });
      const prefix = options.lang ?? "ja";
      const strings = (user.strings ?? []).map((s) => `${prefix}:${s}`);
      return new Response(JSON.stringify({ content: [{ type: "text", text: JSON.stringify({ strings }) }] }), {
        status: 200,
      });
    }
    const payload = briefFeeds();
    const parsed = new URL(url);
    const body = parsed.pathname.includes("official-docs") ? payload["official-docs"] : payload["news-stream"];
    return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  }) as unknown as typeof fetch;
  return { calls, fetchImpl: impl };
}

function recorder() {
  const sent: OutgoingMail[] = [];
  const send = async (mail: OutgoingMail) => {
    sent.push(mail);
    return { ok: true };
  };
  return { sent, send };
}

const quoteRow = {
  region: "hormuz",
  rate_pct: 0.7,
  rate_high_pct: null,
  rate_prev_pct: 0.5,
  direction: "up",
  outlet: "gCaptain",
  headline: "War-risk premiums rise",
  url: "https://news.test/quote",
  published_at: iso(NOW - 2 * 3_600_000),
  ingested_at: iso(NOW - 3_600_000),
};

const baseOptions = (db: FakeDb, send: (m: OutgoingMail) => Promise<{ ok: boolean }>, fetchImpl: typeof fetch) => ({
  db,
  publicBase: "https://site.test",
  canSend: true,
  send,
  fetchImpl,
  now: NOW,
  // 다시 부르는 대기 시간은 시험에서 0 — 실제 발송은 0.5초부터 시작한다
  retryDelayMs: 0,
});

describe("하루 한 번 발송", () => {
  it("매일 아침 브리핑을 한 번 보내고, 같은 날 두 번째는 보내지 않는다", async () => {
    const db = new FakeDb([
      { email: "ko@test.com", lang: "ko", status: "active", unsub_token: TOKEN_KO },
    ]);
    const { sent, send } = recorder();

    const first = await runDailyBriefing(baseOptions(db, send, feedFetch(true)));
    expect(first.mode).toBe("brief");
    expect(first.reason).toBe("sent");
    expect(first.dateKey).toBe("2026-12-08");
    expect(first.news).toBe(1);
    expect(first.sent).toBe(1);
    expect(sent).toHaveLength(1);

    const mail = sent[0]!;
    expect(mail.to).toBe("ko@test.com");
    expect(mail.subject).toContain("매일 브리핑");
    expect(mail.html).toContain("한국 시사점 브리핑");
    expect(mail.text).toContain("수신 해지: https://site.test/email/unsubscribe?token=" + TOKEN_KO);
    expect(mail.headers["List-Unsubscribe"]).toBe(`<https://site.test/email/unsubscribe?token=${TOKEN_KO}>`);
    expect(mail.headers["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    expect(mail.idempotencyKey).toBe(`straitdesk-daily-2026-12-08-${mail.idempotencyKey.split("-").pop()}`);
    expect(mail.idempotencyKey).toContain("2026-12-08");

    // 같은 날 다시 — 실행 기록이 잠금이라 아무것도 나가지 않는다
    const second = await runDailyBriefing(baseOptions(db, send, feedFetch(true)));
    expect(second.skipped).toBe(true);
    expect(second.reason).toBe("already-sent");
    expect(sent).toHaveLength(1);
    expect(db.runs.get("2026-12-08")?.finished_at).toBeTruthy();
  });

  it("원천이 죽으면 해상 요약으로 대신하고, 그날 한 번으로 끝낸다", async () => {
    const db = new FakeDb([{ email: "ko@test.com", lang: "ko", status: "active", unsub_token: TOKEN_KO }]);
    db.quotes = [quoteRow];
    const { sent, send } = recorder();

    const result = await runDailyBriefing(baseOptions(db, send, feedFetch(false)));
    expect(result.mode).toBe("maritime");
    expect(result.reason).toBe("sent-maritime-fallback");
    expect(result.briefError).toContain("feed down");
    expect(result.sent).toBe(1);
    expect(sent[0]!.html).toContain("전쟁위험 보험료");
    expect(sent[0]!.html).toContain("수신 해지");
  });

  it("브리핑도 해상 요약도 없으면 빈 메일을 보내지 않는다", async () => {
    const db = new FakeDb([{ email: "ko@test.com", lang: "ko", status: "active", unsub_token: TOKEN_KO }]);
    const { sent, send } = recorder();
    const emptyFeeds = (async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      const body = url.pathname.includes("official-docs") ? { docs: [] } : { verified: [], stateMedia: [] };
      return new Response(JSON.stringify(body), { status: 200 });
    }) as unknown as typeof fetch;

    const result = await runDailyBriefing(baseOptions(db, send, emptyFeeds));
    expect(result.reason).toBe("empty");
    expect(result.sent).toBe(0);
    expect(sent).toHaveLength(0);
    expect(db.runs.get("2026-12-08")?.finished_at).toBeTruthy();

    const again = await runDailyBriefing(baseOptions(db, send, emptyFeeds));
    expect(again.reason).toBe("already-sent");
  });

  it("30시간 전 기사만 있으면 오늘 메일로 다시 싣지 않는다", async () => {
    const db = new FakeDb([{ email: "ko@test.com", lang: "ko", status: "active", unsub_token: TOKEN_KO }]);
    const { sent, send } = recorder();
    const staleFeeds = (async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      const body = url.pathname.includes("official-docs")
        ? {
            docs: [
              {
                id: "d-old",
                issuerId: "us",
                kind: "statement",
                title: "Yesterday statement on Korea",
                url: "https://www.state.gov/yesterday",
                publishedAt: iso(NOW - 30 * 3_600_000),
                summary: "",
                tags: "",
                feed: "f",
                agency: "State",
              },
            ],
          }
        : { verified: [news({ id: "old", title: "Yesterday item", link: "https://news.test/old", pubDate: iso(NOW - 30 * 3_600_000) })], stateMedia: [] };
      return new Response(JSON.stringify(body), { status: 200 });
    }) as unknown as typeof fetch;

    const result = await runDailyBriefing(baseOptions(db, send, staleFeeds));
    expect(result.reason).toBe("empty");
    expect(result.sent).toBe(0);
    expect(sent).toHaveLength(0);
  });

  it("오늘 것과 어제 것이 섞여 오면 오늘 것만 싣는다", async () => {
    const db = new FakeDb([{ email: "ko@test.com", lang: "ko", status: "active", unsub_token: TOKEN_KO }]);
    const { sent, send } = recorder();
    const mixedFeeds = (async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      const body = url.pathname.includes("official-docs")
        ? { docs: [] }
        : {
            verified: [
              news({ id: "fresh", title: "Fresh item", link: "https://news.test/fresh", pubDate: iso(NOW - 2 * 3_600_000) }),
              news({ id: "old", title: "Yesterday item", link: "https://news.test/old", pubDate: iso(NOW - 30 * 3_600_000) }),
            ],
            stateMedia: [],
          };
      return new Response(JSON.stringify(body), { status: 200 });
    }) as unknown as typeof fetch;

    const result = await runDailyBriefing(baseOptions(db, send, mixedFeeds));
    expect(result.mode).toBe("brief");
    expect(result.news).toBe(1);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.html).toContain("https://news.test/fresh");
    expect(sent[0]!.html).not.toContain("https://news.test/old");
    expect(sent[0]!.subject).toContain("새 소식 1건");
  });

  it("오늘 사건에 맞는 지난 관보는 배경으로 실어 보낸다(상관없는 관보는 빼고)", async () => {
    const db = new FakeDb([{ email: "ko@test.com", lang: "ko", status: "active", unsub_token: TOKEN_KO }]);
    const { sent, send } = recorder();
    const withGazette = (async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      const body = url.pathname.includes("official-docs")
        ? {
            docs: [
              {
                id: "fr-iran",
                issuerId: "us",
                kind: "press-release",
                title: "Iran petroleum and shipping sanctions",
                url: "https://www.federalregister.gov/d/2024-11111",
                publishedAt: "2024-05-01T00:00:00Z",
                summary: "Office of Foreign Assets Control notice.",
                tags: "sanctions",
                feed: "f",
                agency: "OFAC",
              },
            ],
          }
        : { verified: [news()], stateMedia: [] };
      return new Response(JSON.stringify(body), { status: 200 });
    }) as unknown as typeof fetch;

    const result = await runDailyBriefing(baseOptions(db, send, withGazette));
    expect(result.mode).toBe("brief");
    expect(sent).toHaveLength(1);
    expect(sent[0]!.html).toContain("https://www.federalregister.gov/d/2024-11111");
    expect(sent[0]!.html).toContain("정부 관보");
    expect(sent[0]!.text).toContain("[정부 관보]");
  });

  it("Resend 키가 없으면 기록도 남기지 않고 건너뛴다", async () => {
    const db = new FakeDb([{ email: "ko@test.com", lang: "ko", status: "active", unsub_token: TOKEN_KO }]);
    const { sent, send } = recorder();
    const result = await runDailyBriefing({ ...baseOptions(db, send, feedFetch(true)), canSend: false });
    expect(result.skipped).toBe(true);
    expect(result.reason).toBe("not_configured");
    expect(sent).toHaveLength(0);
    expect(db.runs.size).toBe(0);
  });

  it("판별로 다른 메일 — 한국 구독자는 한국 판, 영어 구독자는 글로벌 영어 판을 같은 실행에서 한 통씩 받는다", async () => {
    const db = new FakeDb([
      { email: "ko@test.com", lang: "ko", country: "KR", status: "active", unsub_token: TOKEN_KO },
      { email: "en@test.com", lang: "en", country: "US", status: "active", unsub_token: TOKEN_EN },
      { email: "gone@test.com", lang: "ko", country: "KR", status: "unsubscribed", unsub_token: "c".repeat(64) },
    ]);
    db.quotes = [quoteRow];
    const { sent, send } = recorder();

    const result = await runDailyBriefing(baseOptions(db, send, feedFetch(true)));
    expect(result.recipients).toBe(2);
    expect(result.sent).toBe(2);
    expect(result.editions).toEqual({ kr: 1, globalEn: 1 });
    const byTo = new Map(sent.map((m) => [m.to, m]));
    expect(byTo.get("ko@test.com")!.subject).toContain("매일 브리핑");
    expect(byTo.get("ko@test.com")!.html).toContain("한국 시사점 브리핑");
    expect(byTo.get("en@test.com")!.subject).toContain("Global briefing");
    expect(byTo.get("en@test.com")!.html).toContain("Global briefing");
    expect(byTo.get("en@test.com")!.html).toContain("Tanker traffic halted near Hormuz");
    expect(byTo.get("en@test.com")!.html).not.toContain("한국 시사점 브리핑");
    expect(byTo.get("en@test.com")!.html).toContain(`token=${TOKEN_EN}`);
    expect(byTo.has("gone@test.com")).toBe(false);
  });

  it("언어를 고른 구독자의 판이 국가보다 먼저다 — 한국 접속이라도 영어를 골랐으면 글로벌 판", async () => {
    const db = new FakeDb([
      { email: "kr-en@test.com", lang: "en", country: "KR", status: "active", unsub_token: TOKEN_KO },
      { email: "us-ko@test.com", lang: "ko", country: "US", status: "active", unsub_token: TOKEN_EN },
    ]);
    const { sent, send } = recorder();
    const result = await runDailyBriefing(baseOptions(db, send, feedFetch(true)));
    const byTo = new Map(sent.map((m) => [m.to, m]));
    expect(result.editions).toEqual({ kr: 1, globalEn: 1 });
    expect(byTo.get("kr-en@test.com")!.subject).toContain("Global briefing");
    expect(byTo.get("us-ko@test.com")!.subject).toContain("매일 브리핑");
  });

  it("국가·언어가 없는 옛 구독자는 지금처럼 한국 판을 받는다", async () => {
    const db = new FakeDb([{ email: "old@test.com", lang: "ko", status: "active", unsub_token: TOKEN_KO }]);
    const { sent, send } = recorder();
    const result = await runDailyBriefing(baseOptions(db, send, feedFetch(true)));
    expect(result.editions).toEqual({ kr: 1, globalEn: 0 });
    expect(sent[0]!.subject).toContain("매일 브리핑");
  });

  it("글로벌 판을 못 만들면 그 판 구독자만 해상 요약을 받는다(한국 판 구독자는 브리핑 그대로)", async () => {
    const db = new FakeDb([
      { email: "ko@test.com", lang: "ko", country: "KR", status: "active", unsub_token: TOKEN_KO },
      { email: "en@test.com", lang: "en", country: "US", status: "active", unsub_token: TOKEN_EN },
    ]);
    db.quotes = [quoteRow];
    const { sent, send } = recorder();
    // 영어 뉴스 스냅샷만 죽인다 — 한국 판은 그대로 만들어진다
    const englishDown = (async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/api/news-stream") && url.searchParams.get("lang") === "en") throw new Error("english feed down");
      const payload = briefFeeds();
      const body = url.pathname.includes("official-docs") ? payload["official-docs"] : payload["news-stream"];
      return new Response(JSON.stringify(body), { status: 200 });
    }) as unknown as typeof fetch;

    const result = await runDailyBriefing(baseOptions(db, send, englishDown));
    expect(result.sent).toBe(2);
    expect(result.editions).toEqual({ kr: 1, globalEn: 0 });
    const byTo = new Map(sent.map((m) => [m.to, m]));
    expect(byTo.get("ko@test.com")!.subject).toContain("매일 브리핑");
    // 세 해협은 아래 상세 칸이 맡는다 — 보험료가 세 해협 것이면 그 칸만으로 한 통이 나간다
    expect(byTo.get("en@test.com")!.subject).toContain("3 chokepoints");
    expect(byTo.get("en@test.com")!.html).toContain("Chokepoints today");
    expect(byTo.get("en@test.com")!.html).toContain("War-risk premium");
    expect(result.briefError).toContain("english feed down");
  });

  it("영어 구독자도 오늘 소식이 없으면 빈 글로벌 메일을 보내지 않는다", async () => {
    const db = new FakeDb([{ email: "en@test.com", lang: "en", country: "US", status: "active", unsub_token: TOKEN_EN }]);
    const { sent, send } = recorder();
    const emptyFeeds = (async () => new Response(JSON.stringify({ verified: [], stateMedia: [], docs: [] }), { status: 200 })) as unknown as typeof fetch;

    const result = await runDailyBriefing(baseOptions(db, send, emptyFeeds));
    expect(result.reason).toBe("empty");
    expect(result.sent).toBe(0);
    expect(sent).toHaveLength(0);
  });

  it("브리핑을 받은 날에도 해저 표는 세 해협 칸 때문에 한 번씩만 읽는다(해상 요약 표는 읽지 않는다)", async () => {
    const db = new FakeDb([{ email: "ko@test.com", lang: "ko", status: "active", unsub_token: TOKEN_KO }]);
    const { send } = recorder();
    const reads: string[] = [];
    const spyDb = new Proxy(db, {
      get(target, prop) {
        if (prop === "prepare") {
          return (sql: string) => {
            if (/ukmto_incidents|navarea_features|war_risk_quotes/.test(sql)) reads.push(sql);
            return target.prepare(sql);
          };
        }
        return Reflect.get(target, prop);
      },
    }) as FakeDb;
    const result = await runDailyBriefing({ ...baseOptions(db, send, feedFetch(true)), db: spyDb });
    // UKMTO · NGA · 보험료 세 번 — 매일 아침 메일 맨 아래 칸의 재료다. 해상 요약(pickDigest*)은 부르지 않는다
    expect(reads).toHaveLength(3);
    expect(result.mode).toBe("brief");
  });

  it("나라별 시사점 — 일본 구독자는 같은 메일에 자기 나라 칸을 받고, 한국 구독자는 본문이 그 몫이다", async () => {
    const db = new FakeDb([
      { email: "jp@test.com", lang: "ja", country: "JP", status: "active", unsub_token: TOKEN_EN },
      { email: "ko@test.com", lang: "ko", country: "KR", status: "active", unsub_token: TOKEN_KO },
    ]);
    const { sent, send } = recorder();
    const countryBrief = (country: string, name: string) => ({
      country,
      countryName: name,
      lang: "en",
      generatedAt: NOW,
      newestAt: NOW - 3_600_000,
      axes: [
        {
          id: "energy",
          title: "Energy imports",
          why: "Most crude passes Hormuz.",
          watch: "Watch the tanker routes.",
          risk: "",
          news: [
            {
              id: "n1",
              title: "Refiners resume Hormuz transits",
              source: "NHK",
              link: "https://news.test/jp1",
              at: NOW - 3_600_000,
              age: "1 hour ago",
              why: "",
            },
          ],
          docs: [],
          newsCount: 1,
          docCount: 0,
          active: true,
        },
      ],
      ownDocs: { shown: 0, available: 0, note: null },
      headline: "3 reports reach Japan right now.",
      focus: { lat: 36, lng: 138, altitude: 2 },
      droppedStale: 0,
      engine: "profile",
    });
    const withCountry = (async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      if (url.pathname === "/api/country-brief") {
        const code = url.searchParams.get("country") ?? "US";
        return new Response(JSON.stringify(countryBrief(code, code === "JP" ? "Japan" : code)), { status: 200 });
      }
      const payload = briefFeeds();
      const body = url.pathname.includes("official-docs") ? payload["official-docs"] : payload["news-stream"];
      return new Response(JSON.stringify(body), { status: 200 });
    }) as unknown as typeof fetch;

    const result = await runDailyBriefing(baseOptions(db, send, withCountry));
    expect(result.sent).toBe(2);
    const byTo = new Map(sent.map((m) => [m.to, m]));
    expect(byTo.get("jp@test.com")!.html).toContain("What reaches Japan");
    expect(byTo.get("jp@test.com")!.html).toContain("https://news.test/jp1");
    // 한국 구독자는 본문이 한국 시사점이라 같은 칸을 또 싣지 않는다
    expect(byTo.get("ko@test.com")!.html).not.toContain("내 나라에 닿는 것");
  });

  it("세 해역에 새 피격이 없어도 메일 맨 아래 해협 칸은 늘 나간다", async () => {
    const db = new FakeDb([{ email: "ko@test.com", lang: "ko", country: "KR", status: "active", unsub_token: TOKEN_KO }]);
    const { sent, send } = recorder();
    db.quotes = [quoteRow];

    const result = await runDailyBriefing(baseOptions(db, send, feedFetch(true)));
    expect(result.mode).toBe("brief");
    expect(result.straits).toBe(0);
    const html = sent[0]!.html;
    expect(html).toContain("오늘의 주요 해협 · 선박 피격");
    expect(html).toContain("세 해역 새 피격 0건");
    // 보험료는 세 해협 칸이 맡는다 — 해역 지도 링크까지 함께
    expect(html).toContain("https://site.test/chokepoints/strait-of-hormuz");
    expect(sent[0]!.text).toContain("오늘의 주요 해협");
  });

  it("브리핑 API가 한 번 비틀거려도 다시 불러 메일을 만든다", async () => {
    const db = new FakeDb([{ email: "ko@test.com", lang: "ko", country: "KR", status: "active", unsub_token: TOKEN_KO }]);
    const { sent, send } = recorder();
    let calls = 0;
    const flaky = (async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      if (url.pathname === "/api/news-stream") {
        calls += 1;
        if (calls === 1) return new Response("upstream down", { status: 503 });
      }
      const payload = briefFeeds();
      const body = url.pathname.includes("official-docs") ? payload["official-docs"] : payload["news-stream"];
      return new Response(JSON.stringify(body), { status: 200 });
    }) as unknown as typeof fetch;

    const result = await runDailyBriefing(baseOptions(db, send, flaky));
    expect(result.mode).toBe("brief");
    expect(result.briefError).toBeUndefined();
    expect(calls).toBeGreaterThan(1);
    expect(sent[0]!.subject).toContain("매일 브리핑");
  });

  it("브리핑이 죽어도 자기 나라 칸과 해협 칸이 있으면 한 통으로 나간다", async () => {
    const db = new FakeDb([{ email: "jp@test.com", lang: "ja", country: "JP", status: "active", unsub_token: TOKEN_EN }]);
    db.ukmto = [
      {
        id: "u1",
        incident_number: 130,
        incident_type_name: "Attack",
        place: "Strait of Hormuz",
        region: "Persian Gulf",
        vessel_name: "MV SEA JASMINE",
        vessel_type: "tanker",
        vessel_under_pirate_control: 0,
        crew_held: null,
        detail: "Vessel struck by a projectile; fire in the engine room.",
        utc_date_of_incident: iso(NOW - 3 * 3_600_000),
        utc_date_created: iso(NOW - 2 * 3_600_000),
        first_seen_at: iso(NOW - 2 * 3_600_000),
        lat: 26.57,
        lng: 56.25,
      },
    ];
    const { sent, send } = recorder();
    const down = (async () => {
      throw new Error("site down");
    }) as unknown as typeof fetch;

    const result = await runDailyBriefing(baseOptions(db, send, down));
    expect(result.mode).toBe("maritime");
    expect(result.sent).toBe(1);
    expect(result.straits).toBe(1);
    const html = sent[0]!.html;
    expect(html).toContain("Chokepoints today");
    expect(html).toContain("MV SEA JASMINE");
    expect(html).toContain("UKMTO 0130");
    expect(sent[0]!.subject).toContain("1 ship attack");
  });

  it("일본어 구독자는 같은 실행에서 일본어 브리핑을 받고, 번역은 언어당 한 번만 부른다", async () => {
    const db = new FakeDb([
      { email: "ja1@test.com", lang: "ja", country: "JP", status: "active", unsub_token: "d".repeat(64) },
      { email: "ja2@test.com", lang: "ja", country: "JP", status: "active", unsub_token: "e".repeat(64) },
      { email: "en@test.com", lang: "en", country: "US", status: "active", unsub_token: TOKEN_EN },
      { email: "ko@test.com", lang: "ko", country: "KR", status: "active", unsub_token: TOKEN_KO },
    ]);
    const { sent, send } = recorder();
    const { calls, fetchImpl } = localeFetch({ lang: "ja" });

    const result = await runDailyBriefing({
      ...baseOptions(db, send, fetchImpl),
      translation: { apiKey: "sk-test" },
    });

    // 구독자 2명이 같은 일본어 본문을 나눠 쓴다 — 호출은 한 번
    expect(calls).toHaveLength(1);
    expect(calls[0]!.language).toBe("Japanese");
    expect(result.sent).toBe(4);
    expect(result.editions).toEqual({ kr: 1, globalEn: 3 });
    expect(result.locales).toEqual({ ja: 2 });
    const byTo = new Map(sent.map((m) => [m.to, m]));
    expect(byTo.get("ja1@test.com")!.html).toContain("ja:Global briefing");
    expect(byTo.get("ja1@test.com")!.subject).toContain("ja:Global briefing");
    expect(byTo.get("ja1@test.com")!.html).toContain("ja:Middle East");
    expect(byTo.get("ja2@test.com")!.html).toContain("ja:Global briefing");
    // 영어·한국어 구독자는 번역을 쓰지 않는다
    expect(byTo.get("en@test.com")!.subject).toContain("Global briefing");
    expect(byTo.get("en@test.com")!.html).toContain("Tanker traffic halted near Hormuz");
    expect(byTo.get("ko@test.com")!.subject).toContain("매일 브리핑");
    expect(byTo.get("ja1@test.com")!.html).toContain(`token=${"d".repeat(64)}`);
  });

  it("번역할 언어 구독자가 없으면 Anthropic을 부르지 않는다(비용 0원)", async () => {
    const db = new FakeDb([
      { email: "ko@test.com", lang: "ko", country: "KR", status: "active", unsub_token: TOKEN_KO },
      { email: "en@test.com", lang: "en", country: "US", status: "active", unsub_token: TOKEN_EN },
    ]);
    const { sent, send } = recorder();
    const { calls, fetchImpl } = localeFetch();
    const result = await runDailyBriefing({
      ...baseOptions(db, send, fetchImpl),
      translation: { apiKey: "sk-test" },
    });
    expect(calls).toHaveLength(0);
    expect(result.locales).toBeUndefined();
    expect(sent).toHaveLength(2);
  });

  it("키가 없으면 번역을 부르지 않고 영어 글로벌 판을 보낸다", async () => {
    const db = new FakeDb([
      { email: "de@test.com", lang: "de", country: "DE", status: "active", unsub_token: TOKEN_EN },
    ]);
    const { sent, send } = recorder();
    const { calls, fetchImpl } = localeFetch({ lang: "de" });
    const result = await runDailyBriefing({ ...baseOptions(db, send, fetchImpl), translation: { apiKey: null } });
    expect(calls).toHaveLength(0);
    expect(result.sent).toBe(1);
    expect(sent[0]!.subject).toContain("Global briefing");
    expect(sent[0]!.html).not.toContain("de:Global briefing");
  });

  it("번역 호출이 실패해도 발송은 영어 원문으로 끝난다", async () => {
    const db = new FakeDb([
      { email: "th@test.com", lang: "th", country: "TH", status: "active", unsub_token: TOKEN_EN },
      { email: "ko@test.com", lang: "ko", country: "KR", status: "active", unsub_token: TOKEN_KO },
    ]);
    const { sent, send } = recorder();
    const { calls, fetchImpl } = localeFetch({ fail: true });
    const result = await runDailyBriefing({
      ...baseOptions(db, send, fetchImpl),
      translation: { apiKey: "sk-test" },
    });
    expect(calls).toHaveLength(1);
    expect(result.sent).toBe(2);
    expect(result.failed).toBe(0);
    expect(result.reason).toBe("sent");
    const byTo = new Map(sent.map((m) => [m.to, m]));
    expect(byTo.get("th@test.com")!.subject).toContain("Global briefing");
    expect(byTo.get("th@test.com")!.html).toContain("Tanker traffic halted near Hormuz");
  });

  it("번역을 끄면(스위치) 구독자가 있어도 부르지 않는다", async () => {
    const db = new FakeDb([
      { email: "de@test.com", lang: "de", country: "DE", status: "active", unsub_token: TOKEN_EN },
    ]);
    const { sent, send } = recorder();
    const { calls, fetchImpl } = localeFetch({ lang: "de" });
    await runDailyBriefing({
      ...baseOptions(db, send, fetchImpl),
      translation: { apiKey: "sk-test", enabled: false },
    });
    expect(calls).toHaveLength(0);
    expect(sent[0]!.subject).toContain("Global briefing");
  });
});

/**
 * 확인 직후 한 통 — 같은 재료·같은 렌더러로, 딱 한 사람에게, 그날 정기 발송을 막지 않고 나가야 한다.
 */
describe("확인 직후 보내는 아침 브리핑", () => {
  const recipient = (o: Partial<{ email: string; lang: string; country: string }> = {}) => ({
    email: "new@test.com",
    lang: "ko",
    country: "KR",
    unsubToken: TOKEN_KO,
    ...o,
  });

  it("그 사람에게 브리핑 한 통만 보내고, 하루 한 번 잠금은 건드리지 않는다", async () => {
    const db = new FakeDb([]);
    const { sent, send } = recorder();

    const result = await sendWelcomeBriefing(baseOptions(db, send, feedFetch(true)), recipient());
    expect(result.sent).toBe(true);
    expect(result.mode).toBe("brief");
    expect(sent).toHaveLength(1);
    const mail = sent[0]!;
    expect(mail.to).toBe("new@test.com");
    expect(mail.subject).toContain("매일 브리핑");
    expect(mail.headers["List-Unsubscribe"]).toBe(`<https://site.test/email/unsubscribe?token=${TOKEN_KO}>`);
    // 정기 발송 키(straitdesk-daily-…)와 다르다 — 같은 날 7시 메일을 막지 않는다
    expect(mail.idempotencyKey.startsWith("straitdesk-welcome-")).toBe(true);
    expect(db.runs.size).toBe(0);
  });

  it("한국 판은 한국어, 해외 구독자는 영어 글로벌 판으로 간다", async () => {
    const db = new FakeDb([]);
    const { sent, send } = recorder();
    await sendWelcomeBriefing(baseOptions(db, send, feedFetch(true)), recipient({ email: "us@test.com", lang: "en", country: "US" }));
    expect(sent[0]!.subject).toContain("Global briefing");
  });

  it("원천이 죽으면 해상 요약으로 대신한다", async () => {
    const db = new FakeDb([]);
    db.quotes = [quoteRow];
    const { sent, send } = recorder();
    const result = await sendWelcomeBriefing(baseOptions(db, send, feedFetch(false)), recipient());
    expect(result.mode).toBe("maritime");
    expect(result.sent).toBe(true);
    expect(sent[0]!.html).toContain("전쟁위험 보험료");
  });

  it("아무것도 못 만들면 빈 메일을 보내지 않고 이유를 돌려준다", async () => {
    const db = new FakeDb([]);
    const { sent, send } = recorder();
    const emptyFeeds = (async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      const body = url.pathname.includes("official-docs") ? { docs: [] } : { verified: [], stateMedia: [] };
      return new Response(JSON.stringify(body), { status: 200 });
    }) as unknown as typeof fetch;
    const result = await sendWelcomeBriefing(baseOptions(db, send, emptyFeeds), recipient());
    expect(result.sent).toBe(false);
    expect(result.reason).toBe("empty");
    expect(sent).toHaveLength(0);
  });
});

/**
 * 트레이더 인텔리전스 브리핑 — 매일 아침 메일 맨 앞의 세 칸(예측시장 급변 · 물리/매크로 · 1차 공식 원문 A4).
 * 사이트 읽기 API가 실제 숫자를 돌려준 날과, 못 돌려준 날을 나눠 확인한다.
 */
function traderFetch(options: { withTrader?: boolean } = {}): typeof fetch {
  const withTrader = options.withTrader !== false;
  return (async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
    const traderPaths = [
      "/api/polymarket",
      "/api/kalshi",
      "/api/portwatch",
      "/api/eu-gas-storage",
      "/api/power-grid",
      "/api/treasury-auctions",
      "/api/dollar-liquidity",
      "/api/macro-desk",
      "/api/official-records",
      "/api/stock-tickers",
      "/api/polymarket/whales",
    ];
    // 트레이더 자료를 모조리 못 받은 날 — 예전 브리핑 본문만 나가야 한다
    if (!withTrader && traderPaths.includes(url.pathname)) return new Response("upstream down", { status: 503 });
    if (url.pathname === "/api/polymarket") {
      return json({
        ok: true,
        markets: [
          {
            id: "m1",
            eventId: "e1",
            eventSlug: "s1",
            eventTitle: "Russia x Ukraine Ceasefire",
            question: "Russia x Ukraine ceasefire by December 31, 2026?",
            tags: "Geopolitics",
            topic: "conflict",
            probability: 0.068,
            change24h: 0.044,
            volume24h: 265000,
            liquidity: 100000,
            endDate: "2027-01-01T00:00:00.000Z",
            daysToClose: 13,
            tokenId: "1",
            noTokenId: "2",
            conditionId: "0xm1",
            url: "https://polymarket.com/event/russia-x-ukraine-ceasefire-by",
            focus: null,
            theater: null,
            keywordIds: [],
            subjects: { ko: [], en: [] },
            evidence: null,
            resolution: null,
          },
          {
            id: "m2",
            eventId: "e2",
            eventSlug: "s2",
            eventTitle: "Iran and the Strait of Hormuz",
            question: "Will Iran close the Strait of Hormuz by December 31, 2026?",
            tags: "Geopolitics",
            topic: "conflict",
            probability: 0.12,
            change24h: 0.011,
            volume24h: 400000,
            liquidity: 120000,
            endDate: "2027-01-01T00:00:00.000Z",
            daysToClose: 13,
            tokenId: "3",
            noTokenId: "4",
            conditionId: "0xm2",
            url: "https://polymarket.com/event/iran-close-hormuz",
            focus: null,
            theater: null,
            keywordIds: ["hormuz", "iran"],
            subjects: { ko: [], en: [] },
            evidence: null,
            resolution: null,
          },
        ],
      });
    }
    if (url.pathname === "/api/kalshi") return json({ ok: true, matches: [] });
    if (url.pathname === "/api/polymarket/evidence") {
      return json({
        ok: true,
        marketId: "m1",
        lang: "en",
        official: { status: "none", closeDate: null, daysToClose: null, docCount: 0, docWindowDays: 14, docs: [], upcoming: [] },
        physical: { status: "none", theater: null, windowDays: 14, days: 0, mentions: null, mentionsLast3d: null, mentionsPrevDays: null, changePct: null, fireCount: null, telegramCount: null, firmsFires: null, trend: "none" },
        press: {
          status: "ok",
          match: "strict",
          windowHours: 48,
          total: 1,
          diplomacy: 1,
          escalation: 0,
          lead: "diplomacy",
          samples: [{ title: "Zelenskyy says truces offer a good chance", titleKo: "젤렌스키, 휴전 좋은 기회", source: "The Guardian", url: "https://news.test/g", at: iso(NOW - 3 * 3_600_000) }],
        },
        conclusion: null,
        gap: { kind: "none", detected: false, headline: "", summary: "", basis: [] },
        whalePosts: [],
        dataState: "full",
        fetchedAt: iso(NOW),
        notes: [],
      });
    }
    if (url.pathname === "/api/portwatch") {
      return json({ transits: { "choke-hormuz": { recentAvg: 3.714, baselineAvg: 2.633, changePct: 41.05, latestDate: "2026-12-13" } } });
    }
    if (url.pathname === "/api/eu-gas-storage") {
      return json({ ok: true, gasDay: "2026-12-17", eu: { ok: true, fillPct: 56.16, fillChangePctPt: -0.33, netWithdrawalGwhD: 4319.2, gasDay: "2026-12-17" } });
    }
    if (url.pathname === "/api/official-records") {
      return json({
        ok: true,
        records: [
          {
            id: "unsc:SC16550",
            docNumber: "SC16550",
            agency: "UN Security Council",
            source: "UN Security Council",
            sourceId: "unsc",
            publishedAt: iso(NOW - 7 * 3_600_000),
            tier: 1,
            importanceTier: 1,
            title: "Security Council renews MONUSCO mandate",
            summary: "",
            excerpt: "",
            sourceUrl: "https://press.un.org/en/2026/sc16550.doc.htm",
            countries: [],
            matchedKeywords: [],
          },
        ],
      });
    }
    if (url.pathname === "/api/stock-tickers") {
      return json({
        tickers: [
          { symbol: "CL=F", label: "WTI crude", price: 71.2, changePercent: -1.24, sparkline: [] },
          { symbol: "NG=F", label: "Natural Gas", price: 3.42, changePercent: 0.82, sparkline: [] },
          { symbol: "TSM", label: "TSMC ADR", price: 210.4, changePercent: 3.6, sparkline: [] },
          { symbol: "ITA", label: "iShares U.S. Aerospace & Defense ETF", price: 189.0, changePercent: 0.2, sparkline: [] },
          { symbol: "KRW=X", label: "USD/KRW", price: 1478.1, changePercent: -0.1, sparkline: [] },
        ],
      });
    }
    if (url.pathname === "/api/polymarket/whales") {
      return json({
        ok: true,
        conditionId: url.searchParams.get("conditionId") ?? "0xm1",
        minUsd: 5000,
        trades: [
          {
            at: iso(NOW - 3 * 3_600_000),
            side: "buy",
            outcome: "Yes",
            shares: 1_250_000,
            price: 0.068,
            usd: 85_000,
            wallet: "0x1234567890abcdef",
            alias: "macro-whale",
            walletFlag: null,
          },
        ],
        totalUsd: 85_000,
        yesUsd: 85_000,
        noUsd: 0,
        fetchedAt: iso(NOW),
        source: "data-api",
        notes: [],
      });
    }
    if (url.pathname === "/api/power-grid" || url.pathname === "/api/treasury-auctions" || url.pathname === "/api/dollar-liquidity" || url.pathname === "/api/macro-desk") {
      return json({ ok: false });
    }
    const payload = briefFeeds();
    const body = url.pathname.includes("official-docs") ? payload["official-docs"] : payload["news-stream"];
    return json(body);
  }) as unknown as typeof fetch;
}

describe("개장 전 트레이더 노트가 붙은 아침 한 통", () => {
  it("한국 판 — 5초 요약 표 · 1줄 근거 대조 · 급변/물리/공식 원문 A4 · 리스크 일정 · CTA가 본문 앞에 붙는다", async () => {
    const db = new FakeDb([{ email: "ko@test.com", lang: "ko", country: "KR", status: "active", unsub_token: TOKEN_KO }]);
    const { sent, send } = recorder();
    const result = await runDailyBriefing(baseOptions(db, send, traderFetch()));
    expect(result.mode).toBe("brief");
    expect(sent).toHaveLength(1);
    const html = sent[0]!.html;
    const text = sent[0]!.text;
    // 1번 시안 터미널 머리띠
    expect(html).toContain("background:#02040a");
    expect(html).toContain("border-bottom:1px solid #334155");
    expect(html).toContain(">CROSSCHECKGLOBE<");
    expect(html).toContain(">MORNING BRIEF<");
    expect(html).toContain("#22d3ee");
    expect(html).toContain("#f59e0b");
    // 가독성 레이아웃 — 큰 머리말·1줄 카운트·하단 CTA가 한 통에 들어간다
    expect(html).toContain("cv-headlineTitle");
    expect(html).toContain("오늘의 지정학 브리핑");
    expect(html).toMatch(/\d+건 발령\/검증 · \d+건 속보 · \d+개 분야/);
    expect(html).toContain("cv-ctaBox");
    expect(html).toContain("CrossCheckGlobe 열기");
    expect(html).toContain("cv-catHead");
    // 개장 전 트레이더 노트가 전선별 브리핑보다 앞
    const traderAt = html.indexOf("개장 전 트레이더 노트");
    expect(traderAt).toBeGreaterThan(0);
    expect(traderAt).toBeLessThan(html.indexOf("한국 시사점 브리핑"));
    // 맨 위 5초 요약 표 — 시차 괴리 Top 3 · 어젯밤 고래 베팅 · 구조적 노출 자산
    expect(html).toContain("PRE-MARKET TRADER NOTE");
    expect(html).toContain("data-tt-summary");
    expect(html).toContain("5-SECOND READ · 5초 요약");
    expect(html).toContain("시차 괴리 TOP 3");
    expect(html).toContain("어젯밤 고래 베팅");
    expect(html).toContain("구조적 노출 자산");
    expect(html).toContain("원유 WTI");
    expect(html).toContain("반도체/TSMC");
    expect(html).toContain("+3.6%");
    expect(html).toContain("매수 Yes");
    expect(html).toContain("$8.5만");
    expect(html).toContain("macro-whale");
    expect(html).toContain("data-tt-crosscheck");
    expect(html).toContain("직접 인과 미확인");
    // 1줄 근거 대조의 딥링크는 앱의 그 마켓(호르무즈 시차 괴리 Top 1)을 연다
    expect(html).toContain("https://site.test/?enter=1&amp;market=m2");
    expect(html).toContain("Will Iran close the Strait of Hormuz by December 31, 2026?");
    expect(html).toContain("Russia x Ukraine ceasefire by December 31, 2026?");
    expect(html).toContain("+4.4%p");
    expect(html).toContain("이유");
    expect(html).toContain("The Guardian");
    expect(html).toContain("호르무즈 통항");
    expect(html).toContain("+41.0%");
    expect(html).toContain("EU 가스 저장고");
    expect(html).toContain("UN Security Council");
    expect(html).toContain("https://site.test/?enter=1&amp;record=unsc%3ASC16550");
    // 1차 공식 원문 링크는 요금제와 관계없이 무료라고 적는다
    expect(html).toContain("원문 링크는 요금제와 관계없이 모두 무료입니다.");
    // 하단 리스크 일정
    expect(html).toContain("data-tt-calendar");
    expect(html).toContain("RISK CALENDAR");
    expect(html).toContain("실시간 호가창·고래 알림 터미널 열기");
    expect(html).toContain('href="https://site.test/?enter=1"');
    // 텍스트판에도 같은 순서로
    expect(text.indexOf("PRE-MARKET TRADER NOTE")).toBeGreaterThanOrEqual(0);
    expect(text.indexOf("PRE-MARKET TRADER NOTE")).toBeLessThan(text.indexOf("한국 시사점 브리핑"));
    expect(text).toContain("+4.4%p");
    expect(text).toContain("실시간 호가창·고래 알림 터미널 열기");
    // 기존 구독·해지 문구는 그대로
    expect(html).toContain("수신 해지");
    expect(sent[0]!.headers["List-Unsubscribe"]).toBe(`<https://site.test/email/unsubscribe?token=${TOKEN_KO}>`);
  });

  it("영어 구독자는 영어 트레이더 브리핑을, 한국 구독자는 한국어를 받는다 — 사이트 호출은 한 번 더 늘지 않는다", async () => {
    const db = new FakeDb([
      { email: "ko@test.com", lang: "ko", country: "KR", status: "active", unsub_token: TOKEN_KO },
      { email: "en@test.com", lang: "en", country: "US", status: "active", unsub_token: TOKEN_EN },
    ]);
    const { sent, send } = recorder();
    let polymarketCalls = 0;
    const inner = traderFetch();
    const counting = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (new URL(String(input)).pathname === "/api/polymarket") polymarketCalls += 1;
      return (inner as (a: RequestInfo | URL, b?: RequestInit) => Promise<Response>)(input, init);
    }) as unknown as typeof fetch;
    const result = await runDailyBriefing(baseOptions(db, send, counting));
    expect(result.sent).toBe(2);
    expect(polymarketCalls).toBe(1); // 판이 둘이어도 원응답은 한 번만 받는다
    const byTo = new Map(sent.map((m) => [m.to, m]));
    expect(byTo.get("ko@test.com")!.html).toContain("개장 전 트레이더 노트");
    expect(byTo.get("en@test.com")!.html).toContain("Pre-market Trader Note");
    expect(byTo.get("en@test.com")!.html).toContain("5-SECOND READ");
    expect(byTo.get("en@test.com")!.html).toContain("Open the live terminal");
    expect(byTo.get("en@test.com")!.html).toContain("Open on A4 in CrossCheckGlobe");
    expect(byTo.get("ko@test.com")!.html).not.toContain("Pre-market Trader Note");
  });

  it("트레이더 자료를 전부 못 받으면 맨 앞 칸 없이 예전 브리핑 그대로 나간다 — 빈 껍데기를 얹지 않는다", async () => {
    const db = new FakeDb([{ email: "ko@test.com", lang: "ko", country: "KR", status: "active", unsub_token: TOKEN_KO }]);
    const { sent, send } = recorder();
    const result = await runDailyBriefing(baseOptions(db, send, traderFetch({ withTrader: false })));
    expect(result.mode).toBe("brief");
    expect(sent).toHaveLength(1);
    expect(sent[0]!.html).not.toContain("개장 전 트레이더 노트");
    expect(sent[0]!.html).toContain("한국 시사점 브리핑");
  });

  it("확인 직후 브리핑에도 같은 트레이더 칸이 붙는다", async () => {
    const db = new FakeDb([]);
    const { sent, send } = recorder();
    const result = await sendWelcomeBriefing(baseOptions(db, send, traderFetch()), {
      email: "new@test.com",
      lang: "ko",
      country: "KR",
      unsubToken: TOKEN_KO,
    });
    expect(result.sent).toBe(true);
    expect(sent[0]!.html).toContain("개장 전 트레이더 노트");
    expect(sent[0]!.html).toContain("실시간 호가창·고래 알림 터미널 열기");
  });
});

describe("개장 전 트레이더 노트 — 티어별 섹션·공용 AI 캐시·심층 보고서 한 통", () => {
  // 2026-12-20 22:30 UTC = 2026-12-21(월) 07:30 KST — 주간 리스크 캘린더 판(수요일 PCE 2일 뒤)
  const MON = Date.parse("2026-12-20T22:30:00Z");
  const TOKEN_A = "c".repeat(64);
  const TOKEN_B = "d".repeat(64);
  const TOKEN_C = "e".repeat(64);
  const TOKEN_D = "f".repeat(64);

  it("signal 은 주간 리스크 캘린더, pro 는 AI 1줄(같은 플랜·언어 구독자 2명이어도 모델 호출 1회), desk 는 찍어둔 자산·반전 시나리오를 싣는다", async () => {
    const db = new FakeDb([
      { email: "free@test.com", lang: "ko", country: "KR", status: "active", unsub_token: TOKEN_A, plan: "free" },
      { email: "signal@test.com", lang: "ko", country: "KR", status: "active", unsub_token: TOKEN_B, plan: "signal" },
      { email: "pro1@test.com", lang: "ko", country: "KR", status: "active", unsub_token: TOKEN_C, plan: "pro" },
      { email: "pro2@test.com", lang: "ko", country: "KR", status: "active", unsub_token: TOKEN_D, plan: "pro" },
    ]);
    const { sent, send } = recorder();
    const writer = async (req: { system: string }) =>
      req.system.startsWith("You write") ? "Lead-lag line. No direct causation verified." : "시차 괴리 1줄 — 직접 인과 미확인.";
    let writerCalls = 0;
    const result = await runDailyBriefing({
      ...baseOptions(db, send, traderFetch()),
      now: MON,
      traderSummary: {
        writer: async (req) => {
          writerCalls += 1;
          return writer(req);
        },
        store: memoryTraderSummaryStore(),
      },
    });
    expect(result.sent).toBe(4);
    const byTo = new Map(sent.map((m) => [m.to, m]));
    const freeHtml = byTo.get("free@test.com")!.html;
    const signalHtml = byTo.get("signal@test.com")!.html;
    const pro1Html = byTo.get("pro1@test.com")!.html;
    const pro2Html = byTo.get("pro2@test.com")!.html;

    // 무료 — 오늘 일정은 있지만 앞으로 7일·주간 시차 괴리·AI 1줄은 없다
    expect(freeHtml).toContain("data-tt-calendar");
    expect(freeHtml).not.toContain("WEEKLY RISK CALENDAR");
    expect(freeHtml).not.toContain("data-tt-ai");

    // signal — 월요일 주간판: 다음 주(7일) 일정과 지난주 시차 괴리 Top 3
    expect(signalHtml).toContain("WEEKLY RISK CALENDAR · 다음 주 일정 + 지난주 시차 괴리 TOP 3");
    expect(signalHtml).toContain("12월 23일");
    expect(signalHtml).toContain("미 PCE");
    expect(signalHtml).toContain("지난주 시차 괴리 TOP 3");
    expect(signalHtml).not.toContain("data-tt-ai");

    // pro — 공용 캐시 1회: 한국어 pro 두 명이어도 모델 호출은 한 번
    expect(writerCalls).toBe(1);
    expect(pro1Html).toContain("data-tt-ai");
    expect(pro1Html).toContain("시차 괴리 1줄 — 직접 인과 미확인.");
    expect(pro2Html).toContain("시차 괴리 1줄 — 직접 인과 미확인.");
    // 사람마다 다른 해지 링크만 다르고 나머지 렌더는 같다
    expect(pro1Html).toContain(TOKEN_C);
    expect(pro2Html).toContain(TOKEN_D);
  });

  it("desk 는 찍어둔 자산·거점 신호와 협상·완화 반전 시나리오, 심층 보고서 전문/PDF 링크를 싣는다", async () => {
    const db = new FakeDb([
      {
        email: "desk@test.com",
        lang: "ko",
        country: "KR",
        status: "active",
        unsub_token: TOKEN_A,
        plan: "desk",
        desk_watchlist: "CL=F,hormuz",
      },
    ]);
    const { sent, send } = recorder();
    const result = await runDailyBriefing({
      ...baseOptions(db, send, traderFetch()),
      now: MON,
      traderSummary: { store: memoryTraderSummaryStore() },
    });
    expect(result.sent).toBe(1);
    const html = sent[0]!.html;
    expect(html).toContain("data-tt-desk");
    expect(html).toContain("MY DESK · 찍어둔 자산·거점");
    expect(html).toContain("원유 WTI (CL=F)");
    expect(html).toContain("호르무즈 통항");
    expect(html).toContain("REVERSAL SCENARIO");
    expect(html).toContain("협상 타결·제재 완화");
    // 규칙 폴백 1줄(작성자 없음)도 AI 절에 뜨고 「직접 인과 미확인」을 지킨다
    expect(html).toContain("data-tt-ai");
    expect(html).toContain("직접 인과 미확인");
  });

  it("심층 보고서 구독자(active)는 아침 한 통 안에 오늘 분야의 심층 보고서 요약·전문/PDF 링크를 받는다", async () => {
    const db = new FakeDb([
      {
        email: "deep@test.com",
        lang: "ko",
        country: "KR",
        status: "active",
        unsub_token: TOKEN_A,
        deep_report: 1,
        deep_categories: "diplomacy,nuclear",
      },
      {
        email: "other@test.com",
        lang: "ko",
        country: "KR",
        status: "active",
        unsub_token: TOKEN_B,
        deep_report: 1,
        deep_categories: "nuclear",
      },
      { email: "nodeep@test.com", lang: "ko", country: "KR", status: "active", unsub_token: TOKEN_C },
    ]);
    db.digests.set("2026-12-21|diplomacy|ko", {
      date_key: "2026-12-21",
      category: "diplomacy",
      lang: "ko",
      title: "외교·동맹",
      summary: "미·중 외교 채널이 다시 열리고 동맹국 방위비 협상이 같은 주에 겹쳤다.",
      sections: 6,
      source: "ai",
    });
    const { sent, send } = recorder();
    const result = await runDailyBriefing({ ...baseOptions(db, send, traderFetch()), now: MON });
    expect(result.sent).toBe(3);
    const byTo = new Map(sent.map((m) => [m.to, m]));

    // 월요일 분야(diplomacy)를 고른 구독자만 한 통 안에 심층 보고서 절을 받는다
    const deepHtml = byTo.get("deep@test.com")!.html;
    expect(deepHtml).toContain("data-tt-deep");
    expect(deepHtml).toContain("DEEP REPORT · 논문형 6단 심층보고서");
    expect(deepHtml).toContain("외교·동맹");
    expect(deepHtml).toContain("미·중 외교 채널");
    expect(deepHtml).toContain("전문 보기 →");
    expect(deepHtml).toContain("PDF로 저장(인쇄) →");
    expect(deepHtml).toContain("https://site.test/?enter=1&amp;deep=1");
    expect(deepHtml).toContain("https://site.test/?enter=1&amp;deep=1&amp;print=1");
    expect(byTo.get("other@test.com")!.html).not.toContain("data-tt-deep");
    expect(byTo.get("nodeep@test.com")!.html).not.toContain("data-tt-deep");
  });

  it("같은 아침 1통 — 심층 보고서 절이 붙어도 구독자마다 메일은 한 통뿐이다", async () => {
    const db = new FakeDb([
      {
        email: "deep@test.com",
        lang: "ko",
        country: "KR",
        status: "active",
        unsub_token: TOKEN_A,
        plan: "pro",
        deep_report: 1,
        deep_categories: "diplomacy",
      },
    ]);
    db.digests.set("2026-12-21|diplomacy|ko", {
      date_key: "2026-12-21",
      category: "diplomacy",
      lang: "ko",
      title: "외교·동맹",
      summary: "미·중 외교 채널이 다시 열렸다.",
      sections: 6,
      source: "rules",
    });
    const { sent, send } = recorder();
    const result = await runDailyBriefing({ ...baseOptions(db, send, traderFetch()), now: MON });
    expect(result.sent).toBe(1);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.html).toContain("data-tt-deep");
    expect(sent[0]!.html).toContain("data-tt-ai");
    expect(sent[0]!.subject).toContain("매일 브리핑");
  });
});

describe("내부 워커 인증 — 사이트 /api 읽기 가드 403 차단 해제", () => {
  const SECRET = "brief-internal-secret";

  function guardedFetch(seen: { path: string; authorization: string | null; apiKey: string | null }[]) {
    const inner = traderFetch();
    return (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      const headers = new Headers(init?.headers);
      if (url.hostname === "api.anthropic.com") {
        seen.push({ path: "anthropic", authorization: headers.get("authorization"), apiKey: headers.get("x-api-key") });
        const body = JSON.parse(String(init?.body ?? "{}")) as { messages?: { content?: string }[] };
        const user = JSON.parse(body.messages?.[0]?.content ?? "{}") as { strings?: string[] };
        return new Response(
          JSON.stringify({ content: [{ type: "text", text: JSON.stringify({ strings: (user.strings ?? []).map((s) => `ja:${s}`) }) }] }),
          { status: 200 },
        );
      }
      seen.push({ path: url.pathname, authorization: headers.get("authorization"), apiKey: headers.get("x-api-key") });
      // 사이트 프로덕션 읽기 가드와 같은 규칙 — 시크릿 Bearer 가 없으면 403 api_access_denied
      if (headers.get("authorization") !== `Bearer ${SECRET}`) {
        return Response.json(
          { error: "api_access_denied", message: "API reads are only available to the CrossCheckGlobe site." },
          { status: 403, headers: { "Cache-Control": "no-store", "X-Api-Guard": "read-session" } },
        );
      }
      return inner(input, init);
    }) as unknown as typeof fetch;
  }

  it("시크릿 없이 부르면 읽기 가드가 403 — 해상 요약으로 떨어지고 이유에 상태 코드가 남는다", async () => {
    const db = new FakeDb([{ email: "ko@test.com", lang: "ko", country: "KR", status: "active", unsub_token: TOKEN_KO }]);
    db.quotes = [quoteRow];
    const { sent, send } = recorder();
    const seen: { path: string; authorization: string | null; apiKey: string | null }[] = [];

    const result = await runDailyBriefing({
      ...baseOptions(db, send, guardedFetch(seen)),
      traderSummary: { enabled: false },
    });

    expect(result.mode).toBe("maritime");
    expect(result.reason).toBe("sent-maritime-fallback");
    expect(result.briefError).toContain("feed 403 /api/news-stream");
    expect(result.sent).toBe(1);
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((call) => call.authorization === null)).toBe(true);
    expect(sent[0]!.html).toContain("전쟁위험 보험료");
  });

  it("internalApiSecret 을 넘기면 브리핑·트레이더 호출 전부에 Bearer 가 붙고, 번역(Anthropic)에는 싣지 않는다", async () => {
    const db = new FakeDb([
      { email: "ko@test.com", lang: "ko", country: "KR", status: "active", unsub_token: TOKEN_KO },
      { email: "ja@test.com", lang: "ja", country: "JP", status: "active", unsub_token: "e".repeat(64) },
    ]);
    const { sent, send } = recorder();
    const seen: { path: string; authorization: string | null; apiKey: string | null }[] = [];

    const result = await runDailyBriefing({
      ...baseOptions(db, send, guardedFetch(seen)),
      internalApiSecret: SECRET,
      traderSummary: { enabled: false },
      translation: { apiKey: "sk-test", enabled: true },
    });

    expect(result.mode).toBe("brief");
    expect(result.reason).toBe("sent");
    expect(result.sent).toBe(2);
    expect(result.briefError).toBeUndefined();

    const siteCalls = seen.filter((call) => call.path !== "anthropic");
    expect(siteCalls.map((call) => call.path)).toEqual(
      expect.arrayContaining([
        "/api/news-stream",
        "/api/official-docs",
        "/api/polymarket",
        "/api/kalshi",
        "/api/stock-tickers",
        "/api/layers/energy-anomalies",
        "/api/gps-jam",
        "/api/official-records",
      ]),
    );
    for (const call of siteCalls) {
      expect(call.authorization).toBe(`Bearer ${SECRET}`);
      expect(call.apiKey).toBeNull();
    }

    // Anthropic 번역에는 사이트 내부 시크릿이 섞이지 않는다 — 자기 키(x-api-key)만 쓴다
    const anthropicCalls = seen.filter((call) => call.path === "anthropic");
    expect(anthropicCalls).toHaveLength(1);
    expect(anthropicCalls[0]!.authorization).toBeNull();
    expect(anthropicCalls[0]!.apiKey).toBe("sk-test");
    expect(sent.some((mail) => mail.to === "ja@test.com" && mail.subject.includes("ja:Global briefing"))).toBe(true);
  });
});
