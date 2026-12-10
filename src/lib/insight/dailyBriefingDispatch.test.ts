import { describe, expect, it } from "vitest";
import {
  runDailyBriefing,
  sendWelcomeBriefing,
  type DispatchDb,
  type DispatchStmt,
  type OutgoingMail,
} from "./dailyBriefingDispatch";
import type { NewsStreamItem } from "@/lib/news/types";

/**
 * 하루 한 번 발송의 순서를 가짜 D1·가짜 Resend로 끝까지 돌린다.
 * 여기서 보는 것: 하루 두 번 나가지 않는가 · 브리핑이 본문인가 · 못 만들면 해상 요약인가 ·
 * 빈 날은 보내지 않는가 · 구독자마다 해지 링크와 헤더가 붙는가.
 */

const NOW = Date.parse("2026-12-07T22:00:00Z"); // 2026-12-08 07:00 KST
const iso = (ms: number) => new Date(ms).toISOString();

type Sub = { email: string; lang: string; status: string; unsub_token: string; country?: string | null };
const TOKEN_KO = "a".repeat(64);
const TOKEN_EN = "b".repeat(64);

class FakeDb implements DispatchDb {
  runs = new Map<string, { window_date: string; started_at: string; finished_at: string | null; error?: string | null }>();
  subs: Sub[];
  quotes: Record<string, unknown>[] = [];
  ukmto: Record<string, unknown>[] = [];
  nga: Record<string, unknown>[] = [];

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
