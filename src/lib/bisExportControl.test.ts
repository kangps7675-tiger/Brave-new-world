import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { detectBisExportControl, isBisAgency } from "./bisExportControl";
import { federalRegisterBisApiUrl, toOfficialRecord } from "./officialRecords";
import { BisExportControlBadge } from "@/components/globe/BisExportControlBadge";

/* ── 실제 연방관보 응답에서 가져온 BIS 표본 ───────────────────── */

const BIS_ENTITY_LIST = {
  title: "Additions to the Entity List",
  abstract:
    "In this rule, the Bureau of Industry and Security (BIS) amends the Export Administration Regulations (EAR) by adding 7 entities to the Entity List, under the destinations of Malaysia, Singapore, and Taiwan.",
  agency: "Commerce Department · Industry and Security Bureau",
};

const BIS_QUANTUM_SEMICONDUCTOR = {
  title: "Implementation of Certain Controls on Critical Quantum and Semiconductor Technologies",
  abstract:
    "The Bureau of Industry and Security (BIS) is implementing a worldwide licensing requirement on certain critical quantum and semiconductor commodities, software, and technologies. To establish these controls, this interim final rule adds four new Export Control Classification Numbers (ECCNs) to the Commerce Control List (CCL). This IFR amends the Export Administration Regulations (EAR).",
  agency: "Commerce Department · Industry and Security Bureau",
};

const BIS_SYRIA_COUNTRY_GROUP = {
  title: "Revisions to Syria's Country Group Status Under the Export Administration Regulations",
  abstract:
    "The Bureau of Industry and Security (BIS) is revising the Export Administration Regulations to ease certain license requirements for Syria.",
  agency: "Commerce Department · Industry and Security Bureau",
};

const BIS_REMOTE_ACCESS_SEMICONDUCTOR = {
  title: "Addressing Remote Access to Advanced Semiconductors",
  abstract:
    "In this interim final rule, the Department of Commerce establishes new rules to prevent certain foreign actors from leveraging advanced computing power based on U.S. technology. BIS amends the Export Administration Regulations.",
  agency: "Commerce Department · Industry and Security Bureau",
};

/* BIS 기관이지만 수출통제 규칙이 아닌 관세·정보수집 공고 — 제외돼야 한다 */
const BIS_SECTION_232_BATTERIES = {
  title: "Notice of Request for Public Comments on Section 232 National Security Investigation of Imports of Batteries and Their Derivatives",
  abstract:
    "The Secretary of Commerce initiated an investigation under section 232 of the Trade Expansion Act of 1962. Interested parties are invited to submit comments to the Department of Commerce's Bureau of Industry and Security (BIS). The scope includes items used to connect batteries to end-use electrical systems or the electrical grid.",
  agency: "Commerce Department · Industry and Security Bureau",
};

const BIS_UAS_ONSHORING = {
  title: "Procedures To Apply for Company-Specific Onshoring Agreements To Obtain Tariff Adjustments for UAS Under Proclamation 11055",
  abstract:
    "This notice announces procedures for companies that manufacture Unmanned Aircraft Systems to apply for company-specific agreements with the Department of Commerce. Companies are eligible for a reduction of Section 232 Tariffs.",
  agency: "Commerce Department · Industry and Security Bureau",
};

const BIS_INFO_COLLECTION = {
  title:
    "Agency Information Collection Activities; Submission to the Office of Management and Budget (OMB) for Review and Approval; Comment Request; Import, End-User, Delivery Verification Certificates and Firearms Entry Clearance Requirements",
  abstract: "The Department of Commerce, in accordance with the Paperwork Reduction Act of 1995, invites the general public to comment.",
  agency: "Commerce Department · Industry and Security Bureau",
};

describe("BIS 기관 판별", () => {
  it("산업안보국 표기를 BIS로 읽고 상무부 전체·타 기관은 BIS로 보지 않는다", () => {
    expect(isBisAgency("Commerce Department · Industry and Security Bureau")).toBe(true);
    expect(isBisAgency("Bureau of Industry and Security")).toBe(true);
    expect(isBisAgency("industry-and-security-bureau")).toBe(true);
    expect(isBisAgency("U.S. Department of Commerce (BIS)")).toBe(true);
    expect(isBisAgency("Commerce Department · International Trade Administration")).toBe(false);
    expect(isBisAgency("Department of Commerce")).toBe(false);
    expect(isBisAgency("Treasury Department")).toBe(false);
    expect(isBisAgency("")).toBe(false);
  });
});

describe("BIS 수출통제 판별", () => {
  const detect = (f: { title: string; abstract: string; agency: string }) =>
    detectBisExportControl({ title: f.title, summary: f.abstract, agency: f.agency });

  it("Entity List 등재 규칙을 잡는다", () => {
    const signal = detect(BIS_ENTITY_LIST);
    expect(signal.matched).toBe(true);
    expect(signal.entityList).toBe(true);
    expect(signal.topics).toContain("entity-list");
    expect(signal.topics).toContain("ear");
  });

  it("반도체·양자·첨단컴퓨팅 수출통제와 EAR 개정을 잡는다", () => {
    const quantum = detect(BIS_QUANTUM_SEMICONDUCTOR);
    expect(quantum.matched).toBe(true);
    expect(quantum.entityList).toBe(false);
    expect(quantum.topics).toContain("semiconductor");
    expect(quantum.topics).toContain("quantum");
    expect(quantum.topics).toContain("ear");

    const remote = detect(BIS_REMOTE_ACCESS_SEMICONDUCTOR);
    expect(remote.matched).toBe(true);
    expect(remote.topics).toContain("semiconductor");
    expect(remote.topics).toContain("advanced-computing");

    const syria = detect(BIS_SYRIA_COUNTRY_GROUP);
    expect(syria.matched).toBe(true);
    expect(syria.topics).toContain("ear");
  });

  it("Foreign Direct Product·Military End-User·15 CFR Part 744를 잡는다", () => {
    const fdpr = detectBisExportControl({
      title: "Foreign Direct Product Rule Affecting Advanced Computing",
      summary: "BIS amends 15 CFR part 744. Foreign direct product controls apply.",
      agency: "Bureau of Industry and Security",
    });
    expect(fdpr.matched).toBe(true);
    expect(fdpr.topics).toContain("foreign-direct-product");
    expect(fdpr.topics).toContain("advanced-computing");

    const meu = detectBisExportControl({
      title: "Military End-User Controls on Certain Items",
      summary: "The Military End-User (MEU) rule amends the Export Administration Regulations.",
      agency: "Commerce Department · Industry and Security Bureau",
    });
    expect(meu.matched).toBe(true);
    expect(meu.topics).toContain("military-end-user");
  });

  it("BIS 기관이어도 Section 232 관세 공고·UAS 온쇼어링·정보수집 공고는 수출통제로 보지 않는다", () => {
    expect(detect(BIS_SECTION_232_BATTERIES).matched).toBe(false);
    expect(detect(BIS_UAS_ONSHORING).matched).toBe(false);
    expect(detect(BIS_INFO_COLLECTION).matched).toBe(false);
  });

  it("상무부가 아닌 일반 제재·무역 문서의 export라는 낱말만으로는 잡지 않는다", () => {
    const ofac = detectBisExportControl({
      title: "Notice of OFAC Sanctions Action",
      summary: "OFAC is publishing names placed on the SDN List. The action does not affect agricultural exports.",
      agency: "Treasury Department · Foreign Assets Control Office",
    });
    expect(ofac.matched).toBe(false);

    const ita = detectBisExportControl({
      title: "Certain Non-Refillable Steel Cylinders From India: Final Results of Antidumping Duty Administrative Review",
      summary: "The Department of Commerce determines sales at less than normal value. Import restrictions are discussed.",
      agency: "Commerce Department · International Trade Administration",
    });
    expect(ita.matched).toBe(false);
  });
});

describe("연방관보 파이프라인 연결", () => {
  it("BIS 전용 조회 URL이 industry-and-security-bureau 기관 필터를 쓴다", () => {
    const url = new URL(federalRegisterBisApiUrl(new Date("2026-12-19T00:00:00.000Z")));
    expect(url.origin + url.pathname).toBe("https://www.federalregister.gov/api/v1/documents.json");
    expect(url.searchParams.getAll("conditions[agencies][]")).toEqual(["industry-and-security-bureau"]);
    expect(url.searchParams.get("order")).toBe("newest");
    expect(url.searchParams.get("conditions[publication_date][gte]")).toBe("2026-11-19");
  });

  it("BIS 수출통제 문서는 1등급으로 올라오고 bisExportControl 신호를 싣는다", () => {
    const record = toOfficialRecord({
      sourceId: "federal-register",
      agency: BIS_QUANTUM_SEMICONDUCTOR.agency,
      docNumber: "2026-25447",
      publishedAt: "2026-12-15T00:00:00.000Z",
      title: BIS_QUANTUM_SEMICONDUCTOR.title,
      summary: BIS_QUANTUM_SEMICONDUCTOR.abstract,
      excerpt: "",
      sourceUrl: "https://www.federalregister.gov/documents/2026/12/15/2026-25447/implementation-of-certain-controls-on-critical-quantum-and-semiconductor-technologies",
      category: "Rule",
    });
    expect(record.tier).toBe(1);
    expect(record.matchedKeywords).toContain("bis-export-control");
    expect(record.bisExportControl?.matched).toBe(true);
    expect(record.bisExportControl?.topics).toContain("semiconductor");
  });

  it("Entity List 문서는 1등급으로 올라오고 entity list 태그를 단다", () => {
    const record = toOfficialRecord({
      sourceId: "federal-register",
      agency: BIS_ENTITY_LIST.agency,
      docNumber: "2026-23999",
      publishedAt: "2026-11-25T00:00:00.000Z",
      title: BIS_ENTITY_LIST.title,
      summary: BIS_ENTITY_LIST.abstract,
      excerpt: "",
      sourceUrl: "https://www.federalregister.gov/documents/2026/11/25/2026-23999/additions-to-the-entity-list",
      category: "Rule",
    });
    expect(record.tier).toBe(1);
    expect(record.bisExportControl?.entityList).toBe(true);
    expect(record.matchedKeywords).toContain("entity list");
    expect(record.countries).toContain("TW");
  });
});

describe("BIS 수출통제 배지", () => {
  const entityList = { matched: true, entityList: true, topics: ["entity-list" as const], score: 7 };
  const plain = { matched: true, entityList: false, topics: ["semiconductor" as const], score: 3 };

  it("한국어·영문 배지 문구를 만든다", () => {
    const ko = renderToStaticMarkup(createElement(BisExportControlBadge, { signal: entityList, en: false }));
    expect(ko).toContain("BIS 수출통제 · Entity List");
    expect(ko).toContain('data-bis-export-control-badge="entity-list"');

    const en = renderToStaticMarkup(createElement(BisExportControlBadge, { signal: plain, en: true }));
    expect(en).toContain("BIS EXPORT CONTROL");
    expect(en).toContain('data-bis-export-control-badge="export-control"');
    expect(en).not.toMatch(/[\uac00-\ud7a3]/);
  });

  it("매칭되지 않은 신호는 아무것도 그리지 않는다", () => {
    const html = renderToStaticMarkup(
      createElement(BisExportControlBadge, { signal: { matched: false, entityList: false, topics: [], score: 0 }, en: false }),
    );
    expect(html).toBe("");
  });
});
