import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { OfficialRecordA4Modal } from "./OfficialRecordA4Modal";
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
});
