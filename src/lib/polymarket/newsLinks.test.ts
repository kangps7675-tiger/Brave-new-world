import { describe, expect, it } from "vitest";
import {
  bestMarketForNewsText,
  linkNewsToMarkets,
  linksForMarket,
  prepareMarket,
  LINK_WINDOW_HOURS,
} from "@/lib/polymarket/newsLinks";
import type { PolymarketMarket } from "@/lib/polymarket/types";

/**
 * 수신함 딱지와 보고서 부착이 쓰는 연결 규칙.
 * 핵심은 «붙지 말아야 할 것이 붙지 않는 것»이다 — 어느 기사에 어느 마켓 확률이 붙었는지는
 * 화면이 «이 속보가 이 마켓을 움직인다»고 말하는 것과 같다.
 */

const NOW = Date.parse("2026-12-15T03:00:00Z");

function market(over: Partial<PolymarketMarket> & { id: string; question: string }): PolymarketMarket {
  return {
    eventId: `${over.id}-event`,
    eventSlug: `${over.id}-slug`,
    eventTitle: over.question,
    tags: "",
    topic: "conflict",
    probability: 0.42,
    change24h: 0.02,
    volume24h: 1000,
    liquidity: 1000,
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

const iranAirspace = market({
  id: "iran-airspace",
  question: "Iran full airspace closure by December 31?",
  eventTitle: "Iran airspace closure by December 31?",
  tags: "Iran Middle East",
  probability: 0.0415,
  volume24h: 40_000,
});

const iranBlockade = market({
  id: "iran-blockade",
  question: "US announces end of Iranian blockade by December 31, 2026?",
  eventTitle: "Iranian blockade",
  tags: "Iran United States",
  probability: 0.0395,
  volume24h: 90_000,
});

const putinOut = market({
  id: "putin-out",
  question: "Putin out as President of Russia by March 31, 2027?",
  eventTitle: "Putin out as President of Russia?",
  tags: "Russia",
  probability: 0.0335,
});

const ukraineMeeting = market({
  id: "ukraine-meeting",
  question: "Will Russia and Ukraine hold any diplomatic meeting by December 15, 2026?",
  eventTitle: "Russia x Ukraine diplomatic meeting",
  tags: "Russia Ukraine",
  probability: 0.905,
  volume24h: 120_000,
});

const allMarkets = [iranAirspace, iranBlockade, putinOut, ukraineMeeting];

function item(id: string, text: string, at = NOW - 60 * 60_000) {
  return { id, text, at };
}

describe("prepareMarket", () => {
  it("질문이 다루는 주체 하나를 기준으로 삼는다", () => {
    const prepared = prepareMarket(iranAirspace);
    expect(prepared.signal.entityIds).toEqual(["iran"]);
    expect(prepared.signal.actionIds).toContain("airspace");
  });

  it("태그에 딸려온 미국을 이란 마켓의 주체로 쓰지 않는다", () => {
    const prepared = prepareMarket({ ...iranAirspace, tags: "Iran United States Israel" });
    expect(prepared.signal.entityIds).toEqual(["iran"]);
  });
});

describe("bestMarketForNewsText", () => {
  const prepared = allMarkets.map(prepareMarket);

  it("주체와 사안이 둘 다 걸린 기사를 붙인다", () => {
    const hit = bestMarketForNewsText("Iran closes its airspace to all flights", prepared);
    expect(hit?.market.id).toBe("iran-airspace");
    expect(hit?.entity).toBe("subject");
    expect(hit?.matched).toContain("iran");
  });

  it("미국 얘기만 있는 기사는 이란 마켓에 붙지 않는다", () => {
    expect(bestMarketForNewsText("Trump says US Navy will escort tankers", prepared)).toBeNull();
  });

  it("직함만 걸린 기사는 붙지 않는다", () => {
    // 「Putin out as President of Russia」는 행위어가 직함뿐이다 — 사안이 아니다
    expect(bestMarketForNewsText("President Trump meets the Russian foreign minister", prepared)).toBeNull();
  });

  it("사안이 걸리지 않은 기사는 붙지 않는다", () => {
    expect(bestMarketForNewsText("Iranian foreign ministry holds a weekly briefing", prepared)).toBeNull();
  });

  it("빈 글에는 아무것도 붙지 않는다", () => {
    expect(bestMarketForNewsText("   ", prepared)).toBeNull();
  });

  it("거래가 큰 마켓을 같은 조건에서 먼저 고른다", () => {
    const small = market({ id: "a-small", question: "Iran full airspace closure by December 31?", volume24h: 10 });
    const big = market({ id: "b-big", question: "Iran full airspace closure by December 31?", volume24h: 5000 });
    const hit = bestMarketForNewsText("Iran closes airspace to all flights", [small, big].map(prepareMarket));
    expect(hit?.market.id).toBe("b-big");
  });
});

describe("linkNewsToMarkets", () => {
  it("붙는 것만 지도에 남기고 나머지는 비운다", () => {
    const links = linkNewsToMarkets(
      [
        item("a", "Iran closes its airspace to all flights"),
        item("b", "G20 summit ends with a communique on trade"),
        item("c", "Iran threatens US over blockade, warns Israel against attack"),
      ],
      allMarkets,
      NOW,
    );
    expect([...links.keys()].sort()).toEqual(["a", "c"]);
    expect(links.get("a")?.marketId).toBe("iran-airspace");
    expect(links.get("c")?.marketId).toBe("iran-blockade");
  });

  it("마켓 확률은 받은 값을 그대로 옮긴다", () => {
    const links = linkNewsToMarkets([item("a", "Iran closes its airspace to all flights")], allMarkets, NOW);
    expect(links.get("a")?.probability).toBe(0.0415);
    expect(links.get("a")?.url).toBe("https://polymarket.com/event/iran-airspace");
  });

  it(`${LINK_WINDOW_HOURS}시간이 지난 기사에는 붙이지 않는다`, () => {
    const old = item("old", "Iran closes its airspace to all flights", NOW - (LINK_WINDOW_HOURS + 1) * 3_600_000);
    expect(linkNewsToMarkets([old], allMarkets, NOW).size).toBe(0);
  });

  it("마켓이 없으면 빈 지도다", () => {
    expect(linkNewsToMarkets([item("a", "Iran closes its airspace")], [], NOW).size).toBe(0);
  });

  it("같은 마켓에 여러 건이 붙는다", () => {
    const links = linkNewsToMarkets(
      [item("a", "Iran closes its airspace to all flights"), item("b", "Iran shuts airspace again as missiles fly")],
      allMarkets,
      NOW,
    );
    expect(linksForMarket(links, "iran-airspace").map((l) => l.itemId).sort()).toEqual(["a", "b"]);
    expect(linksForMarket(links, "putin-out")).toEqual([]);
  });
});
