import { beforeEach, describe, expect, it } from "vitest";
import { getFlashAlertState, resetFlashAlert } from "./flashAlert";
import { flashTone } from "./flashAlert";
import {
  dscaFmsAlertTitle,
  noteFilingSnapshot,
  resetFilingWatch,
  secFilingAlertTitle,
} from "./filingWatch";
import type { SecFilingItem } from "./secFilings";
import type { DscaFmsItem } from "./dscaFms";

function secItem(over: Partial<SecFilingItem> = {}): SecFilingItem {
  return {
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
    ...over,
  };
}

function dscaItem(over: Partial<DscaFmsItem> = {}): DscaFmsItem {
  return {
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
    ...over,
  };
}

const LMT = secItem();
const NVDA = secItem({
  id: "0001045810-26-000100",
  ticker: "NVDA",
  company: "NVIDIA",
  sector: "semis",
  filingDate: "2026-12-09",
  reportDate: "2026-12-07",
  acceptanceDateTime: "2026-12-09T21:00:00.000Z",
  accessionNumber: "0001045810-26-000100",
  items: ["5.02"],
  documentUrl: "https://www.sec.gov/Archives/edgar/data/1045810/000104581026000100/nvda-20261207.htm",
});
const FMS = dscaItem();
const FMS_NEW = dscaItem({
  id: "2026-23641",
  documentNumber: "2026-23641",
  transmittalNo: "26-69",
  country: "Saudi Arabia",
  purchaser: "Kingdom of Saudi Arabia",
  title: "Kingdom of Saudi Arabia--F-35 Lightning II Joint Strike Fighter",
  system: "F-35 Lightning II Joint Strike Fighter",
  valueUsd: 24_300_000_000,
  valueText: "$24.3 billion",
  sourceUrl:
    "https://www.federalregister.gov/documents/2026/11/20/2026-23641/arms-sales-notification",
});

describe("긴급공시·무기수출 Flash 제목", () => {
  it("긴급공시는 티커·핵심 항목, 6-K는 Exhibit filing", () => {
    expect(secFilingAlertTitle(LMT)).toBe("LMT corporate filing · Results");
    expect(secFilingAlertTitle(NVDA)).toBe("NVDA corporate filing · Officer change");
    expect(
      secFilingAlertTitle(
        secItem({ ticker: "TSM", form: "6-K", items: [], accessionNumber: "0001046179-26-000878" }),
      ),
    ).toBe("TSM corporate filing · Exhibit filing");
    expect(
      secFilingAlertTitle(
        secItem({ items: ["7.01", "8.01", "9.01"], accessionNumber: "0000093410-26-000192" }),
      ),
    ).toBe("LMT corporate filing · Reg FD · Other events");
  });

  it("무기수출 공고는 나라·무기 체계·금액", () => {
    expect(dscaFmsAlertTitle(FMS)).toBe("Australia arms sales notice · Tomahawk Capability Development · $300M");
    expect(dscaFmsAlertTitle(FMS_NEW)).toBe(
      "Saudi Arabia arms sales notice · F-35 Lightning II Joint Strike Fighter · $24.3B",
    );
    expect(
      dscaFmsAlertTitle(
        dscaItem({ kind: "sensitivity", country: "Korea", system: "", title: "", valueUsd: 950_000_000 }),
      ),
    ).toBe("Korea arms sales notice · Sensitivity of technology update · $950M");
  });
});

describe("noteFilingSnapshot", () => {
  beforeEach(() => {
    resetFlashAlert();
    resetFilingWatch();
  });

  it("첫 스냅샷은 기준선이다 — 아무것도 울리지 않는다", () => {
    expect(noteFilingSnapshot({ sec: [LMT], dsca: [FMS] }, 1_000)).toBeNull();
    expect(getFlashAlertState().banner).toBeNull();
    expect(getFlashAlertState().edge).toBeNull();
    // 같은 목록이 한 번 더 와도 조용하다
    expect(noteFilingSnapshot({ sec: [LMT], dsca: [FMS] }, 2_000)).toBeNull();
  });

  it("기준선 뒤 새 긴급공시가 들어오면 시안 Flash 배너를 세운다", () => {
    noteFilingSnapshot({ sec: [LMT], dsca: [FMS] }, 1_000);
    const pushed = noteFilingSnapshot({ sec: [NVDA, LMT], dsca: [FMS] }, 2_000);
    expect(pushed).not.toBeNull();
    expect(pushed).toMatchObject({
      kind: "breaking",
      category: "filing",
      title: "NVDA corporate filing · Officer change",
      source: "SEC EDGAR",
      url: NVDA.documentUrl,
    });
    expect(pushed?.officialRecord).toMatchObject({
      agency: "U.S. Securities and Exchange Commission (SEC) · NVDA",
      source: "US Corporate Filings (8-K)",
      docNumber: NVDA.accessionNumber,
      sourceUrl: NVDA.documentUrl,
    });
    const banner = getFlashAlertState().banner;
    expect(banner?.category).toBe("filing");
    expect(banner && flashTone(banner)).toBe("cyan");
    expect(getFlashAlertState().edge?.category).toBe("filing");
  });

  it("기준선 뒤 새 무기수출 공고가 들어오면 시안 Flash 배너를 세운다", () => {
    noteFilingSnapshot({ sec: [LMT], dsca: [FMS] }, 1_000);
    const pushed = noteFilingSnapshot({ sec: [LMT], dsca: [FMS_NEW, FMS] }, 2_000);
    expect(pushed).not.toBeNull();
    expect(pushed).toMatchObject({
      kind: "breaking",
      category: "filing",
      title: "Saudi Arabia arms sales notice · F-35 Lightning II Joint Strike Fighter · $24.3B",
      source: "DSCA · Federal Register",
      url: FMS_NEW.sourceUrl,
    });
    expect(pushed?.officialRecord).toMatchObject({
      agency: "U.S. Defense Security Cooperation Agency (DSCA)",
      source: "US Arms Sales Notices",
      docNumber: "2026-23641",
      sourceUrl: FMS_NEW.sourceUrl,
    });
  });

  it("부팅 첫 응답이 빈 목록이면 기준선으로 잡지 않는다 — 다음 정상 목록이 기준선이다", () => {
    expect(noteFilingSnapshot({ sec: [], dsca: [] }, 1_000)).toBeNull();
    expect(noteFilingSnapshot({ sec: [LMT], dsca: [FMS] }, 2_000)).toBeNull();
    const pushed = noteFilingSnapshot({ sec: [NVDA, LMT], dsca: [FMS] }, 3_000);
    expect(pushed?.title).toBe("NVDA corporate filing · Officer change");
  });

  it("응답을 못 받은 쪽(null)은 기준선을 건드리지 않는다", () => {
    noteFilingSnapshot({ sec: [LMT], dsca: [FMS] }, 1_000);
    expect(noteFilingSnapshot({ sec: null, dsca: [FMS] }, 2_000)).toBeNull();
    const pushed = noteFilingSnapshot({ sec: [NVDA, LMT], dsca: null }, 3_000);
    expect(pushed?.title).toBe("NVDA corporate filing · Officer change");
  });

  it("같은 확인에서 둘 다 새로 들어오면 드문 무기수출 공고 한 건만 세우고 나머지는 기준선에 넣는다", () => {
    noteFilingSnapshot({ sec: [LMT], dsca: [FMS] }, 1_000);
    const pushed = noteFilingSnapshot({ sec: [NVDA, LMT], dsca: [FMS_NEW, FMS] }, 2_000);
    expect(pushed?.source).toBe("DSCA · Federal Register");
    expect(getFlashAlertState().banner?.title).toBe(
      "Saudi Arabia arms sales notice · F-35 Lightning II Joint Strike Fighter · $24.3B",
    );
    // NVDA는 이미 기준선에 들어갔으므로 다음 확인에서 뒤늦게 울리지 않는다
    expect(noteFilingSnapshot({ sec: [NVDA, LMT], dsca: [FMS_NEW, FMS] }, 60_000)).toBeNull();
  });
});
