import { describe, expect, it } from "vitest";
import {
  causeForMarket,
  isMoverCandidate,
  moverScore,
  pickMarketMovers,
  pickSpreadBadges,
  type MoverNews,
} from "@/lib/marketMovers";
import type { KalshiSpreadMatch } from "@/lib/kalshi/types";
import type { PolymarketMarket } from "@/lib/polymarket/types";

const NOW = Date.parse("2026-12-16T03:00:00Z");
const HOUR = 3_600_000;

function market(over: Partial<PolymarketMarket> & { id: string; question: string }): PolymarketMarket {
  return {
    eventId: `${over.id}-event`,
    eventSlug: `${over.id}-slug`,
    eventTitle: over.question,
    tags: "",
    topic: "conflict",
    probability: 0.42,
    change24h: 0.08,
    volume24h: 50_000,
    liquidity: 20_000,
    endDate: null,
    daysToClose: null,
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
  return { at: NOW - 2 * HOUR, source: "Reuters", text: over.title, ...over };
}

describe("isMoverCandidate", () => {
  it("5%p 이상 움직이고 거래가 있으면 통과한다", () => {
    expect(isMoverCandidate(market({ id: "a", question: "q" }), NOW)).toBe(true);
  });
  it("변동 값이 없으면 0으로 채우지 않고 뺀다", () => {
    expect(isMoverCandidate(market({ id: "a", question: "q", change24h: null }), NOW)).toBe(false);
  });
  it("5%p 미만이면 뺀다", () => {
    expect(isMoverCandidate(market({ id: "a", question: "q", change24h: 0.049 }), NOW)).toBe(false);
  });
  it("내려간 쪽도 같은 기준으로 센다", () => {
    expect(isMoverCandidate(market({ id: "a", question: "q", change24h: -0.07 }), NOW)).toBe(true);
  });
  it("거래대금이 작으면 뺀다", () => {
    expect(isMoverCandidate(market({ id: "a", question: "q", volume24h: 5_000 }), NOW)).toBe(false);
  });
  it("유동성 값이 있고 작으면 뺀다, 값이 없으면 이 기준은 쓰지 않는다", () => {
    expect(isMoverCandidate(market({ id: "a", question: "q", liquidity: 100 }), NOW)).toBe(false);
    expect(isMoverCandidate(market({ id: "a", question: "q", liquidity: null }), NOW)).toBe(true);
  });
  it("마감이 지난 마켓은 뺀다", () => {
    const passed = market({ id: "a", question: "q", endDate: "2026-12-10T00:00:00Z" });
    expect(isMoverCandidate(passed, NOW)).toBe(false);
  });
});

describe("pickMarketMovers", () => {
  it("변동 × 거래 규모 순으로 최대 3건을 고른다", () => {
    const list = [
      market({ id: "small", question: "s", change24h: 0.06, volume24h: 25_000 }),
      market({ id: "big", question: "b", change24h: 0.2, volume24h: 900_000 }),
      market({ id: "mid", question: "m", change24h: -0.1, volume24h: 200_000 }),
      market({ id: "flat", question: "f", change24h: 0.01, volume24h: 9_000_000 }),
      market({ id: "extra", question: "e", change24h: 0.07, volume24h: 30_000 }),
    ];
    const out = pickMarketMovers(list, [], [], NOW);
    expect(out.map((m) => m.market.id)).toEqual(["big", "mid", "extra"]);
    expect(out[0].deltaPp).toBe(20);
    expect(out[1].deltaPp).toBe(-10);
  });

  it("같은 사건의 마켓은 한 줄만 올린다", () => {
    const a = market({ id: "a", question: "a", eventId: "same", change24h: 0.2, volume24h: 100_000 });
    const b = market({ id: "b", question: "b", eventId: "same", change24h: 0.15, volume24h: 100_000 });
    const c = market({ id: "c", question: "c", change24h: 0.06, volume24h: 100_000 });
    expect(pickMarketMovers([a, b, c], [], [], NOW).map((m) => m.market.id)).toEqual(["a", "c"]);
  });

  it("같은 입력에는 같은 순서가 나온다", () => {
    const list = [
      market({ id: "z", question: "z" }),
      market({ id: "y", question: "y" }),
    ];
    expect(pickMarketMovers(list, [], [], NOW).map((m) => m.market.id)).toEqual(["y", "z"]);
  });

  it("후보가 없으면 빈 배열이고 max가 0이어도 빈 배열이다", () => {
    expect(pickMarketMovers([], [], [], NOW)).toEqual([]);
    expect(pickMarketMovers([market({ id: "a", question: "q" })], [], [], NOW, 0)).toEqual([]);
  });

  it("속보가 없으면 cause는 null이다(화면에서 자료 없음)", () => {
    const out = pickMarketMovers([market({ id: "a", question: "q" })], [], [], NOW);
    expect(out[0].cause).toBeNull();
    expect(out[0].chips).toEqual([]);
  });
});

describe("causeForMarket", () => {
  const iran = market({
    id: "iran-airspace",
    question: "Iran full airspace closure by December 31?",
    eventTitle: "Iran airspace closure by December 31?",
    tags: "Iran Middle East",
  });

  it("걸리는 속보가 있으면 핵심어가 더 많이 걸린 쪽을 고르고 시각을 적는다", () => {
    const weak = news({ id: "weak", title: "Iran closes its airspace to all flights", at: NOW - 1 * HOUR });
    const strong = news({
      id: "strong",
      title: "Iran announces full airspace closure after strikes",
      at: NOW - 5 * HOUR,
    });
    const cause = causeForMarket(iran, [weak, strong], NOW);
    expect(cause?.id).toBe("strong");
    expect(cause?.ageHours).toBe(5);
  });

  it("24시간보다 오래된 속보는 원인 후보가 아니다", () => {
    const old = news({
      id: "old",
      title: "Iran closes airspace after strike",
      at: NOW - 30 * HOUR,
    });
    expect(causeForMarket(iran, [old], NOW)).toBeNull();
  });

  it("사안과 상관없는 속보는 걸리지 않는다", () => {
    const other = news({ id: "x", title: "Fed holds rates steady" });
    expect(causeForMarket(iran, [other], NOW)).toBeNull();
  });

  it("미래 시각 속보는 쓰지 않는다", () => {
    const future = news({ id: "f", title: "Iran closes airspace", at: NOW + 6 * HOUR });
    expect(causeForMarket(iran, [future], NOW)).toBeNull();
  });
});

describe("moverScore", () => {
  it("변동이 같으면 거래가 큰 쪽이 높다", () => {
    const a = market({ id: "a", question: "a", volume24h: 30_000 });
    const b = market({ id: "b", question: "b", volume24h: 3_000_000 });
    expect(moverScore(b)).toBeGreaterThan(moverScore(a));
  });
});

function pair(id: string, pm: number, ka: number, over: Partial<KalshiSpreadMatch> = {}): KalshiSpreadMatch {
  return {
    polymarketId: id,
    polymarketQuestion: `q-${id}`,
    polymarketEndDate: "2027-03-01T00:00:00Z",
    polymarketProbability: pm,
    kalshiTicker: `K-${id}`,
    kalshiEventTicker: `KE-${id}`,
    kalshiQuestion: `kq-${id}`,
    kalshiSubtitle: null,
    kalshiCloseTime: null,
    kalshiProbability: ka,
    spreadPp: Math.round((pm - ka) * 1000) / 10,
    url: "https://kalshi.com/x",
    basis: { similarity: 0.8, deadlineGapDays: 1 },
    ...over,
  };
}

describe("pickSpreadBadges", () => {
  it("5%p 이상 벌어진 짝만, 큰 순서로 최대 2건", () => {
    const out = pickSpreadBadges(
      [pair("a", 0.42, 0.51), pair("b", 0.3, 0.28), pair("c", 0.6, 0.4), pair("d", 0.2, 0.3)],
      NOW,
    );
    expect(out.map((m) => m.polymarketId)).toEqual(["c", "d"]);
  });
  it("마감이 지난 짝과 값이 깨진 짝은 뺀다", () => {
    const out = pickSpreadBadges(
      [
        pair("old", 0.6, 0.4, { polymarketEndDate: "2026-12-01T00:00:00Z" }),
        pair("nan", Number.NaN, 0.4, { spreadPp: 20 }),
      ],
      NOW,
    );
    expect(out).toEqual([]);
  });
  it("max가 0이면 빈 배열", () => {
    expect(pickSpreadBadges([pair("a", 0.6, 0.4)], NOW, 0)).toEqual([]);
  });
});
