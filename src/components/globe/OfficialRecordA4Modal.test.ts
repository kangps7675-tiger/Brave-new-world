import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { OfficialRecordA4Modal, resolveDirectAgencyKind } from "./OfficialRecordA4Modal";
import type { OfficialRecord } from "@/lib/officialRecords";

function record(over: Partial<OfficialRecord> = {}): OfficialRecord {
  return {
    id: "ofac:OFAC-20261217",
    docNumber: "OFAC-20261217",
    agency: "U.S. Department of the Treasury · Office of Foreign Assets Control (OFAC)",
    source: "U.S. Treasury OFAC",
    sourceId: "ofac",
    publishedAt: "2026-12-17T00:00:00.000Z",
    tier: 1,
    importanceTier: 1,
    title: "Venezuela-related Designation Removal",
    summary: "OFAC removed one person from the SDN List.",
    excerpt: "The following deletions have been made to OFAC's SDN List: CABELLO CONTRERAS (Venezuela).",
    sourceUrl: "https://ofac.treasury.gov/recent-actions/20261217",
    countries: ["VE"],
    matchedKeywords: ["sanctions", "ofac", "sdn list"],
    ...over,
  };
}

function render(en: boolean, records: OfficialRecord[], initialIndex = 0): string {
  return renderToStaticMarkup(
    createElement(OfficialRecordA4Modal, { en, records, initialIndex, onClose: () => {} }),
  );
}

describe("A4 공식 원문 전보 창", () => {
  it("한국어 화면에 전보 머리말·스탬프·문서 정보·출처 링크를 모두 찍는다", () => {
    const html = render(false, [record()]);
    expect(html).toContain("data-official-record-a4");
    expect(html).toContain("OFFICIAL DISPATCH // PRIMARY RECORD");
    expect(html).toContain("PRIMARY OFFICIAL RECORD // 1차 공식 원문");
    expect(html).toContain("FROM:");
    expect(html).toContain("U.S. Department of the Treasury · Office of Foreign Assets Control (OFAC)");
    expect(html).toContain("SOURCE:");
    expect(html).toContain("U.S. Treasury OFAC");
    expect(html).toContain("DOC NO:");
    expect(html).toContain("OFAC-20261217");
    expect(html).toContain("DATE:");
    expect(html).toContain("2026-12-17 00:00 UTC");
    expect(html).toContain("CLASS: TIER-1");
    expect(html).toContain("1등급");
    expect(html).toContain("Venezuela-related Designation Removal");
    expect(html).toContain("CABELLO CONTRERAS");
    expect(html).toContain("원문 출처 열기");
    expect(html).toContain('href="https://ofac.treasury.gov/recent-actions/20261217"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).not.toContain("CLASSIFIED");
    expect(html).toContain("aspect-[1/1.414]");
  });

  it("영어 화면에는 한국어가 새지 않는다", () => {
    const html = render(true, [record()]);
    expect(html).toContain("OFFICIAL DISPATCH // PRIMARY RECORD");
    expect(html).toContain("SOURCE OF RECORD");
    expect(html).toContain("OPEN OFFICIAL SOURCE ↗");
    expect(html).toContain("U.S. Treasury OFAC");
    expect(html).not.toMatch(/[\uac00-\ud7a3]/);
  });

  it("매칭 문서가 없으면 아무것도 그리지 않는다", () => {
    expect(render(false, [])).toBe("");
  });

  it("문서가 여러 건이면 이전·다음 안내를 붙인다", () => {
    const html = render(false, [record(), record({ id: "fr:2026-25813", docNumber: "2026-25813", source: "Federal Register" })]);
    expect(html).toContain("data-a4-pager");
    expect(html).toContain("1 / 2");
  });

  it("한국어 화면에 기관별 직통 출처 배지를 텍스트로 찍는다", () => {
    const ofac = render(false, [record()]);
    expect(ofac).toContain('data-agency-direct="ofac"');
    expect(ofac).toContain("미 재무부(OFAC) 직통");
    expect(ofac).toContain("#1b4d3e");

    const dod = render(false, [
      record({
        id: "dod:2026-1",
        sourceId: "dod",
        source: "U.S. DoD",
        agency: "U.S. Department of War (DoD)",
        sourceUrl: "https://www.war.gov/News/2026/1",
      }),
    ]);
    expect(dod).toContain('data-agency-direct="dod"');
    expect(dod).toContain("미 국방부(DoD) 직통");
    expect(dod).toContain("#1b365d");

    const federalRegister = render(false, [
      record({
        id: "fr:2026-25813",
        docNumber: "2026-25813",
        sourceId: "federal-register",
        source: "Federal Register",
        agency: "Federal Register",
      }),
    ]);
    expect(federalRegister).toContain('data-agency-direct="federal-register"');
    expect(federalRegister).toContain("미 연방관보 직통");
    expect(federalRegister).toContain("#6b1d2f");

    const generic = render(false, [
      record({
        id: "other:1",
        sourceId: "other" as never,
        source: "Some Agency Wire",
        agency: "Some Agency",
      }),
    ]);
    expect(generic).toContain('data-agency-direct="generic"');
    expect(generic).toContain("공식 원문 직통");
  });

  it("영어 화면에는 직통 출처 배지를 영문으로만 찍는다", () => {
    const ofac = render(true, [record()]);
    expect(ofac).toContain('data-agency-direct="ofac"');
    expect(ofac).toContain("U.S. TREASURY (OFAC) DIRECT");

    const dod = render(true, [
      record({ id: "dod:2026-1", sourceId: "dod", source: "U.S. DoD", agency: "U.S. Department of War (DoD)" }),
    ]);
    expect(dod).toContain('data-agency-direct="dod"');
    expect(dod).toContain("U.S. DOD DIRECT");

    const federalRegister = render(true, [
      record({ id: "fr:1", sourceId: "federal-register", source: "Federal Register", agency: "Federal Register" }),
    ]);
    expect(federalRegister).toContain('data-agency-direct="federal-register"');
    expect(federalRegister).toContain("FEDERAL REGISTER DIRECT");

    const generic = render(true, [
      record({ id: "other:1", sourceId: "other" as never, source: "Some Agency Wire", agency: "Some Agency" }),
    ]);
    expect(generic).toContain('data-agency-direct="generic"');
    expect(generic).toContain("OFFICIAL PUBLIC RECORD");
  });

  it("기관 인장 그림 없이 텍스트 배지와 타자기 헤더만 남긴다", () => {
    const html = render(false, [record()]);
    expect(html).not.toContain("data-agency-seal");
    expect(html).not.toContain("<svg");
    expect(html).toContain("OFFICIAL DISPATCH // PRIMARY RECORD");
  });

  it("sourceId가 없어도 출처·기관 문자열로 직통 배지를 고른다", () => {
    expect(resolveDirectAgencyKind({ source: "war.gov", agency: "U.S. Department of War" })).toBe("dod");
    expect(resolveDirectAgencyKind({ agency: "U.S. Department of Defense" })).toBe("dod");
    expect(resolveDirectAgencyKind({ source: "U.S. Treasury OFAC" })).toBe("ofac");
    expect(resolveDirectAgencyKind({ agency: "Office of Foreign Assets Control" })).toBe("ofac");
    expect(resolveDirectAgencyKind({ source: "Federal Register" })).toBe("federal-register");
    expect(resolveDirectAgencyKind({ source: "Unknown Wire" })).toBe("generic");
  });
});
