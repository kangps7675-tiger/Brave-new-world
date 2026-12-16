import { describe, expect, it } from "vitest";
import {
  BANNER_CAUSE_HOURS,
  BANNER_QUESTION_MAX,
  bannerMarketFor,
  bestBannerCause,
  formatCauseSource,
  formatMarketLine,
  formatMarketQuote,
  marketMoveOf,
  trimQuestion,
  type BannerCauseItem,
} from "@/lib/flashBanner";
import { prepareMarket } from "@/lib/polymarket/newsLinks";
import type { PolymarketMarket } from "@/lib/polymarket/types";

/**
 * 배너는 «지정학 사건 + 시장 반응» 한 쌍을 한 장에 담는다.
 * 여기서 확인하는 것은 세 가지다.
 *  1. 받은 숫자만 쓴다 — 없는 값을 0이나 「—」로 채우지 않는다.
 *  2. 질문은 배너 한 줄 길이로 줄이되, 줄였다는 사실을 숨기지 않는다.
 *  3. 시장이 먼저 튄 경우의 «연관 속보»는 수신함 딱지와 같은 문턱으로 고른다.
 */

const NOW = Date.parse("2026-12-16T03:00:00Z");

function market(over: Partial<PolymarketMarket> & { id: string; question: string }): PolymarketMarket {
  return {
    eventId: `${over.id}-event`,
    eventSlug: `${over.id}-slug`,
    eventTitle: over.question,
    tags: "Iran",
    topic: "maritime",
    probability: 0.42,
    change24h: 0.14,
    volume24h: 90_000,
    liquidity: 10_000,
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

const iranAirspace = market({ id: "iran-airspace", question: "Iran full airspace closure by December 31?" });

function causeItem(over: Partial<BannerCauseItem> & { text: string }): BannerCauseItem {
  return {
    title: over.text,
    at: NOW - 12 * 60_000,
    source: "Reuters",
    lat: 26.5,
    lng: 56.2,
    ...over,
  };
}

describe("마켓 값을 배너 모양으로", () => {
  it("질문·확률·24시간 변동을 받은 그대로 옮긴다", () => {
    const move = marketMoveOf(iranAirspace);
    expect(move.question).toBe("Iran full airspace closure by December 31?");
    expect(move.probability).toBe(0.42);
    expect(move.change).toBe(0.14);
    expect(move.url).toBe("https://polymarket.com/event/iran-airspace");
  });

  it("0~1 밖의 확률은 버린다 — 「142%」가 배너에 서면 안 된다", () => {
    expect(marketMoveOf({ ...iranAirspace, probability: 1.42 }).probability).toBeNull();
    expect(marketMoveOf({ ...iranAirspace, probability: -0.1 }).probability).toBeNull();
    expect(marketMoveOf({ ...iranAirspace, probability: Number.NaN }).probability).toBeNull();
  });

  it("변동이 없으면 null로 둔다 — 0%p와 «모름»은 다르다", () => {
    expect(marketMoveOf({ ...iranAirspace, change24h: null }).change).toBeNull();
  });

  it("질문이 42자보다 길면 말줄임표로 줄인다", () => {
    const long = "Will the Islamic Revolutionary Guard Corps close the Strait of Hormuz before 2027?";
    const trimmed = trimQuestion(long);
    expect(trimmed.length).toBeLessThanOrEqual(BANNER_QUESTION_MAX);
    expect(trimmed.endsWith("…")).toBe(true);
    expect(trimQuestion("짧은 질문")).toBe("짧은 질문");
  });
});

describe("시장 줄 글자", () => {
  it("확률과 변동을 함께 쓴다 — Polymarket '질문' 42% · +14%p", () => {
    expect(formatMarketQuote(marketMoveOf(iranAirspace))).toBe("'Iran full airspace closure by December 31?' 42% · +14%p");
    expect(formatMarketLine(marketMoveOf(iranAirspace))).toContain("Polymarket 'Iran full airspace closure");
  });

  it("변동이 없으면 확률만, 확률이 없으면 변동만 적는다", () => {
    expect(formatMarketQuote(marketMoveOf({ ...iranAirspace, change24h: null }))).toBe(
      "'Iran full airspace closure by December 31?' 42%",
    );
    expect(formatMarketQuote(marketMoveOf({ ...iranAirspace, probability: Number.NaN }))).toBe(
      "'Iran full airspace closure by December 31?' +14%p",
    );
  });

  it("둘 다 없으면 질문만 — 대시를 찍지 않는다", () => {
    const text = formatMarketQuote(marketMoveOf({ ...iranAirspace, probability: Number.NaN, change24h: null }));
    expect(text).toBe("'Iran full airspace closure by December 31?'");
    expect(text).not.toContain("—");
  });

  it("내려간 확률은 마이너스로 적는다", () => {
    expect(formatMarketQuote(marketMoveOf({ ...iranAirspace, change24h: -0.032 }))).toContain("-3.2%p");
  });
});

describe("속보에 붙는 시장 반응", () => {
  const prepared = [prepareMarket(iranAirspace)];

  it("주체와 사안이 걸린 속보에 붙는다", () => {
    const move = bannerMarketFor("Iran closes its airspace to all flights", prepared);
    expect(move?.question).toBe("Iran full airspace closure by December 31?");
    expect(move?.change).toBe(0.14);
  });

  it("주체만 걸린 속보에는 붙지 않는다", () => {
    expect(bannerMarketFor("Iranian foreign ministry holds a weekly briefing", prepared)).toBeNull();
  });

  it("마켓 목록이 비어 있으면 붙이지 않는다 — 짝을 지어내지 않는다", () => {
    expect(bannerMarketFor("Iran closes its airspace to all flights", [])).toBeNull();
    expect(bannerMarketFor("   ", prepared)).toBeNull();
  });
});

describe("시장이 먼저 튄 경우의 연관 속보", () => {
  const prepared = prepareMarket(iranAirspace);

  it("같은 사안을 다룬 가장 최근 속보를 고른다", () => {
    const cause = bestBannerCause(iranAirspace, [
      causeItem({ text: "Iran closes its airspace to all flights", at: NOW - 3 * 3_600_000, source: "AP" }),
      causeItem({ text: "Iran shuts airspace as missiles fly", at: NOW - 12 * 60_000, source: "Reuters" }),
    ], NOW);
    expect(cause).toEqual({ title: "Iran shuts airspace as missiles fly", source: "Reuters", at: NOW - 12 * 60_000 });
  });

  it("주체만 걸린 기사는 연관 속보가 아니다", () => {
    const cause = bestBannerCause(iranAirspace, [causeItem({ text: "Iranian foreign ministry weekly briefing" })], NOW);
    expect(cause).toBeNull();
  });

  it(`${BANNER_CAUSE_HOURS}시간보다 오래된 기사로 지금 급등을 설명하지 않는다`, () => {
    const old = causeItem({
      text: "Iran closes its airspace to all flights",
      at: NOW - (BANNER_CAUSE_HOURS + 1) * 3_600_000,
    });
    expect(bestBannerCause(iranAirspace, [old], NOW)).toBeNull();
  });

  it("걸리는 기사가 없으면 null — 배너는 시장 줄 없이 선다", () => {
    expect(bestBannerCause(iranAirspace, [], NOW)).toBeNull();
    expect(prepared.signal.actionIds.length).toBeGreaterThan(0);
  });
});

describe("연관 속보의 발행처·시각", () => {
  it("한국어는 분 단위, 영어는 m ago", () => {
    const cause = { title: "이란, 공역 폐쇄", source: "Reuters", at: NOW - 12 * 60_000 };
    expect(formatCauseSource(cause, NOW, "ko")).toBe("Reuters · 12분 전");
    expect(formatCauseSource(cause, NOW, "en")).toBe("Reuters · 12m ago");
  });

  it("발행처가 없으면 시각만 남는다", () => {
    expect(formatCauseSource({ title: "이란, 공역 폐쇄", source: null, at: NOW - 60 * 60_000 }, NOW, "ko")).toBe(
      "1시간 전",
    );
  });
});
