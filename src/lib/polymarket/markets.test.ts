import { describe, expect, it } from "vitest";
import {
  buildListPayload,
  closeState,
  buildMarketList,
  daysUntil,
  isPinnedPrice,
  mergeEvents,
  pickHeadlineMarket,
  pickRepresentativeMarket,
  yesPriceOf,
  yesTokenIdOf,
  type GammaEvent,
} from "@/lib/polymarket/markets";

const NOW = Date.parse("2026-12-13T12:00:00Z");

function market(overrides: Partial<Parameters<typeof yesPriceOf>[0]> = {}) {
  return {
    id: "1",
    question: "Will Iran close its airspace?",
    outcomes: '["Yes","No"]',
    outcomePrices: '["0.36","0.64"]',
    clobTokenIds: '["111111111111111111111111","222222222222222222222222"]',
    closed: false,
    active: true,
    endDateIso: "2026-12-31",
    oneDayPriceChange: -0.12,
    volume24hr: 1000,
    ...overrides,
  };
}

function event(overrides: Partial<GammaEvent> = {}): GammaEvent {
  return {
    id: "900",
    title: "Iran full airspace closure by...?",
    slug: "iran-full-airspace-closure",
    volume24hr: 500_000,
    closed: false,
    active: true,
    endDate: "2027-01-01T04:59:00Z",
    tags: [{ label: "Iran" }, { label: "geopolitics" }],
    markets: [market()],
    ...overrides,
  };
}

describe("yesPriceOf / yesTokenIdOf", () => {
  it("Yes가 두 번째 칸이어도 이름으로 찾는다", () => {
    const yes = "999999999999999999999999";
    const no = "888888888888888888888888";
    const m = market({ outcomes: '["No","Yes"]', outcomePrices: '["0.3","0.7"]', clobTokenIds: `["${no}","${yes}"]` });
    expect(yesPriceOf(m)).toBeCloseTo(0.7, 5);
    expect(yesTokenIdOf(m)).toBe(yes);
    // 토큰은 20자 이상 숫자만 받는다
    const short = market({ outcomes: '["No","Yes"]', clobTokenIds: '["9","8"]' });
    expect(yesTokenIdOf(short)).toBeNull();
  });

  it("가격이 깨진 마켓은 null", () => {
    expect(yesPriceOf(market({ outcomePrices: "not-json" }))).toBeNull();
  });
});

describe("isPinnedPrice", () => {
  it("0~2%·98~100%는 고착으로 본다", () => {
    expect(isPinnedPrice(0.02)).toBe(true);
    expect(isPinnedPrice(0.985)).toBe(true);
    expect(isPinnedPrice(0.03)).toBe(false);
    expect(isPinnedPrice(null)).toBe(false);
  });
});

describe("pickRepresentativeMarket", () => {
  it("끝난 마켓과 고착 마켓을 건너뛰고 거래가 가장 큰 것을 고른다", () => {
    const picked = pickRepresentativeMarket(
      event({
        markets: [
          market({ id: "closed", closed: true, volume24hr: 9_000_000 }),
          market({ id: "pinned", outcomePrices: '["0.001","0.999"]', volume24hr: 8_000_000 }),
          market({ id: "small", volume24hr: 500 }),
          market({ id: "big", volume24hr: 12_000 }),
        ],
      }),
    );
    expect(picked?.market.id).toBe("big");
    expect(picked?.price).toBeCloseTo(0.36, 5);
  });

  it("살아 있는 마켓이 없으면 null", () => {
    expect(pickRepresentativeMarket(event({ markets: [market({ closed: true })] }))).toBeNull();
  });

  it("거래가 없으면 50%에 가까운 질문을 고른다", () => {
    const picked = pickRepresentativeMarket(
      event({
        markets: [
          market({ id: "edge", outcomePrices: '["0.05","0.95"]', volume24hr: null }),
          market({ id: "middle", outcomePrices: '["0.45","0.55"]', volume24hr: null }),
        ],
      }),
    );
    expect(picked?.market.id).toBe("middle");
  });
});

describe("mergeEvents", () => {
  it("같은 사건 id는 한 번만, 거래대금 큰 쪽으로", () => {
    const merged = mergeEvents([
      [event({ id: "a", volume24hr: 10 }), event({ id: "b", volume24hr: 5 })],
      [event({ id: "a", volume24hr: 30 })],
      null,
    ]);
    expect(merged.map((e) => e.id)).toEqual(["a", "b"]);
    expect(merged[0]?.volume24hr).toBe(30);
  });
});

describe("closeState", () => {
  it("지난 마감일은 passed, 오늘은 today", () => {
    expect(closeState("2026-12-01T00:00:00Z", NOW)).toBe("passed");
    expect(closeState("2026-12-13T20:00:00Z", NOW)).toBe("today");
    expect(closeState("2026-12-31T00:00:00Z", NOW)).toBe("open");
    expect(closeState(null, NOW)).toBe("none");
  });
});

describe("daysUntil", () => {
  it("마감일까지 남은 날을 올림한다", () => {
    expect(daysUntil("2026-12-31T00:00:00Z", NOW)).toBe(18);
    expect(daysUntil("2026-12-13T00:00:00Z", NOW)).toBe(0);
    expect(daysUntil(null, NOW)).toBeNull();
  });
});

describe("buildMarketList", () => {
  it("목록 모양으로 바꾸고 근거 건수를 붙인다", () => {
    const list = buildMarketList({
      events: [event()],
      now: NOW,
      limit: 10,
      topic: "all",
      countEvidence: () => ({ news: 7, official: 2 }),
    });
    expect(list).toHaveLength(1);
    const row = list[0]!;
    expect(row.question).toContain("airspace");
    expect(row.topic).toBe("maritime");
    expect(row.tokenId).toBe("111111111111111111111111");
    expect(row.url).toBe("https://polymarket.com/event/iran-full-airspace-closure");
    expect(row.evidence).toEqual({ news: 7, official: 2, total: 9 });
    expect(row.daysToClose).toBeGreaterThan(0);
    expect(row.change24h).toBeCloseTo(-0.12, 5);
  });

  it("토픽으로 거르고 거래대금 순으로 정렬한다", () => {
    const list = buildMarketList({
      events: [
        event({ id: "c1", title: "Russia x Ukraine ceasefire?", markets: [market({ question: "Russia x Ukraine ceasefire by March 31?", volume24hr: 10 })], volume24hr: 10 }),
        event({ id: "c2", title: "Israel x Iran ceasefire?", markets: [market({ question: "Israel x Iran ceasefire by June?", volume24hr: 99 })], volume24hr: 99 }),
      ],
      now: NOW,
      limit: 10,
      topic: "conflict",
    });
    expect(list.map((m) => m.eventId)).toEqual(["c2", "c1"]);
  });

  it("근거 함수가 없으면 null로 둔다", () => {
    const list = buildMarketList({ events: [event()], now: NOW, limit: 10, topic: "all" });
    expect(list[0]?.evidence).toBeNull();
  });
});

describe("buildListPayload", () => {
  it("갈래별 건수와 표시 건수를 함께 센다", () => {
    const payload = buildListPayload({
      events: [event()],
      now: NOW,
      limit: 1,
      topic: "all",
      source: "gamma",
    });
    expect(payload.ok).toBe(true);
    expect(payload.counts.events).toBe(1);
    expect(payload.counts.shown).toBe(1);
  });

  it("목록이 비면 ok=false", () => {
    const payload = buildListPayload({ events: [], now: NOW, limit: 10, topic: "all", source: "error" });
    expect(payload.ok).toBe(false);
  });

  it("fetchedAt은 실제 상류 수집 시각을 보존한다 — 요청 시각 now로 덮지 않는다", () => {
    const collectedAt = "2026-12-20T04:10:00.000Z";
    const payload = buildListPayload({
      events: [event()],
      now: NOW,
      limit: 1,
      topic: "all",
      source: "cache",
      fetchedAt: collectedAt,
    });
    expect(payload.fetchedAt).toBe(collectedAt);
    expect(payload.fetchedAt).not.toBe(new Date(NOW).toISOString());
  });
});

describe("pickHeadlineMarket", () => {
  it("거래가 크고 많이 움직인 마켓을 고른다", () => {
    const list = buildMarketList({
      events: [
        event({ id: "quiet", volume24hr: 1_000, markets: [market({ volume24hr: 1_000, oneDayPriceChange: 0.001 })] }),
        event({ id: "busy", volume24hr: 90_000, markets: [market({ volume24hr: 90_000, oneDayPriceChange: 0.08 })] }),
      ],
      now: NOW,
      limit: 10,
      topic: "all",
    });
    expect(pickHeadlineMarket(list, NOW)?.eventId).toBe("busy");
  });

  it("거래가 비슷하면 변동이 큰 쪽", () => {
    const list = buildMarketList({
      events: [
        event({ id: "flat", volume24hr: 10_000, markets: [market({ volume24hr: 10_000, oneDayPriceChange: 0.001 })] }),
        event({ id: "mover", volume24hr: 10_000, markets: [market({ volume24hr: 10_000, oneDayPriceChange: -0.2 })] }),
      ],
      now: NOW,
      limit: 10,
      topic: "all",
    });
    expect(pickHeadlineMarket(list, NOW)?.eventId).toBe("mover");
  });

  it("마감일이 지난 마켓은 거래가 커도 대표로 세우지 않는다", () => {
    const list = buildMarketList({
      events: [
        event({ id: "expired", volume24hr: 90_000, markets: [market({ volume24hr: 90_000, oneDayPriceChange: 0.08 })] }),
        event({ id: "open", volume24hr: 1_000, markets: [market({ volume24hr: 1_000, oneDayPriceChange: 0.001 })] }),
      ],
      now: NOW,
      limit: 10,
      topic: "all",
    });
    const expired = list.find((m) => m.eventId === "expired")!;
    expired.endDate = new Date(NOW - 3_600_000).toISOString();
    const open = list.find((m) => m.eventId === "open")!;
    open.endDate = new Date(NOW + 7 * 86_400_000).toISOString();
    expect(pickHeadlineMarket(list, NOW)?.eventId).toBe("open");
    expect(pickHeadlineMarket([expired], NOW)).toBeNull();
  });

  it("목록이 비면 null", () => {
    expect(pickHeadlineMarket([])).toBeNull();
  });
});
