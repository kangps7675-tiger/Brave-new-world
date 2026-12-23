import { describe, expect, it } from "vitest";
import {
  entitiesConflict,
  formatSpreadPoints,
  geoEntityIds,
  matchPolymarketToKalshi,
  numbersConflict,
  questionSimilarity,
  spreadPoints,
  spreadCandidates,
} from "@/lib/kalshi/match";
import type { KalshiV2Event } from "@/lib/kalshi/parse";

/**
 * 두 시장의 같은 질문 찾기 — 짝이 틀리면 없는 「괴리」가 생기므로, 안 붙는 쪽을 기본으로 본다.
 */

function rung(ticker: string, title: string, close: string, bid: string, ask: string, volume = "100"): NonNullable<KalshiV2Event["markets"]>[number] {
  return {
    ticker,
    event_ticker: ticker.split("-").slice(0, 2).join("-"),
    title,
    status: "active",
    close_time: close,
    yes_bid_dollars: bid,
    yes_ask_dollars: ask,
    volume_24h_fp: volume,
  };
}

const iranDeal: KalshiV2Event = {
  event_ticker: "KXUSAIRANAGREEMENT-27",
  series_ticker: "KXUSAIRANAGREEMENT",
  title: "US-Iran nuclear deal?",
  category: "Politics",
  markets: [
    rung("KXUSAIRANAGREEMENT-27-27", "Will the US agree to a new Iranian nuclear deal before Jan 1, 2027?", "2027-01-01T15:00:00Z", "0.004", "0.006", "41848"),
    rung("KXUSAIRANAGREEMENT-27-27JUL", "Will the US agree to a new Iranian nuclear deal before Jul 1, 2027?", "2027-07-01T14:00:00Z", "0.06", "0.07"),
  ],
};

const rubio: KalshiV2Event = {
  event_ticker: "KXRUBIOANNOUNCEOUT-26OCT",
  series_ticker: "KXRUBIOANNOUNCEOUT",
  title: "Marco Rubio out as Secretary of State?",
  category: "Politics",
  markets: [
    rung("KXRUBIOANNOUNCEOUT-26OCT-27JAN01", "Will Marco Rubio be out as Secretary of State before Jan 1, 2027?", "2027-01-01T04:59:00Z", "0.010", "0.020"),
    rung("KXRUBIOANNOUNCEOUT-26OCT-27JUL01", "Will Marco Rubio be out as Secretary of State before Jul 1, 2027?", "2027-07-01T03:59:00Z", "0.59", "0.61"),
  ],
};

const hormuzZero: KalshiV2Event = {
  event_ticker: "KXHORMUZZERO-28JAN01",
  series_ticker: "KXHORMUZZERO",
  title: "Will the Strait of Hormuz have zero transits again?",
  category: "Politics",
  markets: [
    rung("KXHORMUZZERO-28JAN01-B270101", "Will the Strait of Hormuz have a zero-transit day before Jan 1, 2027?", "2027-01-05T13:59:00Z", "0.39", "0.44"),
  ],
};

const EVENTS = [iranDeal, rubio, hormuzZero];

describe("questionSimilarity", () => {
  it("같은 질문은 1에 가깝고, 다른 질문은 낮다", () => {
    expect(questionSimilarity("Marco Rubio out as Secretary of State by June 30, 2027?", "Marco Rubio out as Secretary of State?")).toBeGreaterThan(0.9);
    expect(questionSimilarity("Will China invade Taiwan before 2027?", "Will the U.S. invade Iran before 2027?")).toBeLessThan(0.6);
  });

  it("날짜와 나라 형용사는 걸러 낸다", () => {
    expect(questionSimilarity("US-Iran Nuclear Deal by June 30, 2027?", "Will the US agree to a new Iranian nuclear deal before Jul 1, 2027?")).toBeGreaterThan(0.7);
  });
});

describe("주체·숫자 가드", () => {
  it("이란과 러시아는 같은 질문으로 보지 않는다", () => {
    expect(entitiesConflict("US-Russia Nuclear Deal by January 31, 2027?", "Will the US agree to a new Iranian nuclear deal before Feb 1, 2027?")).toBe(true);
    expect(entitiesConflict("US-Iran Nuclear Deal by June 30, 2027?", "Will the US agree to a new Iranian nuclear deal before Jul 1, 2027?")).toBe(false);
  });

  it("주체 이름이 사전에 없으면 낱말 유사도에 맡긴다", () => {
    expect(geoEntityIds("Marco Rubio out as Secretary of State?")).not.toContain("iran");
    expect(entitiesConflict("Marco Rubio out as Secretary of State?", "Will Marco Rubio be out as Secretary of State?")).toBe(false);
  });

  it("조건값이 다르면 다른 질문이다", () => {
    expect(numbersConflict("Will WTI crude oil hit $73 before $81?", "Will WTI crude oil hit $74 before $90?")).toBe(true);
    expect(numbersConflict("Will WTI crude oil hit $73 before $81?", "Will WTI crude oil rise before the end of 2027?")).toBe(false);
  });
});

describe("spreadPoints", () => {
  it("%p로 셈한다 (0.57 − 0.60 = -3%p)", () => {
    expect(spreadPoints(0.57, 0.6)).toBe(-3);
    expect(spreadPoints(0.215, 0.065)).toBe(15);
    expect(formatSpreadPoints(-3)).toBe("-3%p");
    expect(formatSpreadPoints(0.02)).toBe("0.0%p");
  });
});

describe("matchPolymarketToKalshi", () => {
  it("마감이 같은 칸끼리 짝을 맺는다", () => {
    const matches = matchPolymarketToKalshi(
      [
        { id: "pm-iran", question: "US-Iran Nuclear Deal by June 30, 2027?", probability: 0.215, endDate: "2027-07-01T03:59:00Z" },
        { id: "pm-rubio", question: "Marco Rubio out as Secretary of State by June 30, 2027?", probability: 0.57, endDate: "2027-07-01T03:59:00Z" },
      ],
      EVENTS,
    );
    const iran = matches.find((row) => row.polymarketId === "pm-iran");
    const rubioMatch = matches.find((row) => row.polymarketId === "pm-rubio");
    expect(iran?.kalshiTicker).toBe("KXUSAIRANAGREEMENT-27-27JUL");
    expect(iran?.kalshiProbability).toBe(0.065);
    expect(iran?.spreadPp).toBe(15);
    expect(rubioMatch?.kalshiTicker).toBe("KXRUBIOANNOUNCEOUT-26OCT-27JUL01");
    expect(rubioMatch?.spreadPp).toBe(-3);
    expect(rubioMatch?.url).toBe("https://kalshi.com/markets/kxrubioannounceout");
  });

  it("주체가 다르면 짝을 맺지 않는다 (미·러 핵협상 ↔ 미·이란 핵협상)", () => {
    const matches = matchPolymarketToKalshi(
      [{ id: "pm-ru", question: "US-Russia Nuclear Deal by June 30, 2027?", probability: 0.03, endDate: "2027-07-01T03:59:00Z" }],
      EVENTS,
    );
    expect(matches).toEqual([]);
  });

  it("방향이 반대인 질문은 붙이지 않는다 (정상화 ↔ 통항 0건)", () => {
    const matches = matchPolymarketToKalshi(
      [{ id: "pm-hormuz", question: "Strait of Hormuz traffic returns to normal by December 31?", probability: 0.004, endDate: "2027-01-01T04:59:00Z" }],
      EVENTS,
    );
    expect(matches).toEqual([]);
  });

  it("마감이 어긋나면 붙이지 않는다", () => {
    const matches = matchPolymarketToKalshi(
      [{ id: "pm-iran-apr", question: "US-Iran Nuclear Deal by April 30, 2027?", probability: 0.1, endDate: "2027-05-01T03:59:00Z" }],
      EVENTS,
    );
    expect(matches).toEqual([]);
  });

  it("같은 Kalshi 마켓에는 한 줄만 붙는다", () => {
    const matches = matchPolymarketToKalshi(
      [
        { id: "pm-a", question: "Marco Rubio out as Secretary of State by June 30, 2027?", probability: 0.57, endDate: "2027-07-01T03:59:00Z" },
        { id: "pm-b", question: "Marco Rubio out as Secretary of State this year?", probability: 0.3, endDate: "2027-07-01T03:59:00Z" },
      ],
      EVENTS,
    );
    const forKalshi = matches.filter((row) => row.kalshiTicker === "KXRUBIOANNOUNCEOUT-26OCT-27JUL01");
    expect(forKalshi).toHaveLength(1);
    expect(forKalshi[0]!.polymarketId).toBe("pm-a");
  });
});

describe("spreadCandidates", () => {
  it("살아 있는 마켓만 후보로 세운다", () => {
    const withClosed: KalshiV2Event = {
      ...iranDeal,
      markets: [...iranDeal.markets!, { ...iranDeal.markets![0]!, ticker: "CLOSED", status: "finalized" }],
    };
    const candidates = spreadCandidates([withClosed]);
    expect(candidates.map((row) => row.ticker)).not.toContain("CLOSED");
    expect(candidates).toHaveLength(2);
  });
});
