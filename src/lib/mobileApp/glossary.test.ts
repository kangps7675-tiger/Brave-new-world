import { describe, expect, it } from "vitest";
import {
  FEATURED_GLOSSARY_IDS,
  GLOSSARY_CATEGORIES,
  GLOSSARY_TERMS,
  annotateGlossary,
  findGlossaryHits,
  glossaryCategoryLabel,
  glossaryChipLabel,
  glossaryMeaning,
  glossaryTerm,
  glossaryTerms,
  glossaryWhy,
  searchGlossary,
} from "@/lib/mobileApp/glossary";

describe("용어 사전 데이터", () => {
  it("속보에 자주 나오는 말을 15개 넘게 담는다", () => {
    expect(GLOSSARY_TERMS.length).toBeGreaterThanOrEqual(15);
    expect(GLOSSARY_TERMS.length).toBeLessThanOrEqual(20);
  });

  it("id가 겹치지 않고, 모든 용어에 한/영 뜻과 이유가 있다", () => {
    const ids = GLOSSARY_TERMS.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);

    for (const t of GLOSSARY_TERMS) {
      expect(t.ko.trim(), `${t.id} 한국어 이름`).not.toBe("");
      expect(t.en.trim(), `${t.id} 영어 이름`).not.toBe("");
      expect(glossaryMeaning(t, false).trim(), `${t.id} 한국어 뜻`).not.toBe("");
      expect(glossaryMeaning(t, true).trim(), `${t.id} 영어 뜻`).not.toBe("");
      expect(glossaryWhy(t, false).trim(), `${t.id} 한국어 이유`).not.toBe("");
      expect(glossaryWhy(t, true).trim(), `${t.id} 영어 이유`).not.toBe("");
      expect(t.aliases.length, `${t.id} 다른 표기`).toBeGreaterThan(0);
      // 영어 화면에 한국어 문장이 그대로 나오면 안 된다
      expect(glossaryMeaning(t, true), `${t.id} 영어 뜻이 한국어`).not.toBe(glossaryMeaning(t, false));
      expect(glossaryWhy(t, true), `${t.id} 영어 이유가 한국어`).not.toBe(glossaryWhy(t, false));
    }
  });

  it("뜻과 이유는 한 줄로 읽히는 길이를 넘지 않는다", () => {
    for (const t of GLOSSARY_TERMS) {
      expect(glossaryMeaning(t, false).length, `${t.id} 한국어 뜻`).toBeLessThanOrEqual(110);
      expect(glossaryWhy(t, false).length, `${t.id} 한국어 이유`).toBeLessThanOrEqual(80);
      expect(glossaryMeaning(t, true).length, `${t.id} 영어 뜻`).toBeLessThanOrEqual(190);
      expect(glossaryWhy(t, true).length, `${t.id} 영어 이유`).toBeLessThanOrEqual(150);
    }
  });

  it("갈래는 넷이고 모든 용어가 그중 하나에 들어간다", () => {
    expect(GLOSSARY_CATEGORIES).toHaveLength(4);
    const ids = new Set(GLOSSARY_CATEGORIES.map((c) => c.id));
    for (const t of GLOSSARY_TERMS) expect(ids.has(t.category), t.id).toBe(true);
  });

  it("「더보기」에 먼저 놓는 다섯 개가 실제로 사전에 있다", () => {
    expect(FEATURED_GLOSSARY_IDS).toHaveLength(5);
    for (const id of FEATURED_GLOSSARY_IDS) expect(glossaryTerm(id), id).not.toBeNull();
  });

  it("id로 찾고, 없는 id는 null로 둔다", () => {
    expect(glossaryTerm("ukmto")?.ko).toBe("UKMTO");
    expect(glossaryTerm("없는-용어")).toBeNull();
  });
});

describe("칩 이름", () => {
  it("괄호 앞부분만 칩에 쓴다", () => {
    const adiz = glossaryTerm("adiz")!;
    const crs = glossaryTerm("crs")!;
    const notam = glossaryTerm("notam")!;
    expect(glossaryChipLabel(adiz, false)).toBe("방공식별구역");
    expect(glossaryChipLabel(adiz, true)).toBe("ADIZ");
    expect(glossaryChipLabel(crs, false)).toBe("CRS");
    expect(glossaryChipLabel(crs, true)).toBe("CRS");
    expect(glossaryChipLabel(notam, false)).toBe("항공고시보");
    expect(glossaryChipLabel(adiz, false)).not.toContain("(");
  });

  it("괄호가 없는 이름은 그대로 쓴다", () => {
    const hormuz = glossaryTerm("hormuz")!;
    expect(glossaryChipLabel(hormuz, false)).toBe("호르무즈 해협");
    expect(glossaryChipLabel(hormuz, true)).toBe("Strait of Hormuz");
  });
});

describe("갈래 이름", () => {
  it("한/영 이름을 돌려준다", () => {
    expect(glossaryCategoryLabel("maritime", false)).toBe("바다·해협");
    expect(glossaryCategoryLabel("maritime", true)).toBe("Sea");
    expect(glossaryCategoryLabel("data", false)).toBe("자료");
  });

  it("갈래로 거르면 그 갈래만 남는다", () => {
    const sea = glossaryTerms("maritime");
    expect(sea.length).toBeGreaterThan(0);
    expect(sea.every((t) => t.category === "maritime")).toBe(true);
    expect(glossaryTerms().length).toBe(GLOSSARY_TERMS.length);
  });
});

describe("사전 찾기", () => {
  it("이름으로 찾는다 — 대소문자·한/영 모두", () => {
    expect(searchGlossary("ukmto").map((t) => t.id)).toEqual(["ukmto"]);
    expect(searchGlossary("UKMTO").map((t) => t.id)).toEqual(["ukmto"]);
    expect(searchGlossary("호르무즈").map((t) => t.id)).toContain("hormuz");
  });

  it("뜻 안의 말로도 찾는다", () => {
    const ids = searchGlossary("나포").map((t) => t.id);
    expect(ids).toContain("ukmto");
  });

  it("빈 검색어는 전체를 돌려주고, 갈래와 함께 걸 수 있다", () => {
    expect(searchGlossary("  ").length).toBe(GLOSSARY_TERMS.length);
    expect(searchGlossary("", "data").every((t) => t.category === "data")).toBe(true);
  });

  it("없는 말은 빈 목록", () => {
    expect(searchGlossary("존재하지않는용어")).toEqual([]);
  });
});

describe("문장에서 용어 찾기", () => {
  it("약어를 문장 안에서 잡는다", () => {
    const hits = findGlossaryHits("UKMTO가 홍해에서 경보를 냈습니다.");
    expect(hits.map((h) => h.termId)).toEqual(["ukmto"]);
    expect(hits[0]?.index).toBe(0);
    expect(hits[0]?.length).toBe(5);
  });

  it("긴 표기가 이긴다 — 「호르무즈 해협」이 「호르무즈」로 잘리지 않는다", () => {
    const text = "호르무즈 해협 통항이 멈췄다";
    const hits = findGlossaryHits(text);
    expect(hits).toHaveLength(1);
    expect(hits[0]?.termId).toBe("hormuz");
    expect(text.slice(hits[0]!.index, hits[0]!.index + hits[0]!.length)).toBe("호르무즈 해협");
  });

  it("한글 조사가 붙어도 같은 용어로 잡는다", () => {
    const hits = findGlossaryHits("제재를 피한 배가 AIS를 껐다");
    expect(hits.map((h) => h.termId)).toEqual(["sanctions", "ais"]);
  });

  it("라틴 약어는 단어 경계를 본다 — AISLE 안의 AIS는 잡지 않는다", () => {
    expect(findGlossaryHits("AISLE 3번 선반")).toEqual([]);
    expect(findGlossaryHits("ACRS 보고서")).toEqual([]);
    expect(findGlossaryHits("AIS 신호")).toHaveLength(1);
  });

  it("띄어 쓴 표기도 잡는다", () => {
    const text = "전쟁 위험 보험료가 올랐다";
    const hits = findGlossaryHits(text);
    expect(hits.map((h) => h.termId)).toEqual(["war-risk"]);
    expect(text.slice(hits[0]!.index, hits[0]!.index + hits[0]!.length)).toBe("전쟁 위험 보험료");
  });

  it("영어 문장에서도 잡는다", () => {
    const hits = findGlossaryHits("The Strait of Hormuz closed after GPS jamming.");
    expect(hits.map((h) => h.termId)).toEqual(["hormuz", "gps-jamming"]);
  });

  it("찾은 자리는 겹치지 않고 앞에서 뒤로 간다", () => {
    const hits = findGlossaryHits(
      "UKMTO가 호르무즈 해협에서 AIS 신호가 끊긴 배를 확인했고, 전쟁위험 보험료도 올랐습니다.",
    );
    expect(hits.map((h) => h.termId)).toEqual(["ukmto", "hormuz", "ais", "war-risk"]);
    for (let i = 1; i < hits.length; i += 1) {
      expect(hits[i]!.index).toBeGreaterThanOrEqual(hits[i - 1]!.index + hits[i - 1]!.length);
    }
  });

  it("빈 문장은 빈 목록", () => {
    expect(findGlossaryHits("")).toEqual([]);
  });

  it("칩이 너무 많아지지 않게 상한을 둔다", () => {
    const text = Array.from({ length: 40 }, () => "AIS").join(" ");
    expect(findGlossaryHits(text, 5)).toHaveLength(5);
  });
});

describe("문장 나누기", () => {
  it("조각을 그대로 이으면 원문이 된다", () => {
    const text = "UKMTO가 호르무즈 해협에서 경보를 냈고, 배는 AIS를 껐다.";
    const segments = annotateGlossary(text);
    expect(segments.map((s) => s.text).join("")).toBe(text);
  });

  it("용어 자리만 칩으로 떼어 낸다", () => {
    const segments = annotateGlossary("AIS를 껐다");
    expect(segments[0]).toEqual({ kind: "term", text: "AIS", termId: "ais" });
    expect(segments[1]).toEqual({ kind: "text", text: "를 껐다" });
  });

  it("원문의 대소문자를 바꾸지 않는다", () => {
    const segments = annotateGlossary("UkmtO 경보");
    expect(segments[0]).toEqual({ kind: "term", text: "UkmtO", termId: "ukmto" });
  });

  it("용어가 없으면 글 한 덩어리로 돌려준다", () => {
    expect(annotateGlossary("오늘은 조용했습니다.")).toEqual([
      { kind: "text", text: "오늘은 조용했습니다." },
    ]);
    expect(annotateGlossary("")).toEqual([]);
  });
});
