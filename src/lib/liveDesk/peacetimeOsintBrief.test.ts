import { describe, expect, it } from "vitest";
import {
  buildPeacetimeOsintBrief,
  buildPrimaryBriefPool,
  classifyPrimaryAxis,
  filterPrimaryBriefByAxis,
  osintSummaryLine,
} from "@/lib/liveDesk/peacetimeOsintBrief";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import type { CentralBankFeedPayload } from "@/lib/centralBankFeed";
import type { TreasuryAuctionsPayload } from "@/lib/treasuryAuctions";
import type { CftcCotPayload, CotMarket } from "@/lib/cftcCot";
import type { NewsStreamItem } from "@/lib/news/types";
import type { OfficialRecord } from "@/lib/officialRecords";
import type { StackItem } from "@/lib/incidentStack/build";

function record(over: Partial<OfficialRecord>): OfficialRecord {
  return {
    id: "rec-1",
    docNumber: "2026-001",
    agency: "Federal Register",
    source: "Federal Register",
    sourceId: "federal-register",
    publishedAt: "2026-12-20T00:00:00.000Z",
    tier: 1,
    importanceTier: 1,
    title: "Export Administration Regulations: Entity List additions",
    summary: "BIS adds entities to the Entity List.",
    excerpt: "",
    sourceUrl: "https://www.federalregister.gov/documents/2026/12/20/2026-001",
    countries: ["CN"],
    matchedKeywords: ["export control"],
    ...over,
  };
}

describe("평시 1차 OSINT 브리프 — PRIMARY RECORD", () => {
  it("1등급 공식 원문만 최신순 최대 5건 — DSCA·BIS·UN·IAEA 모두 포함", () => {
    const rows = buildPeacetimeOsintBrief({
      records: [
        record({ id: "bis", sourceId: "federal-register", publishedAt: "2026-12-20T02:00:00.000Z", bisExportControl: { matched: true } as never }),
        record({ id: "dsca", sourceId: "dsca", agency: "Defense Security Cooperation Agency", source: "US Arms Sales Notices", title: "Japan – Standard Missile 3", sourceUrl: "https://www.dsca.mil/sales/japan", publishedAt: "2026-12-20T05:00:00.000Z" }),
        record({ id: "unsc", sourceId: "unsc", agency: "UN Security Council", title: "UNSC resolution on arms embargo", sourceUrl: "https://press.un.org/en/2026/sc1.htm", publishedAt: "2026-12-19T05:00:00.000Z" }),
        record({ id: "iaea", sourceId: "iaea", agency: "IAEA", title: "IAEA Board report on enrichment", sourceUrl: "https://www.iaea.org/report/1", publishedAt: "2026-12-18T05:00:00.000Z" }),
        record({ id: "tier2", tier: 2, importanceTier: 2, publishedAt: "2026-12-21T00:00:00.000Z" }),
        record({ id: "badurl", sourceUrl: "javascript:alert(1)" }),
      ],
      limit: 5,
    });
    expect(rows.length).toBe(4);
    expect(rows[0]!.id).toBe("record:dsca");
    expect(rows[1]!.id).toBe("record:bis");
    expect(rows.some((r) => r.id === "record:tier2")).toBe(false);
    expect(rows.every((r) => /^https:\/\//.test(r.url))).toBe(true);
    expect(rows.some((r) => r.bisExportControl)).toBe(true);
  });

  it("UKMTO·NGA 공식 해상 경보도 원문 주소가 있으면 합친다", () => {
    const ukmto: StackItem = {
      id: "ukmto:1",
      source: "ukmto",
      at: Date.parse("2026-12-20T06:00:00.000Z"),
      title: "Merchant vessel attacked off Aden",
      place: "아덴만",
      lat: 12.5,
      lng: 45,
      sea: "gulf_of_aden",
      detail: "UKMTO advisory 001",
      url: "https://www.ukmto.org/incident-report",
      sourceLabel: "UKMTO",
    };
    const noUrl: StackItem = { ...ukmto, id: "ukmto:2", url: undefined };
    const liveua: StackItem = { ...ukmto, id: "x", source: "liveua", url: "https://t.me/x" };
    const rows = buildPeacetimeOsintBrief({ records: [], items: [ukmto, noUrl, liveua] });
    expect(rows.map((r) => r.id)).toEqual(["maritime:ukmto:1"]);
    expect(rows[0]).toMatchObject({ agency: "UKMTO", kind: "maritime-advisory" });
  });

  it("보유가 없으면 빈 목록 — 지어내지 않는다", () => {
    expect(buildPeacetimeOsintBrief({ records: [], items: [] })).toEqual([]);
  });

  it("요약이 제목과 같으면 반복하지 않는다", () => {
    expect(
      osintSummaryLine({
        id: "x",
        agency: "A",
        source: "A",
        title: "Same title",
        summary: "Same title",
        url: "https://example.org",
        at: null,
        kind: "official-record",
      }),
    ).toBe("");
  });
});

function doc(over: Partial<PolledDoc>): PolledDoc {
  return {
    id: "doc-1",
    issuerId: "fed",
    kind: "statement",
    weight: "high",
    title: "FOMC statement",
    url: "https://www.federalreserve.gov/newsevents/pressreleases/monetary20261220a.htm",
    publishedAt: "2026-12-20T18:00:00.000Z",
    summary: "The Committee decided to cut the target range.",
    tags: "",
    feed: "federalreserve",
    agency: "Federal Reserve",
    ...over,
  };
}

function newsItem(over: Partial<NewsStreamItem>): NewsStreamItem {
  return {
    id: "n1",
    title: "Fed cuts rates by 50 basis points in emergency move",
    link: "https://www.reuters.com/markets/fed-cut",
    source: "Reuters",
    publisher: "Reuters",
    pubDate: "2026-12-20T18:30:00.000Z",
    theater: "global",
    trustTier: 1,
    outletVetted: true,
    ...over,
  } as NewsStreamItem;
}

describe("평시 1차 OSINT 풀 — 6대 축 + 축별 연관 참고 심볼", () => {
  it("4개 필터 축으로 분류한다 — 거시/국채·에너지/운하·통상/제재·안보/공시", () => {
    expect(classifyPrimaryAxis({ url: "https://www.federalreserve.gov/newsevents/1" })).toBe("macro");
    expect(classifyPrimaryAxis({ url: "https://www.eia.gov/todayinenergy/1" })).toBe("energy");
    expect(classifyPrimaryAxis({ url: "https://www.federalregister.gov/x", bisExportControl: true })).toBe("trade");
    expect(classifyPrimaryAxis({ url: "https://www.dsca.mil/press-media/1" })).toBe("security");
  });

  it("중앙은행·국채·EIA·DSCA·BIS·COT·검증 보도를 한 풀로 합치고 각 줄에 축별 심볼을 단다", () => {
    const fedDoc = doc({ id: "fed-1" });
    const eiaDoc = doc({
      id: "eia-1",
      url: "https://www.eia.gov/todayinenergy/detail.php?id=1",
      agency: "U.S. Energy Information Administration",
      title: "Weekly crude oil stocks report",
      expected: undefined,
    } as Partial<PolledDoc>);
    const centralBank: CentralBankFeedPayload = {
      ok: true,
      fetchedAt: "2026-12-20T19:00:00.000Z",
      items: [
        {
          id: "cb1",
          bank: "ECB",
          bankName: "European Central Bank",
          title: "ECB cuts policy rates by 25 basis points",
          summary: "Rate decision",
          publishedAt: "2026-12-20T13:00:00.000Z",
          tier: "high",
          keywords: [],
          sourceUrl: "https://www.ecb.europa.eu/press/pr/1.en.html",
          lat: 0,
          lng: 0,
        },
      ],
      sources: [],
    };
    const auctions = {
      ok: true,
      available: true,
      fetchedAt: "2026-12-20T19:00:00.000Z",
      auctions: [
        {
          termId: "10y",
          securityType: "10-Year",
          securityTermRaw: "9-Year 10-Month",
          auctionDate: "2026-12-20",
          issueDate: null,
          cusip: null,
          reopening: false,
          highYieldPct: 4.21,
          bidToCover: 2.45,
          offeringBn: 42,
          totalAcceptedBn: 42,
          indirectPct: 60,
          directPct: 10,
          dealerPct: 30,
          tailBps: null,
          weakDemand: true,
          weakReasons: [],
          previousAuctionDate: null,
          previousBidToCover: null,
          bidToCoverChange: null,
          sourceUrl: "https://www.treasurydirect.gov/auctions/10y",
        },
      ],
      missingTerms: [],
      weakCount: 1,
      thresholds: { weakBidToCover: 2.2, weakTailBps: 2 },
      notes: [],
    } as unknown as TreasuryAuctionsPayload;
    const cotMarket: CotMarket = {
      id: "wti",
      code: "067651",
      nameKo: "WTI 원유",
      nameEn: "WTI Crude",
      reportDate: "2026-12-16",
      openInterest: 1_000_000,
      nonCommercial: {
        long: 400_000,
        short: 100_000,
        net: 300_000,
        weeklyChange: 12_000,
        percentile: 94,
        sampleSize: 260,
        zone: "long-extreme",
        history: [],
        reportDate: "2026-12-16",
      },
      leveraged: null,
    };
    const cot = {
      ok: true,
      fetchedAt: "2026-12-20T00:00:00.000Z",
      reportDate: "2026-12-16",
      windowWeeks: 260,
      markets: [cotMarket],
      sources: [],
      notes: [],
    } as CftcCotPayload;
    const records: OfficialRecord[] = [
      {
        id: "dsca:1",
        docNumber: "26-1",
        agency: "Defense Security Cooperation Agency",
        source: "US Arms Sales Notices",
        sourceId: "dsca",
        publishedAt: "2026-12-20T09:00:00.000Z",
        tier: 1,
        importanceTier: 1,
        title: "Japan – Standard Missile 3",
        summary: "Possible foreign military sale",
        excerpt: "",
        sourceUrl: "https://www.dsca.mil/press-media/japan",
        countries: ["JP"],
        matchedKeywords: [],
      },
      {
        id: "bis:1",
        docNumber: "2026-1",
        agency: "Industry and Security Bureau",
        source: "Federal Register",
        sourceId: "federal-register",
        publishedAt: "2026-12-20T08:00:00.000Z",
        tier: 1,
        importanceTier: 1,
        title: "Entity List additions for advanced chips",
        summary: "BIS export controls",
        excerpt: "",
        sourceUrl: "https://www.federalregister.gov/documents/2026/12/20/2026-1",
        countries: ["CN"],
        matchedKeywords: ["export control"],
        bisExportControl: { matched: true } as never,
      },
    ];
    const news: NewsStreamItem[] = [
      newsItem({}),
      newsItem({ id: "n2", trustTier: 2, title: "Fed cuts rates by 25bp", link: "https://www.reuters.com/markets/2", pubDate: "2026-12-20T18:20:00.000Z" }),
      newsItem({ id: "n3", title: "Fed rate cut outlook: what analysts expect", link: "https://www.reuters.com/markets/3", pubDate: "2026-12-20T18:10:00.000Z" }),
      newsItem({ id: "n4", title: "Fed cuts rates — opinion column", link: "https://www.reuters.com/markets/4", pubDate: "2026-12-20T18:05:00.000Z" }),
    ];
    const pool = buildPrimaryBriefPool({ records, docs: [fedDoc, eiaDoc], centralBank, auctions, cot, news, lang: "ko" });
    const byKind = (kind: string) => pool.find((r) => r.kind === kind);
    expect(byKind("official-doc")).toMatchObject({ axis: "macro", badge: "primary" });
    expect(byKind("official-doc")!.symbols).toEqual(expect.arrayContaining(["TLT", "DX-Y.NYB", "^VIX", "GC=F"]));
    expect(byKind("central-bank")).toMatchObject({ axis: "macro", badge: "primary" });
    expect(byKind("treasury-auction")).toMatchObject({ axis: "macro", badge: "primary" });
    expect(byKind("treasury-auction")!.title).toContain("4.210%");
    expect(byKind("cot-extreme")).toMatchObject({ axis: "macro", badge: "primary" });
    expect(byKind("cot-extreme")!.symbols).toEqual(expect.arrayContaining(["CL=F"]));
    // EIA 문서는 에너지·운하 축
    const energyRow = pool.find((r) => r.id === "doc:eia-1");
    expect(energyRow).toMatchObject({ axis: "energy", badge: "primary" });
    expect(energyRow!.symbols).toEqual(expect.arrayContaining(["CL=F", "NG=F", "TTF", "BDRY"]));
    // DSCA → 안보(무기·해상), BIS → 통상·제재(반도체)
    const dscaRow = pool.find((r) => r.id === "record:dsca:1");
    expect(dscaRow).toMatchObject({ axis: "security" });
    expect(dscaRow!.symbols).toEqual(expect.arrayContaining(["LMT", "RTX", "CL=F", "BZ=F", "BDRY"]));
    const bisRow = pool.find((r) => r.id === "record:bis:1");
    expect(bisRow).toMatchObject({ axis: "trade", bisExportControl: true });
    expect(bisRow!.symbols).toEqual(expect.arrayContaining(["TSM", "LRCX", "NVDA", "005930.KS"]));
    // 검증 보도 — Tier 1만, 추측·칼럼·Tier 2는 빠진다
    const verified = pool.filter((r) => r.kind === "verified-news");
    expect(verified.map((r) => r.id)).toEqual(["news:n1"]);
    expect(verified[0]).toMatchObject({ badge: "verified", axis: "macro" });
    // 축 필터
    expect(filterPrimaryBriefByAxis(pool, "trade").every((r) => r.axis === "trade")).toBe(true);
    expect(filterPrimaryBriefByAxis(pool, "trade").some((r) => r.id === "record:bis:1")).toBe(true);
    expect(filterPrimaryBriefByAxis(pool, "all").length).toBe(pool.length);
  });
});
