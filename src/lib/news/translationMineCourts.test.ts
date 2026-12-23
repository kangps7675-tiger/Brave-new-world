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

describe("2026-12-23 5차 점검에서 남은 오역", () => {
  it("midterms의 중간고사를 중간선거로 고친다", () => {
    const src = "Chastened by the US midterms, data center industry tries to win over wary Americans";
    expect(
      fixKoreanTranslation(src, "미국 중간고사 때문에 징계를 받은 데이터 센터 업계는 경계심 많은 미국인들을 설득하려고 노력하고 있습니다."),
    ).toBe("미국 중간선거 때문에 쓴맛을 본 데이터 센터 업계는 경계심 많은 미국인들을 설득하려고 노력하고 있습니다.");
  });

  it("학교 시험 기사의 중간고사는 그대로 둔다", () => {
    expect(fixKoreanTranslation("Students prepare for midterms exams", "학생들이 중간고사를 준비한다")).toBe(
      "학생들이 중간고사를 준비한다",
    );
  });

  it("기뢰 공격으로를 기뢰 피격으로 고친다", () => {
    expect(
      fixKoreanTranslation(
        "Iran says 3rd oil tanker caught fire after striking naval mine east of Strait of Hormuz",
        "이란 \"호르무즈 해협 동쪽 기뢰 공격으로 세 번째 유조선에 화재 발생\"",
      ),
    ).toBe("이란 \"호르무즈 해협 동쪽 기뢰 피격으로 세 번째 유조선에 화재 발생\"");
  });

  it("기뢰를 깔아 공격한 기사는 건드리지 않는다", () => {
    expect(fixKoreanTranslation("Houthis claim naval mine attack on ship", "후티, 선박에 기뢰 공격 주장")).toBe(
      "후티, 선박에 기뢰 공격 주장",
    );
  });

  it("핵 증강(buildup)의 건설을 증강으로 고친다", () => {
    expect(fixKoreanTranslation("Kim Jong Un rejects nuclear freeze, vows further buildup", "김정은, 핵 동결 거부하고 추가 건설 다짐")).toBe(
      "김정은, 핵 동결 거부하고 추가 증강 다짐",
    );
    expect(fixKoreanTranslation("Housing buildup near the base", "기지 근처 주택 건설")).toBe("기지 근처 주택 건설");
  });
});

describe("holds ground 오역 (2026-12-23 6차 점검)", () => {
  it("「금은 앞서 나가고 있습니다」를 보합으로 고친다", async () => {
    const { fixKoreanTranslation } = await import("@/lib/news/translationKoPostEdit");
    expect(fixKoreanTranslation("Gold holds ground as dollar firms", "금은 앞서 나가고 있습니다")).toBe("금은 보합세를 지키고 있습니다");
    expect(fixKoreanTranslation("Ukrainian forces hold their ground near Pokrovsk", "우크라이나군이 포크로우스크 근처에서 앞서 나간다")).toBe(
      "우크라이나군이 포크로우스크 근처에서 보합세를 지킨다",
    );
    expect(fixKoreanTranslation("Team takes the lead", "팀이 앞서 나가고 있습니다")).toBe("팀이 앞서 나가고 있습니다");
  });
});
