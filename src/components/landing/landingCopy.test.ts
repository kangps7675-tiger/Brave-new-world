import { describe, expect, it } from "vitest";
import { landingCopy } from "@/components/landing/landingCopy";
import { BRAND_NAME } from "@/lib/brand";
import { FLASH_VERDICTS, flashVerdictHint, flashVerdictLabel } from "@/lib/news/flashVerdict";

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

/**
 * 랜딩의 확인 배지는 제품 판정과 같은 말을 써야 한다.
 * 위(상단 통계)는 확인·유력·단독 보도·자료 없음인데 아래 요약만 탄탄함·교차확인·얇음·모으는 중이던
 * 2026-12-13 지적을 여기서 몸어 둔다. 이름·설명을 하나라도 따로 쓰면 이 테스트가 먼저 깨진다.
 */
describe("랜딩 확인 배지 용어", () => {
  it("배지 넷은 제품 판정 이름을 그대로 쓴다", () => {
    for (const lang of ["ko", "en"] as const) {
      const copy = landingCopy(lang);
      expect(copy.badges.map((b) => b.tag)).toEqual(
        FLASH_VERDICTS.map((verdict) => flashVerdictLabel(verdict, lang)),
      );
    }
    expect(landingCopy("ko").badges.map((b) => b.tag)).toEqual([
      "확인",
      "유력",
      "단독 보도",
      "자료 없음",
    ]);
    expect(landingCopy("en").badges.map((b) => b.tag)).toEqual([
      "Confirmed",
      "Likely",
      "Single report",
      "No data",
    ]);
  });

  it("배지 설명도 제품 툴픽 문장과 같다", () => {
    for (const lang of ["ko", "en"] as const) {
      const copy = landingCopy(lang);
      expect(copy.badges.map((b) => b.body)).toEqual(
        FLASH_VERDICTS.map((verdict) => flashVerdictHint(verdict, lang)),
      );
    }
  });

  it("상단 통계의 네 칸도 같은 이름으로 늘어놓는다", () => {
    const ko = landingCopy("ko");
    const en = landingCopy("en");
    expect(ko.stats[0].label).toBe("소식마다 붙는 확인 상태(확인·유력·단독 보도·자료 없음)");
    expect(en.stats[0].label).toBe("Status on every alert (confirmed, likely, single report, no data)");
    expect(ko.stats[0].n).toBe(FLASH_VERDICTS.length);
  });

  it("다른 배지 말버릴(탄탄함·교차확인·얇음·모으는 중)을 쓰지 않는다", () => {
    const legacyKo = /탄탄함|교차확인|근거가 얇|모으는 중/;
    const legacyEn = /\bSolid\b|Cross-checked|Thin\b|Gathering/;
    expect(collectStrings(landingCopy("ko")).filter((s) => legacyKo.test(s))).toEqual([]);
    expect(collectStrings(landingCopy("en")).filter((s) => legacyEn.test(s))).toEqual([]);
  });
});
