import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it } from "vitest";
import { FilingA4Host } from "./FilingA4Host";
import { closeFilingA4, openFilingA4, resetFilingA4 } from "@/lib/filingA4Store";
import { dscaFmsToOfficialRecord, secFilingToOfficialRecord } from "@/lib/filingA4";
import type { SecFilingItem } from "@/lib/secFilings";
import type { DscaFmsItem } from "@/lib/dscaFms";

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

function render(lang: "ko" | "en"): string {
  return renderToStaticMarkup(createElement(FilingA4Host, { lang }));
}

describe("FilingA4Host", () => {
  beforeEach(() => {
    resetFilingA4();
  });

  it("열린 레코드가 없으면 아무것도 그리지 않는다", () => {
    expect(render("ko")).toBe("");
  });

  it("미 상장사 긴급공시 레코드를 양피지 A4 전보 창으로 띄우고 원문 링크를 단다", () => {
    openFilingA4(secFilingToOfficialRecord(SEC_ITEM));
    const html = render("ko");
    expect(html).toContain("data-official-record-a4");
    expect(html).toContain("data-a4-doc-number=\"0001628280-26-066780\"");
    expect(html).toContain("U.S. Securities and Exchange Commission (SEC) · LMT");
    expect(html).toContain("US Corporate Filings (8-K)");
    expect(html).toContain("미 증권거래위원회(SEC) 직통");
    expect(html).not.toContain("SEC 8-K");
    expect(html).toContain("LMT 8-K — 2.02 Results; 9.01 Statements/exhibits");
    expect(html).toContain("원문 열기 ↗");
    expect(html).toContain(`href="${SEC_ITEM.documentUrl}"`);
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain("aspect-[1/1.414]");
  });

  it("미 해외 무기수출 공고를 영어 A4 창으로 띄운다", () => {
    openFilingA4(dscaFmsToOfficialRecord(DSCA_ITEM));
    const html = render("en");
    expect(html).toContain("U.S. Defense Security Cooperation Agency (DSCA)");
    expect(html).toContain("US Arms Sales Notices");
    expect(html).toContain("U.S. DSCA DIRECT");
    expect(html).not.toContain("DSCA FMS");
    expect(html).toContain("Australia — Tomahawk Capability Development");
    expect(html).toContain("$300 million");
    expect(html).toContain("OPEN OFFICIAL SOURCE ↗");
    expect(html).toContain(`href="${DSCA_ITEM.sourceUrl}"`);
    expect(html).not.toMatch(/[가-힣]/);
  });

  it("닫으면 사라진다", () => {
    openFilingA4(secFilingToOfficialRecord(SEC_ITEM));
    expect(render("ko")).not.toBe("");
    closeFilingA4();
    expect(render("ko")).toBe("");
  });
});
