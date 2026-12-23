import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PolymarketListRow } from "@/components/globe/polymarket/PolymarketListRow";
import type { MarketLeadLag } from "@/lib/marketLeadLag";
import type { PolymarketMarket } from "@/lib/polymarket/types";

function market(over: Partial<PolymarketMarket> = {}): PolymarketMarket {
  return {
    id: "pm-1",
    eventId: "ev-1",
    eventSlug: "ev-1",
    eventTitle: "Hormuz",
    question: "Will the Strait of Hormuz close by March?",
    tags: "",
    topic: "maritime",
    probability: 0.31,
    change24h: 0.011,
    volume24h: 150_000,
    liquidity: 30_000,
    endDate: "2027-03-01T00:00:00Z",
    daysToClose: 70,
    tokenId: "token",
    noTokenId: null,
    conditionId: null,
    url: "https://polymarket.com/event/ev-1",
    focus: null,
    theater: null,
    keywordIds: [],
    subjects: { ko: [], en: [] },
    evidence: null,
    resolution: null,
    ...over,
  };
}

const leadLag: MarketLeadLag = {
  market: market(),
  deltaPp: 1.1,
  state: "muted",
  signals: [],
  count: 1,
  badge: "선행신호 1건 · 시장 +1.1%p",
  insight: "호르무즈 통항 7일 평균이 기준선 59.1척 대비 −23.5%(45.2척)입니다. 이 마켓은 24시간 +1.1%p로 거의 제자리였습니다.",
};

/** 예측시장 목록 한 줄 — 실물 선행신호 시차 배지가 종이 바탕 위에 붙는다 */
describe("PolymarketListRow — 시차 배지", () => {
  it("걸린 신호가 있으면 배지와 인사이트를 줄 안에 붙인다", () => {
    const html = renderToStaticMarkup(
      createElement(PolymarketListRow, {
        market: market(),
        en: false,
        topicLabel: "해협·공역",
        selected: false,
        spark: [0.3, 0.31],
        onOpen: () => {},
        onPrefetch: () => {},
        leadLag,
      }),
    );
    expect(html).toContain('data-leadlag-badge-row="pm-1"');
    expect(html).toContain("선행신호 1건 · 시장 +1.1%p");
    expect(html).toContain("이 마켓은 24시간 +1.1%p로 거의 제자리였습니다.");
  });

  it("평가가 없으면 배지를 그리지 않는다", () => {
    const html = renderToStaticMarkup(
      createElement(PolymarketListRow, {
        market: market(),
        en: false,
        topicLabel: "해협·공역",
        selected: false,
        spark: [0.3, 0.31],
        onOpen: () => {},
        onPrefetch: () => {},
      }),
    );
    expect(html).not.toContain("data-leadlag");
    expect(html).toContain("Will the Strait of Hormuz close by March?");
  });
});

/** 예측시장 유동성 필터 — 얇은 마켓은 숨기지 않고 「유동성 얇음」 경고와 호가 깊이를 적는다 */
describe("PolymarketListRow — 유동성 얇음 경고", () => {
  it("거래대금·유동성이 기준 아래인 마켓에 경고 배지와 24h 거래대금·유동성을 붙인다", () => {
    const html = renderToStaticMarkup(
      createElement(PolymarketListRow, {
        market: market({ volume24h: 1_200, liquidity: 800 }),
        en: false,
        topicLabel: "해협·공역",
        selected: false,
        spark: [0.3, 0.31],
        onOpen: () => {},
        onPrefetch: () => {},
      }),
    );
    expect(html).toContain('data-prediction-liquidity="thin"');
    expect(html).toContain("data-thin-liquidity-badge");
    expect(html).toContain("유동성 얇음");
    expect(html).toContain("24h $1.2k · 유동성 $800");
  });

  it("유동성이 충분한 마켓에는 경고 배지를 그리지 않는다", () => {
    const html = renderToStaticMarkup(
      createElement(PolymarketListRow, {
        market: market(),
        en: false,
        topicLabel: "해협·공역",
        selected: false,
        spark: [0.3, 0.31],
        onOpen: () => {},
        onPrefetch: () => {},
      }),
    );
    expect(html).not.toContain("data-thin-liquidity-badge");
    expect(html).not.toContain("유동성 얇음");
  });

  it("영어 화면에는 한국어가 남지 않는다", () => {
    const html = renderToStaticMarkup(
      createElement(PolymarketListRow, {
        market: market({ volume24h: 500, liquidity: 400 }),
        en: true,
        topicLabel: "Maritime",
        selected: false,
        spark: [0.3, 0.31],
        onOpen: () => {},
        onPrefetch: () => {},
      }),
    );
    expect(html).toContain("Thin liquidity");
    expect(html).toContain("24h $500 · liq $400");
    expect(html).not.toMatch(/[가-힣]/);
  });
});
