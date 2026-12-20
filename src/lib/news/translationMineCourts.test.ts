import { describe, expect, it } from "vitest";
import {
  fixKoreanTranslation,
  isKnownMistranslation,
  prepareEnglishForKoreanMt,
} from "@/lib/news/translationKoPostEdit";

describe("번역 전 동사 풀기 (2026-12-20 점검 오역)", () => {
  it("struck naval mines를 기뢰에 피해를 입은 꼴로 바꾼다", () => {
    expect(prepareEnglishForKoreanMt("Two oil tankers struck naval mines in the Strait of Hormuz")).toBe(
      "Two oil tankers were damaged by naval mines in the Strait of Hormuz",
    );
    expect(prepareEnglishForKoreanMt("Tanker hits a mine off Yemen")).toBe("Tanker was damaged by a mine off Yemen");
  });

  it("나라 이름 뒤의 courts는 woos로 바꾼다", () => {
    expect(prepareEnglishForKoreanMt("Iran courts uranium-rich Niger")).toBe("Iran woos uranium-rich Niger");
    expect(prepareEnglishForKoreanMt("China courting Gulf states")).toBe("China wooing Gulf states");
  });

  it("법원 뜻의 courts는 그대로 둔다", () => {
    for (const s of [
      "Israeli courts reject petition",
      "Iranian courts sentence activist",
      "US courts blocked the order",
      "Military courts in Myanmar",
    ]) {
      expect(prepareEnglishForKoreanMt(s)).toBe(s);
    }
  });
});

describe("번역 후 바로잡기", () => {
  it("기뢰를 공격했다를 기뢰에 피격됐다로 고친다", () => {
    expect(
      fixKoreanTranslation("Two oil tankers struck naval mines", "유조선 2척이 해군 기뢰를 공격했다"),
    ).toBe("유조선 2척이 해군 기뢰에 피격됐다");
    expect(fixKoreanTranslation("Tankers struck mines", "기뢰를 공격한 유조선")).toBe("기뢰에 피격된 유조선");
  });

  it("courts를 법원으로 옮긴 캐시는 다시 번역한다", () => {
    expect(isKnownMistranslation("Iran courts uranium-rich Niger", "이란, 우라늄 풍부한 니제르 법원")).toBe(true);
    expect(isKnownMistranslation("Iran woos uranium-rich Niger", "이란, 니제르에 공들여")).toBe(false);
    expect(isKnownMistranslation("Israeli courts reject petition", "이스라엘 법원, 청원 기각")).toBe(false);
  });
});
