import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MacroSignalBody } from "@/components/globe/macro/MacroSignalStrip";
import { ratePathGeometry, RatePathCurve } from "@/components/globe/macro/RatePathCurve";
import type { MacroSignalsPayload, RatePathWindow } from "@/lib/macro/types";
import type { PolymarketMarket } from "@/lib/polymarket/types";

/**
 * 매크로 신호 줄(그림).
 *
 * - 금리차는 받은 값·관측일·역전 여부를 그대로 적는다.
 * - 금리 경로는 회의가 있을 때만 계단선을 그리고, 없으면 그 사실을 적는다.
 * - 원자재 칩은 지금 목록의 사안에 걸린 것만 세우고, 시세가 없으면 줄 자체가 없다.
 */

const january: RatePathWindow = {
  id: "2027-01-27",
  slug: "fed-decision-in-january-2027",
  title: "Fed Decision in January?",
  url: "https://polymarket.com/event/fed-decision-in-january-2027",
  decisionDate: "2027-01-27",
  resolvesAt: "2027-01-28T04:59:00.000Z",
  outcomes: [
    { label: "50+ bps decrease", bps: -50, probability: 0.0074, rawProbability: 0.0075, question: "q" },
    { label: "25 bps decrease", bps: -25, probability: 0.0045, rawProbability: 0.0045, question: "q" },
    { label: "No change", bps: 0, probability: 0.2035, rawProbability: 0.205, question: "q" },
    { label: "25 bps increase", bps: 25, probability: 0.7692, rawProbability: 0.775, question: "q" },
    { label: "50+ bps increase", bps: 50, probability: 0.0154, rawProbability: 0.0155, question: "q" },
  ],
  rawProbabilitySum: 1.0075,
  expectedBps: 19.5,
  medianBps: 25,
  volume24h: 1_762_657.98,
};

const payload: MacroSignalsPayload = {
  ok: true,
  fetchedAt: "2026-12-16T04:30:00.000Z",
  ratePath: {
    ok: true,
    source: "gamma",
    notes: [],
    windows: [january],
    anchor: { rate: 4.25, date: "2026-12-15" },
  },
  spread: {
    ok: true,
    seriesId: "T10Y2Y",
    valuePercent: 0.17,
    valueBps: 17,
    date: "2026-12-15",
    previousPercent: 0.14,
    previousDate: "2026-12-14",
    changeBps: 3,
    status: "normal",
    lastInversionDate: "2024-09-05",
    history: [
      { date: "2026-12-11", value: 0.14 },
      { date: "2026-12-14", value: 0.14 },
      { date: "2026-12-15", value: 0.17 },
    ],
    stale: false,
  },
  commodities: {
    ok: true,
    quotes: [
      { symbol: "BZ=F", price: 74.2, changePercent: 3.2, asOf: "2026-12-15" },
      { symbol: "CL=F", price: 70.1, changePercent: 2.8, asOf: "2026-12-15" },
      { symbol: "ZW=F", price: 552.5, changePercent: -0.8, asOf: "2026-12-15" },
    ],
    notes: [],
  },
};

function market(question: string): PolymarketMarket {
  return {
    id: question,
    eventId: "e1",
    eventSlug: "e1",
    eventTitle: question,
    question,
    tags: "geopolitics",
    topic: "maritime",
    probability: 0.5,
    change24h: 0,
    volume24h: 100,
    liquidity: null,
    endDate: "2027-01-31T00:00:00Z",
    daysToClose: 40,
    tokenId: "t",
    noTokenId: null,
    conditionId: null,
    url: "https://polymarket.com/event/e1",
    focus: null,
    theater: null,
    keywordIds: [],
    subjects: { ko: [], en: [] },
    evidence: null,
    resolution: null,
  };
}

const hormuzMarket = market("Will Iran close the Strait of Hormuz in 2027?");
const fedMarket = market("Will the Fed raise rates in January 2027?");

function render(target: MacroSignalsPayload, markets: PolymarketMarket[] = [hormuzMarket]): string {
  return renderToStaticMarkup(
    createElement(MacroSignalBody, { lang: "ko" as const, markets, payload: target }),
  );
}

describe("매크로 신호 줄", () => {
  it("금리차를 값·관측일·역전 여부와 함께 적는다", () => {
    const html = render(payload);
    expect(html).toContain("+0.17%p");
    expect(html).toContain("정상");
    expect(html).toContain("2026-12-15");
    expect(html).toContain("+3bp");
    expect(html).toContain("마지막 역전 2024-09-05");
    expect(html).not.toContain("역전</span>");
  });

  it("금리 경로 계단선과 첫 회의 요약을 그린다", () => {
    const html = render(payload);
    expect(html).toContain("data-rate-path-curve");
    expect(html).toContain("1월 25bp 인상 77%");
    expect(html).toContain("누적 +19.5bp");
    expect(html).toContain("4.25% → 4.45%");
  });

  it("1월과 2월 표기가 섞이지 않게 짧은 달 이름을 쓴다", () => {
    const html = render(payload, [fedMarket]);
    expect(html).toContain("1월 25bp 인상");
    expect(html).not.toContain("2027년 1월 25bp");
  });

  it("원자재 칩은 목록의 사안에 걸린 것만 선다", () => {
    const html = render(payload);
    expect(html).toContain("data-macro-theme=\"middle-east\"");
    expect(html).toContain("브렌트유");
    expect(html).toContain("+3.2%");
    expect(html).toContain("WTI");
    expect(html).not.toContain("밀");
  });

  it("사안이 안 걸리면 시세가 있어도 칩을 세우지 않는다", () => {
    const html = render(payload, [fedMarket]);
    expect(html).not.toContain("data-macro-commodities");
  });

  it("금리차를 못 받으면 0으로 채우지 않고 자료 없음이라고 적는다", () => {
    const html = render({
      ...payload,
      spread: { ok: false, reason: "FRED HTTP 503", stale: false },
    });
    expect(html).toContain("금리차 자료 없음");
    expect(html).not.toContain("+0.17%p");
  });

  it("회의 시장이 없으면 그림 대신 사유를 적는다", () => {
    const html = render({
      ...payload,
      ratePath: {
        ok: false,
        source: "empty",
        notes: ["연준 회의 시장을 받지 못했습니다."],
        windows: [],
        anchor: null,
      },
    });
    expect(html).not.toContain("data-rate-path-curve");
    expect(html).toContain("연준 회의 시장을 받지 못했습니다.");
  });

  it("원자재 시세가 없으면 두 번째 줄까지는 그대로 남는다", () => {
    const html = render({
      ...payload,
      commodities: { ok: false, quotes: [], notes: ["원자재 시세를 받지 못했습니다."] },
    });
    expect(html).not.toContain("data-macro-commodities");
    expect(html).toContain("+0.17%p");
    expect(html).toContain("data-rate-path-curve");
  });
});

describe("금리 경로 그림 좌표", () => {
  it("회의 순서대로 오른쪽으로 가고 0bp 기준선을 둔다", () => {
    const geometry = ratePathGeometry([january])!;
    expect(geometry).not.toBeNull();
    expect(geometry.points).toHaveLength(1);
    const point = geometry.points[0]!;
    expect(point.cumulativeBps).toBe(19.5);
    expect(point.x).toBeGreaterThan(24);
    expect(point.y).toBeLessThan(geometry.zeroY);
    expect(geometry.stepPath.startsWith("M24")).toBe(true);
  });

  it("회의가 없으면 좌표를 만들지 않는다", () => {
    expect(ratePathGeometry([])).toBeNull();
  });

  it("기대 변화가 0이면 선이 기준선 위에 눕는다", () => {
    const flat: RatePathWindow = { ...january, expectedBps: 0 };
    const geometry = ratePathGeometry([flat])!;
    expect(geometry.points[0]!.y).toBeCloseTo(geometry.zeroY, 6);
  });

  it("음수 경로는 기준선 아래로 내려간다", () => {
    const cut: RatePathWindow = { ...january, expectedBps: -12.5 };
    const geometry = ratePathGeometry([cut])!;
    expect(geometry.points[0]!.y).toBeGreaterThan(geometry.zeroY);
  });

  it("그림은 점마다 회의 이름과 확률 요약을 단다", () => {
    const html = renderToStaticMarkup(
      createElement(RatePathCurve, { windows: [january], lang: "ko" as const }),
    );
    expect(html).toContain("data-rate-path-curve");
    expect(html).toContain("1월");
    expect(html).toContain("+19.5bp");
    expect(html).toContain("동결 20.3%");
  });
});
