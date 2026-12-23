import { describe, expect, it } from "vitest";
import type { DossierDocRow, DossierRow, DossierVault } from "@/lib/dossier/build";
import type { RelatedArticle } from "@/lib/officialDocs/match";
import {
  buildDossierEvidence,
  countEvidence,
  EVIDENCE_PAGE_SIZE,
  EVIDENCE_TIERS,
} from "@/lib/dossier/evidence";

function doc(id: string, over: Partial<DossierDocRow> = {}): DossierDocRow {
  return {
    id,
    title: `문서 ${id}`,
    issuer: "미 국무부",
    date: "2026-12-05",
    href: `https://example.gov/${id}`,
    kindLabel: "성명",
    note: null,
    ...over,
  };
}

function row(id: string, claim: string, href: string | null): DossierRow {
  return {
    id,
    n: "01",
    claim,
    sourceType: "보도 · 원문 링크",
    status: "likely",
    statusLabel: "유력",
    result: "match",
    note: "",
    href,
    hrefLabel: "원문 열기 ↗",
    pdfHref: null,
    preview: { outlet: "매체", title: null, at: null, excerpt: null },
    body: null,
    looked: true,
  };
}

function vault(over: Partial<DossierVault> = {}): DossierVault {
  return { filings: [], statements: [], research: [], sequence: [], nextChecks: [], ...over };
}

function article(over: Partial<RelatedArticle> = {}): RelatedArticle {
  return {
    title: "기사 제목",
    url: "https://press.example/a",
    source: "로이터",
    at: Date.parse("2026-12-05T09:30:00Z"),
    tier: 1,
    label: null,
    ...over,
  };
}

describe("buildDossierEvidence", () => {
  it("묶음은 1차 발표 → 주요 매체 → 싱크탱크 순서로 늘 세 개다", () => {
    const groups = buildDossierEvidence({ vault: vault(), en: false });
    expect(groups.map((g) => g.tier)).toEqual([...EVIDENCE_TIERS]);
    expect(groups.map((g) => g.total)).toEqual([0, 0, 0]);
  });

  it("정부 문서는 1차 발표, 같은 사건 보도는 주요 매체로 간다", () => {
    const groups = buildDossierEvidence({
      vault: vault({ statements: [doc("s1")], filings: [doc("f1", { kindLabel: "팩트시트" })] }),
      articles: [article()],
      en: false,
    });
    const [primary, press] = groups;
    expect(primary!.rows.map((r) => r.id).sort()).toEqual(["f1", "s1"]);
    expect(press!.rows.map((r) => r.id)).toEqual([`press:${article().url}`]);
  });

  it("좌표 없는 사건의 비좌표 1차 신호도 1차 발표 묶음에 붙는다", () => {
    const groups = buildDossierEvidence({
      vault: vault(),
      primarySignals: [
        {
          id: "nc:bgp:IR",
          title: "이란 BGP 프리픽스 감소 · 2026-12-06 12:00 UTC",
          issuer: "RIPE NCC (RIPEstat)",
          date: "2026-12-06 12:00 UTC",
          href: "https://stat.ripe.net/data/country-resource-stats/data.json?resource=IR",
          kindLabel: "1차 신호 · BGP 라우팅",
          note: "사건 글에 나온 나라(이란)와 통신·사이버 사안이 맞아 연결했습니다. 직접 인과는 미확인입니다.",
          summaryExcerpt: null,
          supports: null,
        },
      ],
      en: false,
    });
    expect(groups[0]!.rows.map((r) => r.id)).toEqual(["nc:bgp:IR"]);
    expect(groups[0]!.rows[0]!.kindLabel).toBe("1차 신호 · BGP 라우팅");
    expect(countEvidence(groups)).toBe(1);
  });

  it("싱크탱크는 받아 둔 것이 없으면 빈 묶음으로 남는다", () => {
    const groups = buildDossierEvidence({ vault: vault({ statements: [doc("s1")] }), en: false });
    expect(groups.find((g) => g.tier === "research")).toEqual({
      tier: "research",
      rows: [],
      total: 0,
    });
  });

  it("근거가 어느 판단을 뒷받침하는지 대조표 행에서 찾아 붙인다", () => {
    const target = doc("s1");
    const groups = buildDossierEvidence({
      vault: vault({ statements: [target] }),
      rows: [row("report", "러시아가 댐을 땜빵했다", target.href)],
      en: false,
    });
    expect(groups[0]!.rows[0]!.supports).toBe("러시아가 댐을 땜빵했다");
  });

  it("대조표에 없는 문서는 supports 없이 배경 자료로 남는다", () => {
    const groups = buildDossierEvidence({
      vault: vault({ statements: [doc("s1")] }),
      rows: [row("report", "다른 주소", "https://other.example/x")],
      en: false,
    });
    expect(groups[0]!.rows[0]!.supports).toBeNull();
  });

  it("같은 주소는 한 번만 싣고 1차 발표가 자리를 먼저 잡는다", () => {
    const shared = "https://example.gov/same";
    const groups = buildDossierEvidence({
      vault: vault({
        statements: [doc("s1", { href: shared })],
        filings: [doc("f1", { href: `${shared}/` })],
      }),
      articles: [article({ url: shared })],
      en: false,
    });
    expect(groups[0]!.rows.map((r) => r.id)).toEqual(["s1"]);
    expect(groups[1]!.rows).toEqual([]);
  });

  it("묶음 안은 발표일시 최신순이고, 시각을 못 읽는 항목은 맨 뒤로 간다", () => {
    const groups = buildDossierEvidence({
      vault: vault({
        statements: [
          doc("old", { date: "2026-12-01" }),
          doc("new", { date: "2026-12-06" }),
          doc("undated", { date: "" }),
        ],
      }),
      en: false,
    });
    expect(groups[0]!.rows.map((r) => r.id)).toEqual(["new", "old", "undated"]);
  });

  it("보도는 시분까지 적고, 당사자 매체는 그렇게 이름표를 단다", () => {
    const groups = buildDossierEvidence({
      vault: vault(),
      articles: [
        article({ url: "https://press.example/1", tier: 1 }),
        article({ url: "https://press.example/2", tier: 3, source: "타스", label: "러시아 국영" }),
      ],
      en: false,
    });
    const press = groups[1]!.rows;
    const state = press.find((r) => r.issuer === "타스")!;
    expect(state.kindLabel).toBe("당사자 매체 · 러시아 국영");
    expect(state.date).toBe("2026-12-05 09:30 UTC");
  });

  it("자동 수집 공식 문서는 1차 발표에 붙고 붙은 이유를 한 줄로 달는다", () => {
    const groups = buildDossierEvidence({
      vault: vault(),
      polledDocs: [
        {
          doc: {
            id: "p1",
            issuerId: "us",
            kind: "statement",
            weight: "unilateral",
            title: "Statement on Red Sea attacks",
            url: "https://state.gov/p1",
            publishedAt: "2026-12-04",
            summary: "요약",
            tags: "",
            feed: "f",
            agency: "a",
          },
          score: 4,
          reasons: { places: ["redsea"], topics: [], terms: [], families: [], actor: true },
        },
      ],
      rows: [row("report", "홍해 상선 피격", "https://state.gov/p1")],
      en: false,
    });
    const entry = groups[0]!.rows[0]!;
    expect(entry.issuer).toBe("미국");
    expect(entry.kindLabel).toBe("성명");
    expect(entry.note).toContain("붙은 이유");
    expect(entry.supports).toBe("홍해 상선 피격");
  });

  it("싱크탱크 분석 글은 마지막 묶음에 들어간다", () => {
    const groups = buildDossierEvidence({
      vault: vault(),
      analyses: [
        {
          item: {
            url: "https://thinktank.example/a",
            title: "What the drone campaign means",
            publishedAt: "2026-12-06T00:00:00Z",
            author: "A. Analyst",
            tags: [],
            summary: "분석 요약",
            source: { id: "tt", name: "CSIS", org: "CSIS" },
          },
          score: 5,
          reasons: { models: [], places: [], terms: [], actor: false },
        },
      ],
      en: false,
    });
    expect(groups[2]!.rows.map((r) => r.issuer)).toEqual(["CSIS"]);
    expect(groups[2]!.rows[0]!.kindLabel).toBe("분석");
    expect(groups[2]!.rows[0]!.date).toBe("2026-12-06 00:00 UTC");
  });

  it("매체 이름이 주소로 들어오면 호스트만 남긴다", () => {
    const groups = buildDossierEvidence({
      vault: vault(),
      articles: [article({ url: "https://news.example/1", source: "https://houseofsaud.com/" })],
      en: false,
    });
    expect(groups[1]!.rows[0]!.issuer).toBe("houseofsaud.com");
  });

  it("총계와 「더 보기」 기준은 화면이 그대로 쓴다", () => {
    const many = Array.from({ length: 12 }, (_, i) => article({ url: `https://press.example/${i}` }));
    const groups = buildDossierEvidence({ vault: vault(), articles: many, en: false });
    expect(countEvidence(groups)).toBe(12);
    expect(EVIDENCE_PAGE_SIZE).toBe(10);
  });
});
