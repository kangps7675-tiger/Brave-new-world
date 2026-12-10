import { describe, expect, it } from "vitest";
import type { StackItem } from "@/lib/incidentStack/build";
import type { PolledDoc, PolledDocMatch } from "@/lib/officialDocs/matchPolled";
import type { FlashVerdictBundle } from "@/lib/news/flashVerdictFor";
import type { RelatedArticle } from "@/lib/officialDocs/match";
import {
  DEEP_REPORT_GLOSSARY,
  buildCaseSheet,
  buildDocSheet,
  buildResearchSheet,
  caseCategories,
  docKindLabel,
  formatDay,
  officialReadGuide,
  plainAxisLabel,
  researchForText,
  researchSameField,
  type ResearchItem,
} from "@/lib/mobileApp/deepReport";

const item: StackItem = {
  id: "flash-1",
  source: "liveua",
  at: Date.parse("2026-12-09T10:00:00Z"),
  title: "Tankers damaged near the Strait of Hormuz",
  place: "Hormuz",
  lat: 26.6,
  lng: 56.3,
  sea: "hormuz",
  detail: "Two tankers reported damaged after a strike near the strait.",
};

const articles: RelatedArticle[] = [
  { title: "Two tankers damaged near Strait of Hormuz, shipping sources say", url: "https://a/1", source: "Reuters", at: item.at, tier: 1, label: null },
  { title: "Hormuz tanker damage raises shipping insurance costs", url: "https://a/2", source: "AP", at: item.at, tier: 1, label: null },
];

const verdict: FlashVerdictBundle = {
  info: { verdict: "confirmed", independentCount: 2, sources: ["Reuters", "AP"], partyOnly: false },
  docs: [],
  docCount: 0,
  articles,
  text: `${item.title} ${item.detail ?? ""}`,
};

const doc: PolledDoc = {
  id: "doc-1",
  issuerId: "us",
  kind: "statement",
  weight: "unilateral",
  title: "Statement on attacks on commercial shipping near the Strait of Hormuz",
  url: "https://state.gov/x",
  publishedAt: "2026-12-09",
  summary: "The United States condemned attacks on tankers in the Strait of Hormuz and called for restraint.",
  tags: "",
  feed: "state",
  agency: "State Department",
  fileAvailable: true,
};

const docMatch: PolledDocMatch = {
  doc,
  score: 5,
  reasons: { places: ["hormuz"], topics: [], terms: ["missile"], families: [], actor: true },
};

const researchItem: ResearchItem = {
  id: "r1",
  source: "CSIS",
  title: "Hormuz tanker strikes and war-risk insurance",
  url: "https://csis.org/a",
  at: "2026-12-09T00:00:00Z",
  categories: ["domains"],
  citations: [
    { quote: "Tanker strikes near the Strait of Hormuz pushed war-risk premiums higher.", source: "CSIS", title: "Hormuz tanker strikes", url: "https://csis.org/a", publishedAt: "2026-12-09T00:00:00Z" },
  ],
};

describe("사건 심층 보고서", () => {
  it("근거가 없으면 비우지 않고 '아직 못 찾았습니다'로 적는다", () => {
    const sheet = buildCaseSheet({ item, verdict, docs: [], research: [], en: false });
    expect(sheet.kind).toBe("case");
    expect(sheet.kicker).toBe("사건 심층 보고서");
    expect(sheet.verdict?.tone).toBe("confirmed");
    expect(sheet.official).toHaveLength(0);
    expect(sheet.research).toHaveLength(0);
    expect(sheet.evidenceKeys).toHaveLength(0);
    expect(sheet.conclusion.join(" ")).toContain("정부·국제기구 문서는 아직 못 찾았습니다");
    expect(sheet.conclusion.join(" ")).toContain("연구기관 글은 아직 못 찾았습니다");
    // 없는 자료를 만들어 넣지 않는다 — 인용·문서 자리가 비어 있다
    expect(sheet.lead.length).toBeGreaterThan(0);
    expect(sheet.unknownNote).toContain("아직 찾지 못했다");
  });

  it("받아 둔 자료의 수만 센다 — 문서 1건이면 1건이라고 쓴다", () => {
    const sheet = buildCaseSheet({ item, verdict, docs: [docMatch], research: [researchItem], en: false });
    expect(sheet.official).toHaveLength(1);
    expect(sheet.conclusion.join(" ")).toContain("문서 1건");
    expect(sheet.official[0]?.key).toBe("doc:doc-1");
    expect(sheet.official[0]?.weightLabel).toBe("한쪽이 낸 발표");
    expect(sheet.official[0]?.pdfDoc?.id).toBe("doc-1");
    // 연구기관 글은 낱말이 겹칠 때만 붙고, 인용 문장은 서버가 확인한 것만 온다
    expect(sheet.research[0]?.key).toBe("research:https://csis.org/a");
    expect(sheet.research[0]?.quote).toBe("Tanker strikes near the Strait of Hormuz pushed war-risk premiums higher.");
    expect(sheet.evidenceKeys).toEqual(["doc:doc-1", "research:https://csis.org/a"]);
  });

  it("영어 화면에서는 영어 문장으로 나온다", () => {
    const sheet = buildCaseSheet({ item, verdict, docs: [], research: [], en: true });
    expect(sheet.kicker).toBe("Case deep report");
    expect(sheet.conclusion.join(" ")).toContain("No official document tied to this case");
    expect(sheet.conclusion.join(" ")).not.toMatch(/[가-힣]/);
  });

  it("자료 없음 칸을 '아직 모르는 것'에 그대로 옮긴다", () => {
    const sheet = buildCaseSheet({ item, verdict, docs: [], research: [], en: false });
    // 규칙 표의 다섯 축 중 비어 있는 칸이 최소 하나는 나온다(문서·센서 자료가 없는 사건)
    expect(sheet.unknown.length).toBeGreaterThan(0);
    expect(sheet.unknown.some((line) => line.includes("자료 없음") || line.includes("확인할 것"))).toBe(true);
  });
});

describe("읽는 법 안내", () => {
  it("문서의 무게에 따라 조심할 점이 달라진다", () => {
    const agreed = officialReadGuide({ kind: "joint-statement", weight: "agreed" }, false);
    const unilateral = officialReadGuide({ kind: "statement", weight: "unilateral" }, false);
    const remarks = officialReadGuide({ kind: "remarks", weight: "remarks" }, false);
    expect(agreed.caution).toContain("약속");
    expect(unilateral.caution).toContain("한쪽이 혼자");
    expect(remarks.caution).toContain("한 사람");
    expect(new Set([agreed.caution, unilateral.caution, remarks.caution]).size).toBe(3);
    expect(agreed.what).toContain("공동성명");
  });

  it("갈래마다 한 줄을 더 붙인다 — 조약은 발효를 확인하라고 말한다", () => {
    const treaty = officialReadGuide({ kind: "treaty", weight: "agreed" }, false);
    expect(treaty.compare).toContain("발효");
    const readout = officialReadGuide({ kind: "readout", weight: "unilateral" }, false);
    expect(readout.compare).toContain("상대쪽이 낸 요약");
  });

  it("영어 안내에는 한글이 섞이지 않는다", () => {
    for (const kind of ["statement", "treaty", "gazette", "press-release"]) {
      const guide = officialReadGuide({ kind }, true);
      expect(guide.caution).not.toMatch(/[가-힣]/);
      expect(guide.compare).not.toMatch(/[가-힣]/);
    }
  });
});

describe("연구기관 글 고르기", () => {
  const other: ResearchItem = {
    ...researchItem,
    id: "r2",
    source: "RUSI",
    url: "https://rusi.org/b",
    title: "Shipping insurance after the Hormuz strikes",
  };

  it("의미 있는 낱말이 두 개 이상 겹칠 때만 붙인다", () => {
    const picked = researchForText("Hormuz tanker strike insurance premiums", [researchItem, other], { limit: 2 });
    expect(picked.length).toBeGreaterThan(0);
    expect(picked.map((p) => p.item.url)).toContain("https://csis.org/a");
    expect(researchForText("Fisheries dispute in the Pacific", [researchItem], { limit: 2 })).toHaveLength(0);
    expect(researchForText("", [researchItem])).toHaveLength(0);
  });

  it("같은 사이트 글은 한 곳으로 센다", () => {
    const twin: ResearchItem = { ...other, source: "CSIS", url: "https://csis.org/c", title: "Hormuz tankers and insurance, again" };
    const picked = researchForText("Hormuz tanker strike insurance", [researchItem, twin], { limit: 2 });
    expect(picked).toHaveLength(1);
  });

  it("같은 분야 채우기는 이미 고른 글을 빼고 한 기관만 남긴다", () => {
    const filled = researchSameField(["domains"], [researchItem, other], { exclude: new Set([researchItem.url]), limit: 2 });
    expect(filled.map((r) => r.url)).toEqual(["https://rusi.org/b"]);
    expect(researchSameField([], [researchItem, other])).toHaveLength(0);
  });

  it("사건 기사 제목에서 분야를 고른다", () => {
    const withHypersonic: FlashVerdictBundle = {
      ...verdict,
      articles: [{ ...articles[0]!, title: "Iran nuclear enrichment and warhead work continues" }],
    };
    const cats = caseCategories(withHypersonic);
    expect(cats.length).toBeGreaterThan(0);
    expect(cats).toContain("nuclear");
    expect(caseCategories({ ...verdict, articles: [] })).toHaveLength(0);
  });
});

describe("정부 원문 보고서", () => {
  const emptyBundle = { articles: [], analysis: [], docs: [] };

  it("문서 하나 — 본문·무게·사본 여부를 사실대로 적는다", () => {
    const sheet = buildDocSheet({ doc, bundle: emptyBundle, research: [], en: false });
    expect(sheet.kind).toBe("doc");
    expect(sheet.title).toBe(doc.title);
    expect(sheet.official[0]?.key).toBe("doc:doc-1");
    expect(sheet.official[0]?.note).toBe("이 보고서의 본문");
    expect(sheet.conclusion.join(" ")).toContain("한쪽이 낸 발표");
    expect(sheet.conclusion.join(" ")).toContain("이 화면에서 그대로 펼쳐");
    expect(sheet.unknown).toContain("맞서는 쪽 문서: 아직 못 찾았습니다.");
    expect(sheet.unknown.some((line) => line.includes("사실인지는 이 화면에서 확인하지 않습니다"))).toBe(true);
  });

  it("상대편 문서가 붙으면 그 수를 적고 아래에 싣는다", () => {
    const rivalDoc: PolledDoc = { ...doc, id: "doc-2", issuerId: "ir", url: "https://mfa.ir/y", title: "Response to the sanctions" };
    const rival: PolledDocMatch = {
      doc: rivalDoc,
      score: 4,
      reasons: { places: [], topics: [], terms: [], families: [], actor: true, rival: true },
    };
    const sheet = buildDocSheet({
      doc,
      bundle: { articles: [], analysis: [], docs: [rival] },
      research: [],
      en: false,
    });
    expect(sheet.official).toHaveLength(2);
    expect(sheet.official[1]?.note).toBe("맞서는 쪽 문서");
    expect(sheet.unknown[0]).toContain("맞서는 쪽 문서: 1건");
  });
});

describe("연구기관 보고서", () => {
  it("이 글의 결론이 기관의 판단이라고 밝힌다", () => {
    const sheet = buildResearchSheet({ item: researchItem, siblings: [], docs: [], en: false });
    expect(sheet.kind).toBe("research");
    expect(sheet.conclusion.join(" ")).toContain("쓴 곳: CSIS");
    expect(sheet.conclusion.join(" ")).toContain("문장 1개");
    expect(sheet.unknown[0]).toContain("이 기관의 판단");
    expect(sheet.research[0]?.key).toBe("research:https://csis.org/a");
    expect(sheet.unknownNote).toContain("주장");
  });

  it("낱말이 겹치는 정부 문서를 1차 자료로 붙인다", () => {
    const sheet = buildResearchSheet({ item: researchItem, siblings: [], docs: [doc], en: false });
    expect(sheet.official.length).toBe(1);
    expect(sheet.official[0]?.key).toBe("doc:doc-1");
  });
});

describe("작은 도우미", () => {
  it("검증표 축 이름을 처음 보는 사람의 말로 바꾼다", () => {
    expect(plainAxisLabel("물리·센서 신호 (FIRMS·IODA)", false)).toContain("현장 신호");
    expect(plainAxisLabel("Both sides' positions", true)).toContain("each side");
    // 표에 없는 이름은 그대로 둔다 — 말을 지어내지 않는다
    expect(plainAxisLabel("새로운 축", false)).toBe("새로운 축");
  });

  it("날짜 표기", () => {
    expect(formatDay("2026-12-09", false)).toBe("2026년 12월 9일");
    expect(formatDay("2026-12-09T03:00:00Z", true)).toBe("Dec 9, 2026");
    expect(formatDay(null, false)).toBe("날짜 미상");
    expect(formatDay(null, true)).toBe("date unknown");
  });

  it("문서 갈래 이름 — 모르는 갈래는 그대로 둔다", () => {
    expect(docKindLabel("gazette", false)).toBe("관보");
    expect(docKindLabel("treaty", true)).toBe("Treaty");
    expect(docKindLabel("weird", false)).toBe("weird");
  });

  it("낱말 풀이는 비어 있지 않다", () => {
    expect(DEEP_REPORT_GLOSSARY.length).toBeGreaterThan(0);
    for (const row of DEEP_REPORT_GLOSSARY) {
      expect(row.ko.length).toBeGreaterThan(5);
      expect(row.en.length).toBeGreaterThan(5);
    }
  });
});
