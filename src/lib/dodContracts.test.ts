import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildUsaspendingRequest,
  contractAwardDateFromTitle,
  DOD_CONTRACTS_GUARD_NOTE,
  extractContractor,
  loadDodContractsFeed,
  loadSamGovOpportunities,
  loadUsaspendingDodContracts,
  parseAwardAmount,
  parseDodAwardParagraph,
  parseDodContractArticleHtml,
  parseDodContractsRss,
  parseSamGovOpportunities,
  parseUsaspendingAwards,
  selectTopDodAwards,
  USASPENDING_SEARCH_URL,
  usaspendingAwardToDodContractAward,
  usaspendingWindow,
  type DodContractAward,
} from "./dodContracts";

/* 2026-12-19 라이브 응답에서 가져온 구조 */
const RSS_XML = `<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/"><channel>
  <title>Contracts - U.S. Dept. of War</title>
  <item>
    <title>Contracts for Dec. 18, 2026</title>
    <link>https://www.war.gov/News/Contracts/Contract/Article/4681998/contracts-for-dec-18-2026/</link>
    <description>Today's Department of War contracts valued at $7.5 million or more are now live on War.gov.</description>
    <pubDate>Fri, 18 Dec 2026 22:00:09 GMT</pubDate>
  </item>
  <item>
    <title>Contracts for Dec. 17, 2026</title>
    <link>https://www.defense.gov/News/Contracts/Contract/Article/4680880/contracts-for-dec-17-2026/</link>
    <description>Today's Department of War contracts valued at $7.5 million or more are now live on War.gov.</description>
    <pubDate>Thu, 17 Dec 2026 22:06:11 GMT</pubDate>
  </item>
  <item>
    <title>Not a contract page</title>
    <link>https://www.war.gov/News/Releases/Release/Article/4679776/something/</link>
    <pubDate>Thu, 17 Dec 2026 19:18:00 GMT</pubDate>
  </item>
</channel></rss>`;

const ARTICLE_HTML = `<html><body><main>
  <h1>Contracts for Dec. 18, 2026</h1>
  <div class="body">
    <p style="text-align: center;"><strong>ARMY</strong></p>
    <p>BrainGu LLC, Grand Rapids, Michigan (W519TC-27-D-A024); Nutanix, San Jose, California (W519TC-27-D-A027); and RedHat, McLean, Virginia (W519TC-27-D-A029), will compete for each order of the $820,000,000 firm-fixed-price, indefinite-delivery/indefinite-quantity contract to provide commercially available virtualization solutions for enterprise hosting environments. Bids were solicited via the internet with seven received.</p>
    <p>The Boeing Co., Mesa, Arizona, was awarded a $255,000,000 modification (P00003) to contract (W58RGZ-26-C-0002) for six remanufactured Apache attack helicopters. The modification brings the total cumulative face value of the contract to $4,685,369,804.</p>
    <p style="text-align: center;"><strong>AIR FORCE</strong></p>
    <p>HRL Laboratories, LLC, Malibu, California (HQ072727DE001), Cactus Materials Inc., Tempe, Arizona (HQ072727DE002), Intel Federal LLC, Fairfax, Virginia (HQ072727DE003), Polar Semiconductor, LLC, Minneapolis, Minnesota (HQ072727DE005), Skywater Technology Foundry Inc., Bloomington, Minnesota (HQ072727DE006), and Anderon LLC, Albany, New York (HQ072727DE008) are each being awarded a firm-fixed-price indefinite-delivery/indefinite-quantity contract. These contracts have a base ordering period of five years and a programmatic ceiling of $500,000,000. The Rapid Assured Access contracts procure domestic commercial semiconductor foundry technologies, prototyping, and associated engineering and production services for the Trusted Access Program Office.</p>
    <p>Lockheed Martin Corp., Lockheed Martin Aeronautics Co., Fort Worth, Texas, is awarded a $276,300,000 modification (P00013) to previously awarded fixed-price incentive (firm target) contract (N0001925C0070). This modification adds scope to procure long-lead materials, parts, and components in support of the production of 33 F-35 Lightning II aircraft in Lots 20 and 22 for the Marine Corps and Foreign Military Sales customers.</p>
    <p style="text-align: center;"><strong>NAVY</strong></p>
    <p>QTC Medical Services, Inc., doing business as Leidos QTC Health Services, San Antonio, Texas, was awarded an $81,782,072 modification (P00001) to a previously awarded indefinite-delivery indefinite quantity contract (HT001126DE005) for Reserve Health Readiness Program services.</p>
    <p>*Small business<br>
    **Women-owned small business in historically underutilized business zone<br>
    ***Mandatory Source</p>
  </div>
</main></body></html>`;

function jsonless(text: string, status = 200): Response {
  return new Response(text, { status, headers: { "content-type": "text/xml" } });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("국방부 일일 계약 RSS 파서", () => {
  it("Contracts RSS 항목만 읽고 날짜·기사번호·주소를 뽑는다", () => {
    const days = parseDodContractsRss(RSS_XML);
    expect(days).toHaveLength(2);
    expect(days[0]).toMatchObject({
      articleId: "4681998",
      title: "Contracts for Dec. 18, 2026",
      awardDate: "2026-12-18",
      publishedAt: "2026-12-18T22:00:09.000Z",
    });
    expect(days[1]!.url).toBe(
      "https://www.defense.gov/News/Contracts/Contract/Article/4680880/contracts-for-dec-17-2026/",
    );
    expect(days[1]!.awardDate).toBe("2026-12-17");
  });

  it("제목 날짜를 못 읽으면 넘겨받은 ISO 날짜로 떨어진다", () => {
    expect(contractAwardDateFromTitle("Contracts for Dec. 18, 2026")).toBe("2026-12-18");
    expect(contractAwardDateFromTitle("Other title", "2026-12-01T10:00:00.000Z")).toBe("2026-12-01");
    expect(parseDodContractsRss("<rss></rss>")).toEqual([]);
  });
});

describe("국방부 계약 기사 본문 파서", () => {
  it("div.body 안의 계약 문단만 소단위와 함께 뽑고 각주는 뺀다", () => {
    const paragraphs = parseDodContractArticleHtml(ARTICLE_HTML);
    expect(paragraphs).toHaveLength(5);
    expect(paragraphs.map((p) => p.component)).toEqual([
      "ARMY",
      "ARMY",
      "AIR FORCE",
      "AIR FORCE",
      "NAVY",
    ]);
    expect(paragraphs[0]!.text).toContain("BrainGu LLC");
    expect(paragraphs.some((p) => p.text.includes("Small business"))).toBe(false);
  });

  it("본문 div가 없으면 빈 배열이다", () => {
    expect(parseDodContractArticleHtml("<html><body><p>no body</p></body></html>")).toEqual([]);
    expect(parseDodContractArticleHtml("")).toEqual([]);
  });
});

describe("계약 문단에서 업체·금액·무기 체계 읽기", () => {
  it("세미콜론으로 이은 여러 업체와 금액을 읽는다", () => {
    const paragraphs = parseDodContractArticleHtml(ARTICLE_HTML);
    const brainGu = parseDodAwardParagraph("ARMY", paragraphs[0]!.text);
    expect(brainGu.contractor).toBe("BrainGu LLC, Nutanix, RedHat");
    expect(brainGu.contractorCount).toBe(3);
    expect(brainGu.amountUsd).toBe(820_000_000);
    expect(brainGu.amountText).toBe("$820,000,000");
    expect(brainGu.urgent).toBe(true);
  });

  it("아파치 헬기 계약은 업체 이름과 무기 낱말을 붙잡는다", () => {
    const paragraphs = parseDodContractArticleHtml(ARTICLE_HTML);
    const boeing = parseDodAwardParagraph("ARMY", paragraphs[1]!.text);
    expect(boeing.contractor).toBe("The Boeing Co.");
    expect(boeing.amountUsd).toBe(255_000_000);
    expect(boeing.systemKeywords).toContain("helicopter");
    expect(boeing.urgent).toBe(true);
  });

  it("괄호 계약번호가 여럿인 줄나열 업체는 수를 어림한다", () => {
    const paragraphs = parseDodContractArticleHtml(ARTICLE_HTML);
    const hrl = parseDodAwardParagraph("AIR FORCE", paragraphs[2]!.text);
    expect(hrl.contractor).toBe("HRL Laboratories, LLC +5");
    expect(hrl.contractorCount).toBe(6);
    expect(hrl.amountUsd).toBe(500_000_000);
    expect(hrl.systemKeywords).toContain("microelectronics");
  });

  it("F-35 계약은 업체·금액·기종 낱말을 읽는다", () => {
    const paragraphs = parseDodContractArticleHtml(ARTICLE_HTML);
    const f35 = parseDodAwardParagraph("AIR FORCE", paragraphs[3]!.text);
    expect(f35.contractor).toBe("Lockheed Martin Corp.");
    expect(f35.amountUsd).toBe(276_300_000);
    expect(f35.systemKeywords).toContain("F-35");
    expect(f35.urgent).toBe(true);
  });

  it("의료·행정 계약은 무기 낱말이 없고 금액이 기준 아래면 급하지 않다", () => {
    const paragraphs = parseDodContractArticleHtml(ARTICLE_HTML);
    const qtc = parseDodAwardParagraph("NAVY", paragraphs[4]!.text);
    expect(qtc.contractor).toBe("QTC Medical Services, Inc.");
    expect(qtc.amountUsd).toBe(81_782_072);
    expect(qtc.urgent).toBe(false);
  });

  it("금액이 없거나 억 단위 표기여도 숫자로 바꾼다", () => {
    expect(parseAwardAmount("no money here")).toEqual({ usd: null, text: "" });
    expect(parseAwardAmount("a $4.5 billion program")).toEqual({ usd: 4_500_000_000, text: "$4.5 billion" });
    expect(extractContractor("")).toEqual({ contractor: "", count: 0 });
  });
});

function sampleAward(over: Partial<DodContractAward> = {}): DodContractAward {
  return {
    id: "4681998:1",
    articleId: "4681998",
    articleTitle: "Contracts for Dec. 18, 2026",
    articleUrl: "https://www.war.gov/News/Contracts/Contract/Article/4681998/contracts-for-dec-18-2026/",
    publishedAt: "2026-12-18T22:00:09.000Z",
    awardDate: "2026-12-18",
    component: "ARMY",
    contractor: "Google Public Sector LLC",
    contractorCount: 1,
    amountUsd: 395_930_000,
    amountText: "$395,930,000",
    text: "Google Public Sector LLC, Reston, Virginia, was awarded a $395,930,000 modification.",
    systemKeywords: [],
    urgent: true,
    ...over,
  };
}

describe("국방부 계약 피드 로더", () => {
  it("RSS와 본문이 열리면 계약 항목을 급한 순·금액 순으로 돌려준다", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("RSS.ashx")) return jsonless(RSS_XML);
        if (url.includes("/Article/4681998/")) return new Response(ARTICLE_HTML, { status: 200 });
        return new Response("denied", { status: 403 });
      }),
    );
    const feed = await loadDodContractsFeed(new Date("2026-12-19T03:00:00.000Z"));
    expect(feed.ok).toBe(true);
    expect(feed.articleStatus).toBe("ok");
    expect(feed.days).toHaveLength(2);
    expect(feed.items.length).toBeGreaterThan(3);
    expect(feed.items[0]!.articleId).toBe("4681998");
    expect(feed.items.every((a) => a.articleTitle === "Contracts for Dec. 18, 2026")).toBe(true);
    const status = Object.fromEntries(feed.sources.map((s) => [s.id, s]));
    expect(status["war-contracts-rss"]).toMatchObject({ ok: true, count: 2 });
    expect(status["war-contracts-article"]).toMatchObject({ ok: true });
  });

  it("본문 기사가 403이면 일자 공고만 남기고 blocked로 표시한다", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("RSS.ashx")) return jsonless(RSS_XML);
        return new Response("Access Denied", { status: 403 });
      }),
    );
    const feed = await loadDodContractsFeed();
    expect(feed.ok).toBe(true);
    expect(feed.items).toEqual([]);
    expect(feed.days).toHaveLength(2);
    expect(feed.articleStatus).toBe("blocked");
    const status = Object.fromEntries(feed.sources.map((s) => [s.id, s]));
    expect(status["war-contracts-article"]).toMatchObject({ ok: false, httpStatus: 403 });
    expect(status["war-contracts-article"]!.note).toContain("403");
  });

  it("RSS까지 실패하면 ok:false와 빈 목록이다", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("down", { status: 503 })));
    const feed = await loadDodContractsFeed();
    expect(feed.ok).toBe(false);
    expect(feed.items).toEqual([]);
    expect(feed.days).toEqual([]);
    expect(feed.articleStatus).toBe("none");
    expect(feed.sources[0]).toMatchObject({ id: "war-contracts-rss", ok: false, httpStatus: 503 });
  });

  it("상위 항목은 급한 것 → 금액 큰 것 순이다", () => {
    const rows = [
      sampleAward({ id: "a", urgent: false, amountUsd: 900_000_000 }),
      sampleAward({ id: "b", urgent: true, amountUsd: 10_000_000 }),
      sampleAward({ id: "c", urgent: true, amountUsd: 500_000_000 }),
    ];
    expect(selectTopDodAwards(rows, 2).map((r) => r.id)).toEqual(["c", "b"]);
  });
});

/* 2026-12-24 라이브 응답에서 가져온 구조 — USAspending spending_by_award 미 국방부 신규 대형 계약 */
const USASPENDING_RESULTS = {
  spending_level: "awards",
  limit: 25,
  results: [
    {
      internal_id: 190376998,
      "Award ID": "N0001926F1211",
      "Recipient Name": "BAE SYSTEMS INFORMATION & ELECTRONIC SYSTEMS INTEGRATION INC",
      "Award Amount": 336_919_000,
      "Awarding Agency": "Department of Defense",
      "Awarding Sub Agency": "Department of the Navy",
      "Contract Award Type": "DELIVERY ORDER",
      "Start Date": "2026-09-23",
      "End Date": "2028-11-30",
      "Base Obligation Date": "2026-09-23",
      Description: "REFERENCE SECTION A, FRP-15 SUMMARY",
      generated_internal_id: "CONT_AWD_N0001926F1211_9700_N0001925D0018_9700",
      NAICS: { code: "336414", description: "GUIDED MISSILE AND SPACE VEHICLE MANUFACTURING" },
      PSC: { code: "1420", description: "GUIDED MISSILE COMPONENTS" },
    },
    {
      internal_id: 190376142,
      "Award ID": "FA821326FB050",
      "Recipient Name": "THE BOEING COMPANY",
      "Award Amount": 234_392_810,
      "Awarding Sub Agency": "Department of the Air Force",
      "Contract Award Type": "DELIVERY ORDER",
      "Start Date": "2026-09-23",
      "End Date": "2029-02-28",
      "Base Obligation Date": "2026-09-23",
      Description: "USAF AND USN JDAM LOT 31",
      generated_internal_id: "CONT_AWD_FA821326FB050_9700_FA821324DB002_9700",
      PSC: { code: "1325", description: "BOMBS" },
    },
    // generated_internal_id 가 없는 행은 원문 주소를 만들 수 없어 버린다
    { internal_id: 1, "Award ID": "BAD", "Recipient Name": "NO URL", "Award Amount": 99_000_000 },
  ],
  page_metadata: { page: 1, hasNext: true },
};

const SAM_GOV_RESPONSE = {
  totalRecords: 2,
  limit: 25,
  offset: 0,
  opportunitiesData: [
    {
      noticeId: "abc123notice",
      title: "Guided Missile Interceptor Production and Integration",
      solicitationNumber: "N00019-26-R-0001",
      fullParentPathName: "DEPT OF DEFENSE.DEPT OF THE NAVY.NAVAIR",
      postedDate: "2026-12-20 10:00:00",
      reponseDeadLine: "2026-12-31 17:00:00",
      type: "Solicitation",
      classificationCode: "1410",
      naicsCode: "336414",
      uiLink: "https://sam.gov/opp/abc123notice/view",
    },
    {
      noticeId: "def456notice",
      title: "Cafeteria and janitorial services for base offices",
      solicitationNumber: "W91-26-R-0002",
      fullParentPathName: "DEPT OF DEFENSE.DEPT OF THE ARMY",
      postedDate: "2026-12-19 09:00:00",
      classificationCode: "S201",
      naicsCode: "722310",
    },
  ],
};

describe("USAspending.gov DoD 조달 계약", () => {
  it("요청 본문은 미 국방부·신규 계약·5천만 달러 이상·국방 PSC·기준 의무일 최신순이다", () => {
    const body = buildUsaspendingRequest(new Date("2026-12-24T01:40:00.000Z"), 30);
    expect(body.filters.award_type_codes).toEqual(["A", "B", "C", "D"]);
    expect(body.filters.agencies).toEqual([{ type: "awarding", tier: "toptier", name: "Department of Defense" }]);
    expect(body.filters.time_period).toEqual([
      { start_date: "2026-11-24", end_date: "2026-12-24", date_type: "new_awards_only" },
    ]);
    expect(body.filters.award_amounts).toEqual([{ lower_bound: 50_000_000 }]);
    expect(body.filters.psc_codes.require).toContainEqual(["Product", "14"]);
    expect(body.filters.psc_codes.require).toContainEqual(["Product", "19"]);
    expect(body.filters.psc_codes.require).toContainEqual(["Product", "58"]);
    expect(body.fields).toContain("generated_internal_id");
    expect(body.fields).toContain("Base Obligation Date");
    expect(body.sort).toBe("Base Obligation Date");
    expect(body.order).toBe("desc");
    expect(body.subawards).toBe(false);
    expect(usaspendingWindow(new Date("2026-12-24T01:40:00.000Z"), 30)).toEqual({
      startDate: "2026-11-24",
      endDate: "2026-12-24",
    });
  });

  it("응답의 금액·수주사·기준일·설명·PSC와 원문 주소를 있는 그대로 읽는다", () => {
    const awards = parseUsaspendingAwards(USASPENDING_RESULTS);
    expect(awards).toHaveLength(2);
    expect(awards[0]).toMatchObject({
      id: "190376998",
      awardId: "N0001926F1211",
      recipientName: "BAE SYSTEMS INFORMATION & ELECTRONIC SYSTEMS INTEGRATION INC",
      amountUsd: 336_919_000,
      awardingSubAgency: "Department of the Navy",
      contractAwardType: "DELIVERY ORDER",
      baseObligationDate: "2026-09-23",
      description: "REFERENCE SECTION A, FRP-15 SUMMARY",
      pscCode: "1420",
      pscDescription: "GUIDED MISSILE COMPONENTS",
      naicsCode: "336414",
      url: "https://www.usaspending.gov/award/CONT_AWD_N0001926F1211_9700_N0001925D0018_9700",
      urgent: true,
    });
    // 대문자 수주사 이름도 상장 방산주 티커로 잇는다
    expect(awards[0]!.tickers).toEqual(["BAESY"]);
    // 설명이 일반적이어도 공식 PSC 분류(GUIDED MISSILE COMPONENTS)에서 체계 낱말을 읽는다
    expect(awards[0]!.systemKeywords).toContain("missile");
    expect(awards[1]).toMatchObject({
      awardId: "FA821326FB050",
      tickers: ["BA"],
      pscCode: "1325",
    });
    expect(awards[1]!.systemKeywords).toContain("munitions");
    expect(parseUsaspendingAwards({ results: "nope" })).toEqual([]);
    expect(parseUsaspendingAwards(null)).toEqual([]);
  });

  it("USAspending 계약을 기존 war.gov 계약 항목과 같은 모양으로 옮긴다", () => {
    const award = parseUsaspendingAwards(USASPENDING_RESULTS)[0]!;
    const mapped = usaspendingAwardToDodContractAward(award);
    expect(mapped).toMatchObject({
      id: "usaspending-N0001926F1211-190376998:1",
      articleId: "usaspending-N0001926F1211-190376998",
      articleTitle: "USAspending.gov — N0001926F1211",
      articleUrl: "https://www.usaspending.gov/award/CONT_AWD_N0001926F1211_9700_N0001925D0018_9700",
      publishedAt: "2026-09-23T00:00:00.000Z",
      awardDate: "2026-09-23",
      component: "Department of the Navy",
      contractor: "BAE SYSTEMS INFORMATION & ELECTRONIC SYSTEMS INTEGRATION INC",
      contractorCount: 1,
      amountUsd: 336_919_000,
      amountText: "$336,919,000",
      sourceKind: "usaspending",
      awardId: "N0001926F1211",
      pscCode: "1420",
    });
  });

  it("30일 창이 비면 90 → 180일로 넓히고 실제로 읽은 창을 남긴다", async () => {
    const empty = () => new Response(JSON.stringify({ results: [] }), { status: 200 });
    const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input) !== USASPENDING_SEARCH_URL) return new Response("no", { status: 404 });
      const body = JSON.parse(String(init?.body ?? "{}")) as {
        filters: { time_period: Array<{ start_date: string }> };
      };
      // 첫 두 창(30·90일)은 비어 있고 180일 창에서 결과가 나온다
      if (body.filters.time_period[0]!.start_date === "2026-06-27") {
        return new Response(JSON.stringify(USASPENDING_RESULTS), { status: 200 });
      }
      return empty();
    });
    vi.stubGlobal("fetch", fn);
    const out = await loadUsaspendingDodContracts(new Date("2026-12-24T01:40:00.000Z"));
    expect(fn).toHaveBeenCalledTimes(3);
    expect(out.awards).toHaveLength(2);
    expect(out.status).toMatchObject({
      available: true,
      ok: true,
      count: 2,
      windowDays: 180,
      windowStart: "2026-06-27",
      windowEnd: "2026-12-24",
      widened: true,
    });
    expect(out.status.note).toContain("180일");
  });

  it("USAspending이 실패하면 그 창의 HTTP 상태만 남기고 빈 목록이다", async () => {
    const fn = vi.fn(async () => new Response("upstream", { status: 503 }));
    vi.stubGlobal("fetch", fn);
    const out = await loadUsaspendingDodContracts(new Date("2026-12-24T01:40:00.000Z"));
    expect(fn).toHaveBeenCalledTimes(1);
    expect(out.awards).toEqual([]);
    expect(out.status).toMatchObject({ available: true, ok: false, count: 0, httpStatus: 503, error: "HTTP 503" });
  });
});

describe("SAM.gov 미 국방부 입찰 공고(선택 키)", () => {
  it("API 키가 없으면 요청하지 않고 available:false·api_key_missing만 적는다", async () => {
    const fn = vi.fn();
    vi.stubGlobal("fetch", fn);
    const state = await loadSamGovOpportunities(new Date("2026-12-24T01:40:00.000Z"), "");
    expect(fn).not.toHaveBeenCalled();
    expect(state).toMatchObject({ available: false, ok: false, reason: "api_key_missing", count: 0, items: [] });
  });

  it("키가 있으면 최근 14일·미 국방부로 묻고, PSC·체계 낱말이 닿는 공고만 남긴다", async () => {
    const fn = vi.fn(async (input: RequestInfo | URL) => {
      expect(String(input)).toContain("https://api.sam.gov/opportunities/v2/search?");
      return new Response(JSON.stringify(SAM_GOV_RESPONSE), { status: 200 });
    });
    vi.stubGlobal("fetch", fn);
    const state = await loadSamGovOpportunities(new Date("2026-12-24T01:40:00.000Z"), "TEST_KEY");
    const called = String(fn.mock.calls[0]![0]);
    expect(called).toContain("api_key=TEST_KEY");
    expect(called).toContain("postedFrom=12%2F10%2F2026");
    expect(called).toContain("postedTo=12%2F24%2F2026");
    expect(called).toContain("organizationName=Department+of+Defense");
    expect(called).toContain("limit=25");
    expect(state.available).toBe(true);
    expect(state.ok).toBe(true);
    expect(state.count).toBe(1);
    expect(state.items[0]).toMatchObject({
      noticeId: "abc123notice",
      title: "Guided Missile Interceptor Production and Integration",
      solicitationNumber: "N00019-26-R-0001",
      postedDate: "2026-12-20",
      responseDeadline: "2026-12-31",
      classificationCode: "1410",
      url: "https://sam.gov/opp/abc123notice/view",
    });
    expect(state.items[0]!.systemKeywords).toContain("missile");
    // 식당·청소 용역 공고는 남기지 않는다
    expect(state.items.some((item) => item.noticeId === "def456notice")).toBe(false);
    expect(parseSamGovOpportunities({ opportunitiesData: [] })).toEqual([]);
  });

  it("SAM.gov가 오류를 주면 available:true·ok:false·http_error로 적는다", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("forbidden", { status: 403 })));
    const state = await loadSamGovOpportunities(new Date("2026-12-24T01:40:00.000Z"), "TEST_KEY");
    expect(state).toMatchObject({ available: true, ok: false, reason: "http_error", httpStatus: 403, count: 0, items: [] });
  });
});

describe("USAspending·war.gov 합쳐진 피드", () => {
  it("두 계약 출처를 합치고 USAspending 상태·SAM.gov 비활성·가드 문구를 싣는다", async () => {
    const prevKey = process.env.SAM_GOV_API_KEY;
    delete process.env.SAM_GOV_API_KEY;
    try {
      vi.stubGlobal(
        "fetch",
        vi.fn(async (input: RequestInfo | URL) => {
          const url = String(input);
          if (url === USASPENDING_SEARCH_URL) return new Response(JSON.stringify(USASPENDING_RESULTS), { status: 200 });
          if (url.includes("RSS.ashx")) return jsonless(RSS_XML);
          if (url.includes("/Article/4681998/")) return new Response(ARTICLE_HTML, { status: 200 });
          return new Response("denied", { status: 403 });
        }),
      );
      const feed = await loadDodContractsFeed(new Date("2026-12-24T01:40:00.000Z"));
      expect(feed.ok).toBe(true);
      expect(feed.items.some((a) => a.sourceKind === "usaspending" && a.articleUrl.startsWith("https://www.usaspending.gov/award/"))).toBe(true);
      expect(feed.items.some((a) => a.articleId === "4681998")).toBe(true);
      expect(feed.usaspending).toMatchObject({ available: true, ok: true, count: 2, windowDays: 30, widened: false });
      expect(feed.samGov).toMatchObject({ available: false, reason: "api_key_missing" });
      expect(feed.guardNote.ko).toBe("동시간대 확인된 계약 공시 · 원인 단정 아님");
      expect(feed.guardNote).toEqual(DOD_CONTRACTS_GUARD_NOTE);
      const status = Object.fromEntries(feed.sources.map((s) => [s.id, s]));
      expect(status["usaspending-awards"]).toMatchObject({ ok: true, count: 2 });
      expect(status["war-contracts-rss"]).toMatchObject({ ok: true });
    } finally {
      if (prevKey === undefined) delete process.env.SAM_GOV_API_KEY;
      else process.env.SAM_GOV_API_KEY = prevKey;
    }
  });

  it("war.gov RSS가 죽어도 USAspending이 살아 있으면 ok:true와 계약 목록을 준다", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        if (String(input) === USASPENDING_SEARCH_URL) {
          return new Response(JSON.stringify(USASPENDING_RESULTS), { status: 200 });
        }
        return new Response("down", { status: 503 });
      }),
    );
    const feed = await loadDodContractsFeed(new Date("2026-12-24T01:40:00.000Z"));
    expect(feed.ok).toBe(true);
    expect(feed.days).toEqual([]);
    expect(feed.articleStatus).toBe("none");
    expect(feed.items).toHaveLength(2);
    expect(feed.items.every((a) => a.sourceKind === "usaspending")).toBe(true);
    expect(feed.sources.find((s) => s.id === "war-contracts-rss")).toMatchObject({ ok: false, httpStatus: 503 });
  });
});
