import { describe, expect, it } from "vitest";
import type { CompanyNewsItem } from "@/lib/companyNews";
import type { OfficialRecord } from "@/lib/officialRecords";
import type { SecFinancialFiling, SecPolicyDocument } from "@/lib/secFinancials";
import {
  STOCK_CLUE_MAX_ITEMS,
  STOCK_CLUE_MAX_NEWS,
  STOCK_CLUE_WINDOW_MS,
  buildStockWindowClues,
  clueCompanyMatchNames,
  cluePrecision,
  clueTimestamp,
  containsCausalClaimWording,
  formatStockClueTime,
  stockClueKindLabel,
  stockWindowCluesEmpty,
  stockWindowCluesLiteNote,
  stockWindowCluesLoading,
  stockWindowCluesNewsFailed,
  stockWindowCluesNote,
  stockWindowCluesTitle,
  stockWindowCluesTruncatedCopy,
  stockWindowCluesWindowLabel,
} from "@/lib/stockWindowClues";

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

function policyDoc(over: Partial<SecPolicyDocument> = {}): SecPolicyDocument {
  return {
    id: "2026-30001",
    title: "Arms Sales Notification",
    publishedDate: "2026-12-21",
    agency: "Defense Department",
    type: "Notice",
    url: "https://www.federalregister.gov/documents/2026/12/21/2026-30001/arms-sales-notification",
    summary: "The DoD is publishing the unclassified text of an arms sales notification.",
    bisExportControl: false,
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
    ...over,
  };
}

function newsItem(over: Partial<CompanyNewsItem> = {}): CompanyNewsItem {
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

describe("buildStockWindowClues — 72시간 창 안 항목만 최신순으로", () => {
  it("공시·공식 원문·보도를 합쳐 최신순 정렬, 보도 3건·전체 6건 상한을 적용하고 잘렸다고 표시한다", () => {
    const clues = buildStockWindowClues({
      ticker: "LMT",
      lang: "ko",
      companyName: "Lockheed Martin Corp",
      filings: [
        filing({ id: "in-8k", filingDate: "2026-12-21", items: ["2.02"] }),
        filing({
          id: "in-4",
          category: "insider",
          form: "4",
          filingDate: "2026-12-20",
          reportDate: "2026-12-18",
          items: [],
          documentUrl: "https://www.sec.gov/Archives/edgar/data/936468/in-4/doc4.xml",
        }),
        // 72시간 밖 — 창 안 항목이 아니므로 빠진다
        filing({ id: "old-8k", filingDate: "2026-12-19", items: ["1.01"] }),
        // 정기 보고서(10-Q)는 이 단서의 대상이 아니다
        filing({ id: "periodic", category: "periodic", form: "10-Q", filingDate: "2026-12-22" }),
      ],
      policyDocs: [
        policyDoc({ id: "in-bis", title: "Export Administration Regulations: Entity List additions", publishedDate: "2026-12-22", agency: "Industry and Security Bureau", bisExportControl: true }),
        policyDoc({ id: "in-dsca", publishedDate: "2026-12-21", title: "Arms Sales Notification" }),
        policyDoc({ id: "old-policy", publishedDate: "2026-12-10" }),
      ],
      officialRecords: [
        officialRecord({ id: "in-dod", publishedAt: "2026-12-22T08:00:00.000Z", tickers: ["LMT"] }),
        // 다른 회사 — 본문에도 회사 이름이 없어 붙이지 않는다
        officialRecord({ id: "other-dod", tickers: ["RTX"], title: "U.S. Navy · Raytheon Co — $90.0M", excerpt: "Raytheon Co was awarded a contract." }),
        // 72시간 밖
        officialRecord({ id: "old-dod", publishedAt: "2026-12-18T11:00:00.000Z", tickers: ["LMT"] }),
        // Federal Register는 policyDocs와 겹치므로 건너뛴다
        officialRecord({ id: "dup-fr", sourceId: "federal-register", source: "Federal Register", publishedAt: "2026-12-22T09:00:00.000Z", tickers: ["LMT"] }),
      ],
      news: [
        newsItem({ id: "n1", publishedAt: "2026-12-22T10:00:00.000Z", title: "N1 newest", link: "https://www.reuters.com/n1" }),
        newsItem({ id: "n2", publishedAt: "2026-12-21T10:00:00.000Z", title: "N2", link: "https://www.reuters.com/n2" }),
        newsItem({ id: "n3", publishedAt: "2026-12-20T15:00:00.000Z", title: "N3", link: "https://www.reuters.com/n3" }),
        newsItem({ id: "n4", publishedAt: "2026-12-20T06:00:00.000Z", title: "N4 older", link: "https://www.reuters.com/n4" }),
        newsItem({ id: "old-news", publishedAt: "2026-12-19T11:00:00.000Z", title: "OLD NEWS", link: "https://www.reuters.com/old" }),
      ],
      now: NOW,
    });

    // 창 안에 9건(공시 2 + 정책 2 + 공식 1 + 보도 4) → 보도 3건·전체 6건으로 자른다
    expect(clues.totalInWindow).toBe(9);
    expect(clues.truncated).toBe(true);
    expect(clues.items).toHaveLength(STOCK_CLUE_MAX_ITEMS);
    expect(clues.windowHours).toBe(72);
    expect(clues.windowStart).toBe(new Date(NOW - STOCK_CLUE_WINDOW_MS).toISOString());

    // 최신순: 보도 n1(22일 10:00Z) → DoD(22일 08:00Z) → 정책 BIS(22일) → 보도 n2(21일 10:00Z) → 8-K(21일) → 정책 DSCA(21일)
    // (날짜만 있는 8-K와 정책 문서가 같은 0시면 공시가 먼저다)
    expect(clues.items.map((i) => i.id)).toEqual([
      "news:n1",
      "official:in-dod",
      "policy:in-bis",
      "news:n2",
      "filing:in-8k",
      "policy:in-dsca",
    ]);
    for (let i = 1; i < clues.items.length; i += 1) {
      expect(clues.items[i - 1]!.ts).toBeGreaterThanOrEqual(clues.items[i]!.ts);
    }
    expect(clues.counts).toEqual({ filing: 1, insider: 0, official: 3, news: 2 });

    // 오래된 항목·대상 밖 항목은 어디에도 없다
    const ids = clues.items.map((i) => i.id);
    for (const gone of ["filing:old-8k", "filing:periodic", "policy:old-policy", "official:other-dod", "official:old-dod", "official:dup-fr", "news:n4", "news:old-news"]) {
      expect(ids).not.toContain(gone);
    }

    // 보도는 최신 3건까지만 후보에 들어간다 — n4는 상한 밖
    const newsOnly = buildStockWindowClues({
      ticker: "LMT",
      lang: "en",
      news: [
        newsItem({ id: "a", publishedAt: "2026-12-22T10:00:00.000Z", link: "https://x.test/a" }),
        newsItem({ id: "b", publishedAt: "2026-12-22T09:00:00.000Z", link: "https://x.test/b" }),
        newsItem({ id: "c", publishedAt: "2026-12-22T08:00:00.000Z", link: "https://x.test/c" }),
        newsItem({ id: "d", publishedAt: "2026-12-22T07:00:00.000Z", link: "https://x.test/d" }),
      ],
      now: NOW,
    });
    expect(newsOnly.items.map((i) => i.id)).toEqual(["news:a", "news:b", "news:c"]);
    expect(newsOnly.items).toHaveLength(STOCK_CLUE_MAX_NEWS);
    expect(newsOnly.truncated).toBe(true);

    // 항목마다 출처·배지·시각 정밀도·외부 링크가 붙는다
    const byId = Object.fromEntries(clues.items.map((i) => [i.id, i]));
    expect(byId["filing:in-8k"]).toMatchObject({
      kind: "filing",
      badge: "8-K",
      source: "SEC EDGAR",
      publishedAt: "2026-12-21",
      precision: "date",
    });
    expect(byId["filing:in-8k"]!.title).toContain("실적");
    expect(byId["official:in-dod"]).toMatchObject({
      kind: "official",
      source: "U.S. DoD Contracts",
      precision: "datetime",
    });
    expect(byId["official:in-dod"]!.badge).toBe("국방부 계약");
    expect(byId["policy:in-bis"]!.badge).toBe("BIS");
    expect(byId["policy:in-dsca"]!.badge).toBe("DSCA");
    expect(byId["news:n1"]).toMatchObject({ kind: "news", source: "Reuters", precision: "datetime" });
    for (const item of clues.items) {
      expect(item.url).toMatch(/^https:\/\//);
      expect(item.source.length).toBeGreaterThan(0);
      expect(item.title.length).toBeGreaterThan(0);
    }
  });

  it("72시간 밖(>72h) 항목은 모두 빠지고 빈 목록을 돌려준다 — 대체 글로 채우지 않는다", () => {
    const clues = buildStockWindowClues({
      ticker: "LMT",
      lang: "ko",
      companyName: "Lockheed Martin Corp",
      filings: [filing({ id: "old", filingDate: "2026-12-19" })],
      policyDocs: [policyDoc({ id: "old", publishedDate: "2026-12-18" })],
      officialRecords: [officialRecord({ id: "old", publishedAt: "2026-12-18T11:00:00.000Z", tickers: ["LMT"] })],
      news: [newsItem({ id: "old", publishedAt: "2026-12-19T11:59:00.000Z", link: "https://x.test/old" })],
      now: NOW,
    });
    expect(clues.items).toEqual([]);
    expect(clues.totalInWindow).toBe(0);
    expect(clues.truncated).toBe(false);
    expect(clues.counts).toEqual({ filing: 0, insider: 0, official: 0, news: 0 });
  });

  it("날짜만 있는 공시는 그날 UTC 0시로 보수적으로 해석한다 — 경계값 확인", () => {
    // NOW = 12-22 12:00Z → 창 시작 = 12-19 12:00Z
    // 날짜만 있는 값: 12-20 00:00Z(60h 전) 포함, 12-19 00:00Z(84h 전) 제외
    const clues = buildStockWindowClues({
      ticker: "LMT",
      lang: "ko",
      filings: [
        filing({ id: "dec20", filingDate: "2026-12-20" }),
        filing({ id: "dec19", filingDate: "2026-12-19" }),
      ],
      news: [
        newsItem({ id: "72h-in", publishedAt: "2026-12-19T12:00:01.000Z", link: "https://x.test/in" }),
        newsItem({ id: "72h-out", publishedAt: "2026-12-19T11:59:59.000Z", link: "https://x.test/out" }),
      ],
      now: NOW,
    });
    expect(clues.items.map((i) => i.id).sort()).toEqual(["filing:dec20", "news:72h-in"]);

    expect(clueTimestamp("2026-12-20")).toBe(Date.parse("2026-12-20T00:00:00.000Z"));
    expect(clueTimestamp("2026-12-20T05:30:00Z")).toBe(Date.parse("2026-12-20T05:30:00Z"));
    expect(Number.isNaN(clueTimestamp("not-a-date"))).toBe(true);
    expect(Number.isNaN(clueTimestamp(null))).toBe(true);
  });

  it("공식 원문은 티커 태그가 있거나 회사 이름이 본문에 실제로 있을 때만 붙인다", () => {
    const clues = buildStockWindowClues({
      ticker: "LMT",
      lang: "ko",
      companyName: "Lockheed Martin Corp",
      officialRecords: [
        // 티커 태그만으로 매칭
        officialRecord({ id: "tagged", title: "U.S. Army · awarded contract — $10.0M", excerpt: "A defense contract award.", tickers: ["LMT"] }),
        // 태그 없이 회사 이름(법인 접미사 제거)으로 매칭 — OFAC 제재 문서
        officialRecord({
          id: "ofac-name",
          sourceId: "ofac",
          source: "U.S. Treasury OFAC",
          agency: "U.S. Treasury OFAC",
          publishedAt: "2026-12-21T15:00:00.000Z",
          title: "Sanctions designation: Lockheed Martin Corp subsidiary",
          summary: "OFAC designated an entity linked to Lockheed Martin Corp.",
          excerpt: "",
          sourceUrl: "https://ofac.treasury.gov/recent-actions/20261221",
        }),
        // 이름의 일부만 있는 경우는 매칭하지 않는다
        officialRecord({ id: "partial", tickers: [], title: "Lockheed supplier network update", summary: "Lockheed said ...", excerpt: "" }),
        // 다른 회사
        officialRecord({ id: "other", tickers: ["RTX"], title: "U.S. Navy · Raytheon Co — $90.0M", summary: "", excerpt: "" }),
      ],
      now: NOW,
    });
    expect(clues.items.map((i) => i.id).sort()).toEqual(["official:ofac-name", "official:tagged"]);
    const ofac = clues.items.find((i) => i.id === "official:ofac-name")!;
    expect(ofac.badge).toBe("OFAC 제재");
    expect(ofac.source).toBe("U.S. Treasury OFAC");
  });

  it("회사 이름 매칭 후보 — 법인 접미사를 떼고 표시명·대표 별칭을 더한다(2~3글자 이름은 쓰지 않는다)", () => {
    const lmt = clueCompanyMatchNames("LMT", "Lockheed Martin Corp");
    expect(lmt).toContain("lockheed martin");
    expect(clueCompanyMatchNames("TSM", "Taiwan Semiconductor Manufacturing Co Ltd")).toEqual(
      expect.arrayContaining(["taiwan semiconductor manufacturing", "tsmc"]),
    );
    expect(clueCompanyMatchNames("GOOGL", "Alphabet Inc")).toEqual(expect.arrayContaining(["alphabet", "google"]));
    // RTX 표시명 "RTX"는 3글자라 회사 이름 매칭에 쓰지 않는다
    expect(clueCompanyMatchNames("RTX", "RTX Corp")).not.toContain("rtx");
    expect(clueCompanyMatchNames("RTX", "RTX Corp")).toEqual(
      expect.arrayContaining(["raytheon", "pratt whitney", "collins aerospace"]),
    );
  });

  it("보도는 발행 시각이 없거나 깨진 기사, 중복 링크를 버리고 최신순으로 고른다", () => {
    const clues = buildStockWindowClues({
      ticker: "LMT",
      lang: "en",
      news: [
        newsItem({ id: "null", publishedAt: null, link: "https://x.test/null" }),
        newsItem({ id: "bad", publishedAt: "bad-date", link: "https://x.test/bad" }),
        newsItem({ id: "dup-a", publishedAt: "2026-12-22T09:00:00.000Z", link: "https://x.test/same", title: "Same story" }),
        newsItem({ id: "dup-b", publishedAt: "2026-12-22T09:30:00.000Z", link: "https://x.test/same", title: "Same story" }),
        newsItem({ id: "good", publishedAt: "2026-12-22T08:00:00.000Z", link: "https://x.test/good", title: "Good story" }),
      ],
      now: NOW,
    });
    expect(clues.items.map((i) => i.id)).toEqual(["news:dup-a", "news:good"]);
  });

  it("기준 시각이 없으면 창을 만들지 않는다", () => {
    const clues = buildStockWindowClues({ ticker: "LMT", news: [newsItem()], now: "not-a-date" });
    expect(clues.items).toEqual([]);
    expect(clues.windowStart).toBe("");
  });

  it("시각 정밀도와 표시 형식 — 날짜만이면 날짜만, 시각까지 있으면 UTC 시:분까지", () => {
    expect(cluePrecision("2026-12-21")).toBe("date");
    expect(cluePrecision("2026-12-22T10:05:00.000Z")).toBe("datetime");
    expect(formatStockClueTime("2026-12-21", "date")).toBe("2026-12-21");
    expect(formatStockClueTime("2026-12-22T10:05:00.000Z", "datetime")).toBe("2026-12-22 10:05 UTC");
    expect(formatStockClueTime("2026-12-22T10:05:00+09:00", "datetime")).toBe("2026-12-22 01:05 UTC");
    expect(formatStockClueTime("garbage", "datetime")).toBe("garbage");
  });
});

describe("동시간대 단서 문구 — 인과 단정·매매 의견 없음", () => {
  const COPY = [
    stockWindowCluesTitle("ko"),
    stockWindowCluesTitle("en"),
    stockWindowCluesEmpty("ko"),
    stockWindowCluesEmpty("en"),
    stockWindowCluesNote("ko"),
    stockWindowCluesNote("en"),
    stockWindowCluesLoading("ko"),
    stockWindowCluesLoading("en"),
    stockWindowCluesNewsFailed("ko"),
    stockWindowCluesNewsFailed("en"),
    stockWindowCluesLiteNote("ko"),
    stockWindowCluesLiteNote("en"),
    stockWindowCluesTruncatedCopy(6, 9, "ko"),
    stockWindowCluesTruncatedCopy(6, 9, "en"),
    stockWindowCluesWindowLabel("ko"),
    stockWindowCluesWindowLabel("en"),
    stockClueKindLabel("filing", "ko"),
    stockClueKindLabel("insider", "en"),
    stockClueKindLabel("official", "ko"),
    stockClueKindLabel("news", "en"),
  ];

  it("제목·빈 상태 문구가 약속한 문장 그대로다", () => {
    expect(stockWindowCluesTitle("ko")).toBe("최근 24~72h 동시간대 확인된 단서");
    expect(stockWindowCluesTitle("en")).toBe("Verified clues in same 24–72h window");
    expect(stockWindowCluesEmpty("ko")).toBe("동시간대 확인된 공시·보도 없음");
    expect(stockWindowCluesEmpty("en")).toBe("No verified filing or press item in this window");
  });

  it("어떤 문구에도 상승 이유·하락 이유·때문에·매수·매도가 없다", () => {
    const joined = COPY.join("\n");
    for (const banned of ["상승 이유", "하락 이유", "때문에", "매수", "매도"]) {
      expect(joined).not.toContain(banned);
    }
    for (const text of COPY) {
      expect(containsCausalClaimWording(text), text).toBe(false);
    }
    // 가드 자체가 실제로 잡는지
    expect(containsCausalClaimWording("상승 이유: 실적 호조")).toBe(true);
    expect(containsCausalClaimWording("하락 이유: 가이던스 하향")).toBe(true);
    expect(containsCausalClaimWording("실적이 좋았기 때문에 올랐다")).toBe(true);
    expect(containsCausalClaimWording("지금이 매수 기회")).toBe(true);
    expect(containsCausalClaimWording("매도 추천")).toBe(true);
    expect(containsCausalClaimWording("The stock rose because of earnings")).toBe(true);
  });
});
