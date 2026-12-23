import { createElement } from "react";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { DscaFeedState } from "@/components/globe/hooks/useSecDscaLive";
import type { DscaFmsFeedPayload, DscaFmsItem } from "@/lib/dscaFms";
import type { OfficialRecord } from "@/lib/officialRecords";
import type { PolledDoc, PolledDocMatch } from "@/lib/officialDocs/matchPolled";
import { defenseLinksForDscaItem } from "@/lib/defenseCompanyLinks";
import { DefenseAwardsLinks } from "./DefenseAwardsLinks";
import { DefenseCompanyLinks } from "@/components/globe/DefenseCompanyLinks";
import { PolledDocsSection } from "@/components/globe/PolledDocsSection";
import { containsAdviceWording } from "./SecFinancialsPanel";

function record(over: Partial<OfficialRecord> = {}): OfficialRecord {
  return {
    id: "dod-contracts:4681998:1",
    docNumber: "DOD-4681998-01",
    agency: "U.S. Department of Defense · Contracts",
    source: "U.S. DoD Contracts",
    sourceId: "dod-contracts",
    publishedAt: "2026-12-18T22:00:09.000Z",
    tier: 1,
    importanceTier: 1,
    title: "U.S. Air Force · Lockheed Martin Corp. — $276.3M",
    summary: "2026-12-18 Air Force contract award.",
    excerpt: "Lockheed Martin Corp. is awarded a $276,300,000 modification for F-35 aircraft.",
    sourceUrl: "https://www.war.gov/News/Contracts/Contract/Article/4681998/",
    countries: [],
    matchedKeywords: ["F-35", "LMT"],
    tickers: ["LMT"],
    ...over,
  };
}

function dsca(over: Partial<DscaFmsItem> = {}): DscaFmsItem {
  return {
    id: "2026-23641",
    documentNumber: "2026-23641",
    transmittalNo: "26-69",
    kind: "proposed",
    purchaser: "Kingdom of Saudi Arabia",
    country: "Saudi Arabia",
    title: "Kingdom of Saudi Arabia--F-35 Lightning II Joint Strike Fighter",
    system: "F-35 Lightning II Joint Strike Fighter",
    valueUsd: 24_300_000_000,
    valueText: "$24.3 billion",
    congressNotified: "September 17, 2026",
    summary: "",
    publishedDate: "2026-11-20",
    sourceUrl: "https://www.federalregister.gov/documents/2026/11/20/2026-23641/arms-sales-notification",
    ...over,
  };
}

const DSCA_OK: DscaFeedState = {
  kind: "ok",
  payload: {
    ok: true,
    fetchedAt: "2026-12-22T09:00:00.000Z",
    items: [dsca()],
    sources: [{ id: "federal-register", name: "Federal Register — DSCA arms sales notices", ok: true, count: 1 }],
  } satisfies DscaFmsFeedPayload,
};

function renderAwards(over: Partial<Parameters<typeof DefenseAwardsLinks>[0]> = {}): string {
  return renderToStaticMarkup(
    createElement(DefenseAwardsLinks, {
      ticker: "LMT",
      lang: "ko",
      companyName: "Lockheed Martin Corp",
      officialRecords: [record()],
      officialRecordsStatus: "ok",
      dscaState: DSCA_OK,
      ...over,
    }),
  ).replace(/<!--\s*-->/g, "");
}

describe("DefenseAwardsLinks — 종목 카드의 국방부 계약·DSCA 무기판매 연결", () => {
  it("계약 공고 수와 DSCA 통보 수를 세고 원문 링크·근거를 함께 그린다", () => {
    const html = renderAwards();
    expect(html).toContain("data-defense-awards");
    expect(html).toContain('data-defense-awards-ticker="LMT"');
    expect(html).toContain('data-defense-awards-total="2"');
    expect(html).toContain("미 국방부 계약 · DSCA 무기판매 연결");
    expect(html).toContain('data-defense-awards-feed="dod-contracts"');
    expect(html).toContain('data-defense-awards-feed="dsca"');
    expect(html).toContain('data-defense-awards-item="dod-contracts"');
    expect(html).toContain('data-defense-awards-item="dsca"');
    expect(html).toContain("국방부 계약 공고");
    expect(html).toContain("DSCA 무기판매 통보");
    expect(html.match(/1건 연결/g) ?? []).toHaveLength(2);
    expect(html).toContain("U.S. Air Force · Lockheed Martin Corp. — $276.3M");
    expect(html).toContain("Kingdom of Saudi Arabia--F-35 Lightning II Joint Strike Fighter");
    expect(html).toContain("체계명 연관 · 수주 확인 아님");
    expect(html).toContain('href="https://www.war.gov/News/Contracts/Contract/Article/4681998/"');
    expect(html).toContain('href="https://www.federalregister.gov/documents/2026/11/20/2026-23641/arms-sales-notification"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain("data-defense-awards-note");
    expect(html).toContain("data-defense-awards-guard");
    expect(html).toContain("동시간대 확인된 계약 공시 · 원인 단정 아님");
    expect(html).toContain("투자 권유·매매 의견이 아닙니다");
    // 표시 문구에는 주소를 쓰지 않는다
    const visible = html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
    expect(visible).not.toContain("http");
    expect(visible).not.toContain("www.");
    expect(containsAdviceWording(html)).toBe(false);
    for (const banned of ["매수", "매도", "목표가", "투자의견", "상승 이유", "하락 이유"]) {
      expect(html).not.toContain(banned);
    }
  });

  it("피드를 못 받았으면 0건이 아니라 미확인으로 적고 로딩 중은 확인 중으로 적는다", () => {
    const unavailable = renderAwards({
      officialRecords: [],
      officialRecordsStatus: "unavailable",
      dscaState: { kind: "error" },
    });
    expect(unavailable).toContain('data-defense-awards-status="unavailable"');
    expect(unavailable).toContain("미확인");
    expect(unavailable).not.toContain("0건");
    expect(unavailable).not.toContain('data-defense-awards-total="0"');

    const loading = renderAwards({
      officialRecords: [],
      officialRecordsStatus: "loading",
      dscaState: { kind: "loading" },
    });
    expect(loading).toContain('data-defense-awards-status="loading"');
    expect(loading).toContain("확인 중…");
  });

  it("경량 모드에서는 추가 조회 안내만 남기고 연결 목록을 그리지 않는다", () => {
    const lite = renderAwards({ officialRecords: [], dscaState: undefined, ultraLite: true });
    expect(lite).toContain("data-defense-awards-lite");
    expect(lite).toContain("라이트 모드");
    expect(lite).not.toContain("data-defense-awards-item");
  });

  it("영어 화면에는 한국어가 남지 않는다", () => {
    const html = renderAwards({ lang: "en" });
    expect(html).toContain("U.S. DoD contracts · DSCA arms sales links");
    expect(html).toContain("DoD contract notices");
    expect(html).toContain("DSCA arms-sale notices");
    expect(html).toContain("not investment advice");
    expect(html).not.toMatch(/[가-힣]/);
  });

  it("1,000건처럼 3건을 넘으면 최신 3건만 보여 주고 총계는 그대로 적는다", () => {
    const many = Array.from({ length: 5 }, (_, i) =>
      record({
        id: `dod-${i}`,
        publishedAt: `2026-12-${String(10 + i).padStart(2, "0")}T22:00:09.000Z`,
        title: `U.S. Army · Lockheed Martin Corp. — $${i + 1}00M`,
      }),
    );
    const html = renderAwards({ officialRecords: many, dscaState: undefined });
    expect(html).toContain('data-defense-awards-total="5"');
    expect(html).toContain("최신 3건만 표시 · 전체 5건");
    expect(html.match(/data-defense-awards-item="dod-contracts"/g) ?? []).toHaveLength(3);
  });
});

describe("DefenseCompanyLinks — 공식 문서 옆 연관 상장 방산사 칩", () => {
  it("DSCA 통보의 체계명 연관 상장사를 칩으로 그리고, 수주 확인이 아님을 함께 적는다", () => {
    const links = defenseLinksForDscaItem(
      dsca({ title: "Australia--Tomahawk Capability Development", system: "Tomahawk Capability Development" }),
    );
    expect(links.map((row) => row.ticker)).toEqual(["RTX"]);
    const html = renderToStaticMarkup(
      createElement(DefenseCompanyLinks, { links, en: false, tone: "dark" }),
    ).replace(/<!--\s*-->/g, "");
    expect(html).toContain("data-defense-company-links");
    expect(html).toContain('data-defense-company-link="RTX"');
    expect(html).toContain('data-defense-link-basis="weapon-system"');
    expect(html).toContain("체계명 연관 · 수주 확인 아님");
    expect(html).toContain("무기 체계명 키워드 연관(수주 확인 아님)");
    expect(containsAdviceWording(html)).toBe(false);
  });

  it("연관 상장사가 없으면 아무것도 그리지 않는다", () => {
    expect(renderToStaticMarkup(createElement(DefenseCompanyLinks, { links: [], en: false }))).toBe("");
  });

  it("영어 화면 칩에는 한국어가 남지 않는다", () => {
    const html = renderToStaticMarkup(
      createElement(DefenseCompanyLinks, { links: defenseLinksForDscaItem(dsca()), en: true, tone: "paper" }),
    );
    expect(html).not.toMatch(/[가-힣]/);
  });
});

describe("공식 문서 → 상장사 연결이 실제 화면에 꽂혀 있다", () => {
  it("PolledDocsSection이 ticker: 태그가 붙은 공식 문서에 상장사 칩을 그린다", () => {
    const doc: PolledDoc = {
      id: "doc-1",
      issuerId: "us",
      kind: "press-release",
      weight: "unilateral",
      title: "Contracts for Dec. 18, 2026",
      url: "https://www.war.gov/News/Contracts/Contract/Article/4681998/",
      publishedAt: "2026-12-18T22:00:09.000Z",
      summary: "Department of War contract announcement.",
      tags: "place:us,ticker:LMT,contract-usd:276300000",
      feed: "war-contracts",
      agency: "U.S. Department of Defense",
    };
    const match: PolledDocMatch = {
      doc,
      score: 1,
      reasons: { places: [], topics: [], terms: [], families: [], actor: false },
    };
    const html = renderToStaticMarkup(
      createElement(PolledDocsSection, { matches: [match], en: false }),
    ).replace(/<!--\s*-->/g, "");
    expect(html).toContain('data-defense-company-link="LMT"');
    expect(html).toContain('data-defense-link-basis="ticker-tag"');
    expect(html).toContain("문서에 붙은 티커 태그");
    expect(html).toContain("록히드마틴");
    expect(containsAdviceWording(html)).toBe(false);
  });

  it("속보 근거·사건 파일·공식 원문 묶음·공식 원문 줄·DSCA 패널·종목 카드에 각각 연결돼 있다", () => {
    const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");
    expect(read("../../globe/FlashEvidence.tsx")).toContain("<SourceLineageBlock en={en} articles={articles} />");
    expect(read("../../globe/ParchmentDossier.tsx")).toContain("<SourceLineageBlock en={en} articles={verdict.articles} />");
    expect(read("../../globe/DocBundle.tsx")).toContain("<SourceLineageBlock en={en} articles={bundle.articles} />");
    expect(read("../../globe/DocBundle.tsx")).toContain("<DefenseCompanyLinks links={docCompanyLinks}");
    expect(read("../../globe/OfficialRecordsStrip.tsx")).toContain("<DefenseCompanyLinks links={companyLinks}");
    expect(read("../../globe/SecDscaLivePanel.tsx")).toContain("<DefenseCompanyLinks links={companyLinks}");
    expect(read("../../globe/DossierContextSection.tsx")).toContain("<DefenseCompanyLinks links={doc.companyLinks}");
    expect(read("./SecFinancialsPanel.tsx")).toContain("<DefenseAwardsLinks");
  });
});
