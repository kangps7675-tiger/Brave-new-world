import { describe, expect, it } from "vitest";
import {
  componentDisplayName,
  dodContractAwardToOfficialRecord,
  dodContractDayToOfficialRecord,
  unscIaeaItemToOfficialRecord,
} from "./dodUnscIa4";
import type { DodContractAward } from "./dodContracts";
import type { UnscIaeaItem } from "./unscIaea";

function award(over: Partial<DodContractAward> = {}): DodContractAward {
  return {
    id: "4681998:4",
    articleId: "4681998",
    articleTitle: "Contracts for Dec. 18, 2026",
    articleUrl: "https://www.war.gov/News/Contracts/Contract/Article/4681998/contracts-for-dec-18-2026/",
    publishedAt: "2026-12-18T22:00:09.000Z",
    awardDate: "2026-12-18",
    component: "AIR FORCE",
    contractor: "Lockheed Martin Corp.",
    contractorCount: 1,
    amountUsd: 276_300_000,
    amountText: "$276,300,000",
    text: "Lockheed Martin Corp., Fort Worth, Texas, is awarded a $276,300,000 modification (P00013) for 33 F-35 Lightning II aircraft.",
    systemKeywords: ["F-35", "fighter aircraft"],
    urgent: true,
    ...over,
  };
}

describe("국방부 계약 → A4 레코드", () => {
  it("1등급 레코드에 소단위·업체·금액·무기 낱말과 계약 문단 전문을 싣는다", () => {
    const rec = dodContractAwardToOfficialRecord(award());
    expect(rec).toMatchObject({
      id: "dod-contracts:4681998:04",
      docNumber: "DOD-4681998-04",
      agency: "U.S. Department of Defense · Contracts",
      source: "U.S. DoD Contracts",
      sourceId: "dod-contracts",
      tier: 1,
      importanceTier: 1,
      urgent: true,
      sourceUrl: "https://www.war.gov/News/Contracts/Contract/Article/4681998/contracts-for-dec-18-2026/",
    });
    expect(rec.title).toBe("U.S. Air Force · Lockheed Martin Corp. — $276,300,000");
    expect(rec.summary).toContain("2026-12-18");
    expect(rec.summary).toContain("Systems: F-35, fighter aircraft.");
    expect(rec.excerpt).toContain("33 F-35 Lightning II aircraft");
    expect(rec.matchedKeywords).toEqual(["F-35", "fighter aircraft", "U.S. Air Force", "DoD contract"]);
  });

  it("여러 업체 계약은 업체 수를 요약에 적고, 금액이 없으면 금액 칸을 비운다", () => {
    const rec = dodContractAwardToOfficialRecord(
      award({ contractor: "BrainGu LLC, Nutanix, RedHat", contractorCount: 3, amountUsd: null, amountText: "", systemKeywords: [] }),
    );
    expect(rec.title).toBe("U.S. Air Force · BrainGu LLC, Nutanix, RedHat");
    expect(rec.summary).toContain("3 contractors named.");
    expect(rec.summary).not.toContain("Value:");
  });

  it("본문을 못 읽었을 때는 일자 공고 제목 레코드를 만든다", () => {
    const rec = dodContractDayToOfficialRecord({
      articleId: "4681998",
      title: "Contracts for Dec. 18, 2026",
      url: "https://www.war.gov/News/Contracts/Contract/Article/4681998/contracts-for-dec-18-2026/",
      publishedAt: "2026-12-18T22:00:09.000Z",
      awardDate: "2026-12-18",
      description: "Today's Department of War contracts valued at $7.5 million or more are now live on War.gov.",
    });
    expect(rec).toMatchObject({
      id: "dod-contracts:day:4681998",
      docNumber: "DOD-4681998",
      sourceId: "dod-contracts",
      tier: 1,
      title: "Contracts for Dec. 18, 2026",
      urgent: false,
    });
    expect(rec.excerpt).toContain("$7.5 million or more");
  });

  it("소단위 원문 표기를 읽기 쉬운 이름으로 바꾼다(오타 포함 원문도 살린다)", () => {
    expect(componentDisplayName("ARMY")).toBe("U.S. Army");
    expect(componentDisplayName("MISSLE DEFFENSE AGENCY")).toBe("Missile Defense Agency");
    expect(componentDisplayName("NAVY")).toBe("U.S. Navy");
    expect(componentDisplayName("Some New Command")).toBe("Some New Command");
  });

  it("USAspending 계약 항목은 1등급 레코드로 옮겨도 원문 주소·금액·티커·체계 낱말을 그대로 싣는다", () => {
    const rec = dodContractAwardToOfficialRecord(
      award({
        id: "usaspending-N0001926F1211-190376998:1",
        articleId: "usaspending-N0001926F1211-190376998",
        articleTitle: "USAspending.gov — N0001926F1211",
        articleUrl: "https://www.usaspending.gov/award/CONT_AWD_N0001926F1211_9700_N0001925D0018_9700",
        awardDate: "2026-09-23",
        publishedAt: "2026-09-23T00:00:00.000Z",
        component: "Department of the Navy",
        contractor: "BAE SYSTEMS INFORMATION & ELECTRONIC SYSTEMS INTEGRATION INC",
        amountUsd: 336_919_000,
        amountText: "$336,919,000",
        text: "REFERENCE SECTION A, FRP-15 SUMMARY",
        systemKeywords: ["missile"],
        tickers: ["BAESY"],
        sourceKind: "usaspending",
        awardId: "N0001926F1211",
        pscCode: "1420",
      }),
    );
    expect(rec).toMatchObject({
      id: "dod-contracts:usaspending-N0001926F1211-190376998:01",
      sourceId: "dod-contracts",
      sourceUrl: "https://www.usaspending.gov/award/CONT_AWD_N0001926F1211_9700_N0001925D0018_9700",
      publishedAt: "2026-09-23T00:00:00.000Z",
      tickers: ["BAESY"],
      urgent: true,
    });
    expect(rec.title).toBe(
      "Department of the Navy · BAE SYSTEMS INFORMATION & ELECTRONIC SYSTEMS INTEGRATION INC — $336,919,000",
    );
    expect(rec.summary).toContain("Source: USAspending.gov — N0001926F1211.");
    expect(rec.summary).toContain("Listed defense stocks: BAESY.");
  });
});

function unscItem(over: Partial<UnscIaeaItem> = {}): UnscIaeaItem {
  return {
    id: "unsc:SC16550",
    kind: "unsc",
    docNumber: "SC16550",
    title: "Unanimously Adopting Resolution 2845 (2026), Security Council Renews Mandate of MONUSCO",
    summary: "The Security Council today extended the mandate of MONUSCO until 20 December 2027.",
    excerpt: "The Security Council today extended the mandate of MONUSCO until 20 December 2027.",
    url: "https://press.un.org/en/2026/sc16550.doc.htm",
    publishedAt: "2026-12-18T23:16:37.000Z",
    category: "",
    tags: ["resolution", "peacekeeping"],
    urgent: false,
    ...over,
  };
}

describe("UN 안보리·IAEA → A4 레코드", () => {
  it("UN 안보리 항목은 안보리 기관·출처로 옮긴다", () => {
    const rec = unscIaeaItemToOfficialRecord(unscItem());
    expect(rec).toMatchObject({
      id: "unsc:SC16550",
      docNumber: "SC16550",
      agency: "UN Security Council",
      source: "UN Security Council",
      sourceId: "unsc",
      tier: 1,
      urgent: false,
      sourceUrl: "https://press.un.org/en/2026/sc16550.doc.htm",
    });
    expect(rec.excerpt).toContain("MONUSCO");
    expect(rec.matchedKeywords).toEqual(["resolution", "peacekeeping"]);
  });

  it("IAEA 항목은 IAEA 기관·출처로 옮기고 설명이 없으면 카테고리 한 줄만 적는다", () => {
    const rec = unscIaeaItemToOfficialRecord(
      unscItem({
        id: "iaea:290877",
        kind: "iaea",
        docNumber: "290877",
        title: "Update 380 – IAEA Director General Statement on Situation in Ukraine",
        summary: "",
        excerpt: "",
        url: "https://www.iaea.org/newscenter/pressreleases/update-380-iaea-director-general-statement-on-situation-in-ukraine",
        category: "Press Release",
        tags: ["ukraine"],
        urgent: true,
      }),
    );
    expect(rec).toMatchObject({
      agency: "International Atomic Energy Agency (IAEA)",
      source: "IAEA",
      sourceId: "iaea",
      urgent: true,
      summary: "IAEA feed category: Press Release.",
      excerpt: "",
    });
  });
});
