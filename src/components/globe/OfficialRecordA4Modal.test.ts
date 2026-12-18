import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { OfficialRecordA4Modal } from "./OfficialRecordA4Modal";
import { resolveAgencySealKind } from "./OfficialAgencySeal";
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

  it("발행 기관마다 제 잉크색과 고리 문장을 가진 문장을 찍는다", () => {
    const ofac = render(false, [record()]);
    expect(ofac).toContain('data-agency-seal="ofac"');
    expect(ofac).toContain("U.S. TREASURY · OFAC");
    expect(ofac).toContain("#1b4d3e");
    expect(ofac).toContain("#8f6f2b");

    const dod = render(false, [
      record({
        id: "dod:2026-1",
        sourceId: "dod",
        source: "U.S. DoD",
        agency: "U.S. Department of War (DoD)",
        sourceUrl: "https://www.war.gov/News/2026/1",
      }),
    ]);
    expect(dod).toContain('data-agency-seal="dod"');
    expect(dod).toContain("UNITED STATES · DEPT. OF DEFENSE");
    expect(dod).toContain("#1b365d");
    expect(dod).toContain("#8f6f2b");

    const federalRegister = render(false, [
      record({
        id: "fr:2026-25813",
        docNumber: "2026-25813",
        sourceId: "federal-register",
        source: "Federal Register",
        agency: "Federal Register",
      }),
    ]);
    expect(federalRegister).toContain('data-agency-seal="federal-register"');
    expect(federalRegister).toContain("FEDERAL REGISTER · U.S.A.");
    expect(federalRegister).toContain("#6b1d2f");
    expect(federalRegister).toContain("#1b365d");
  });

  it("문장은 쨍한 원색 없이 종이에 스며든 잉크처럼 반투명·곱하기 혼합으로 얹는다", () => {
    const html = render(false, [record()]);
    expect(html).toContain("opacity:0.9");
    expect(html).toContain("mix-blend-mode:multiply");
    expect(html).toContain("<svg");
    expect(html).toContain('viewBox="0 0 120 120"');
  });

  it("모르는 기관은 기본 공문서 문장으로 떨어뜨린다", () => {
    const html = render(false, [
      record({
        id: "other:1",
        sourceId: "other" as never,
        source: "Some Agency Wire",
        agency: "Some Agency",
      }),
    ]);
    expect(html).toContain('data-agency-seal="generic"');
    expect(html).toContain("U.S. FEDERAL OFFICIAL RECORD");
  });

  it("sourceId가 없어도 출처·기관 문자열로 문장을 고른다", () => {
    expect(resolveAgencySealKind({ source: "war.gov", agency: "U.S. Department of War" })).toBe("dod");
    expect(resolveAgencySealKind({ agency: "U.S. Department of Defense" })).toBe("dod");
    expect(resolveAgencySealKind({ source: "U.S. Treasury OFAC" })).toBe("ofac");
    expect(resolveAgencySealKind({ agency: "Office of Foreign Assets Control" })).toBe("ofac");
    expect(resolveAgencySealKind({ source: "Federal Register" })).toBe("federal-register");
    expect(resolveAgencySealKind({ source: "Unknown Wire" })).toBe("generic");
  });
});
