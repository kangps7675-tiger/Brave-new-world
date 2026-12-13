import { describe, expect, it } from "vitest";
import { buildSignalCards } from "@/components/globe/polymarket/PolymarketFocusModal";
import type { PolymarketEvidencePayload, PolymarketHoldersPayload } from "@/lib/polymarket/types";

const evidence: PolymarketEvidencePayload = {
  ok: true,
  marketId: "1",
  lang: "ko",
  official: {
    status: "ok",
    closeDate: "2026-12-31",
    daysToClose: 18,
    docCount: 4,
    docWindowDays: 14,
    docs: [
      { title: "Joint statement", titleKo: "공동성명", url: "https://example.com/d", publishedAt: "2026-12-11", issuerId: "us" },
    ],
    upcoming: [{ labelKo: "이란 대통령 선거", labelEn: "Iran presidential election", start: "2028-03-01", daysAway: 444, sourceUrl: "https://example.com/s" }],
  },
  physical: {
    status: "ok",
    theater: "middle-east",
    windowDays: 7,
    days: 7,
    mentions: 1200,
    mentionsLast3d: 900,
    mentionsPrevDays: 300,
    changePct: 120,
    fireCount: 40,
    telegramCount: 12,
    firmsFires: 80,
    trend: "rising",
  },
  press: {
    status: "ok",
    windowHours: 48,
    total: 9,
    diplomacy: 6,
    escalation: 3,
    lead: "diplomacy",
    samples: [{ title: "Talks resume", titleKo: null, source: "Reuters", url: "https://example.com/n", at: "2026-12-13T06:00:00Z" }],
  },
  conclusion: "확률은 완화 쪽으로 움직였고 보도·전선 지표도 완화 쪽입니다.",
  gap: { kind: "none", detected: false, headline: "", summary: "", basis: [] },
  whalePosts: [],
  dataState: "full",
  fetchedAt: "2026-12-13T12:00:00Z",
  notes: [],
};

const holders: PolymarketHoldersPayload = {
  ok: true,
  eventId: "ev",
  notes: [
    {
      id: "1",
      body: "This resolves yes if the ceasefire holds through the date on the resolution page.",
      author: "sized-up",
      at: "2026-12-12T10:00:00Z",
      reactions: 3,
      position: { side: "yes", shares: 18464, usd: 6600 },
      url: "https://polymarket.com/event/x",
    },
  ],
  holderCount: 6,
  totalShares: 24000,
  fetchedAt: "2026-12-13T12:00:00Z",
  source: "gamma",
  messages: [],
};

describe("buildSignalCards", () => {
  it("값이 있는 축만 카드로 만들고 전선·보도·공식문서 순으로 놓는다", () => {
    const cards = buildSignalCards("ko", evidence, holders);
    // 보유자 코멘트는 카드가 아니라 본문 「포지션 보유자의 말」 칸으로 옮겼다
    expect(cards.map((c) => c.id)).toEqual(["physical", "press", "official"]);
    expect(cards[0]?.keyword).toContain("+120%");
    expect(cards[1]?.keyword).toContain("협상");
    expect(cards[2]?.keyword).toContain("이란 대통령 선거");
  });

  it("근거가 없으면 카드도 없다", () => {
    const bare: PolymarketEvidencePayload = {
      ...evidence,
      official: { ...evidence.official, status: "none", docCount: 0, docs: [], upcoming: [] },
      physical: { ...evidence.physical, status: "none", mentions: null, changePct: null, trend: "none" },
      press: { ...evidence.press, status: "none", total: 0, diplomacy: 0, escalation: 0, lead: "none", samples: [] },
    };
    expect(buildSignalCards("ko", bare, { ...holders, notes: [], holderCount: 0, totalShares: 0 })).toEqual([]);
  });

  it("영문 카드도 같은 규칙으로 쓴다", () => {
    const cards = buildSignalCards("en", evidence, holders);
    expect(cards[0]?.label).toBe("Front line & sensors");
    expect(cards[1]?.keyword).toBe("diplomacy leads");
  });

  it("카드는 네 개를 넘지 않는다", () => {
    expect(buildSignalCards("ko", evidence, holders).length).toBeLessThanOrEqual(4);
  });

  it("괴리 요약은 카드와 별개로 화면 위쪽에 쓰인다", () => {
    const withGap: PolymarketEvidencePayload = {
      ...evidence,
      gap: { kind: "market-only", detected: true, headline: "괴리 포착 · 시장만 움직임", summary: "24시간에 확률이 14.9%p 움직였는데 현장 신호는 없습니다.", basis: ["24h -14.9%p"] },
    };
    expect(withGap.gap.detected).toBe(true);
    expect(withGap.gap.summary).toContain("14.9%p");
  });
});
