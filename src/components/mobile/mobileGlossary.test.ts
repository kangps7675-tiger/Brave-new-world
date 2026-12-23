import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { MobileGlossaryBar } from "@/components/mobile/MobileGlossaryBar";
import { MobileGlossaryCard, MobileGlossaryText } from "@/components/mobile/MobileGlossaryText";
import { MobileGlossarySheet } from "@/components/mobile/MobileGlossarySheet";
import { MobileMoreTab } from "@/components/mobile/MobileMoreTab";
import { GLOSSARY_TERMS, glossaryMeaning, glossaryTerm, glossaryWhy } from "@/lib/mobileApp/glossary";

const ukmto = glossaryTerm("ukmto")!;

describe("용어 줄 (더보기)", () => {
  it("대표 용어 다섯 개를 칩으로 놓고 다섯 개만 편다", () => {
    const html = renderToString(
      createElement(MobileGlossaryBar, { en: false, onOpenAll: () => {} }),
    );
    expect(html).toContain("data-mobile-glossary-bar");
    expect(html).toContain("지정학 용어 빠른 사전");
    expect(html).toContain("모르는 말을 누르면 화면을 떠나지 않고 뜻과 이유가 펼쳐집니다.");
    expect(html).toContain("data-mobile-glossary-chip=\"ukmto\"");
    expect(html).toContain("data-mobile-glossary-chip=\"ais\"");
    expect(html).toContain("data-mobile-glossary-chip=\"adiz\"");
    expect(html).toContain("data-mobile-glossary-chip=\"hormuz\"");
    expect(html).toContain("data-mobile-glossary-chip=\"war-risk\"");
    expect(html).toContain(`용어 ${GLOSSARY_TERMS.length}개 모두 보기`);
    // 펼친 카드는 누르기 전에는 없다
    expect(html).not.toContain("data-mobile-glossary-card");
  });

  it("영어 화면에는 영어로만 적는다", () => {
    const html = renderToString(
      createElement(MobileGlossaryBar, { en: true, onOpenAll: () => {} }),
    );
    expect(html).toContain("Quick glossary");
    expect(html).toContain(`All ${GLOSSARY_TERMS.length} terms`);
    expect(html).not.toContain("지정학 용어 빠른 사전");
    expect(html).not.toContain("모르는 말을 누르면");
  });
});

describe("펼친 뜻 카드", () => {
  it("이름·뜻·이유를 사전 문장 그대로 보여 준다", () => {
    const html = renderToString(createElement(MobileGlossaryCard, { termId: "ukmto", en: false }));
    expect(html).toContain("data-mobile-glossary-card=\"ukmto\"");
    expect(html).toContain("UKMTO");
    expect(html).toContain(glossaryMeaning(ukmto, false));
    expect(html).toContain(glossaryWhy(ukmto, false));
    expect(html).toContain("생활·시장");
  });

  it("영어 카드에는 영어 문장이 나온다", () => {
    const html = renderToString(createElement(MobileGlossaryCard, { termId: "ukmto", en: true }));
    expect(html).toContain(glossaryMeaning(ukmto, true));
    expect(html).toContain(glossaryWhy(ukmto, true));
    expect(html).toContain("For you");
  });

  it("닫기를 넘기면 닫기 단추가 붙는다", () => {
    const html = renderToString(
      createElement(MobileGlossaryCard, { termId: "ais", en: false, onClose: () => {} }),
    );
    expect(html).toContain("닫기");
  });

  it("없는 용어는 빈칸으로 둔다", () => {
    const html = renderToString(createElement(MobileGlossaryCard, { termId: "없음", en: false }));
    expect(html).toBe("");
  });
});

describe("문장 속 용어", () => {
  it("문장 안의 용어만 칩으로 만들고 나머지 글은 그대로 둔다", () => {
    const text = "UKMTO가 호르무즈 해협에서 경보를 냈습니다.";
    const html = renderToString(createElement(MobileGlossaryText, { text, en: false }));
    expect(html).toContain("data-mobile-glossary-inline=\"ukmto\"");
    expect(html).toContain("data-mobile-glossary-inline=\"hormuz\"");
    expect(html).toContain("경보를 냈습니다.");
    expect(html).toContain("호르무즈 해협");
  });

  it("link를 끄면 칩 없이 글만 그린다 — 카드 속 뜻에 쓴다", () => {
    const html = renderToString(
      createElement(MobileGlossaryText, { text: "AIS를 껐다", en: false, link: false }),
    );
    expect(html).not.toContain("data-mobile-glossary-inline");
    expect(html).toContain("AIS를 껐다");
  });

  it("용어가 없는 문장은 그냥 글이다", () => {
    const html = renderToString(createElement(MobileGlossaryText, { text: "오늘은 조용했습니다.", en: false }));
    expect(html).not.toContain("data-mobile-glossary-inline");
    expect(html).toContain("오늘은 조용했습니다.");
  });
});

describe("전체 사전 시트", () => {
  it("닫혀 있으면 아무것도 그리지 않는다", () => {
    const html = renderToString(
      createElement(MobileGlossarySheet, { open: false, onClose: () => {}, en: false }),
    );
    expect(html).toBe("");
  });

  it("열면 찾기·갈래·스무 항목이 한 화면에 있다", () => {
    const html = renderToString(
      createElement(MobileGlossarySheet, { open: true, onClose: () => {}, en: false }),
    );
    expect(html).toContain("data-mobile-glossary-sheet");
    expect(html).toContain("지정학 용어 사전");
    expect(html).toContain("용어 찾기");
    expect(html).toContain("전체");
    expect(html).toContain("바다·해협");
    expect(html).toContain("군사");
    expect(html).toContain("법·규약");
    expect(html).toContain("자료");
    for (const term of GLOSSARY_TERMS) {
      expect(html, term.id).toContain(`data-mobile-glossary-row="${term.id}"`);
    }
    expect(html).toContain("role=\"dialog\"");
    expect(html).toContain("aria-modal=\"true\"");
  });

  it("영어 시트는 영어로 적는다", () => {
    const html = renderToString(
      createElement(MobileGlossarySheet, { open: true, onClose: () => {}, en: true }),
    );
    expect(html).toContain("Geopolitics glossary");
    expect(html).toContain("Find a term");
    expect(html).toContain("All");
    expect(html).not.toContain("용어 찾기");
  });
});

describe("더보기 화면의 진입점", () => {
  it("공식 문서보다 위에 용어 줄이 있고, 누르면 사전이 열린다", () => {
    const html = renderToString(
      createElement(MobileMoreTab, {
        en: false,
        docs: [],
        onOpenSub: () => {},
        onLanguageToggle: () => {},
        hasWarFlows: false,
      }),
    );
    expect(html).toContain("data-mobile-glossary-section");
    expect(html).toContain("data-mobile-glossary-bar");
    expect(html).toContain("data-mobile-glossary-open-all");
    expect(html.indexOf("data-mobile-glossary-section")).toBeLessThan(html.indexOf("새 공식 문서·성명"));
    // 시트는 열기 전이라 화면에 없다
    expect(html).not.toContain("data-mobile-glossary-sheet");
  });
});
