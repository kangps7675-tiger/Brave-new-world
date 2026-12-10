import { describe, expect, it } from "vitest";
import type { NewsStreamItem } from "@/lib/news/types";
import type { NewsStreamPayload } from "@/lib/news/types";
import { loadDeepReportFeeds, sendDeepReportBatch } from "./deepReportDispatch";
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

function feedFetch(options: { news?: boolean; docs?: boolean } = {}) {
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
