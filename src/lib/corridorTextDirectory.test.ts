import { describe, expect, it } from "vitest";
import { AXIS_EDGES } from "@/data/axisNetwork";
import { STRATEGIC_CORRIDORS } from "@/data/strategicCorridors";
import briPayload from "@/data/bri-trade-connectivity.json";
import dfcPayload from "@/data/us-dfc-supply-chain.json";
import { buildCorridorTextDirectory, corridorRouteText } from "@/lib/corridorTextDirectory";

describe("회랑 텍스트 목록", () => {
  const ko = buildCorridorTextDirectory("ko");
  const en = buildCorridorTextDirectory("en");

  it("전략 회랑 54개를 이름·구간·상태·설명과 함께 담는다", () => {
    expect(ko.strategic).toHaveLength(STRATEGIC_CORRIDORS.length);
    expect(ko.strategicByCategory.map((g) => g.category)).toEqual([
      "trade",
      "military-logistics",
      "sanctions-evasion",
    ]);
    const instc = ko.strategic.find((c) => c.id === "instc-trans-caspian");
    expect(instc).toBeDefined();
    expect(instc!.name).toContain("INSTC");
    expect(instc!.statusLabel).toBe("운영 중");
    expect(instc!.routeText).toContain("St. Petersburg");
    expect(instc!.routeText).toContain("Mumbai");
    expect(instc!.routeText).toContain("해상");
    expect(instc!.note).toContain("카스피해");
    expect(instc!.sources.length).toBeGreaterThan(0);
  });

  it("영어 목록은 영어 이름과 상태를 쓴다", () => {
    const instc = en.strategic.find((c) => c.id === "instc-trans-caspian");
    expect(instc!.name).toContain("International North–South");
    expect(instc!.statusLabel).toBe("Operational");
    expect(instc!.categoryLabel).toBe("Trade & logistics corridors");
  });

  it("다구간 회랑은 구간별 운송수단을 붙인다", () => {
    const corridor = STRATEGIC_CORRIDORS.find((c) => c.id === "instc-trans-caspian")!;
    expect(corridorRouteText(corridor, "ko")).toContain("철도: St. Petersburg");
  });

  it("CRINK 축 관계망을 관계 종류·설명과 함께 텍스트로 남긴다", () => {
    expect(ko.axisLinks).toHaveLength(AXIS_EDGES.length);
    const russiaIran = ko.axisLinks.find((a) => a.id.includes("IRN-RUS-arms"));
    expect(russiaIran).toBeDefined();
    expect(russiaIran!.relationLabel).toBe("군수·무기");
    expect(russiaIran!.blurb).toContain("군수");
    expect(russiaIran!.pairLabel).toContain("이란");
  });

  it("BRI 무역 연결을 운송시간 절감 순으로 담는다", () => {
    expect(ko.bri.countries).toHaveLength(briPayload.countryLinks.length);
    expect(ko.bri.cities).toHaveLength(briPayload.cityLinks.length);
    const sorted = [...ko.bri.countries].sort((a, b) => b.impactPct - a.impactPct);
    expect(ko.bri.countries.map((r) => r.impactPct)).toEqual(sorted.map((r) => r.impactPct));
    expect(ko.bri.countries[0]!.impactPct).toBeGreaterThanOrEqual(ko.bri.countries[1]!.impactPct);
    expect(ko.bri.source).toContain("World Bank");
  });

  it("DFC 개발금융망을 약정액 순으로 담는다", () => {
    expect(ko.dfc.links).toHaveLength(dfcPayload.links.length);
    expect(ko.dfc.links[0]!.committedLabel).toMatch(/^\$/);
    expect(ko.dfc.summary.mappedCountries).toBe(
      (dfcPayload.summary as { mappedCountries: number }).mappedCountries,
    );
    expect(ko.dfc.links[0]!.topProject.length).toBeGreaterThan(0);
  });
});
