import { describe, expect, it } from "vitest";
import type { StackItem } from "@/lib/incidentStack/build";
import type { PolledDoc, PolledDocMatch } from "@/lib/officialDocs/matchPolled";
import type { FlashVerdictBundle } from "@/lib/news/flashVerdictFor";
import type { RelatedArticle } from "@/lib/officialDocs/match";
import {
  DEEP_DOC_MIN_SCORE,
  DEEP_GAZETTE_MIN_SCORE,
  DEEP_REPORT_GLOSSARY,
  buildCaseSheet,
  buildDocSheet,
  buildResearchSheet,
  deepDocMatches,
  docKindLabel,
  formatDay,
  officialForResearch,
  officialReadGuide,
  plainAxisLabel,
  researchForText,
  type ResearchItem,
} from "@/lib/mobileApp/deepReport";
import { regionMismatch, withinMatchWindow } from "@/lib/officialDocs/strictMatch";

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

  it("기준을 넘는 근거가 없으면 빈 자리를 억지로 채우지 않는다", () => {
    const genericOnly: ResearchItem = {
      ...researchItem,
      id: "r-generic",
      url: "https://iiss.org/generic",
      source: "IISS",
      title: "Military report: global security and defense policy update",
      citations: [],
    };
    const sheet = buildCaseSheet({ item, verdict, docs: [], research: [genericOnly], en: false });
    expect(sheet.research).toHaveLength(0);
    expect(sheet.researchNote).toContain("연구기관 글은 확인된 사실이 아니라");
    expect(sheet.conclusion.join(" ")).toContain("이 사건에 붙일 연구기관 글은 아직 못 찾았습니다");
    expect(sheet.evidenceKeys).toHaveLength(0);
  });

  it("자료 없음 칸을 '아직 모르는 것'에 그대로 옮긴다", () => {
    const sheet = buildCaseSheet({ item, verdict, docs: [], research: [], en: false });
    // 규칙 표의 다섯 축 중 비어 있는 칸이 최소 하나는 나온다(문서·센서 자료가 없는 사건)
    expect(sheet.unknown.length).toBeGreaterThan(0);
    expect(sheet.unknown.some((line) => line.includes("자료 없음") || line.includes("확인할 것"))).toBe(true);
  });

  it("동맹국 핵 임계 문맥이면 검증 원문을 클릭 가능한 링크 그대로 연구 근거에 붙인다", () => {
    const alliedItem: StackItem = {
      ...item,
      id: "flash-allied-nuclear",
      title: "North Korea ICBM test raises doubts over US extended deterrence in South Korea",
      detail: "Seoul officials debated nuclear sharing and the US nuclear umbrella after the launch.",
      place: "Seoul",
      lat: 37.55,
      lng: 126.99,
      sea: null,
    };
    const alliedVerdict: FlashVerdictBundle = {
      ...verdict,
      info: { verdict: "solo", independentCount: 1, sources: ["Yonhap"], partyOnly: false },
      articles: [],
      docCount: 0,
      docs: [],
      text: `${alliedItem.title} ${alliedItem.detail ?? ""}`,
    };
    const sheet = buildCaseSheet({ item: alliedItem, verdict: alliedVerdict, docs: [], research: [], en: false });
    expect(sheet.research.length).toBeGreaterThan(0);
    const row = sheet.research.find((r) => r.url?.includes("csis.org"));
    expect(row).toBeTruthy();
    expect(row?.url?.startsWith("https://")).toBe(true);
    expect(row?.note).toContain("동맹국 핵 임계 감시");
    expect(sheet.research.every((r) => r.url?.startsWith("https://"))).toBe(true);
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

  it("번역문에 영어 낱말이 하나만 남은 사건에는 연구기관 글을 붙이지 않는다", () => {
    const korean = "트럼프 대통령이 이란에 경고했다 Iran";
    expect(researchForText(korean, [researchItem], { at: item.at })).toHaveLength(0);
    // 원문 영어 제목·본문을 함께 넘기면 다시 맞물린다
    expect(
      researchForText(`${korean} Trump warns Iran as Hormuz tanker strikes push insurance costs`, [researchItem], { at: item.at }),
    ).toHaveLength(1);
  });

  it("범용 낱말만 겹치는 글은 붙이지 않는다", () => {
    const generic: ResearchItem = {
      ...researchItem,
      id: "r-generic",
      source: "IISS",
      url: "https://iiss.org/generic",
      title: "Military report: global security, defense policy and regional tension update",
      citations: [],
    };
    const picked = researchForText(
      "Military report on global security, defense policy and regional tension",
      [generic],
      { at: item.at },
    );
    expect(picked).toHaveLength(0);
  });

  it("핵심어가 세 개 이상 겹칠 때만 붙인다", () => {
    const picked = researchForText("Hormuz tanker strike insurance premiums", [researchItem, other], {
      at: item.at,
      limit: 2,
    });
    expect(picked.length).toBeGreaterThan(0);
    expect(picked.map((p) => p.item.url)).toContain("https://csis.org/a");
    // 지명·사안 낱말이 두 개만 겹치면(호르무즈·유조선) 같은 사안으로 보지 않는다
    const twoOnly: ResearchItem = {
      ...researchItem,
      id: "r-two",
      url: "https://rusi.org/two",
      source: "RUSI",
      title: "Hormuz tanker traffic slows again",
      citations: [],
    };
    expect(researchForText("Hormuz tanker strike insurance premiums", [twoOnly], { at: item.at })).toHaveLength(0);
    expect(researchForText("Fisheries dispute in the Pacific", [researchItem], { at: item.at })).toHaveLength(0);
    expect(researchForText("", [researchItem], { at: item.at })).toHaveLength(0);
  });

  it("지역·주체가 다른 전선이면 낱말이 겹쳐도 붙이지 않는다", () => {
    const caseText = "Missile strike damaged tanker insurance market near the Strait of Hormuz";
    const ukraine: ResearchItem = {
      ...researchItem,
      id: "r-ua",
      source: "RUSI",
      url: "https://rusi.org/odesa",
      title: "Missile strike damaged tanker insurance market at Odesa port",
      citations: [],
    };
    const gulf: ResearchItem = {
      ...researchItem,
      id: "r-gulf",
      source: "CSIS",
      url: "https://csis.org/gulf",
      title: "Missile strike damaged tanker insurance market near the Strait of Hormuz",
      citations: [],
    };
    expect(regionMismatch(caseText, ukraine.title)).toBe(true);
    expect(regionMismatch(caseText, gulf.title)).toBe(false);
    expect(researchForText(caseText, [ukraine], { at: item.at })).toHaveLength(0);
    expect(researchForText(caseText, [gulf], { at: item.at })).toHaveLength(1);
  });

  it("사건 시각 앞뒤 30일 밖의 글은 붙이지 않는다", () => {
    const stale = { ...researchItem, id: "r-old", url: "https://csis.org/old", at: "2026-10-01T00:00:00Z" };
    const fresh = { ...researchItem, id: "r-new", url: "https://csis.org/new", at: "2026-12-28T00:00:00Z" };
    const far = { ...researchItem, id: "r-far", url: "https://csis.org/far", at: "2027-02-10T00:00:00Z" };
    expect(researchForText(verdict.text, [stale], { at: item.at })).toHaveLength(0);
    expect(researchForText(verdict.text, [fresh], { at: item.at })).toHaveLength(1);
    expect(researchForText(verdict.text, [far], { at: item.at })).toHaveLength(0);
    // 30일 경계는 포함, 하루라도 넘으면 뺀다
    expect(withinMatchWindow("2026-11-09T10:00:00Z", item.at)).toBe(true);
    expect(withinMatchWindow("2026-11-08T10:00:00Z", item.at)).toBe(false);
  });

  it("같은 사이트 글은 한 곳으로 센다", () => {
    const twin: ResearchItem = { ...other, source: "CSIS", url: "https://csis.org/c", title: "Hormuz tankers and insurance, again" };
    const picked = researchForText("Hormuz tanker strike insurance", [researchItem, twin], { at: item.at, limit: 2 });
    expect(picked).toHaveLength(1);
  });
});

describe("정부 문서 걸러 내기", () => {
  it("점수가 낮은 애매한 관보는 사건 근거로 싣지 않는다", () => {
    const gazette: PolledDocMatch = {
      doc: { ...doc, id: "doc-gazette", kind: "gazette", url: "https://federalregister.gov/x", title: "Notice on tanker insurance costs" },
      score: DEEP_GAZETTE_MIN_SCORE - 1,
      reasons: { places: ["hormuz"], topics: [], terms: ["tanker"], families: [], actor: true },
    };
    expect(deepDocMatches([gazette])).toHaveLength(0);
    expect(deepDocMatches([{ ...gazette, score: DEEP_GAZETTE_MIN_SCORE }])).toHaveLength(1);
    // 일반 문서도 사건 화면(3점)보다 높은 점수를 넘어야 한다
    expect(deepDocMatches([{ ...docMatch, score: DEEP_DOC_MIN_SCORE - 1 }])).toHaveLength(0);
    expect(deepDocMatches([docMatch])).toHaveLength(1);

    const sheet = buildCaseSheet({ item, verdict, docs: [gazette], research: [], en: false });
    expect(sheet.official).toHaveLength(0);
    expect(sheet.conclusion.join(" ")).toContain("정부·국제기구 문서는 아직 못 찾았습니다");
  });

  it("양쪽 입장 문서로 표시된 것은 낮은 점수라도 남긴다", () => {
    const rival: PolledDocMatch = {
      ...docMatch,
      score: 2,
      reasons: { places: [], topics: [], terms: [], families: [], actor: true, rival: true },
    };
    expect(deepDocMatches([rival])).toHaveLength(1);
  });

  it("연구기관 글에 붙는 정부 문서도 핵심어 3개와 30일 제한을 넘어야 한다", () => {
    const onPoint: PolledDoc = {
      ...doc,
      id: "doc-onpoint",
      publishedAt: "2026-12-01",
      title: "Tanker strike near the Strait of Hormuz raises insurance costs",
      summary: "Tanker strike in the Strait of Hormuz pushed insurance costs higher.",
    };
    expect(officialForResearch(researchItem, [onPoint]).map((d) => d.id)).toEqual(["doc-onpoint"]);
    // 같은 글이 두 달 전 것이면 붙이지 않는다
    const stale: PolledDoc = { ...onPoint, id: "doc-stale", publishedAt: "2026-09-01" };
    expect(officialForResearch(researchItem, [stale])).toHaveLength(0);
    // 조약은 몇 해 전 것이어도 배경 규범으로 붙는다
    const treaty: PolledDoc = {
      ...onPoint,
      id: "doc-treaty",
      kind: "treaty",
      publishedAt: "1982-12-10",
      title: "Convention on tanker passage and insurance in straits",
      summary: "Rules on tanker passage and insurance.",
      url: "https://www.un.org/unclos",
    };
    expect(officialForResearch(researchItem, [treaty]).map((d) => d.id)).toEqual(["doc-treaty"]);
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
