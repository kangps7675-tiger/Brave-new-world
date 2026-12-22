import { describe, expect, it } from "vitest";
import {
  buildEquityMoveClues,
  newsMatchesEquity,
  EQUITY_MOVE_CLUE_GROUP_LIMIT,
} from "@/lib/markets/equityMoveClues";
import {
  equityMoveClueDisclaimer,
  equityMoveClueEmpty,
  equityMoveClueGroupLabel,
  containsEquityMoveForbiddenWording,
} from "@/lib/markets/equityMoveFilter";
import type { CompanyNewsItem } from "@/lib/companyNews";
import type { DscaFmsItem } from "@/lib/dscaFms";
import type { NewsStreamItem } from "@/lib/news/types";
import type { OfficialRecord } from "@/lib/officialRecords";
import type { SecFinancialFiling } from "@/lib/secFinancials";

const NOW = Date.parse("2026-12-22T12:00:00Z");

function filing(over: Partial<SecFinancialFiling> = {}): SecFinancialFiling {
  return {
    id: "0000000000-26-000001",
    category: "material",
    form: "8-K",
    filingDate: "2026-12-21",
    reportDate: "2026-12-21",
    items: ["2.02"],
    documentUrl: "https://www.sec.gov/Archives/edgar/data/936468/000000000026000001/lmt-8k.htm",
    indexUrl: "https://www.sec.gov/Archives/edgar/data/936468/000000000026000001/0000000000-26-000001-index.htm",
    ...over,
  };
}

function news(over: Partial<CompanyNewsItem> = {}): CompanyNewsItem {
  return {
    id: "https://www.reuters.com/business/aerospace-defense/lmt-1/",
    title: "Lockheed Martin wins Pentagon contract for missile defense sensors",
    source: "Reuters",
    tier: 1,
    publishedAt: "2026-12-22T10:00:00.000Z",
    link: "https://www.reuters.com/business/aerospace-defense/lmt-1/",
    ...over,
  };
}

function officialRecord(over: Partial<OfficialRecord> = {}): OfficialRecord {
  return {
    id: "dod-contracts:art-1:01",
    docNumber: "DOD-art-1-01",
    agency: "U.S. Department of Defense · Contracts",
    source: "U.S. DoD Contracts",
    sourceId: "dod-contracts",
    publishedAt: "2026-12-22T08:00:00.000Z",
    tier: 1,
    importanceTier: 1,
    title: "U.S. Army · Lockheed Martin Corp — $250.0M",
    summary: "2026-12-21 Army contract award.",
    excerpt: "Lockheed Martin Corp, Grand Prairie, Texas, was awarded a $250,000,000 contract.",
    sourceUrl: "https://www.war.gov/News/Contracts/Contract/Article/art-1/",
    countries: [],
    matchedKeywords: ["LMT"],
    tickers: ["LMT"],
    ...over,
  };
}

function dscaItem(over: Partial<DscaFmsItem> = {}): DscaFmsItem {
  return {
    id: "2026-30001",
    documentNumber: "2026-30001",
    transmittalNo: "26-103",
    kind: "proposed",
    purchaser: "Government of Japan",
    country: "Japan",
    title: "Japan--F-35 Joint Strike Fighter",
    system: "F-35 Joint Strike Fighter",
    valueUsd: 300_000_000,
    valueText: "$300 million",
    congressNotified: "2026-12-21",
    summary: "The State Department has made a determination approving a possible Foreign Military Sale.",
    publishedDate: "2026-12-21",
    sourceUrl: "https://www.federalregister.gov/documents/2026/12/21/2026-30001/arms-sales-notification",
    ...over,
  };
}

function streamItem(over: Partial<NewsStreamItem> = {}): NewsStreamItem {
  return {
    id: "stream-1",
    title: "Lockheed Martin awarded missile contract amid tensions",
    link: "https://example.com/stream-1",
    source: "Reuters",
    pubDate: "2026-12-22T09:00:00.000Z",
    theater: "middle-east",
    trustTier: 1,
    ...over,
  };
}

describe("buildEquityMoveClues — 동시간대 3종 단서 묶음", () => {
  it("기업 뉴스·SEC 8-K 공시 · DoD/DSCA 공고 · 지정학 이벤트를 72시간 창 안에서만 묶는다", () => {
    const bundle = buildEquityMoveClues({
      ticker: "LMT",
      sector: "defense",
      companyName: "Lockheed Martin Corp",
      lang: "ko",
      filings: [
        filing({ id: "in-8k" }),
        filing({ id: "old-8k", filingDate: "2026-12-15" }),
        filing({ id: "periodic", category: "periodic", form: "10-Q", filingDate: "2026-12-22" }),
      ],
      news: [
        news(),
        news({ id: "old-news", publishedAt: "2026-12-10T10:00:00.000Z", link: "https://example.com/old" }),
      ],
      officialRecords: [
        officialRecord(),
        officialRecord({
          id: "rtx",
          tickers: ["RTX"],
          matchedKeywords: ["RTX"],
          title: "U.S. Navy · Raytheon Co — $90.0M",
          summary: "2026-12-21 Navy contract award.",
          excerpt: "Raytheon Co was awarded a $90,000,000 contract.",
          sourceUrl: "https://www.war.gov/News/Contracts/Contract/Article/art-2/",
        }),
        officialRecord({ id: "old-dod", publishedAt: "2026-12-15T08:00:00.000Z" }),
      ],
      dscaItems: [
        dscaItem(),
        dscaItem({ id: "old-dsca", documentNumber: "2026-20001", publishedDate: "2026-11-30" }),
      ],
      newsStream: [
        streamItem(),
        streamItem({
          id: "stream-sector",
          title: "Defense ministers agree on new artillery package",
          link: "https://example.com/stream-sector",
        }),
        streamItem({
          id: "stream-unrelated",
          title: "Earthquake strikes off the coast of Chile",
          link: "https://example.com/stream-unrelated",
        }),
        streamItem({
          id: "stream-old",
          title: "Lockheed Martin old headline",
          link: "https://example.com/stream-old",
          pubDate: "2026-12-15T09:00:00.000Z",
        }),
        streamItem({
          id: "stream-semis",
          title: "TSMC weighs new export controls on chip equipment",
          link: "https://example.com/stream-semis",
        }),
      ],
      now: NOW,
    });

    expect(bundle.ticker).toBe("LMT");
    expect(bundle.windowHours).toBe(72);
    const byId = Object.fromEntries(bundle.groups.map((group) => [group.id, group]));

    // ① 기업 뉴스 · SEC 8-K 공시 — 창 안 8-K 1건 + 보도 1건, 정기 보고서·창 밖은 빠진다
    expect(byId.documents.items.map((item) => item.badge).sort()).toEqual(["8-K", "보도"]);
    expect(byId.documents.totalInWindow).toBe(2);
    expect(byId.documents.items.every((item) => item.url.startsWith("https://"))).toBe(true);

    // ② DoD/DSCA — 창 안의 국방부 계약 1건 + DSCA 1건
    expect(byId.defense.items.map((item) => item.badge).sort()).toEqual(["DSCA", "국방부 계약"]);
    expect(byId.defense.totalInWindow).toBe(2);
    expect(byId.defense.items.some((item) => /Raytheon/.test(item.title))).toBe(false);
    // DSCA는 무기 체계명 키워드 연관(수주 확인 아님) 문구를 그대로 단다
    const dsca = byId.defense.items.find((item) => item.badge === "DSCA")!;
    expect(dsca.detail).toContain("수주 확인 아님");

    // ③ 지정학 이벤트 — 회사명 일치 + 방산 섹터 키워드 일치만, 무관 기사·창 밖·타 섹터는 빠진다
    const geoIds = byId.geopolitical.items.map((item) => item.id);
    expect(geoIds).toContain("geo:stream-1");
    expect(geoIds).toContain("geo:stream-sector");
    expect(geoIds).not.toContain("geo:stream-unrelated");
    expect(geoIds).not.toContain("geo:stream-old");
    expect(geoIds).not.toContain("geo:stream-semis");

    expect(bundle.total).toBe(byId.documents.items.length + byId.defense.items.length + byId.geopolitical.items.length);
  });

  it("아무것도 없는 갈래는 빈 목록 — 화면은 「확인된 관련 기록 없음」으로 비운다", () => {
    const bundle = buildEquityMoveClues({
      ticker: "ZIM",
      sector: "shipping",
      companyName: "ZIM Integrated Shipping Services Ltd.",
      lang: "ko",
      now: NOW,
    });
    for (const group of bundle.groups) {
      expect(group.items).toEqual([]);
      expect(group.totalInWindow).toBe(0);
      expect(group.truncated).toBe(false);
    }
    expect(bundle.total).toBe(0);
    expect(equityMoveClueEmpty("ko")).toBe("확인된 관련 기록 없음");
  });

  it("갈래마다 최신 것부터 상한(3건)만 남기고 잘렸다고 표시한다", () => {
    const newsStream = Array.from({ length: 5 }, (_, index) =>
      streamItem({
        id: `stream-${index}`,
        title: `Lockheed Martin update ${index}`,
        link: `https://example.com/stream-${index}`,
        pubDate: `2026-12-22T0${index}:00:00.000Z`,
      }),
    );
    const bundle = buildEquityMoveClues({
      ticker: "LMT",
      sector: "defense",
      companyName: "Lockheed Martin Corp",
      lang: "ko",
      newsStream,
      now: NOW,
    });
    const geo = bundle.groups.find((group) => group.id === "geopolitical")!;
    expect(geo.items.length).toBe(EQUITY_MOVE_CLUE_GROUP_LIMIT);
    expect(geo.totalInWindow).toBe(5);
    expect(geo.truncated).toBe(true);
    // 최신순 — 04 > 03 > 02
    expect(geo.items.map((item) => item.id)).toEqual(["geo:stream-4", "geo:stream-3", "geo:stream-2"]);
  });

  it("피드 조회가 실패한 갈래는 0건으로 채우지 않고 상태(unavailable)를 남긴다", () => {
    const bundle = buildEquityMoveClues({
      ticker: "LMT",
      sector: "defense",
      companyName: "Lockheed Martin Corp",
      lang: "ko",
      now: NOW,
      statuses: { filings: "unavailable", news: "ok", officialRecords: "unavailable", dsca: "unavailable", newsStream: "loading" },
    });
    const byId = Object.fromEntries(bundle.groups.map((group) => [group.id, group]));
    expect(byId.documents.status).toBe("unavailable");
    expect(byId.defense.status).toBe("unavailable");
    expect(byId.geopolitical.status).toBe("loading");
    expect(byId.documents.items).toEqual([]);
  });

  it("기준 시각이 없으면 창을 만들지 않고 빈 묶음을 돌려준다", () => {
    const bundle = buildEquityMoveClues({
      ticker: "LMT",
      sector: "defense",
      news: [news()],
      now: "not-a-date",
    });
    expect(bundle.total).toBe(0);
    expect(bundle.windowStart).toBe("");
  });

  it("지정학 기사 매칭 — 회사명·티커·섹터 키워드가 겹쳐야 한다", () => {
    expect(newsMatchesEquity({ title: "Lockheed Martin wins deal" }, "LMT", "defense", "Lockheed Martin Corp")).toBe(true);
    expect(newsMatchesEquity({ title: "LMT shares active" }, "LMT", "defense", "Lockheed Martin Corp")).toBe(true);
    expect(newsMatchesEquity({ title: "Red Sea shipping halted after tanker attack" }, "ZIM", "shipping", "ZIM Integrated Shipping Services Ltd.")).toBe(true);
    expect(newsMatchesEquity({ title: "Samsung Electronics lifts HBM output" }, "005930.KS", "semis", "Samsung Electronics")).toBe(true);
    expect(newsMatchesEquity({ title: "Earthquake off Chile" }, "LMT", "defense", "Lockheed Martin Corp")).toBe(false);
    // 짧은 티커가 일반 단어에 걸리지 않는다 — 소문자·단어 일부는 티커로 세지 않는다
    expect(newsMatchesEquity({ title: "From the field" }, "FRO", "shipping", "Frontline plc")).toBe(false);
  });

  it("문구 — 세 갈래 이름과 고정 문구에 금지 표현(인과 단정·매매 의견)이 없다", () => {
    const strings = [
      equityMoveClueGroupLabel("documents", "ko"),
      equityMoveClueGroupLabel("defense", "ko"),
      equityMoveClueGroupLabel("geopolitical", "ko"),
      equityMoveClueDisclaimer("ko"),
      equityMoveClueDisclaimer("en"),
      equityMoveClueEmpty("ko"),
      equityMoveClueEmpty("en"),
      ...(["documents", "defense", "geopolitical"] as const).map((id) => equityMoveClueGroupLabel(id, "en")),
    ];
    for (const text of strings) {
      expect(containsEquityMoveForbiddenWording(text), text).toBe(false);
    }
    expect(equityMoveClueDisclaimer("ko")).toBe("동시간대 확인된 공시·보도 · 원인 단정 아님");
  });
});
