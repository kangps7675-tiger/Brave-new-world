import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CatalystMarkerDetail, CatalystMarkerOverlay, WhaleTape } from "@/components/globe/markets/CatalystMarkers";
import {
  buildPolymarketCatalysts,
  buildTickerCatalysts,
  timeRatio,
  usdCompact,
  whaleTapeLine,
  type CatalystMarker,
} from "@/lib/marketCatalysts";
import type { OfficialRecord } from "@/lib/officialRecords";
import type { PolymarketMarket, PolymarketWhaleTrade } from "@/lib/polymarket/types";

const NOW = Date.parse("2026-12-19T03:00:00Z");
const HOUR = 3_600_000;
const DAY = 86_400_000;

const T0 = Date.parse("2026-11-20T00:00:00Z");
/** 30일 일봉 시각 — 하루 간격 */
const TICKER_TIMES = Array.from({ length: 30 }, (_, i) => T0 + i * DAY);

function record(over: Partial<OfficialRecord> = {}): OfficialRecord {
  return {
    id: "dod:contracts:2026-12-18:1",
    docNumber: "1",
    agency: "U.S. DoD Contracts",
    source: "U.S. DoD Contracts",
    sourceId: "dod-contracts",
    publishedAt: "2026-12-10T00:00:00.000Z",
    tier: 1,
    importanceTier: 1,
    title: "Lockheed Martin awarded $412.5M for missile defense",
    summary: "Missile defense contract",
    excerpt: "",
    sourceUrl: "https://www.war.gov/News/Contracts/Contract/Article/x",
    countries: ["US"],
    matchedKeywords: [],
    urgent: true,
    ...over,
  };
}

function trade(over: Partial<PolymarketWhaleTrade> = {}): PolymarketWhaleTrade {
  return {
    at: "2026-12-11T06:00:00.000Z",
    side: "buy",
    outcome: "Yes",
    shares: 131_250,
    price: 0.64,
    usd: 84_000,
    wallet: "0x1234567890abcdef1234567890abcdef12345678",
    alias: null,
    walletFlag: null,
    ...over,
  };
}

function market(over: Partial<PolymarketMarket> = {}): PolymarketMarket {
  return {
    id: "pm-1",
    eventId: "ev-1",
    eventSlug: "ev-1",
    eventTitle: "Iran airspace",
    question: "Will Iran close its airspace by December 31?",
    tags: "",
    topic: "conflict",
    probability: 0.42,
    change24h: 0.08,
    volume24h: 50_000,
    liquidity: 20_000,
    endDate: "2026-12-31T00:00:00.000Z",
    daysToClose: 12,
    tokenId: "token-1",
    noTokenId: null,
    conditionId: "0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef",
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

const HISTORY = [
  { t: Date.parse("2026-12-01T00:00:00Z") / 1000, p: 0.32 },
  { t: Date.parse("2026-12-06T00:00:00Z") / 1000, p: 0.35 },
  { t: Date.parse("2026-12-11T00:00:00Z") / 1000, p: 0.4 },
  { t: Date.parse("2026-12-15T00:00:00Z") / 1000, p: 0.42 },
];

describe("timeRatio — 차트 시각 축에서의 위치", () => {
  it("점 사이를 시간에 비례해 잇는다", () => {
    expect(timeRatio([0, 100], 0)).toBe(0);
    expect(timeRatio([0, 100], 50)).toBe(0.5);
    expect(timeRatio([0, 100], 100)).toBe(1);
    expect(timeRatio([0, 100, 400], 250)).toBeCloseTo(0.75, 6);
  });

  it("축 밖이거나 점이 모자라면 null — 마커를 억지로 찍지 않는다", () => {
    expect(timeRatio([0, 100], -1)).toBeNull();
    expect(timeRatio([0, 100], 101)).toBeNull();
    expect(timeRatio([0], 0)).toBeNull();
    expect(timeRatio([5, 5], 5)).toBeNull();
  });
});

describe("buildPolymarketCatalysts — 공식 문서·속보·고래 체결", () => {
  it("마켓에 맞는 공식 문서를 발행 시각에 맞춰 찍고, 안 맞는 문서는 뺀다", () => {
    const out = buildPolymarketCatalysts({
      market: market(),
      points: HISTORY,
      dispatches: [
        record({
          id: "dod:iran",
          title: "DoD statement on Iran airspace closure",
          summary: "Iran closed its airspace",
          countries: ["IR"],
          publishedAt: "2026-12-11T00:00:00.000Z",
        }),
        record({
          id: "dod:japan",
          title: "Japan missile defense contract",
          summary: "Japan",
          countries: ["JP"],
          publishedAt: "2026-12-10T00:00:00.000Z",
        }),
      ],
      now: NOW,
      lang: "ko",
    });
    expect(out.map((m) => m.id)).toEqual(["dispatch:dod:iran"]);
    expect(out[0]!.kind).toBe("dispatch");
    expect(out[0]!.badge).toBe("DoD");
    expect(out[0]!.ratio).toBeCloseTo(2 / 3, 6);
    expect(out[0]!.timeLabel).toBe("12-11 00:00");
    expect(out[1]).toBeUndefined();
  });

  it("시각 축 밖 문서는 찍지 않는다", () => {
    const out = buildPolymarketCatalysts({
      market: market(),
      points: HISTORY,
      dispatches: [record({ id: "old", countries: ["IR"], summary: "Iran", publishedAt: "2026-11-01T00:00:00.000Z" })],
      now: NOW,
      lang: "ko",
    });
    expect(out).toEqual([]);
  });

  it("속보는 사안으로 걸리는 것만, 고래는 $50K 이상만 찍는다", () => {
    const out = buildPolymarketCatalysts({
      market: market(),
      points: HISTORY,
      news: [
        { id: "n1", title: "Iran announces full airspace closure", at: Date.parse("2026-12-11T00:00:00Z"), source: "Reuters" },
        { id: "n2", title: "Fed holds rates steady", at: Date.parse("2026-12-11T00:00:00Z"), source: "Reuters" },
      ],
      whales: [trade(), trade({ at: "2026-12-12T00:00:00.000Z", usd: 12_000, wallet: "0xabc0000000000000000000000000000000000000" })],
      now: NOW,
      lang: "ko",
    });
    expect(out.map((m) => m.kind)).toEqual(["breaking", "whale"]);
    expect(out[0]!.id).toBe("breaking:n1");
    expect(out[1]!.title).toBe("$84K YES @ 64¢");
    expect(out[1]!.meta).toContain("매수");
  });

  it("이력이 2점 미만이면 어떤 마커도 만들지 않는다", () => {
    expect(
      buildPolymarketCatalysts({
        market: market(),
        points: [{ t: 1, p: 0.4 }],
        dispatches: [record({ countries: ["IR"], summary: "Iran" })],
        now: NOW,
        lang: "ko",
      }),
    ).toEqual([]);
  });
});

describe("buildTickerCatalysts — 일봉 시각 위의 촉발 마커", () => {
  it("방산 자산에 국방부 계약 문서를 찍고, 원유 자산에는 찍지 않는다", () => {
    const dispatches = [record()];
    const defense = buildTickerCatalysts({
      symbol: "LMT",
      sparklineAt: TICKER_TIMES,
      dispatches,
      now: NOW,
      lang: "ko",
    });
    expect(defense).toHaveLength(1);
    expect(defense[0]!.kind).toBe("dispatch");
    expect(defense[0]!.ratio).toBeCloseTo(20 / 29, 5);
    const oil = buildTickerCatalysts({ symbol: "CL=F", sparklineAt: TICKER_TIMES, dispatches, now: NOW, lang: "ko" });
    expect(oil).toEqual([]);
  });

  it("시각 자료가 없으면 마커를 만들지 않는다", () => {
    expect(buildTickerCatalysts({ symbol: "LMT", sparklineAt: [], dispatches: [record()], now: NOW, lang: "ko" })).toEqual([]);
  });

  it("최근 72시간 격화 속보만 그 자산에 붙인다", () => {
    const news = [
      { id: "n1", title: "Iran launches missile strikes on Gulf shipping routes", at: TICKER_TIMES[28]! + HOUR, source: "Reuters" },
      { id: "n2", title: "Fed holds rates steady", at: TICKER_TIMES[28]! + HOUR, source: "Reuters" },
    ];
    const out = buildTickerCatalysts({ symbol: "CL=F", sparklineAt: TICKER_TIMES, news, now: NOW, lang: "ko" });
    expect(out.map((m) => m.id)).toEqual(["breaking:n1"]);
    const stale = buildTickerCatalysts({
      symbol: "CL=F",
      sparklineAt: TICKER_TIMES,
      news: [{ id: "old", title: "Iran missile strike", at: TICKER_TIMES[25]!, source: "Reuters" }],
      now: NOW,
      lang: "ko",
    });
    expect(stale).toEqual([]);
  });
});

describe("고래 테이프 문구", () => {
  it("`$84K YES @ 64¢ · 3분 전` 꼴로 적는다", () => {
    const at = new Date(NOW - 3 * 60_000).toISOString();
    expect(whaleTapeLine({ usd: 84_000, outcome: "Yes", price: 0.64, at }, NOW, false)).toBe(
      "$84K YES @ 64¢ · 3분 전",
    );
    expect(usdCompact(1_250_000)).toBe("$1.25M");
    expect(usdCompact(5_000)).toBe("$5K");
  });

  it("테이프는 로딩·실패·체결 없음·정상 상태를 구분해 그린다", () => {
    const base = { payload: null, minUsd: 50_000 };
    const loading = renderToStaticMarkup(
      createElement(WhaleTape, { state: { ...base, status: "loading" }, lang: "ko", now: NOW }),
    );
    expect(loading).toContain("data-whale-tape-loading");
    expect(loading).not.toContain("체결이 없습니다");

    const failed = renderToStaticMarkup(
      createElement(WhaleTape, { state: { ...base, status: "failed" }, lang: "ko", now: NOW }),
    );
    expect(failed).toContain("data-whale-tape-failed");
    expect(failed).toContain("체결 없음과는 다릅니다");

    const empty = renderToStaticMarkup(
      createElement(WhaleTape, {
        state: {
          status: "ready",
          minUsd: 50_000,
          payload: {
            ok: true,
            conditionId: "0x1",
            minUsd: 50_000,
            trades: [],
            totalUsd: 0,
            yesUsd: 0,
            noUsd: 0,
            fetchedAt: "2026-12-19T00:00:00.000Z",
            source: "data-api",
            notes: [],
          },
        },
        lang: "ko",
        now: NOW,
      }),
    );
    expect(empty).toContain("data-whale-tape-empty");
    expect(empty).toContain("$50K 이상 큰손 체결이 없습니다");

    const rows = renderToStaticMarkup(
      createElement(WhaleTape, {
        state: {
          status: "ready",
          minUsd: 50_000,
          payload: {
            ok: true,
            conditionId: "0x1",
            minUsd: 50_000,
            trades: [trade({ at: new Date(NOW - 5 * 60_000).toISOString() }), trade({ usd: 12_000, at: new Date(NOW - 6 * 60_000).toISOString() })],
            totalUsd: 96_000,
            yesUsd: 96_000,
            noUsd: 0,
            fetchedAt: "2026-12-19T00:00:00.000Z",
            source: "data-api",
            notes: [],
          },
        },
        lang: "ko",
        now: NOW,
      }),
    );
    expect(rows).toContain("data-whale-tape-rows");
    expect(rows).toContain("$84K YES @ 64¢ · 5분 전");
    // $50K 미만 체결은 테이프에 올리지 않는다
    expect(rows).not.toContain("$12K");
  });
});

describe("차트 위 촉발 마커 렌더", () => {
  const markers: CatalystMarker[] = [
    { id: "m1", kind: "dispatch", at: 0, timeLabel: "12-11 00:00", title: "DoD statement on Iran airspace", meta: "DoD · U.S. DoD", url: "https://example.org/doc", ratio: 0.5, badge: "DoD" },
    { id: "m2", kind: "whale", at: 0, timeLabel: "12-11 06:00", title: "$84K YES @ 64¢", meta: "매수", url: null, ratio: 0.76 },
  ];

  it("마커를 위치·종류 단추로 얹고, 고른 마커의 내용을 펼친다", () => {
    const html = renderToStaticMarkup(
      createElement(CatalystMarkerOverlay, {
        markers,
        plot: { left: 4, right: 258, top: 8, bottom: 76 },
        width: 300,
        height: 88,
        selectedId: "m1",
        en: false,
      }),
    );
    expect(html).toContain('data-catalyst-marker="dispatch"');
    expect(html).toContain('data-catalyst-marker="whale"');
    expect(html).toContain('data-catalyst-selected="1"');
    expect(html).toMatch(/left:43\.66/);
    expect(html).toContain("#f59e0b");
    expect(html).toContain("#a78bfa");

    const detail = renderToStaticMarkup(
      createElement(CatalystMarkerDetail, { marker: markers[0]!, en: false }),
    );
    expect(detail).toContain("data-catalyst-detail=\"dispatch\"");
    expect(detail).toContain("공식 문서");
    expect(detail).toContain("DoD statement on Iran airspace");
    expect(detail).toContain("원문 ↗");
  });

  it("영어 화면에는 한국어가 없다", () => {
    const html = renderToStaticMarkup(
      createElement(CatalystMarkerOverlay, {
        markers,
        plot: { left: 4, right: 258, top: 8, bottom: 76 },
        width: 300,
        height: 88,
        en: true,
      }),
    );
    expect(html).not.toMatch(/[가-힣]/);
  });
});
