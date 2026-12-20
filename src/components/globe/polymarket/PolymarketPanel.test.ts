import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PolymarketPanel } from "@/components/globe/PolymarketPanel";
import type { PolymarketFeed } from "@/components/globe/polymarket/usePolymarketMarketsFeed";
import { IDLE_LIVE } from "@/lib/polymarket/liveBatch";
import type { PolymarketListPayload, PolymarketMarket } from "@/lib/polymarket/types";

/**
 * 목록 화면이 실제로 그려지는지 — 확률·변동·미니 그래프가 한 줄에 같이 나오는지.
 *
 * 값은 `feed` 하나로만 들어오므로 여기서는 목록 상태를 그대로 만들어 넣는다.
 * (상단 칩과 같은 배열을 받는다는 것은 liveBatch 쪽 테스트가 본다)
 */

const tokenA = "38667196958602416137463628517439560119304765709104570192447644733106171420112";
const tokenB = "111206023652925249192617904527998565944558514529537236601741996492948632883698";

function market(over: Partial<PolymarketMarket> & { id: string; tokenId: string }): PolymarketMarket {
  return {
    eventId: `${over.id}-event`,
    eventSlug: `${over.id}-slug`,
    eventTitle: "사건",
    question: `질문 ${over.id}`,
    tags: "geopolitics",
    topic: "conflict",
    probability: 0.5,
    change24h: 0,
    volume24h: 1000,
    liquidity: 1000,
    endDate: null,
    daysToClose: null,
    noTokenId: null,
    conditionId: null,
    url: "https://polymarket.com/event/x",
    focus: null,
    theater: null,
    keywordIds: [],
    subjects: { ko: [], en: [] },
    evidence: null,
    resolution: null,
    ...over,
  };
}

const markets = [
  market({ id: "a", tokenId: tokenA, question: "호르무즈 해협 봉쇄", probability: 0.254, change24h: -0.36 }),
  market({ id: "b", tokenId: tokenB, question: "우크라이나 휴전", probability: 0.31, change24h: 0.012 }),
];

const payload: PolymarketListPayload = {
  ok: true,
  fetchedAt: "2026-12-14T00:00:00.000Z",
  source: "gamma",
  markets,
  counts: { events: 2, liveMarkets: 2, shown: 2, byTopic: { maritime: 0, conflict: 2, leadership: 0, other: 0 } },
  notes: [],
};

function feedWith(over: Partial<PolymarketFeed> = {}): PolymarketFeed {
  return {
    payload,
    markets,
    headline: markets[0]!,
    loading: false,
    listError: null,
    live: {
      status: "live",
      prices: new Map(),
      events: 0,
      asOf: null,
      subscribed: 2,
      viewFor: () => IDLE_LIVE,
    },
    stale: false,
    fetchedAt: payload.fetchedAt,
    sparkFor: (tokenId) => (tokenId === tokenA ? [0.6, 0.5, 0.254] : [0.2, 0.25, 0.31]),
    ...over,
  };
}

describe("PolymarketPanel 목록", () => {
  it("한 줄에 질문·확률·변동·미니 그래프가 같이 나온다", () => {
    const html = renderToStaticMarkup(createElement(PolymarketPanel, { lang: "ko", feed: feedWith() }));
    expect(html).toContain("호르무즈 해협 봉쇄");
    expect(html).toContain("25.4%");
    expect(html).toContain("-36%p");
    // 미니 그래프는 값이 있는 두 줄에만
    expect(html.match(/data-pm-spark=/g)?.length).toBe(2);
    expect(html).toContain("2/2");
  });

  it("영어 화면에서는 갈래·안내가 영어로 나온다", () => {
    const html = renderToStaticMarkup(createElement(PolymarketPanel, { lang: "en", feed: feedWith() }));
    expect(html).toContain("Conflict");
    expect(html).toContain("Prediction markets · Polymarket");
    expect(html).not.toContain("전선·휴전");
  });

  it("목록을 못 받으면 그렇다고 쓰고, 받는 중이면 그렇게 쓴다", () => {
    const failed = renderToStaticMarkup(
      createElement(
        PolymarketPanel,
        { lang: "ko", feed: feedWith({ markets: [], headline: null, payload: null, listError: "network" }) },
      ),
    );
    expect(failed).toContain("Polymarket 마켓을 받지 못했습니다.");

    const loading = renderToStaticMarkup(
      createElement(PolymarketPanel, { lang: "ko", feed: feedWith({ markets: [], headline: null, loading: true }) }),
    );
    expect(loading).toContain("마켓을 불러오는 중");
  });

  it("실시간 연결이 살아 있으면 머리줄에 구독 중인 마켓 수를 보여 준다", () => {
    const html = renderToStaticMarkup(createElement(PolymarketPanel, { lang: "ko", feed: feedWith() }));
    expect(html).toContain("실시간 · 2");
  });

  it("적중 기록 탭이 목록·고래 테이프와 나란히 있다", () => {
    const ko = renderToStaticMarkup(createElement(PolymarketPanel, { lang: "ko", feed: feedWith() }));
    expect(ko).toContain('data-pm-view="record"');
    expect(ko).toContain("적중 기록");

    const en = renderToStaticMarkup(createElement(PolymarketPanel, { lang: "en", feed: feedWith() }));
    expect(en).toContain("Track record");
  });

  it("마켓 화면 맨 위에 매크로 일정 카운트다운 그래프가 선다", () => {
    const html = renderToStaticMarkup(createElement(PolymarketPanel, { lang: "ko", feed: feedWith() }));
    expect(html).toContain("data-macro-countdown");
    expect(html).toContain("매크로 일정");
  });
});
