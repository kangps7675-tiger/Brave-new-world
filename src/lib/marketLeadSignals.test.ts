import { describe, expect, it } from "vitest";
import { isLeadCandidate, leadReasons, pickLeadSignals } from "@/lib/marketLeadSignals";
import type { MoverNews } from "@/lib/marketMovers";
import type { PolymarketMarket } from "@/lib/polymarket/types";

const NOW = Date.parse("2026-12-16T03:00:00Z");
const MIN = 60_000;

function market(over: Partial<PolymarketMarket> & { id: string; question: string }): PolymarketMarket {
  return {
    eventId: `${over.id}-event`,
    eventSlug: `${over.id}-slug`,
    eventTitle: over.question,
    tags: "Iran Middle East",
    topic: "conflict",
    probability: 0.31,
    change24h: 0.005,
    volume24h: 120_000,
    liquidity: 30_000,
    endDate: "2027-03-01T00:00:00Z",
    daysToClose: 70,
    tokenId: `${over.id}-yes`,
    noTokenId: null,
    conditionId: null,
    url: `https://polymarket.com/event/${over.id}`,
    focus: null,
    theater: null,
    keywordIds: [],
    subjects: { ko: [], en: [] },
    evidence: null,
    resolution: null,
    ...over,
  };
}

function news(over: Partial<MoverNews> & { id: string; title: string }): MoverNews {
  return { at: NOW - 30 * MIN, source: "Reuters", text: over.title, ...over };
}

const iran = market({ id: "iran", question: "Iran full airspace closure by December 31?" });
const hit = news({ id: "n1", title: "Iran announces full airspace closure after strikes" });

describe("isLeadCandidate", () => {
  it("잠잠하고 거래가 충분하면 통과한다", () => {
    expect(isLeadCandidate(iran, NOW)).toBe(true);
  });
  it("2%p 이상 움직였으면 뺀다(그건 움직인 사안 쪽이다)", () => {
    expect(isLeadCandidate(market({ id: "a", question: "q", change24h: 0.03 }), NOW)).toBe(false);
  });
  it("변동 값이 없거나 거래가 작으면 뺀다", () => {
    expect(isLeadCandidate(market({ id: "a", question: "q", change24h: null }), NOW)).toBe(false);
    expect(isLeadCandidate(market({ id: "a", question: "q", volume24h: 10_000 }), NOW)).toBe(false);
  });
  it("확률이 양 끝이면 뺀다", () => {
    expect(isLeadCandidate(market({ id: "a", question: "q", probability: 0.02 }), NOW)).toBe(false);
    expect(isLeadCandidate(market({ id: "a", question: "q", probability: 0.97 }), NOW)).toBe(false);
  });
  it("마감이 지났으면 뺀다", () => {
    expect(isLeadCandidate(market({ id: "a", question: "q", endDate: "2026-12-10T00:00:00Z" }), NOW)).toBe(false);
  });
});

describe("pickLeadSignals", () => {
  it("3시간 안에 걸린 속보가 있고 마켓이 잠잠하면 올린다", () => {
    const out = pickLeadSignals([iran], [hit], [], NOW);
    expect(out).toHaveLength(1);
    expect(out[0].news.id).toBe("n1");
    expect(out[0].news.ageMinutes).toBe(30);
    expect(out[0].deltaPp).toBe(0.5);
  });
  it("속보가 3시간보다 오래됐으면 올리지 않는다", () => {
    const old = news({ id: "o", title: hit.title, at: NOW - 4 * 60 * MIN });
    expect(pickLeadSignals([iran], [old], [], NOW)).toEqual([]);
  });
  it("사안과 상관없는 속보는 걸리지 않는다", () => {
    expect(pickLeadSignals([iran], [news({ id: "x", title: "Fed holds rates steady" })], [], NOW)).toEqual([]);
  });
  it("이미 움직인 사안으로 올라간 마켓은 제외한다", () => {
    expect(pickLeadSignals([iran], [hit], [], NOW, new Set(["iran"]))).toEqual([]);
  });
  it("같은 사건은 한 줄만, 최대 건수를 넘지 않는다", () => {
    const a = market({ id: "a", question: iran.question, eventId: "same" });
    const b = market({ id: "b", question: iran.question, eventId: "same" });
    expect(pickLeadSignals([a, b], [hit], [], NOW)).toHaveLength(1);
    expect(pickLeadSignals([iran], [hit], [], NOW, new Set(), 0)).toEqual([]);
  });
  it("속보가 없으면 빈 배열", () => {
    expect(pickLeadSignals([iran], [], [], NOW)).toEqual([]);
  });
});

describe("leadReasons", () => {
  it("1주에 8%p 넘게 움직였으면 이미 반영됐을 수 있다고 적는다", () => {
    const r = leadReasons(market({ id: "a", question: "q", change1w: 0.12 }), 3, "subject");
    expect(r[0]).toEqual({ kind: "week-move", pp: 12 });
  });
  it("지역만 겹치면 그 사실을 적는다", () => {
    expect(leadReasons(market({ id: "a", question: "q" }), 3, "region").some((r) => r.kind === "region-only")).toBe(true);
  });
  it("핵심어가 둘 이하면 관련이 약하다고 적는다", () => {
    expect(leadReasons(market({ id: "a", question: "q" }), 2, "subject")).toContainEqual({ kind: "few-keywords", count: 2 });
  });
  it("마감이 90일 넘게 남으면 적고, 최대 두 줄이다", () => {
    const r = leadReasons(market({ id: "a", question: "q", change1w: 0.2, daysToClose: 200 }), 1, "region");
    expect(r).toHaveLength(2);
  });
  it("읽을 사실이 없으면 없다고 적는다", () => {
    expect(leadReasons(market({ id: "a", question: "q", daysToClose: 10 }), 5, "subject")).toEqual([{ kind: "none" }]);
  });
  it("pickLeadSignals 결과에 이유가 붙는다", () => {
    const out = pickLeadSignals([iran], [hit], [], NOW);
    expect(out[0]?.reasons.length).toBeGreaterThan(0);
  });
});
