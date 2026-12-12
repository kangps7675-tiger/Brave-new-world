import { describe, expect, it } from "vitest";
import { landingCopy } from "@/components/landing/landingCopy";
import { BRAND_NAME } from "@/lib/brand";

/** 웹 첫 화면 소개 문구 — 속보를 받고 원문으로 확인하는 정보 브리핑의 결을 지킨다. */

function collectStrings(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") {
    out.push(value);
  } else if (Array.isArray(value)) {
    for (const item of value) collectStrings(item, out);
  } else if (value && typeof value === "object") {
    for (const item of Object.values(value)) collectStrings(item, out);
  }
  return out;
}

describe("랜딩 소개 문구", () => {
  it("한국어·영어 모두 빈 문구가 없다", () => {
    for (const lang of ["ko", "en"] as const) {
      const empty = collectStrings(landingCopy(lang)).filter((s) => s.trim().length === 0);
      expect(empty).toEqual([]);
    }
  });

  it("브랜드 표기는 화면 제목과 소개 줄에 그대로 남는다", () => {
    const ko = landingCopy("ko");
    const en = landingCopy("en");
    expect(ko.pageTitle).toContain(BRAND_NAME.ko);
    expect(en.pageTitle).toContain(BRAND_NAME.en);
    expect(ko.nameSub).toContain(BRAND_NAME.ko);
    expect(en.nameSub).toContain(BRAND_NAME.en);
  });

  it("첫 화면은 속보에서 배경으로 이어지는 브리핑의 결을 쓴다", () => {
    const ko = landingCopy("ko");
    expect(`${ko.heroLine1} ${ko.heroLine2}`).toContain("배경");
    expect(ko.heroBody).toContain("원문");
    expect(ko.heroBody).toContain("지구본");
    expect(ko.whoTitle2).toContain("원문");
    expect(ko.nameTitle).toContain("원문");
  });

  it("영어 문구도 같은 결로 맞춘다", () => {
    const en = landingCopy("en");
    expect(`${en.heroLine1} ${en.heroLine2}`).toContain("back story");
    expect(en.heroBody).toContain("original");
    expect(en.heroBody).toContain("3D globe");
    expect(en.nameTitle.toLowerCase()).toContain("original");
  });

  it("학습형 표현을 쓰지 않는다", () => {
    const ko = collectStrings(landingCopy("ko")).filter((s) => /배우|배웁|배움|학습|공부/.test(s));
    const en = collectStrings(landingCopy("en")).filter((s) => /\b(learn|learned|learning|lesson|study)\b/i.test(s));
    expect(ko).toEqual([]);
    expect(en).toEqual([]);
  });

  it("기능 설명·신뢰 기준 묶음은 그대로 남는다", () => {
    const ko = landingCopy("ko");
    expect(ko.stats).toHaveLength(4);
    expect(ko.questions).toHaveLength(4);
    expect(ko.read).toHaveLength(6);
    expect(ko.breakingKinds).toHaveLength(3);
    expect(ko.breaking).toHaveLength(6);
    expect(ko.features).toHaveLength(9);
    expect(ko.audiences).toHaveLength(3);
    expect(ko.straits).toHaveLength(6);
    expect(ko.sources).toHaveLength(6);
    expect(ko.badges).toHaveLength(4);
    expect(ko.faq).toHaveLength(4);
    expect(ko.trustTitle1).toContain("비밀 자료는 없습니다");
  });

  it("상단 메뉴에 설문조사 링크 문구가 있고, 구글 폼 주소는 https 다", async () => {
    expect(landingCopy("ko").navSurvey).toBe("설문조사");
    expect(landingCopy("en").navSurvey).toBe("Survey");
    const { SURVEY_URL } = await import("@/lib/survey");
    expect(SURVEY_URL).toMatch(/^https:\/\/docs\.google\.com\/forms\/d\/e\/[\w-]+\/viewform$/);
  });
});
