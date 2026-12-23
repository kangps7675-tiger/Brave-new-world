import { beforeEach, describe, expect, it, vi } from "vitest";
import { dscaFmsToOfficialRecord, secFilingToOfficialRecord } from "./filingA4";
import {
  closeFilingA4,
  getFilingA4State,
  openFilingA4,
  resetFilingA4,
  subscribeFilingA4,
} from "./filingA4Store";
import type { SecFilingItem } from "./secFilings";
import type { DscaFmsItem } from "./dscaFms";

const SEC_ITEM: SecFilingItem = {
  id: "0001628280-26-066780",
  ticker: "LMT",
  company: "Lockheed Martin",
  sector: "defense",
  form: "8-K",
  filingDate: "2026-10-22",
  reportDate: "2026-10-22",
  acceptanceDateTime: "2026-10-22T16:05:00.000Z",
  accessionNumber: "0001628280-26-066780",
  items: ["2.02", "9.01"],
  primaryDocument: "lmt-20261022.htm",
  documentUrl: "https://www.sec.gov/Archives/edgar/data/936468/000162828026066780/lmt-20261022.htm",
  filingIndexUrl:
    "https://www.sec.gov/Archives/edgar/data/936468/000162828026066780/0001628280-26-066780-index.htm",
};

const DSCA_ITEM: DscaFmsItem = {
  id: "2026-23656",
  documentNumber: "2026-23656",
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
  publishedDate: "2026-11-20",
  sourceUrl:
    "https://www.federalregister.gov/documents/2026/11/20/2026-23656/arms-sales-notification",
};

describe("secFilingToOfficialRecord", () => {
  it("미 상장사 긴급공시(8-K)를 A4 원문 레코드로 옮긴다 — 기관·출처·문서번호·날짜·제목·요약·원문 주소", () => {
    const record = secFilingToOfficialRecord(SEC_ITEM);
    expect(record).toMatchObject({
      id: "sec:0001628280-26-066780",
      docNumber: "0001628280-26-066780",
      agency: "U.S. Securities and Exchange Commission (SEC) · LMT",
      source: "US Corporate Filings (8-K)",
      sourceId: "sec",
      publishedAt: "2026-10-22",
      tier: 1,
      importanceTier: 1,
      title: "LMT 8-K — 2.02 Results; 9.01 Statements/exhibits",
      sourceUrl: SEC_ITEM.documentUrl,
      countries: [],
      matchedKeywords: ["8-K", "2.02", "9.01"],
    });
    expect(record.summary).toContain("Lockheed Martin (LMT) Form 8-K filed 2026-10-22");
    expect(record.summary).toContain("Items: 2.02 Results; 9.01 Statements/exhibits.");
  });

  it("6-K처럼 항목이 없으면 Exhibit filing으로 적는다", () => {
    const record = secFilingToOfficialRecord({
      ...SEC_ITEM,
      ticker: "TSM",
      company: "TSMC",
      form: "6-K",
      items: [],
      accessionNumber: "0001046179-26-000878",
      documentUrl: "https://www.sec.gov/Archives/edgar/data/1046179/000104617926000878/a20261217.htm",
    });
    expect(record.agency).toBe("U.S. Securities and Exchange Commission (SEC) · TSM");
    expect(record.source).toBe("US Corporate Filings (6-K)");
    expect(record.title).toBe("TSM 6-K — Exhibit filing");
    expect(record.summary).toContain("6-K exhibit filing.");
  });
});

describe("dscaFmsToOfficialRecord", () => {
  it("무기수출 제안 공고를 A4 원문 레코드로 옮긴다", () => {
    const record = dscaFmsToOfficialRecord(DSCA_ITEM);
    expect(record).toMatchObject({
      id: "dsca:2026-23656",
      docNumber: "2026-23656",
      agency: "U.S. Defense Security Cooperation Agency (DSCA)",
      source: "US Arms Sales Notices",
      sourceId: "dsca",
      publishedAt: "2026-11-20",
      tier: 1,
      title: "Australia — Tomahawk Capability Development",
      sourceUrl: DSCA_ITEM.sourceUrl,
      excerpt: "",
      matchedKeywords: ["DSCA", "FMS", "Transmittal 26-103"],
    });
    expect(record.summary).toContain("36(b)(1) proposed arms sale notification.");
    expect(record.summary).toContain("Prospective purchaser: Government of Australia.");
    expect(record.summary).toContain("Total estimated value: $300 million.");
    expect(record.summary).toContain("Report delivered to Congress: October 8, 2026.");
    expect(record.summary).toContain("Transmittal No. 26-103.");
  });

  it("기술 민감도 보고는 제목·요약·발췌를 사실대로 채운다", () => {
    const record = dscaFmsToOfficialRecord({
      ...DSCA_ITEM,
      id: "2026-23639",
      documentNumber: "2026-23639",
      transmittalNo: "26-1J",
      kind: "sensitivity",
      purchaser: "Republic of Korea",
      country: "Korea",
      title: "",
      system: "",
      valueUsd: 950_000_000,
      valueText: "$950 million",
      congressNotified: "",
      summary: "On July 29, 2019, Congress was notified of the possible sale.",
    });
    expect(record.title).toBe("Korea — Sensitivity of technology update");
    expect(record.summary).toContain("Sensitivity of technology or capability update.");
    expect(record.summary).toContain("Total estimated value: $950 million.");
    expect(record.summary).not.toContain("Report delivered to Congress");
    expect(record.excerpt).toBe("On July 29, 2019, Congress was notified of the possible sale.");
  });

  it("금액을 못 읽으면 금액 문구를 넣지 않는다 — 0으로 채우지 않는다", () => {
    const record = dscaFmsToOfficialRecord({ ...DSCA_ITEM, valueUsd: null, valueText: "" });
    expect(record.summary).not.toContain("Total estimated value");
  });
});

describe("filingA4Store", () => {
  beforeEach(() => {
    resetFilingA4();
  });

  it("레코드를 싣고 구독자에게 알린다", () => {
    const listener = vi.fn();
    const off = subscribeFilingA4(listener);
    const record = secFilingToOfficialRecord(SEC_ITEM);
    openFilingA4(record, 1_000);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(getFilingA4State()).toMatchObject({ at: 1_000, records: [record] });
    off();
    closeFilingA4();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(getFilingA4State()).toBeNull();
  });

  it("원문 주소가 없는 레코드는 열지 않는다", () => {
    openFilingA4({ ...secFilingToOfficialRecord(SEC_ITEM), sourceUrl: "" });
    expect(getFilingA4State()).toBeNull();
  });

  it("닫을 때 비어 있으면 구독자를 부르지 않는다", () => {
    const listener = vi.fn();
    subscribeFilingA4(listener);
    closeFilingA4();
    expect(listener).not.toHaveBeenCalled();
  });
});
