import { describe, expect, it } from "vitest";
import type { ChromeSearchNewsHit, ChromeSearchPlaceHit } from "@/lib/chromeSearch";
import type { PolymarketMarket } from "@/lib/polymarket/types";
import {
  countByCategory,
  createDocSearchIndex,
  createMarketSearchIndex,
  emptyHint,
  hitsForCategory,
  interleave,
  searchDocHits,
  searchMarketHits,
  totalCount,
  type SearchDoc,
  type UnifiedResult,
} from "@/lib/unifiedSearch";
import { searchCommands } from "@/lib/searchCommands";

const DOCS: SearchDoc[] = [
  {
    id: "d1",
    title: "United Nations Convention on the Law of the Sea",
    titleKo: "유엔해양법협약",
    summary: "Exclusive economic zone and transit passage",
    summaryKo: "배타적 경제수역과 통과통항",
    url: "https://www.un.org/depts/los/convention_agreements/texts/unclos/unclos_e.pdf",
    publishedAt: "1982-12-10",
    agency: "United Nations",
    kind: "treaty",
  },
  {
    id: "d2",
    title: "Montreux Convention Regarding the Regime of the Straits",
    titleKo: "몽트뢰 협약",
    summary: "Turkish straits regime",
    url: "https://example.org/montreux",
    publishedAt: "1936-07-20",
    agency: "Turkey",
    kind: "treaty",
  },
];

function market(overrides: Partial<PolymarketMarket>): PolymarketMarket {
  return {
    id: "m1",
    eventId: "e1",
    eventSlug: "hormuz",
    eventTitle: "Strait of Hormuz closure",
    question: "Will Iran close the Strait of Hormuz before March?",
    tags: "Iran, Hormuz, maritime",
    topic: "maritime",
    probability: 0.24,
    change24h: 0.03,
    volume24h: 120000,
    liquidity: 40000,
    endDate: "2027-03-01",
    daysToClose: 80,
    tokenId: "t1",
    noTokenId: null,
    conditionId: null,
    url: "https://polymarket.com/m/hormuz",
    focus: null,
    theater: null,
    keywordIds: [],
    subjects: { ko: ["이란"], en: ["Iran"] },
    evidence: null,
    resolution: null,
    spark: [],
    ...overrides,
  };
}

const placeHit: ChromeSearchPlaceHit = {
  kind: "place",
  place: { id: "p1", name: "Hormuz", nameKo: "호르무즈", country: "Iran", type: "city", lat: 26.5, lng: 56.2 },
  score: 0.1,
};

const newsHit: ChromeSearchNewsHit = {
  kind: "news",
  article: { id: "n1", title: "유조선 피격", summary: "", source: "Reuters", theater: "hormuz" } as unknown as ChromeSearchNewsHit["article"],
  score: 0.2,
};

describe("통합 검색", () => {
  it("공식 문서는 한글 제목·요약으로도 찾는다", () => {
    const index = createDocSearchIndex(DOCS);
    const hits = searchDocHits("해양법", index);
    expect(hits[0]?.doc.id).toBe("d1");
    const bySummary = searchDocHits("통과통항", index);
    expect(bySummary[0]?.doc.id).toBe("d1");
  });

  it("예측 시장은 질문·사건 제목·태그로 찾는다", () => {
    const index = createMarketSearchIndex([market({})]);
    expect(searchMarketHits("Hormuz", index)[0]?.market.id).toBe("m1");
    expect(searchMarketHits("maritime", index)).toHaveLength(1);
  });

  it("빈 검색어·인덱스 없음은 0건", () => {
    expect(searchDocHits("   ", createDocSearchIndex(DOCS))).toHaveLength(0);
    expect(searchDocHits("해양", null)).toHaveLength(0);
    expect(searchMarketHits("", null)).toHaveLength(0);
  });

  it("갈래별 개수를 세고 전체는 그 합이다", () => {
    const results: UnifiedResult = {
      place: [placeHit],
      news: [newsHit],
      doc: searchDocHits("해양법", createDocSearchIndex(DOCS)),
      market: [],
    };
    expect(countByCategory(results)).toEqual({ place: 1, news: 1, doc: 1, market: 0, command: 0 });
    expect(totalCount(results)).toBe(3);
  });

  it("전체 탭은 지명 → 속보 → 자료 → 시장 순으로 섞는다", () => {
    const results: UnifiedResult = {
      place: [placeHit],
      news: [newsHit],
      doc: searchDocHits("해양법", createDocSearchIndex(DOCS)),
      market: searchMarketHits("Hormuz", createMarketSearchIndex([market({})])),
    };
    expect(interleave(results).map((row) => row.category)).toEqual(["place", "news", "doc", "market"]);
  });

  it("바로가기는 지명 뒤, 속보 앞에 서고 개수에 들어간다", () => {
    const results: UnifiedResult = {
      place: [placeHit],
      news: [newsHit],
      doc: [],
      market: [],
      command: searchCommands("정정"),
    };
    expect(interleave(results).map((row) => row.category)).toEqual(["place", "command", "news"]);
    expect(countByCategory(results).command).toBe(1);
    expect(totalCount(results)).toBe(3);
    expect(hitsForCategory(results, "command").map((row) => row.category)).toEqual(["command"]);
  });

  it("바로가기 필드가 없어도 예전처럼 센다", () => {
    const results: UnifiedResult = { place: [], news: [], doc: [], market: [] };
    expect(countByCategory(results).command).toBe(0);
    expect(hitsForCategory(results, "command")).toEqual([]);
  });

  it("탭 하나를 고르면 그 갈래만 나온다", () => {
    const results: UnifiedResult = {
      place: [placeHit],
      news: [newsHit],
      doc: [],
      market: searchMarketHits("Hormuz", createMarketSearchIndex([market({})])),
    };
    expect(hitsForCategory(results, "market").map((row) => row.category)).toEqual(["market"]);
    expect(hitsForCategory(results, "doc")).toHaveLength(0);
  });

  it("0건 안내는 무엇으로 다시 찾을지 말한다", () => {
    expect(emptyHint("호르무즈", false)).toContain("호르무즈");
    expect(emptyHint("hormuz", true)).toContain("document");
    expect(emptyHint("  ", false)).toBe("");
  });
});
