import { describe, expect, it } from "vitest";
import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";
import type { PolymarketMarket } from "@/lib/polymarket/types";
import type { KalshiSpreadMatch } from "@/lib/kalshi/types";
import type { NewsStreamItem } from "@/lib/news/types";
import {
  TRADER_BOARD_CHOKEPOINT_IDS,
  buildTraderBoardChokepoints,
  countChokepointLevels,
  countTraderTriggerKinds,
  formatTransitChangePct,
  formatUsdCompact,
  pickTraderBoardMovers,
  pickTraderBoardSpreads,
  selectSupplyChainTriggers,
} from "@/lib/traderSituationBoard";

const NOW = Date.parse("2026-12-26T08:00:00Z");

function incident(over: Partial<UkmtoIncidentPoint> = {}): UkmtoIncidentPoint {
  return {
    id: "ukmto-1",
    incidentNumber: 1,
    incidentTypeName: "Attack",
    pinColour: null,
    lat: 26.58,
    lng: 56.25,
    region: "Persian Gulf",
    place: "Hormuz",
    vesselName: null,
    vesselType: null,
    detail: null,
    // 7일 창(withinDays)은 실제 현재 시각 기준이므로, fixture도 고정 날짜가 아니라 지금 기준 1시간 전으로 둔다.
    utcDateOfIncident: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
    ...over,
  };
}

function market(over: Partial<PolymarketMarket> & { id: string; question: string }): PolymarketMarket {
  return {
    eventId: `${over.id}-event`,
    eventSlug: `${over.id}-slug`,
    eventTitle: over.question,
    tags: "",
    topic: "conflict",
    probability: 0.42,
    change24h: 0.08,
    volume24h: 50_000,
    liquidity: 20_000,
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

function spread(over: Partial<KalshiSpreadMatch> & { polymarketId: string }): KalshiSpreadMatch {
  return {
    polymarketQuestion: "Will the Strait of Hormuz stay open through 2026?",
    polymarketEndDate: null,
    polymarketProbability: 0.55,
    kalshiTicker: "K1",
    kalshiEventTicker: "E1",
    kalshiQuestion: "Hormuz open in 2026?",
    kalshiSubtitle: null,
    kalshiCloseTime: null,
    kalshiProbability: 0.48,
    spreadPp: 7,
    url: "https://kalshi.com/markets/k1",
    basis: { similarity: 0.9, deadlineGapDays: 1 },
    ...over,
  };
}

function news(id: string, title: string, over: Partial<NewsStreamItem> = {}): NewsStreamItem {
  return {
    id,
    title,
    link: `https://www.reuters.com/world/story-${id}`,
    source: "Reuters",
    publisher: "Reuters",
    pubDate: new Date(NOW - 2 * 3_600_000).toISOString(),
    theater: "global",
    trustTier: 1,
    ...over,
  };
}

describe("5대 해협 — 물류 스트레스", () => {
  it("5대 해협 id 다섯 개이고, 자료가 없으면 전부 관측 부족·통과량 미확인이다", () => {
    expect(TRADER_BOARD_CHOKEPOINT_IDS).toEqual([
      "choke-hormuz",
      "choke-suez",
      "choke-bab-el-mandeb",
      "choke-malacca",
      "choke-taiwan",
    ]);
    const rows = buildTraderBoardChokepoints([], {});
    expect(rows.map((row) => row.id)).toEqual([...TRADER_BOARD_CHOKEPOINT_IDS]);
    for (const row of rows) {
      expect(row.stress.level).toBe("unknown");
      expect(row.stress.graded).toBe(false);
      expect(row.changePct).toBeNull();
      expect(row.observedAt).toBeNull();
      expect(row.nameKo.length).toBeGreaterThan(0);
      expect(row.nameEn.length).toBeGreaterThan(0);
    }
    expect(countChokepointLevels(rows)).toEqual({ elevated: 0, watch: 0, normal: 0, unknown: 5 });
  });

  it("PortWatch 통과량 변화는 등급 없이도 사실로 남는다 — -12% 이하는 B급 신호", () => {
    const rows = buildTraderBoardChokepoints([], {
      "choke-hormuz": { changePct: -23.5, observedAt: "2026-12-25", isDemo: false },
    });
    const hormuz = rows.find((row) => row.id === "choke-hormuz")!;
    expect(hormuz.changePct).toBe(-23.5);
    expect(hormuz.observedAt).toBe("2026-12-25");
    expect(hormuz.isDemo).toBe(false);
    // UKMTO A급 사건이 없으면 등급은 여전히 관측 부족(등급은 A급만으로 확정)
    expect(hormuz.stress.level).toBe("unknown");
    expect(hormuz.stress.graded).toBe(false);
    expect(hormuz.stress.signals.some((signal) => signal.tier === "B")).toBe(true);
    // -12%보다 덜 줄면 신호를 만들지 않는다
    const mild = buildTraderBoardChokepoints([], {
      "choke-hormuz": { changePct: -5, observedAt: "2026-12-25", isDemo: false },
    }).find((row) => row.id === "choke-hormuz")!;
    expect(mild.stress.signals).toEqual([]);
    expect(mild.changePct).toBe(-5);
  });

  it("UKMTO 공식 사건이 해협 근처에 있으면 A급 신호로 등급이 매겨진다", () => {
    const rows = buildTraderBoardChokepoints([incident()], {});
    const hormuz = rows.find((row) => row.id === "choke-hormuz")!;
    expect(hormuz.stress.graded).toBe(true);
    expect(hormuz.stress.level).toBe("watch");
    expect(hormuz.stress.signals[0].tier).toBe("A");
    const suez = rows.find((row) => row.id === "choke-suez")!;
    expect(suez.stress.level).toBe("unknown");
    expect(countChokepointLevels(rows)).toEqual({ elevated: 0, watch: 1, normal: 0, unknown: 4 });
  });

  it("통과량 변화율·거래대금 글자 — 값이 없으면 null(지어내지 않는다)", () => {
    expect(formatTransitChangePct(-23.46)).toBe("-23.5%");
    expect(formatTransitChangePct(3.2)).toBe("+3.2%");
    expect(formatTransitChangePct(0)).toBe("0.0%");
    expect(formatTransitChangePct(null)).toBeNull();
    expect(formatTransitChangePct(Number.NaN)).toBeNull();

    expect(formatUsdCompact(1_250_000_000)).toBe("$1.3B");
    expect(formatUsdCompact(3_400_000)).toBe("$3.4M");
    expect(formatUsdCompact(12_000)).toBe("$12K");
    expect(formatUsdCompact(420)).toBe("$420");
    expect(formatUsdCompact(null)).toBeNull();
    expect(formatUsdCompact(Number.POSITIVE_INFINITY)).toBeNull();
  });
});

describe("예측시장 급변 — 기존 pickMarketMovers · pickSpreadBadges 재사용", () => {
  it("24시간 5%p 이상 움직인 Polymarket만 싣는다", () => {
    const rows = pickTraderBoardMovers(
      [
        market({ id: "big", question: "Big mover", change24h: 0.08 }),
        market({ id: "small", question: "Small mover", change24h: 0.01 }),
        market({ id: "none", question: "No change", change24h: null }),
      ],
      [],
      NOW,
    );
    expect(rows.map((row) => row.market.id)).toEqual(["big"]);
    expect(rows[0].deltaPp).toBe(8);
  });

  it("최대 건수와 정렬은 기존 기준을 따른다", () => {
    const rows = pickTraderBoardMovers(
      [
        market({ id: "a", question: "A", change24h: 0.06 }),
        market({ id: "b", question: "B", change24h: 0.09 }),
        market({ id: "c", question: "C", change24h: -0.1 }),
      ],
      [],
      NOW,
      2,
    );
    expect(rows).toHaveLength(2);
    // 기존 점수(|변동| × log10(1+거래대금)) 순서 — 거래대금이 같으면 더 크게 움직인 쪽이 먼저다
    expect(rows.map((row) => row.market.id)).toEqual(["c", "b"]);
  });

  it("Kalshi 괴리는 3%p 이상만 — 부족한 값은 넣지 않는다", () => {
    const rows = pickTraderBoardSpreads(
      [
        spread({ polymarketId: "wide", spreadPp: 7 }),
        spread({ polymarketId: "narrow", spreadPp: 1.2 }),
        spread({ polymarketId: "nan", spreadPp: Number.NaN }),
      ],
      NOW,
    );
    expect(rows.map((row) => row.polymarketId)).toEqual(["wide"]);
  });
});

describe("공급망 불가항력 · 수출통제 트리거", () => {
  it("공급 갈래만 추리고 다른 갈래는 개수만 센다", () => {
    const items = [
      news("s1", "Libya's NOC declares force majeure at Sharara oil field after pipeline shutdown"),
      news("s2", "China imposes export controls on rare earths and magnets, effective January 1"),
      news("r1", "Maersk suspends Red Sea transits after attack"),
      news("u1", "Bank of England publishes inflation outlook"),
    ];
    const supply = selectSupplyChainTriggers(items, NOW);
    expect(supply.map((item) => item.id).sort()).toEqual(["s1", "s2"]);

    const counts = countTraderTriggerKinds(items, NOW);
    expect(counts.map((row) => row.kind)).toEqual([
      "shipping_reroute_halt",
      "supply_force_majeure",
      "evacuation_no_fly",
      "financial_sanction_shock",
    ]);
    expect(counts.find((row) => row.kind === "supply_force_majeure")?.count).toBe(2);
    expect(counts.find((row) => row.kind === "shipping_reroute_halt")?.count).toBe(1);
  });

  it("트리거가 없으면 빈 목록이고 네 갈래 모두 0이다", () => {
    const items = [news("u1", "Bank of England publishes inflation outlook")];
    expect(selectSupplyChainTriggers(items, NOW)).toEqual([]);
    expect(countTraderTriggerKinds(items, NOW).every((row) => row.count === 0)).toBe(true);
    expect(selectSupplyChainTriggers([], NOW)).toEqual([]);
  });
});
