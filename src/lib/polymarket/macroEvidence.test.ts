import { describe, expect, it } from "vitest";
import { officialDocsFor, officialDocsReviewed } from "@/lib/polymarket/evidence";
import { polledDocsForFlash, type PolledDoc } from "@/lib/officialDocs/matchPolled";
import type { EvidenceDocItem } from "@/lib/polymarket/types";

const NOW = Date.parse("2026-12-16T13:00:00Z");

/**
 * 2026-12-16 연준·ECB·EIA 피드에서 확인한 문서들.
 * `loadDocs`가 D1에서 읽는 칸과 같은 모양만 채운다.
 */
function fedDoc(over: Partial<EvidenceDocItem> = {}): EvidenceDocItem {
  return {
    title: "Federal Reserve issues FOMC statement",
    titleKo: "연준, FOMC 성명 발표",
    summary: "Federal Reserve issues FOMC statement",
    summaryKo: "",
    url: "https://www.federalreserve.gov/newsevents/pressreleases/monetary20261209a.htm",
    publishedAt: "2026-12-09",
    issuerId: "us",
    ...over,
  };
}

const ECB_DECISION = fedDoc({
  title: "Monetary policy decisions",
  titleKo: "통화정책 결정",
  url: "https://www.ecb.europa.eu//press/pr/date/2026/html/ecb.mp261217~a1b2c3d4e5.en.html",
  publishedAt: "2026-12-17",
  issuerId: "eu",
});

const EIA_OUTLOOK = fedDoc({
  title: "EIA sees global oil stocks increasing amidst shifting dynamics for global oil trade",
  titleKo: "EIA, 세계 원유 재고 증가 전망",
  url: "https://www.eia.gov/pressroom/releases/press595.php",
  publishedAt: "2026-12-08",
  issuerId: "us",
});

function market(question: string) {
  return { keywordIds: [] as string[], subjectIds: [] as string[], topic: "other" as const, question };
}

describe("거시 예측시장의 공식 근거 — 연준·ECB·EIA", () => {
  it("연준 금리 시장에는 FOMC 성명이 붙는다", () => {
    const docs = officialDocsFor(market("Fed rate cut in March 2026?"), [fedDoc()], NOW);
    expect(docs.map((d) => d.url)).toEqual([fedDoc().url]);
  });

  it("미국 물가 시장에도 통화정책 발표가 붙는다", () => {
    expect(officialDocsFor(market("Will US inflation be above 4% in 2026?"), [fedDoc()], NOW)).toHaveLength(1);
  });

  it("ECB 시장에는 연준 문서가 붙지 않고 ECB 결정이 붙는다", () => {
    expect(officialDocsFor(market("Will the ECB cut rates in March 2027?"), [fedDoc()], NOW)).toEqual([]);
    expect(officialDocsFor(market("Will the ECB cut rates in March 2027?"), [ECB_DECISION], NOW)).toHaveLength(1);
  });

  it("원유 시장에는 EIA 전망이 붙고 연준 성명은 붙지 않는다", () => {
    const docs = [fedDoc(), EIA_OUTLOOK];
    expect(officialDocsFor(market("Brent crude above $90 in March?"), docs, NOW).map((d) => d.url)).toEqual([
      EIA_OUTLOOK.url,
    ]);
  });

  it("군사·해협 시장에는 거시 문서가 붙지 않는다", () => {
    const docs = [fedDoc(), ECB_DECISION, EIA_OUTLOOK];
    for (const question of [
      "Will Iran close the Strait of Hormuz by June 30?",
      "Will Russia capture Pokrovsk in 2027?",
      "Will China blockade Taiwan by 2027?",
    ]) {
      expect(officialDocsFor(market(question), docs, NOW)).toEqual([]);
    }
  });

  it("14일 창 밖의 문서는 세지 않는다", () => {
    const old = fedDoc({ publishedAt: "2026-11-01" });
    expect(officialDocsFor(market("Fed rate cut in March 2026?"), [old], NOW)).toEqual([]);
  });

  it("근거 축은 정확히 맞은 문서로 센다(넓힌 매칭 아님)", () => {
    const reviewed = officialDocsReviewed(market("Fed rate cut in March 2026?"), [fedDoc()], NOW);
    expect(reviewed.match).toBe("strict");
    expect(reviewed.docs).toHaveLength(1);
  });
});

function polled(over: Partial<PolledDoc> = {}): PolledDoc {
  return {
    id: "doc1",
    issuerId: "us",
    kind: "statement",
    weight: "unilateral",
    title: "Federal Reserve issues FOMC statement",
    url: "https://www.federalreserve.gov/newsevents/pressreleases/monetary20261209a.htm",
    publishedAt: "2026-12-09",
    summary: "Federal Reserve issues FOMC statement",
    tags: "topic:monetary-policy,topic:rates,topic:macro",
    feed: "미국 연준 · 통화정책 발표(FOMC 성명·의사록·경제전망)",
    agency: "Federal Reserve",
    ...over,
  };
}

const AT = Date.parse("2026-12-10T09:00:00Z");

describe("속보 카드에 거시 문서 붙이기", () => {
  it("핵심 항로 지명이 붙은 에너지 문서도 전선 속보에는 붙지 않는다", () => {
    const eiaHormuz = polled({
      id: "doc3",
      title: "EIA increases global oil production forecast after the opening of the Strait of Hormuz",
      url: "https://www.eia.gov/pressroom/releases/press590.php",
      summary: "",
      tags: "hormuz,topic:energy,topic:macro",
      agency: "Energy Information Administration",
      feed: "미국 에너지정보청(EIA) · 보도자료(단기 에너지 전망)",
    });
    expect(polledDocsForFlash("Tanker attacked near the Strait of Hormuz", AT + 86_400_000, [eiaHormuz])).toEqual([]);
    expect(polledDocsForFlash("Iran threatens to close the Strait of Hormuz", AT + 86_400_000, [eiaHormuz])).toEqual([]);
  });

  it("에너지 가격 속보에는 EIA 문서가 붙는다", () => {
    const eia = polled({
      id: "doc4",
      title: "EIA sees global oil stocks increasing amidst shifting dynamics for global oil trade",
      url: "https://www.eia.gov/pressroom/releases/press595.php",
      summary: "Short-Term Energy Outlook forecasts crude oil and natural gas prices.",
      tags: "topic:energy,topic:macro",
      agency: "Energy Information Administration",
      feed: "미국 에너지정보청(EIA) · 보도자료(단기 에너지 전망)",
    });
    const matches = polledDocsForFlash("Brent crude jumps 4% after Hormuz closure", AT + 86_400_000, [eia]);
    expect(matches.map((m) => m.doc.id)).toEqual(["doc4"]);
  });

  it("금리 속보에는 연준 성명이 붙고 이유가 남는다", () => {
    const matches = polledDocsForFlash("연준, 기준금리 25bp 인하", AT + 86_400_000, [polled()]);
    expect(matches).toHaveLength(1);
    expect(matches[0].reasons.topics).toContain("macro");
    expect(matches[0].reasons.topics).toContain("rates");
  });

  it("군사·전선 속보에는 붙지 않는다", () => {
    for (const text of [
      "Tanker attacked near the Strait of Hormuz",
      "Russia strikes Kharkiv with drones",
      "Hezbollah fires rockets at Israel",
    ]) {
      expect(polledDocsForFlash(text, AT + 86_400_000, [polled()])).toEqual([]);
    }
  });

});
