import { describe, expect, it } from "vitest";
import type { NewsStreamItem } from "@/lib/news/types";
import type { NewsStreamPayload } from "@/lib/news/types";
import { loadDeepReportFeeds, loadDeepReportResearch, sendDeepReportBatch } from "./deepReportDispatch";
import type { OutgoingMail } from "./dailyBriefingDispatch";

/**
 * 확인 직후 심층 보고서 묶음 — 고른 분야마다 한 통, 원천이 죽으면 아무것도 보내지 않는다.
 */

const NOW = Date.parse("2026-12-10T12:00:00Z"); // 2026-12-10 21:00 KST
const HOURS = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString();

const news = (o: Partial<NewsStreamItem> = {}): NewsStreamItem => ({
  id: "n1",
  title: "North Korea uranium enrichment site expands, IAEA says",
  titleKo: "북한 우라늄 농축 시설 확장, IAEA 밝혀",
  link: "https://news.test/n1",
  source: "Reuters",
  pubDate: iso(NOW - 2 * HOURS),
  theater: "korea",
  trustTier: 1,
  ...o,
});

const payload: NewsStreamPayload = {
  fetchedAt: iso(NOW),
  hero: null,
  verified: [
    news(),
    news({ id: "n2", title: "Summit readout issued after talks", titleKo: "정상회담 공동 발표", link: "https://news.test/n2" }),
    news({ id: "n3", title: "Tanker struck near strait", titleKo: "해협 인근 유조선 피격", link: "https://news.test/n3" }),
  ],
  stateMedia: [],
  stats: { total: 3, tier1: 3, tier2: 0, tier3: 0, theaters: {} },
} as unknown as NewsStreamPayload;

const docsPayload = {
  docs: [
    {
      id: "d1",
      issuerId: "us",
      kind: "statement",
      title: "Statement on the DPRK nuclear program",
      url: "https://docs.test/d1",
      publishedAt: iso(NOW - 5 * HOURS),
      summary: "Denuclearization remains the goal.",
      tags: "topic:geopolitics",
      agency: "State Department",
    },
    {
      id: "d2",
      issuerId: "us",
      kind: "readout",
      title: "Readout of the leaders' meeting",
      url: "https://docs.test/d2",
      publishedAt: iso(NOW - 6 * HOURS),
      summary: "Alliance and trade discussed.",
      tags: "",
      agency: "White House",
    },
  ],
};

function feedFetch(options: { news?: boolean; docs?: boolean; research?: "ok" | "fail" | "empty" } = {}) {
  return (async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    if (url.pathname.includes("news-stream")) {
      if (options.news === false) throw new Error("news down");
      return new Response(JSON.stringify(payload), { status: 200 });
    }
    if (url.pathname.includes("official-docs")) {
      if (options.docs === false) throw new Error("docs down");
      return new Response(JSON.stringify(docsPayload), { status: 200 });
    }
    if (url.pathname.includes("deep-report-sources")) {
      if (options.research === "fail") throw new Error("research down");
      if (options.research === "empty") return new Response(JSON.stringify({ clusters: [] }), { status: 200 });
      return new Response(
        JSON.stringify({
          clusters: [
            {
              orgs: 2,
              members: [
                {
                  source: "ISW",
                  title: "DPRK enrichment assessment",
                  url: "https://isw.test/a",
                  at: iso(NOW - 3 * 24 * HOURS),
                  citations: [{ quote: "North Korea has not tested a nuclear device this year." }],
                },
                {
                  source: "CSIS",
                  title: "The North's fuel cycle",
                  url: "https://csis.test/b",
                  at: iso(NOW - 2 * 24 * HOURS),
                  citations: [{ quote: "The enrichment site appears to have expanded since the spring." }],
                },
              ],
            },
          ],
        }),
        { status: 200 },
      );
    }
    return new Response(JSON.stringify({}), { status: 404 });
  }) as unknown as typeof fetch;
}

function recorder() {
  const sent: OutgoingMail[] = [];
  const send = async (mail: OutgoingMail) => {
    sent.push(mail);
    return { ok: true };
  };
  return { sent, send };
}

const options = (send: (m: OutgoingMail) => Promise<{ ok: boolean }>, fetchImpl: typeof fetch) => ({
  publicBase: "https://cv.test",
  canSend: true,
  send,
  fetchImpl,
  now: NOW,
  retryDelayMs: 0,
});

const target = (categories: string[], o: Partial<{ lang: string; country: string }> = {}) => ({
  email: "new@test.com",
  lang: "ko",
  country: "KR",
  categories,
  unsubscribeUrl: "https://cv.test/email/unsubscribe?token=deep",
  ...o,
});

describe("확인 직후 심층 보고서 발송", () => {
  it("고른 분야마다 한 통씩, 같은 본문을 두 번 만들지 않고 보낸다", async () => {
    const { sent, send } = recorder();
    const result = await sendDeepReportBatch(options(send, feedFetch()), target(["nuclear", "diplomacy"]));
    expect(result.sent).toBe(2);
    expect(result.failed).toBe(0);
    expect(result.lang).toBe("ko");
    expect(sent).toHaveLength(2);
    // 분서는 화면·DB와 같은 순서(외교 → … → 핵)로 나간다
    expect(sent[0]!.subject).toContain("외교·동맹");
    expect(sent[1]!.subject).toContain("핵·군비통제");
    // 분야별 멱등 키 — 다시 확인을 눌러도 같은 통이 두 번 가지 않는다
    const keys = sent.map((m) => m.idempotencyKey);
    expect(new Set(keys).size).toBe(2);
    expect(keys.every((k) => k.startsWith("straitdesk-deep-welcome-"))).toBe(true);
    expect(keys.some((k) => k.endsWith("-nuclear"))).toBe(true);
    expect(keys.some((k) => k.endsWith("-diplomacy"))).toBe(true);
    expect(sent[0]!.headers["List-Unsubscribe"]).toBe("<https://cv.test/email/unsubscribe?token=deep>");
  });

  it("원천(소식)을 아예 못 받으면 아무것도 보내지 않는다 — '없음'과 '못 받음'은 다르다", async () => {
    const { sent, send } = recorder();
    const result = await sendDeepReportBatch(options(send, feedFetch({ news: false })), target(["nuclear"]));
    expect(result.sent).toBe(0);
    expect(result.reason).toBe("feed_unavailable");
    expect(sent).toHaveLength(0);
  });

  it("문서 원천만 죽으면 문서 칸을 비우고 보낸다", async () => {
    const { sent, send } = recorder();
    const result = await sendDeepReportBatch(options(send, feedFetch({ docs: false })), target(["nuclear"]));
    expect(result.sent).toBe(1);
    expect(sent[0]!.html).toContain("https://news.test/n1");
    expect(sent[0]!.html).not.toContain("https://docs.test/d1");
  });

  it("고른 분야가 없으면 아무것도 보내지 않는다", async () => {
    const { sent, send } = recorder();
    const result = await sendDeepReportBatch(options(send, feedFetch()), target([]));
    expect(result.reason).toBe("no_categories");
    expect(sent).toHaveLength(0);
  });

  it("해외 구독자는 영어 판으로 보낸다", async () => {
    const { sent, send } = recorder();
    await sendDeepReportBatch(options(send, feedFetch()), target(["nuclear"], { lang: "ja", country: "JP" }));
    expect(sent[0]!.subject).toContain("In-depth");
  });

  it("보내기 실패는 실패로 세고, 다음 분야는 계속 보낸다", async () => {
    const sent: OutgoingMail[] = [];
    const send = async (mail: OutgoingMail) => {
      sent.push(mail);
      return { ok: sent.length > 1 };
    };
    const result = await sendDeepReportBatch(options(send, feedFetch()), target(["nuclear", "diplomacy"]));
    expect(result.sent).toBe(1);
    expect(result.failed).toBe(1);
    expect(result.categories[0]).toMatchObject({ category: "diplomacy", ok: false });
    expect(result.categories[1]).toMatchObject({ category: "nuclear", ok: true });
  });

  it("확인 메일도 같은 사안을 다룬 연구기관 인용을 싣는다", async () => {
    const { sent, send } = recorder();
    await sendDeepReportBatch(options(send, feedFetch()), target(["nuclear"]));
    expect(sent[0]!.html).toContain("North Korea has not tested a nuclear device this year.");
    expect(sent[0]!.html).toContain("https://isw.test/a");
    expect(sent[0]!.html).toContain("https://csis.test/b");
    expect(sent[0]!.text).toContain("독립 기관 2곳이 같은 사안을 다뤘고");
  });

  it("연구기관 글을 못 받아도 메일은 보내고, 그 자리를 비운다", async () => {
    const { sent, send } = recorder();
    await sendDeepReportBatch(options(send, feedFetch({ research: "fail" })), target(["nuclear"]));
    expect(sent).toHaveLength(1);
    expect(sent[0]!.text).toContain("연구기관 글은 이번에 받아 오지 못해");
    expect(sent[0]!.html).not.toContain("isw.test");
  });

  it("연구기관 인용은 다른 기관 세 곳까지만, 같은 기관 문장은 겹쳐 세지 않는다", async () => {
    const fetchImpl = (async () =>
      new Response(
        JSON.stringify({
          clusters: [
            {
              orgs: 4,
              members: [
                { source: "ISW", title: "a", url: "https://a.test/1", at: iso(NOW), citations: [{ quote: "first sentence from ISW" }, { quote: "second sentence from ISW" }] },
                { source: "ISW", title: "b", url: "https://a.test/2", at: iso(NOW), citations: [{ quote: "third sentence from ISW" }] },
                { source: "CSIS", title: "c", url: "https://b.test/1", at: iso(NOW), citations: [{ quote: "sentence from CSIS" }] },
                { source: "RUSI", title: "d", url: "https://c.test/1", at: iso(NOW), citations: [{ quote: "sentence from RUSI" }] },
              ],
            },
          ],
        }),
        { status: 200 },
      )) as unknown as typeof fetch;
    const digest = await loadDeepReportResearch({ base: "https://cv.test", fetchImpl, category: "nuclear", days: 7, retryDelayMs: 0 });
    expect(digest.state).toBe("ok");
    expect(digest.quotes.filter((q) => q.org === "ISW")).toHaveLength(2);
    expect(new Set(digest.quotes.map((q) => q.org))).toEqual(new Set(["ISW", "CSIS", "RUSI"]));
  });

  it("묶음이 비면 empty, 호출이 실패하면 unavailable로 나눠 돌려준다", async () => {
    const empty = await loadDeepReportResearch({ base: "https://cv.test", fetchImpl: feedFetch({ research: "empty" }), category: "nuclear", days: 7, retryDelayMs: 0 });
    expect(empty.state).toBe("empty");
    const down = await loadDeepReportResearch({ base: "https://cv.test", fetchImpl: feedFetch({ research: "fail" }), category: "nuclear", days: 7, retryDelayMs: 0 });
    expect(down.state).toBe("unavailable");
  });

  it("두 원천을 한 번씩만 부른다 — 분야가 여럿이어도 사이트 호출은 늘지 않는다", async () => {
    const calls: string[] = [];
    const inner = feedFetch();
    const counting = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      calls.push(url.pathname);
      return inner(input as never, init);
    }) as unknown as typeof fetch;
    await loadDeepReportFeeds({ base: "https://cv.test", fetchImpl: counting, lang: "ko", now: NOW, retryDelayMs: 0 });
    // 3번째(standing)는 10년 창 공식 문서 — 실패해도 계속
    expect(calls.filter((p) => p.includes("news-stream"))).toHaveLength(1);
    expect(calls.filter((p) => p.includes("official-docs")).length).toBeLessThanOrEqual(2);
  });
});
