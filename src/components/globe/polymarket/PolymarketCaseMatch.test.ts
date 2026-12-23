import { describe, expect, it } from "vitest";
import { pickMarketForText } from "@/components/globe/polymarket/PolymarketCaseMatch";
import type { PolymarketMarket } from "@/lib/polymarket/types";

function market(overrides: Partial<PolymarketMarket> = {}): PolymarketMarket {
  return {
    id: "1",
    eventId: "ev1",
    eventSlug: "iran-airspace",
    eventTitle: "Iran full airspace closure",
    question: "Will Iran close its airspace by December 31?",
    tags: "Iran",
    topic: "maritime",
    probability: 0.36,
    change24h: -0.12,
    volume24h: 1000,
    liquidity: 500,
    endDate: "2026-12-31T00:00:00Z",
    daysToClose: 18,
    tokenId: "111111111111111111111111",
    noTokenId: "222222222222222222222222",
    conditionId: "0x59b9450bf0f4c029c4992f4ade12f5b2484264ba9ec9cd2407c63b04ced05106",
    url: "https://polymarket.com/event/iran-airspace",
    focus: { lat: 35.7, lng: 51.4, labelKo: "이란", labelEn: "Iran" },
    theater: "middle-east",
    keywordIds: ["iran", "airspace", "closure"],
    subjects: { ko: ["이란"], en: ["Iran"] },
    evidence: null,
    resolution: null,
    ...overrides,
  };
}

describe("pickMarketForText", () => {
  it("사건 제목과 주체·행위가 겹치는 마켓을 고른다", () => {
    const picked = pickMarketForText(
      "이란, 공역 전면 폐쇄 발표… 미군기지 경계 강화",
      [market(), market({ id: "other", question: "Will Oman join the Abraham Accords?", keywordIds: ["oman", "join"], theater: "middle-east" })],
    );
    expect(picked?.id).toBe("1");
  });

  it("주체가 다르면 고르지 않는다", () => {
    const picked = pickMarketForText("대만 해협에서 중국 군함 충돌", [market()]);
    expect(picked).toBeNull();
  });

  it("핵심어가 하나만 겹치면 고르지 않는다", () => {
    expect(pickMarketForText("이란 대통령 연설", [market()])).toBeNull();
  });

  it("무대가 다르면 고르지 않는다", () => {
    const picked = pickMarketForText("이란 공역 폐쇄", [market({ theater: "china-taiwan" })]);
    expect(picked).toBeNull();
  });
});
