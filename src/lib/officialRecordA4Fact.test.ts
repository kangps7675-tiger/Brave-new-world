import { describe, expect, it } from "vitest";
import type { OfficialRecord } from "@/lib/officialRecords";
import { a4FactDate, buildA4FactBlock, extractA4FactFigures } from "./officialRecordA4Fact";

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

describe("A4 3줄 팩트 블록", () => {
  it("원문에 적힌 금액·비율·개수만 뽑고 맨숫자·날짜는 잡지 않는다", () => {
    expect(extractA4FactFigures("The contract is valued at $250 million and covers 120 aircraft.")).toEqual([
      "$250 million",
      "120 aircraft",
    ]);
    expect(extractA4FactFigures("Tariff rises to 25% on October 1, 2026 under section 232.")).toEqual(["25%"]);
    expect(extractA4FactFigures("Published 2026-12-17 in Federal Register document 2026-25813.")).toEqual([]);
    expect(extractA4FactFigures("")).toEqual([]);
  });

  it("같은 수치는 한 번만, 최대 3개까지 남긴다", () => {
    const figures = extractA4FactFigures(
      "$10 million and 5 vessels and $10 million and 12 missiles and 4 drones and 30 days.",
    );
    expect(figures).toEqual(["$10 million", "5 vessels", "12 missiles"]);
    expect(new Set(figures).size).toBe(figures.length);
  });

  it("한국어 3줄 — 무슨 일·핵심 수치, 연관 시장 미연결, 단일 공식 출처 주의를 찍는다", () => {
    const fact = buildA4FactBlock(
      record({
        title: "BIS adds 12 entities to the Entity List",
        summary: "The rule imposes a $50 million penalty cap and covers 12 entities.",
        excerpt: "",
      }),
      { en: false, title: "BIS, 엔티티 리스트에 12개 법인 추가" },
    );
    expect(fact.line1).toContain("무슨 일:");
    expect(fact.line1).toContain("2026-12-17");
    expect(fact.line1).toContain("U.S. Treasury OFAC");
    expect(fact.line1).toContain("BIS, 엔티티 리스트에 12개 법인 추가");
    expect(fact.line1).toContain("핵심 수치: 12 entities / $50 million");
    expect(fact.line2).toBe("연관 시장: 미연결 (매칭된 심볼·예측시장 없음)");
    expect(fact.line3).toContain("독립 교차확인 없음");
    expect(fact.line3).toContain("매수·매도 의견 아님");
  });

  it("원문에 수치가 없으면 지어내지 않고 없다고 밝힌다", () => {
    const fact = buildA4FactBlock(record(), { en: false, title: record().title });
    expect(fact.figures).toEqual([]);
    expect(fact.line1).toContain("핵심 수치: 원문에 적힌 수치 없음");
  });

  it("실제 매칭된 티커·예측시장이 있을 때만 2줄에 적는다", () => {
    const withTicker = buildA4FactBlock(record({ tickers: ["LMT", "RTX"] }), {
      en: false,
      title: record().title,
    });
    expect(withTicker.line2).toContain("연관 자산·예측시장: LMT, RTX (원문에 적힌 티커)");
    expect(withTicker.line2).not.toContain("미연결");

    const withMarket = buildA4FactBlock(record({ tickers: ["LMT"] }), {
      en: false,
      title: record().title,
      relatedMarkets: ["Venezuela sanctions lifted in 2026?"],
    });
    expect(withMarket.line2).toContain("예측시장 Venezuela sanctions lifted in 2026?");
  });

  it("당사자 발표는 3줄에 독립 교차확인 대기를 찍는다", () => {
    const fact = buildA4FactBlock(
      record({ hardFlash: { kind: "military-hard", partyStatement: true, hits: ["strike"] } }),
      { en: false, title: record().title },
    );
    expect(fact.line3).toBe("미확인/주의: 당사자 발표 · 독립 교차확인 대기 · 매수·매도 의견 아님");
  });

  it("영어 화면에는 한국어가 남지 않고 같은 규칙을 따른다", () => {
    const fact = buildA4FactBlock(record({ tickers: ["NOC"] }), { en: true, title: "Venezuela-related Designation Removal" });
    expect(fact.line1).toContain("WHAT:");
    expect(fact.line1).toContain("KEY FIGURES: none stated in source text");
    expect(fact.line2).toContain("RELATED ASSET / MARKET: NOC (tickers in source text)");
    expect(fact.line3).toContain("not investment advice");
    expect(`${fact.line1} ${fact.line2} ${fact.line3}`).not.toMatch(/[\uac00-\ud7a3]/);
  });

  it("발행일을 읽을 수 없으면 날짜를 지어내지 않는다", () => {
    expect(a4FactDate("")).toBeNull();
    expect(a4FactDate("not-a-date")).toBeNull();
    expect(a4FactDate("2026-12-17T00:00:00.000Z")).toBe("2026-12-17");
    const fact = buildA4FactBlock(record({ publishedAt: "" }), { en: false, title: "제목" });
    expect(fact.line1).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    expect(fact.line1).toContain("무슨 일: U.S. Treasury OFAC · 제목");
  });
});
