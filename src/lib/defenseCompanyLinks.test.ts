import { describe, expect, it } from "vitest";
import type { DscaFmsItem } from "@/lib/dscaFms";
import type { OfficialRecord } from "@/lib/officialRecords";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import { containsCausalClaimWording } from "@/lib/stockWindowClues";
import { containsAdviceWording as containsPanelAdviceWording } from "@/components/globe/markets/SecFinancialsPanel";
import {
  buildDefenseAwardsForTicker,
  containsDefenseAdviceWording,
  defenseAwardsFeedLabel,
  defenseAwardsFeedStatusText,
  defenseAwardsLinksLiteNote,
  defenseAwardsLinksNote,
  defenseAwardsLinksTitle,
  defenseAwardsOpenOriginalLabel,
  defenseAwardsTruncatedCopy,
  defenseAwardsWindowNote,
  defenseCompanyBasisLabel,
  defenseCompanyBasisShort,
  defenseCompanyLinksHeading,
  defenseLinksForDscaItem,
  defenseLinksForOfficialRecord,
  defenseLinksForPolledDoc,
  defenseLinksForText,
  type DefenseMatchBasis,
} from "./defenseCompanyLinks";

function officialRecord(over: Partial<OfficialRecord> = {}): OfficialRecord {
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
    summary: "2026-12-18 Air Force contract award. Value: $276,300,000.",
    excerpt: "Lockheed Martin Corp., Fort Worth, Texas, is awarded a $276,300,000 modification for F-35 aircraft.",
    sourceUrl: "https://www.war.gov/News/Contracts/Contract/Article/4681998/",
    countries: [],
    matchedKeywords: ["F-35", "LMT", "AIR FORCE", "DoD contract"],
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
    sourceUrl: "https://www.federalregister.gov/documents/2026/11/20/2026-23656/arms-sales-notification",
    ...over,
  };
}

function polledDoc(over: Partial<PolledDoc> = {}): PolledDoc {
  return {
    id: "doc-1",
    issuerId: "us",
    kind: "press-release",
    weight: "unilateral",
    title: "Contracts for Dec. 18, 2026",
    url: "https://www.war.gov/News/Contracts/Contract/Article/4681998/contracts-for-dec-18-2026/",
    publishedAt: "2026-12-18T22:00:09.000Z",
    summary: "Department of War contract announcement.",
    tags: "place:us,ticker:LMT,contract-usd:276300000",
    feed: "war-contracts",
    agency: "U.S. Department of Defense",
    ...over,
  };
}

describe("defenseLinksForOfficialRecord — 국방부 계약 원문 → 연관 상장 방산사", () => {
  it("계약 문단에서 읽은 티커를 최우선 근거로 달고, 본문에 회사명이 있으면 함께 잡는다", () => {
    const links = defenseLinksForOfficialRecord(
      officialRecord({ tickers: ["LMT"], excerpt: "Lockheed Martin Corp. and Raytheon Co. were awarded contracts." }),
    );
    expect(links.map((row) => row.ticker)).toEqual(["LMT", "RTX"]);
    expect(links[0]).toMatchObject({ ticker: "LMT", basis: "official-ticker" });
    expect(links[1]).toMatchObject({ ticker: "RTX", basis: "document-name" });
    expect(links[1]?.matchedTerms).toContain("Raytheon");
  });

  it("다른 회사만 있는 계약 원문에는 그 회사만 붙는다", () => {
    const links = defenseLinksForOfficialRecord(
      officialRecord({
        tickers: ["RTX"],
        title: "U.S. Navy · Raytheon Co. — $90.0M",
        summary: "2026-12-18 Navy contract award.",
        excerpt: "Raytheon Co. was awarded a $90,000,000 contract for Tomahawk missiles.",
        matchedKeywords: [],
      }),
    );
    expect(links.map((row) => row.ticker)).toEqual(["RTX"]);
    expect(links[0]?.basis).toBe("official-ticker");
  });

  it("회사 이름도 티커도 없는 일반 관보 문서에는 억지로 붙이지 않는다", () => {
    expect(
      defenseLinksForOfficialRecord(
        officialRecord({
          id: "ofac:1",
          sourceId: "ofac",
          source: "U.S. Treasury OFAC",
          agency: "U.S. Department of the Treasury",
          title: "Sanctions designation",
          summary: "Treasury designated two entities.",
          excerpt: "",
          tickers: undefined,
          matchedKeywords: [],
        }),
      ),
    ).toEqual([]);
  });
});

describe("defenseLinksForDscaItem — DSCA 무기판매 통보 → 연관 상장 방산사", () => {
  it("원문에 업체가 없어도 무기 체계명 키워드로만 잇고, 수주 확인이 아님을 근거 이름에 밝힌다", () => {
    const links = defenseLinksForDscaItem(dscaItem());
    expect(links.map((row) => row.ticker)).toEqual(["RTX"]);
    expect(links[0]?.basis).toBe("weapon-system");
    expect(links[0]?.matchedTerms).toContain("Tomahawk");
    expect(defenseCompanyBasisLabel("weapon-system", false)).toContain("수주 확인 아님");
    expect(defenseCompanyBasisShort("weapon-system", false)).toContain("수주 확인 아님");
  });

  it("F-35 통보는 주계약자·엔진 업체로 알려진 상장사 두 곳을 체계명 키워드로 잡는다", () => {
    const links = defenseLinksForDscaItem(
      dscaItem({
        documentNumber: "2026-23641",
        transmittalNo: "26-69",
        country: "Saudi Arabia",
        title: "Kingdom of Saudi Arabia--F-35 Lightning II Joint Strike Fighter",
        system: "F-35 Lightning II Joint Strike Fighter",
        valueText: "$24.3 billion",
      }),
    );
    expect(links.map((row) => row.ticker)).toEqual(["LMT", "RTX"]);
    expect(links.every((row) => row.basis === "weapon-system")).toBe(true);
  });

  it("체계명이 무엇도 가리키지 않으면 빈 배열이다", () => {
    expect(
      defenseLinksForDscaItem(
        dscaItem({ title: "Country--Communications Support", system: "Communications Support" }),
      ),
    ).toEqual([]);
  });
});

describe("defenseLinksForPolledDoc — /api/official-docs 문서 → 연관 상장 방산사", () => {
  it("문서 태그의 ticker:를 읽어 연결한다", () => {
    const links = defenseLinksForPolledDoc(polledDoc());
    expect(links).toHaveLength(1);
    expect(links[0]).toMatchObject({ ticker: "LMT", basis: "ticker-tag" });
  });

  it("태그가 없어도 원문 제목·요약에 회사명이 있으면 연결한다", () => {
    const links = defenseLinksForPolledDoc(polledDoc({ tags: "", title: "Lockheed Martin awarded F-35 contract", summary: "" }));
    expect(links.map((row) => row.ticker)).toContain("LMT");
    expect(links[0]?.basis).toBe("document-name");
  });

  it("국방부 문서가 아닌 일반 기관 문서에서는 체계명만으로 연결하지 않는다", () => {
    const links = defenseLinksForPolledDoc(
      polledDoc({ tags: "", title: "F-35 program review", summary: "", agency: "State Department", feed: "dos" }),
    );
    expect(links).toEqual([]);
  });

  it("국방부 문서의 체계명은 체계명 근거로 연결한다", () => {
    const links = defenseLinksForPolledDoc(
      polledDoc({ tags: "", title: "F-35 Lightning II contract award", summary: "", agency: "Department of Defense", feed: "war-contracts" }),
    );
    expect(links.map((row) => row.ticker)).toEqual(["LMT", "RTX"]);
    expect(links.every((row) => row.basis === "weapon-system")).toBe(true);
  });

  it("임의의 원문 글에서도 회사명·티커를 찾는다", () => {
    expect(defenseLinksForText("General Dynamics and Boeing were named.").map((row) => row.ticker)).toEqual(["GD", "BA"]);
    expect(defenseLinksForText("BAE Systems plc")).toEqual([expect.objectContaining({ ticker: "BAESY", basis: "document-name" })]);
  });
});

describe("buildDefenseAwardsForTicker — 종목 → 국방부 계약·DSCA 통보 양방향", () => {
  it("한 종목에 맞는 DoD 계약과 DSCA 통보만 세고 최신순으로 세운다", () => {
    const out = buildDefenseAwardsForTicker({
      ticker: "LMT",
      officialRecords: [
        officialRecord({ id: "dod-lmt", tickers: ["LMT"], publishedAt: "2026-12-18T22:00:09.000Z" }),
        officialRecord({
          id: "dod-rtx",
          tickers: ["RTX"],
          title: "U.S. Navy · Raytheon Co. — $90.0M",
          summary: "2026-12-18 Navy contract award.",
          excerpt: "Raytheon Co. was awarded a $90,000,000 contract.",
          matchedKeywords: [],
          publishedAt: "2026-12-19T22:00:09.000Z",
        }),
        // DoD 계약이 아닌 공식 문서는 이 연결에서 세지 않는다
        officialRecord({
          id: "fr-lmt",
          sourceId: "federal-register",
          source: "Federal Register",
          title: "Lockheed Martin notice",
          excerpt: "Lockheed Martin",
          tickers: ["LMT"],
        }),
      ],
      dscaItems: [
        dscaItem({ documentNumber: "2026-23641", title: "Saudi Arabia--F-35 Lightning II", system: "F-35 Lightning II", publishedDate: "2026-11-20" }),
        dscaItem({ documentNumber: "2026-23656", title: "Australia--Tomahawk Capability Development", system: "Tomahawk Capability Development", publishedDate: "2026-11-21" }),
      ],
    });
    expect(out.counts).toEqual({ contracts: 1, dsca: 1, total: 2 });
    expect(out.contracts.map((row) => row.id)).toEqual(["dod-lmt"]);
    expect(out.contracts[0]?.basis).toBe("official-ticker");
    expect(out.dsca.map((row) => row.id)).toEqual(["dsca:2026-23641"]);
    expect(out.dsca[0]?.basis).toBe("weapon-system");
    expect(out.status).toEqual({ officialRecords: "ok", dsca: "ok" });
  });

  it("피드를 못 받았으면 0건으로 채우지 않고 상태를 미확인·확인 중으로 남긴다", () => {
    const out = buildDefenseAwardsForTicker({
      ticker: "LMT",
      officialRecords: [],
      officialRecordsStatus: "unavailable",
      dscaItems: [],
      dscaStatus: "loading",
    });
    expect(out.counts).toEqual({ contracts: 0, dsca: 0, total: 0 });
    expect(out.status).toEqual({ officialRecords: "unavailable", dsca: "loading" });
  });
});

describe("defenseCompanyLinks 문구 가드 — 투자 의견·인과 단정이 없다", () => {
  it("모든 표시 문구에 매수·매도·목표가 같은 투자 의견이나 주가 인과 단정이 없다", () => {
    const bases: DefenseMatchBasis[] = ["official-ticker", "ticker-tag", "document-name", "weapon-system"];
    const copies: string[] = [];
    for (const en of [false, true]) {
      copies.push(
        defenseAwardsLinksTitle(en),
        defenseAwardsLinksNote(en),
        defenseAwardsLinksLiteNote(en),
        defenseCompanyLinksHeading(en),
        defenseAwardsOpenOriginalLabel(en),
        defenseAwardsWindowNote(en),
        defenseAwardsTruncatedCopy(3, 5, en),
        defenseAwardsFeedLabel("dod-contracts", en),
        defenseAwardsFeedLabel("dsca", en),
        defenseAwardsFeedStatusText("dod-contracts", "ok", 2, en),
        defenseAwardsFeedStatusText("dsca", "unavailable", 0, en),
        ...bases.flatMap((basis) => [defenseCompanyBasisLabel(basis, en), defenseCompanyBasisShort(basis, en)]),
      );
    }
    for (const text of copies) {
      expect(containsDefenseAdviceWording(text), text).toBe(false);
      expect(containsPanelAdviceWording(text), text).toBe(false);
      expect(containsCausalClaimWording(text), text).toBe(false);
      for (const banned of ["매수", "매도", "목표가", "투자의견", "상승 이유", "하락 이유", "때문에"]) {
        expect(text, text).not.toContain(banned);
      }
    }
    expect(containsDefenseAdviceWording("매수 추천")).toBe(true);
  });
});
