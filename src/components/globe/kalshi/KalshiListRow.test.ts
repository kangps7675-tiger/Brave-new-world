import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { KalshiListRow } from "@/components/globe/kalshi/KalshiListRow";
import { SpreadListRow } from "@/components/globe/kalshi/SpreadListRow";
import type { KalshiMarket, KalshiSpreadMatch } from "@/lib/kalshi/types";
import type { FuturesQuote } from "@/lib/markets/futuresLink";

/**
 * Kalshi 줄이 실제로 그려지는지 — 확률·근거 건수·짝 배지가 한 줄에 같이 나오고,
 * 근거가 0건일 때와 못 읽었을 때가 다르게 보이는지 본다.
 */

const market: KalshiMarket = {
  ticker: "KXHORMUZZERO-28JAN01-B270101",
  eventTicker: "KXHORMUZZERO-28JAN01",
  seriesTicker: "KXHORMUZZERO",
  eventTitle: "Will the Strait of Hormuz have zero transits again?",
  question: "Will the Strait of Hormuz have a zero-transit day before Jan 1, 2027?",
  subtitle: "Before Jan 1, 2027",
  topic: "maritime",
  category: "Politics",
  probability: 0.415,
  priceBasis: "mid",
  yesBid: 0.39,
  yesAsk: 0.44,
  lastPrice: 0.4,
  volume24h: 1463,
  openInterest: 2642,
  closeTime: "2027-01-05T13:59:00Z",
  daysToClose: 20,
  url: "https://kalshi.com/markets/kxhormuzzero",
  evidence: {
    news: 12,
    official: 3,
    total: 15,
    press: [
      {
        title: "Tanker traffic through Hormuz falls again",
        titleKo: "호르무즈 유조선 통항 또 줄어",
        source: "Reuters",
        url: "https://example.com/hormuz",
        at: "2026-12-16T01:00:00Z",
      },
    ],
    docs: [{ title: "Maritime advisory", titleKo: "해상 안전 공지", url: "https://example.com/doc", publishedAt: "2026-12-15", issuerId: "us" }],
    match: "strict",
  },
};

const quotes = new Map<string, FuturesQuote>([
  ["BZ=F", { symbol: "BZ=F", price: 80, changePercent: 3.24 }],
  ["CL=F", { symbol: "CL=F", price: 76, changePercent: -1.44 }],
]);

const match: KalshiSpreadMatch = {
  polymarketId: "pm-1",
  polymarketQuestion: "Strait of Hormuz traffic returns to normal by December 31?",
  polymarketEndDate: "2027-01-01T04:59:00Z",
  polymarketProbability: 0.004,
  kalshiTicker: market.ticker,
  kalshiEventTicker: market.eventTicker,
  kalshiQuestion: market.question,
  kalshiSubtitle: market.subtitle,
  kalshiCloseTime: market.closeTime,
  kalshiProbability: 0.415,
  spreadPp: -41.1,
  url: market.url,
  basis: { similarity: 0.91, deadlineGapDays: 4.3 },
};

describe("KalshiListRow", () => {
  it("확률·근거 건수·선물이 한 줄에 나온다", () => {
    const html = renderToStaticMarkup(
      createElement(KalshiListRow, { market, en: false, selected: false, match: null, quotes, onToggle: () => undefined }),
    );
    expect(html).toContain("41.5%");
    expect(html).toContain("속보 12 · 문서 3");
    expect(html).toContain("브렌트유 +3.2%");
    expect(html).toContain("data-kalshi-evidence=\"linked\"");
  });

  it("폴리마켓과 짝이 맞으면 두 확률과 차이를 같이 적는다", () => {
    const html = renderToStaticMarkup(
      createElement(KalshiListRow, { market, en: false, selected: false, match, quotes, onToggle: () => undefined }),
    );
    expect(html).toContain("폴리마켓");
    expect(html).toContain("-41.1%p");
  });

  it("펼치면 기사 제목과 원문 링크가 나온다", () => {
    const html = renderToStaticMarkup(
      createElement(KalshiListRow, { market, en: false, selected: true, match: null, quotes, onToggle: () => undefined }),
    );
    expect(html).toContain("호르무즈 유조선 통항 또 줄어");
    expect(html).toContain("https://example.com/hormuz");
    expect(html).toContain("해상 안전 공지");
    expect(html).toContain("Kalshi에서 열기");
  });

  it("근거가 0건이면 0건이라고 적고 빈 목록을 지어내지 않는다", () => {
    const zero: KalshiMarket = {
      ...market,
      evidence: { news: 0, official: 0, total: 0, press: [], docs: [], match: "none" },
    };
    const html = renderToStaticMarkup(
      createElement(KalshiListRow, { market: zero, en: false, selected: true, match: null, quotes: new Map(), onToggle: () => undefined }),
    );
    expect(html).toContain("속보 0 · 문서 0");
    expect(html).toContain("이 마켓에 붙는 속보·공식문서가 없습니다.");
  });

  it("근거 표를 못 읽었으면 못 읽었다고 적는다", () => {
    const html = renderToStaticMarkup(
      createElement(KalshiListRow, { market: { ...market, evidence: null }, en: false, selected: true, match: null, quotes: new Map(), onToggle: () => undefined }),
    );
    expect(html).toContain("근거 못 받음");
    expect(html).toContain("뉴스·공식문서 표를 읽지 못했습니다.");
  });

  it("24h 거래대금이 얇으면 「유동성 얇음」 경고와 거래대금·스프레드를 적는다", () => {
    // 이 픽스처는 volume24h 1,463달러로 기준($2,000) 아래, 스프레드는 0.39→0.44 = 5¢
    const html = renderToStaticMarkup(
      createElement(KalshiListRow, { market, en: false, selected: false, match: null, quotes: new Map(), onToggle: () => undefined }),
    );
    expect(html).toContain('data-prediction-liquidity="thin"');
    expect(html).toContain("유동성 얇음");
    expect(html).toContain("24h $1.46k · 유동성 — · 스프레드 5¢");
  });

  it("거래대금이 충분하면 경고 배지를 그리지 않고, 영어 화면에는 한국어가 없다", () => {
    const okHtml = renderToStaticMarkup(
      createElement(KalshiListRow, {
        market: { ...market, volume24h: 80_000 },
        en: false,
        selected: false,
        match: null,
        quotes: new Map(),
        onToggle: () => undefined,
      }),
    );
    expect(okHtml).not.toContain("data-thin-liquidity-badge");

    const enHtml = renderToStaticMarkup(
      createElement(KalshiListRow, { market, en: true, selected: false, match: null, quotes: new Map(), onToggle: () => undefined }),
    );
    expect(enHtml).toContain("Thin liquidity");
    expect(enHtml).not.toMatch(/[가-힣]/);
  });
});

describe("SpreadListRow", () => {
  it("두 시장 확률과 %p, 마감을 함께 적는다", () => {
    const html = renderToStaticMarkup(
      createElement(SpreadListRow, { match, en: false, quotes }),
    );
    expect(html).toContain("폴리마켓");
    expect(html).toContain("칼시");
    expect(html).toContain("0.4%");
    expect(html).toContain("41.5%");
    expect(html).toContain("-41.1%p");
    expect(html).toContain("칼시 마감");
    expect(html).toContain("브렌트유 +3.2%");
  });
});
