import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DSCA_DIRECT_URL,
  DSCA_MAX_ITEMS,
  buildFederalRegisterSearchUrl,
  formatUsdCompact,
  loadDscaFmsFeed,
  normalizePurchaserCountry,
  parseArmsSalesNoticeText,
  parseFederalRegisterSearch,
} from "./dscaFms";

/** 2026-11-20 연방관보 2026-23656 (Australia — Tomahawk Capability Development) 원문 발췌 */
const AUSTRALIA_NOTICE = `<html><head><title>Federal Register</title></head><body><pre>
[FR Doc No: 2026-23656]

DEPARTMENT OF DEFENSE

Office of the Secretary

[Transmittal No. 26-103]


Arms Sales Notification

SUPPLEMENTARY INFORMATION: This 36(b) arms sales notification is
published to fulfill the requirements of section 155 of Public Law 104-
164 dated July 21, 1996. The following is a copy of the attached 
Transmittal 26-103, Policy Justification, and Sensitivity of Technology.

    Dated: November 17, 2026.
Stephanie J. Bost,
Alternate OSD Federal Register Liaison Officer, Department of Defense.
Transmittal No. RSAT 26-103
Notice of Proposed Issuance of Letter of Offer Pursuant to Section 
36(b)(1) of the Arms Export Control Act, as amended
    (i) Prospective Purchaser: Government of Australia
    (ii) Total Estimated Value:

Major Defense Equipment*................  $ 0
Other...................................  $300 million
                                         -------------------------------
  TOTAL.................................  $300 million
 
    (iii) Description and Quantity or Quantities of Articles or 
Services under Consideration for Purchase:

Major Defense Equipment* (MDE):
    None
Non-MDE:
    The following non-MDE items will be included: Theater Mission 
Planning Center (TMPC) and associated communications systems; TMPC 
Mission Planning System (MPS); program management; training.

    (iv) Military Department: Navy (AT-P-FBT)
    (v) Prior Related Cases, if any: AT-P-LGJ
    (viii) Date Report Delivered to Congress: October 8, 2026

POLICY JUSTIFICATION

Australia--Tomahawk Capability Development

    The Government of Australia has requested to buy Theater Mission 
Planning Center (TMPC) and associated communications systems.
</pre></body></html>`;

/** 2026-11-20 연방관보 2026-23641 (Kingdom of Saudi Arabia — F-35) 금액 줄 발췌 */
const SAUDI_NOTICE = `<pre>
[Transmittal No. 26-69]

Notice of Proposed Issuance of Letter of Offer Pursuant to Section 
36(b)(1) of the Arms Export Control Act, as amended
    (i) Prospective Purchaser: Kingdom of Saudi Arabia
    (ii) Total Estimated Value:

Major Defense Equipment *................ $ 7.3 billion
Other.................................... $17.0 billion ------------------------------ Total............................... $24.3 billion

    (iii) Description and Quantity or Quantities of Articles or Services under Consideration for Purchase:
    (iv) Military Department: Air Force
    (viii) Date Report Delivered to Congress: September 17, 2026

POLICY JUSTIFICATION

Kingdom of Saudi Arabia--F-35 Lightning II Joint Strike Fighter
</pre>`;

/** 2026-11-20 연방관보 2026-23639 (Republic of Korea — 36(b)(5)(C) 기술 민감도 보고) 발췌 */
const KOREA_SENSITIVITY_NOTICE = `<pre>
[Transmittal No. 26-1J]

REPORT OF ENHANCEMENT OR UPGRADE OF SENSITIVITY OF TECHNOLOGY OR 
CAPABILITY (SEC. 36(B)(5)(C), AECA)

    (i) Prospective Purchaser: Republic of Korea
    (ii) Sec. 36(b)(1), AECA Transmittal No.: 19-48
    Date: July 29, 2019
    Implementing Agency: Air Force
    (iii) Description: On July 29, 2019, Congress was notified by 
congressional certification transmittal number 19-48 of the possible 
sale, under Section 36(b)(1) of the Arms Export Control Act, of 
Contractor Logistics Support; program management; training for pilots 
and maintenance personnel. The estimated 
total cost was $950 million. There was no Major Defense Equipment (MDE) 
associated with this sale.
    (iv) Military Department: Air Force
</pre>`;

function frSearchResponse(): Response {
  return new Response(
    JSON.stringify({
      count: 2,
      results: [
        {
          document_number: "2026-23656",
          title: "Arms Sales Notification",
          publication_date: "2026-11-20",
          html_url: "https://www.federalregister.gov/documents/2026/11/20/2026-23656/arms-sales-notification",
          raw_text_url: "https://www.federalregister.gov/documents/full_text/text/2026/11/20/2026-23656.txt",
        },
        {
          document_number: "2026-23639",
          title: "Arms Sales Notification",
          publication_date: "2026-11-20",
          html_url: "https://www.federalregister.gov/documents/2026/11/20/2026-23639/arms-sales-notification",
          raw_text_url: "https://www.federalregister.gov/documents/full_text/text/2026/11/20/2026-23639.txt",
        },
      ],
    }),
    { status: 200, headers: { "content-type": "application/json" } },
  );
}

const RAW_AUSTRALIA = "https://www.federalregister.gov/documents/full_text/text/2026/11/20/2026-23656.txt";
const RAW_KOREA = "https://www.federalregister.gov/documents/full_text/text/2026/11/20/2026-23639.txt";

function stubFeedFetch(options: { searchStatus?: number; rawFail?: boolean } = {}) {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    void init;
    const url = String(input);
    if (url === DSCA_DIRECT_URL) {
      return new Response("<HTML><HEAD><TITLE>Access Denied</TITLE></HEAD></HTML>", { status: 403 });
    }
    if (url.includes("federalregister.gov/api/v1/documents.json")) {
      if (options.searchStatus && options.searchStatus !== 200) {
        return new Response("upstream error", { status: options.searchStatus });
      }
      return frSearchResponse();
    }
    if (url === RAW_AUSTRALIA) {
      if (options.rawFail) return new Response("nope", { status: 500 });
      return new Response(AUSTRALIA_NOTICE, { status: 200 });
    }
    if (url === RAW_KOREA) {
      if (options.rawFail) return new Response("nope", { status: 500 });
      return new Response(KOREA_SENSITIVITY_NOTICE, { status: 200 });
    }
    return new Response("not found", { status: 404 });
  });
}

describe("parseArmsSalesNoticeText", () => {
  it("36(b)(1) 제안 통보에서 나라·무기·금액·의회 통보일·전달번호를 읽는다", () => {
    const parsed = parseArmsSalesNoticeText(AUSTRALIA_NOTICE);
    expect(parsed).toEqual({
      transmittalNo: "26-103",
      kind: "proposed",
      purchaser: "Government of Australia",
      country: "Australia",
      title: "Australia--Tomahawk Capability Development",
      system: "Tomahawk Capability Development",
      valueUsd: 300_000_000,
      valueText: "$300 million",
      congressNotified: "October 8, 2026",
      summary: "",
    });
  });

  it("총계가 billion 단위여도 정확히 읽는다", () => {
    const parsed = parseArmsSalesNoticeText(SAUDI_NOTICE);
    expect(parsed.transmittalNo).toBe("26-69");
    expect(parsed.kind).toBe("proposed");
    expect(parsed.purchaser).toBe("Kingdom of Saudi Arabia");
    expect(parsed.country).toBe("Saudi Arabia");
    expect(parsed.system).toBe("F-35 Lightning II Joint Strike Fighter");
    expect(parsed.valueUsd).toBe(24_300_000_000);
    expect(parsed.valueText).toBe("$24.3 billion");
    expect(parsed.congressNotified).toBe("September 17, 2026");
  });

  it("기술 민감도 보고는 전달번호·구매자·본문의 estimated total cost를 읽고 요약을 남긴다", () => {
    const parsed = parseArmsSalesNoticeText(KOREA_SENSITIVITY_NOTICE);
    expect(parsed.kind).toBe("sensitivity");
    expect(parsed.transmittalNo).toBe("26-1J");
    expect(parsed.purchaser).toBe("Republic of Korea");
    expect(parsed.country).toBe("Korea");
    expect(parsed.title).toBe("");
    expect(parsed.system).toBe("");
    expect(parsed.valueUsd).toBe(950_000_000);
    expect(parsed.valueText).toBe("$950 million");
    expect(parsed.congressNotified).toBe("");
    expect(parsed.summary).toContain("On July 29, 2019, Congress was notified");
    expect(parsed.summary.endsWith("…")).toBe(true);
    expect(parsed.summary.length).toBeLessThanOrEqual(220);
  });

  it("빈 본문이나 알아볼 수 없는 본문은 값을 지어내지 않고 비운다", () => {
    const parsed = parseArmsSalesNoticeText("<pre>nothing here</pre>");
    expect(parsed.transmittalNo).toBe("");
    expect(parsed.kind).toBe("other");
    expect(parsed.purchaser).toBe("");
    expect(parsed.country).toBe("");
    expect(parsed.title).toBe("");
    expect(parsed.valueUsd).toBeNull();
    expect(parsed.summary).toBe("");
  });
});

describe("normalizePurchaserCountry", () => {
  it("알려진 수식어만 떼고 나머지는 그대로 둔다", () => {
    expect(normalizePurchaserCountry("Government of Australia")).toBe("Australia");
    expect(normalizePurchaserCountry("Kingdom of Saudi Arabia")).toBe("Saudi Arabia");
    expect(normalizePurchaserCountry("Republic of Korea")).toBe("Korea");
    expect(normalizePurchaserCountry("Government of the Republic of Korea")).toBe("Korea");
    expect(normalizePurchaserCountry("Government of Japan.")).toBe("Japan");
    expect(normalizePurchaserCountry("Taipei Economic and Cultural Representative Office in the United States")).toBe(
      "Taipei Economic and Cultural Representative Office in the United States",
    );
  });
});

describe("formatUsdCompact", () => {
  it("금액을 짧게 적고 없으면 빈 문자열이다", () => {
    expect(formatUsdCompact(300_000_000)).toBe("$300M");
    expect(formatUsdCompact(2_680_000_000)).toBe("$2.68B");
    expect(formatUsdCompact(7_300_000_000)).toBe("$7.3B");
    expect(formatUsdCompact(425_000_000)).toBe("$425M");
    expect(formatUsdCompact(472_000)).toBe("$472K");
    expect(formatUsdCompact(0)).toBe("$0");
    expect(formatUsdCompact(null)).toBe("");
  });
});

describe("parseFederalRegisterSearch", () => {
  it("국방부 Arms Sales Notification만 남기고 주소를 확인한다", () => {
    const hits = parseFederalRegisterSearch({
      results: [
        {
          document_number: "2026-23656",
          title: "Arms Sales Notification",
          publication_date: "2026-11-20",
          html_url: "https://www.federalregister.gov/documents/2026/11/20/2026-23656/arms-sales-notification",
          raw_text_url: RAW_AUSTRALIA,
        },
        {
          document_number: "bad-title",
          title: "Arms Sales Notification; correction",
          publication_date: "2026-11-20",
          html_url: "https://www.federalregister.gov/documents/x",
          raw_text_url: RAW_AUSTRALIA,
        },
        {
          document_number: "bad-url",
          title: "Arms Sales Notification",
          publication_date: "2026-11-20",
          html_url: "https://evil.example/documents/x",
          raw_text_url: RAW_AUSTRALIA,
        },
      ],
    });
    // "correction" 제목도 같은 통보 문서라 살아 있지만, 주소가 연방관보가 아닌 행은 버린다
    expect(hits.map((h) => h.documentNumber)).toEqual(["2026-23656", "bad-title"]);
    expect(hits[0]).toEqual({
      documentNumber: "2026-23656",
      title: "Arms Sales Notification",
      publicationDate: "2026-11-20",
      htmlUrl: "https://www.federalregister.gov/documents/2026/11/20/2026-23656/arms-sales-notification",
      rawTextUrl: RAW_AUSTRALIA,
    });
  });

  it("최대 건수로 자르고, 형태가 어긋나면 빈 배열이다", () => {
    const many = Array.from({ length: DSCA_MAX_ITEMS + 4 }, (_, i) => ({
      document_number: `doc-${i}`,
      title: "Arms Sales Notification",
      publication_date: "2026-11-20",
      html_url: `https://www.federalregister.gov/documents/${i}`,
      raw_text_url: RAW_AUSTRALIA,
    }));
    expect(parseFederalRegisterSearch({ results: many })).toHaveLength(DSCA_MAX_ITEMS);
    expect(parseFederalRegisterSearch(null)).toEqual([]);
    expect(parseFederalRegisterSearch({ results: "x" })).toEqual([]);
  });

  it("검색 주소는 연방관보 API에 국방부 Arms Sales Notification 최신순을 묻는다", () => {
    const url = buildFederalRegisterSearchUrl();
    expect(url).toContain("federalregister.gov/api/v1/documents.json");
    expect(decodeURIComponent(url).replace(/\+/g, " ")).toContain('conditions[term]="Arms Sales Notification"');
    expect(decodeURIComponent(url)).toContain("conditions[agencies][]=defense-department");
    expect(url).toContain("order=newest");
  });
});

describe("loadDscaFmsFeed", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("dsca.mil 403을 기록하고 연방관보 통보 2건을 싣는다", async () => {
    const fn = stubFeedFetch();
    const feed = await loadDscaFmsFeed({ fetchImpl: fn as unknown as typeof fetch, pauseMs: 0 });
    expect(feed.ok).toBe(true);
    expect(feed.items).toHaveLength(2);
    expect(feed.items[0]).toMatchObject({
      id: "2026-23656",
      documentNumber: "2026-23656",
      kind: "proposed",
      country: "Australia",
      system: "Tomahawk Capability Development",
      valueUsd: 300_000_000,
      publishedDate: "2026-11-20",
      sourceUrl: "https://www.federalregister.gov/documents/2026/11/20/2026-23656/arms-sales-notification",
    });
    expect(feed.items[1]).toMatchObject({
      id: "2026-23639",
      kind: "sensitivity",
      country: "Korea",
      valueUsd: 950_000_000,
    });
    expect(feed.sources.find((s) => s.id === "dsca-direct")).toMatchObject({
      ok: false,
      httpStatus: 403,
      count: 0,
    });
    expect(feed.sources.find((s) => s.id === "federal-register")).toMatchObject({ ok: true, count: 2 });
    // 각 요청에 앱을 밝히는 User-Agent가 붙는다(연방관보는 앱 이름, dsca.mil 직접 확인은 브라우저 UA)
    for (const call of fn.mock.calls) {
      const url = String(call[0]);
      const init = call[1] as RequestInit | undefined;
      const headers = (init?.headers ?? {}) as Record<string, string>;
      if (url === DSCA_DIRECT_URL) {
        expect(headers["User-Agent"]).toContain("Mozilla/5.0");
      } else {
        expect(headers["User-Agent"]).toContain("CrossCheckGlobe/1.0");
      }
    }
  });

  it("연방관보 검색이 실패하면 ok:false와 빈 배열이다", async () => {
    const fn = stubFeedFetch({ searchStatus: 503 });
    const feed = await loadDscaFmsFeed({ fetchImpl: fn as unknown as typeof fetch, pauseMs: 0 });
    expect(feed.ok).toBe(false);
    expect(feed.items).toEqual([]);
    expect(feed.sources.find((s) => s.id === "federal-register")).toMatchObject({
      ok: false,
      note: "http_503",
    });
    expect(feed.sources.find((s) => s.id === "dsca-direct")?.httpStatus).toBe(403);
  });

  it("검색은 됐지만 본문을 하나도 못 읽으면 ok:false다 — 빈 껍데기를 성공으로 내보내지 않는다", async () => {
    const fn = stubFeedFetch({ rawFail: true });
    const feed = await loadDscaFmsFeed({ fetchImpl: fn as unknown as typeof fetch, pauseMs: 0 });
    expect(feed.ok).toBe(false);
    expect(feed.items).toEqual([]);
    expect(feed.sources.find((s) => s.id === "federal-register")?.ok).toBe(false);
  });
});
