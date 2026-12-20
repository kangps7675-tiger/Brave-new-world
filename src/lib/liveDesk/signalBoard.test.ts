import { describe, expect, it } from "vitest";
import {
  PEACETIME_TOP_MOVES,
  buildPeacetimeRadar,
  formatPredictionMove,
  formatPredictionProbability,
  physicalMovesFromItems,
  predictionMovesFromLinks,
  urgentSignalSummary,
} from "@/lib/liveDesk/signalBoard";
import type { StackItem } from "@/lib/incidentStack/build";
import type { NewsMarketLink } from "@/lib/polymarket/newsLinks";
import type { SignalBaselineOk } from "@/lib/signalBaseline";

const NOW = Date.parse("2026-12-21T00:00:00Z");

function baselineOk(multiple: number): SignalBaselineOk {
  return {
    status: "ok",
    multiple,
    zScore: 2.1,
    mean: 10,
    median: 10,
    stdDev: 1,
    current: 10 * multiple,
    sampleCount: 14,
    windowDays: 14,
    minSamples: 7,
    level: "elevated",
  };
}

function item(id: string, over: Partial<StackItem> = {}): StackItem {
  return {
    id,
    source: "newfeeds",
    at: NOW - 60_000,
    title: `Physical signal ${id}`,
    place: "어딘가",
    lat: 24.1,
    lng: 56.3,
    sea: null,
    ...over,
  };
}

function link(itemId: string, marketId: string, question: string, change24h: number | null, probability = 0.4): NewsMarketLink {
  return {
    itemId,
    marketId,
    question,
    url: `https://polymarket.com/event/${marketId}`,
    probability,
    change24h,
    topic: "conflict",
    matched: ["war"],
    entity: "subject",
  };
}

describe("평시 레이더 — 급보가 0건인 시간에도 매일 열어 볼 이유", () => {
  it("다가오는 하드 카탈리스트 D-Day를 가까운 순 3건까지 보여 준다(보유 캘린더만)", () => {
    const radar = buildPeacetimeRadar({ now: NOW, items: [], links: null });
    expect(radar.dday.length).toBeGreaterThan(0);
    expect(radar.dday.length).toBeLessThanOrEqual(3);
    for (let i = 1; i < radar.dday.length; i += 1) {
      expect(radar.dday[i]!.daysUntil).toBeGreaterThanOrEqual(radar.dday[i - 1]!.daysUntil);
    }
    expect(radar.dday[0]!.daysUntil).toBeGreaterThanOrEqual(0);
    // 보유한 것이 없으면 지어내지 않는다
    expect(radar.moves).toEqual([]);
  });

  it("오늘의 미세 변동 TOP 3 — 예측시장 확률 변동과 물리 배수를 큰 것부터 합쳐 3개만", () => {
    const links = new Map<string, NewsMarketLink>([
      ["a", link("a", "m1", "Iran closes strait by Dec 31?", 0.042)],
      ["b", link("b", "m2", "Ceasefire by January?", -0.018)],
      ["c", link("c", "m3", "Taiwan invasion by 2027?", 0.004)],
    ]);
    const items = [
      item("p1", { baseline: baselineOk(2.8) }),
      item("p2", { baseline: baselineOk(4.5) }),
      item("p3", { baseline: baselineOk(1.6) }),
    ];
    const radar = buildPeacetimeRadar({ now: NOW, items, links });
    expect(radar.moves.length).toBe(PEACETIME_TOP_MOVES);
    // 4.5배(물리) → 2.8배(물리) → +4.2%p(예측시장) 순
    expect(radar.moves.map((m) => m.kind)).toEqual(["physical", "physical", "prediction"]);
    expect(radar.moves[0]).toMatchObject({ id: "p2", multiple: 4.5 });
    expect(radar.moves[2]).toMatchObject({ id: "m1", change24h: 0.042 });
  });

  it("기준선이 없거나 collecting·insufficient면 배수 행을 만들지 않는다", () => {
    expect(
      physicalMovesFromItems([
        item("a"),
        item("b", { baseline: { status: "collecting", sampleCount: 3, minSamples: 7, windowDays: 14 } }),
        item("c", { baseline: { status: "insufficient", reason: "zero-baseline", sampleCount: 10, minSamples: 7, windowDays: 14 } }),
      ]),
    ).toEqual([]);
  });

  it("예측시장 변동은 마켓별 하나만, 큰 것부터 — 변동 없는 마켓은 뺀다", () => {
    const links = new Map<string, NewsMarketLink>([
      ["a", link("a", "m1", "Q1", 0.02)],
      ["b", link("b", "m1", "Q1", 0.05)],
      ["c", link("c", "m2", "Q2", null)],
      ["d", link("d", "m3", "Q3", 0)],
    ]);
    const rows = predictionMovesFromLinks(links);
    expect(rows.map((r) => r.id)).toEqual(["m1"]);
    expect(rows[0]).toMatchObject({ change24h: 0.05, urgent: true });
  });

  it("위기 요약 — 물리 배수와 5%p 이상 예측시장 급등락만 급보로 센다", () => {
    const links = new Map<string, NewsMarketLink>([
      ["a", link("a", "big", "Strait closes?", 0.063)],
      ["b", link("b", "small", "Minor market?", 0.012)],
    ]);
    const summary = urgentSignalSummary({ items: [item("p1", { baseline: baselineOk(3.1) })], links });
    expect(summary.physical.map((r) => r.id)).toEqual(["p1"]);
    expect(summary.prediction.map((r) => r.id)).toEqual(["big"]);
  });

  it("표시 서식 — 확률·변동", () => {
    expect(formatPredictionMove(0.042)).toBe("+4.2%p");
    expect(formatPredictionMove(-0.018)).toBe("-1.8%p");
    expect(formatPredictionProbability(0.415)).toBe("41.5%");
    expect(formatPredictionProbability(0.42)).toBe("42%");
  });
});
