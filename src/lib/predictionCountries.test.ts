import { describe, expect, it } from "vitest";
import {
  SUBJECT_COUNTRY_ISO3,
  aggregatePredictionHighlights,
  marketHighlight,
  subjectHighlight,
} from "@/lib/predictionCountries";
import type { PolymarketMarket } from "@/lib/polymarket/types";

function market(over: Partial<PolymarketMarket>): PolymarketMarket {
  return {
    id: "m1",
    eventId: "e1",
    eventSlug: "e1",
    eventTitle: "Event",
    question: "Will Iran strike Israel by December 31, 2026?",
    tags: "",
    topic: "conflict",
    probability: 0.42,
    change24h: 0.05,
    volume24h: 120_000,
    liquidity: 40_000,
    endDate: null,
    daysToClose: 30,
    tokenId: "t1",
    noTokenId: null,
    conditionId: null,
    url: "https://polymarket.com/event/e1",
    focus: null,
    theater: "middle-east",
    keywordIds: ["iran"],
    subjects: { ko: ["이란"], en: ["Iran"] },
    evidence: null,
    resolution: null,
    spark: [0.3, 0.36, 0.42],
    ...over,
  };
}

describe("예측시장 주체 → 지도 강조", () => {
  it("국가 주체만 ISO3를 갖고, 해역·조직·인물은 국가로 부풀리지 않는다", () => {
    expect(subjectHighlight("iran")).toMatchObject({ iso3: "IRN", ko: "이란", lat: 35.7, lng: 51.4 });
    expect(subjectHighlight("ukraine")).toMatchObject({ iso3: "UKR" });
    expect(subjectHighlight("taiwan")).toMatchObject({ iso3: "TWN" });
    // 해협·조직 — 좌표만 있고 ISO3 없음
    expect(subjectHighlight("hormuz")).toMatchObject({ iso3: null });
    expect(subjectHighlight("hormuz")?.lat).toBeCloseTo(26.6);
    expect(subjectHighlight("nato")).toMatchObject({ iso3: null });
    // 모르는 id
    expect(subjectHighlight("not-a-subject")).toBeNull();
    expect(subjectHighlight(null)).toBeNull();
  });

  it("ISO3 매핑 값은 countries.json의 실제 코드와 같은 모양(알파-3 대문자)이다", () => {
    for (const [id, iso3] of Object.entries(SUBJECT_COUNTRY_ISO3)) {
      expect(iso3, id).toMatch(/^[A-Z]{3}$/);
    }
  });

  it("시장 질문에서 주체를 뽑아 국가를 고른다", () => {
    const iran = marketHighlight(market({ question: "Will Iran strike Israel by December 31, 2026?" }));
    expect(iran?.subjectId).toBe("iran");
    expect(iran?.iso3).toBe("IRN");

    const ukraine = marketHighlight(
      market({ question: "Will Russia and Ukraine agree to a ceasefire in 2027?", keywordIds: [] }),
    );
    expect(ukraine?.iso3).toBe("UKR");

    // 질문에 국가가 없으면 null — 지어내지 않는다
    expect(marketHighlight(market({ question: "Will Bitcoin hit $200k?", keywordIds: [] }))).toBeNull();
  });

  it("주체가 여럿 걸린 마켓은 한 국가 강조로 묶고 마켓 수·최고 확률·거래량 합을 센다", () => {
    const markets = [
      market({ id: "a", eventTitle: "Iran strike", question: "Will Iran strike Israel?", probability: 0.42, change24h: 0.05, volume24h: 100 }),
      market({ id: "b", eventTitle: "Iran and Hormuz", question: "Will Iran close the Strait of Hormuz?", probability: 0.31, change24h: 0.01, volume24h: 50 }),
      market({ id: "c", eventTitle: "Ukraine NATO", question: "Will Ukraine join NATO?", probability: 0.12, change24h: -0.02, volume24h: 30 }),
      market({ id: "d", eventTitle: "Bitcoin price", question: "Will Bitcoin hit $200k?", keywordIds: [], probability: 0.5, change24h: 0, volume24h: 10 }),
    ];
    const agg = aggregatePredictionHighlights(markets, 6);
    expect(agg[0]).toMatchObject({
      subjectId: "iran",
      iso3: "IRN",
      marketCount: 2,
      topProbability: 0.42,
      topChange24h: 0.05,
      volume24h: 150,
      marketIds: ["a", "b"],
    });
    // 비트코인은 주체가 없어 강조에서 빠진다
    expect(agg.map((a) => a.subjectId)).not.toContain("undefined");
    expect(agg.reduce((n, a) => n + a.marketCount, 0)).toBe(3);
    // limit
    expect(aggregatePredictionHighlights(markets, 1)).toHaveLength(1);
    expect(aggregatePredictionHighlights([], 6)).toEqual([]);
  });

  it("질문·사건 제목 어디에도 주체가 없는 마켓은 강조하지 않는다", () => {
    const btc = market({ question: "Will Bitcoin hit $200k?", eventTitle: "Bitcoin price", keywordIds: [], focus: null });
    expect(marketHighlight(btc)).toBeNull();
    expect(marketHighlight(null)).toBeNull();
  });

  it("확률이 비유한값이면 null로 둔다 — NaN을 퍼센트로 바꾸지 않는다", () => {
    const agg = aggregatePredictionHighlights(
      [market({ id: "x", question: "Will Iran strike Israel?", probability: Number.NaN, change24h: null, volume24h: null })],
      6,
    );
    expect(agg[0]?.topProbability).toBeNull();
    expect(agg[0]?.topChange24h).toBeNull();
    expect(agg[0]?.volume24h).toBeNull();
  });
});
