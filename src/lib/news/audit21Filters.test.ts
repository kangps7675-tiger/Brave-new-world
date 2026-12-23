import { describe, it, expect } from "vitest";
import { classifyDomesticNonSecurityNoise } from "@/lib/news/domesticNonSecurityNoise";
import { isEconomySoftNoise } from "@/lib/news/economyGenres";
import { fixKoreanTranslation, isMeaningFlip, prepareEnglishForKoreanMt } from "@/lib/news/translationKoPostEdit";

// 21차 점검에서 남은 항목들
describe("21차 점검: 안보판 잡기사", () => {
  it("네게브 아기 교통사고(머리 부상 「חבלת ראש」를 테러로 읽지 않음)", () => {
    const t =
      "תינוק כבן שנה נפצע קשה ככל הנראה מפגיעת רכב בנגב תינוק כבן שנה נפצע היום (רביעי) באורח קשה, ככל הנראה לאחר שנפגע מרכב. התינוק פונה לבית החולים סורוקה כשהוא בהכרה וסובל מחבלת ראש קשה.";
    expect(classifyDomesticNonSecurityNoise(t)).toBe("accident");
  });
  it("예루살렘 공사장 크레인 사고", () => {
    const t =
      "פועל בן 22 נפצע קשה מקריסת מוט מנוף באתר בנייה בירושלים פועל בן 22 נפצע היום (רביעי) באורח קשה כתוצאה מקריסת מוט מנוף במהלך עבודתו בירושלים.";
    expect(classifyDomesticNonSecurityNoise(t)).toBe("accident");
  });
  it("메르스 해설", () => {
    expect(classifyDomesticNonSecurityNoise("Camel COVID in China: How one MERS patient sparked fears")).toBe("health");
  });
  it("테러 기사는 그대로", () => {
    expect(classifyDomesticNonSecurityNoise("חמישה מבוקשים בפעילות טרור נעצרו בכפר א-לבד בשומרון")).toBeNull();
  });
});

describe("21차 점검: 트레이더판 잡기사", () => {
  it.each([
    "We Asked 50 C.E.O.s How They Use A.I. The Answers Were Surprising.",
    "Nestle Q3 Results: Date, Time, Dividend News, Earnings Call Schedule And More",
    "Protecting the safety corridor of the power grid at construction sites",
    "다산전선, 3분기 누적 영업이익 120억원…전년比 12% 증가",
  ])("거름: %s", (t) => expect(isEconomySoftNoise(t)).toBe(true));
  it.each([
    "Samsung Electronics Q3 operating profit jumps on chip demand",
    "Nvidia quarterly results beat estimates",
  ])("대형사 실적은 남김: %s", (t) => expect(isEconomySoftNoise(t)).toBe(false));
});

describe("21차 점검: 번역", () => {
  it("cash in / hold up 뜻 뒤집힘", () => {
    expect(isMeaningFlip("Wall Street Banks Are Cashing In on the Wild Swings in Asian Markets", "월스트리트 은행들은 아시아 시장의 급격한 변동에 돈을 쓰고 있습니다")).toBe(true);
    expect(isMeaningFlip("Goldman: Middle East Oil Exports Hold Up Despite Hormuz Slowdown", "골드만삭스: 호르무즈 경기 둔화에도 불구하고 중동 석유 수출은 정체")).toBe(true);
    expect(isMeaningFlip("Goldman: Middle East Oil Exports Hold Up Despite Hormuz Slowdown", "골드만삭스: 호르무즈 둔화에도 중동 석유 수출은 견조")).toBe(false);
  });
  it("용어집", () => {
    expect(prepareEnglishForKoreanMt("Banks Are Cashing In on the Swings")).toContain("profiting from");
    expect(prepareEnglishForKoreanMt("Oil Exports Hold Up")).toContain("Exports remain resilient");
  });
  it("사람 이름 Odd Rune", () => {
    expect(fixKoreanTranslation("\"Odd Rune is a bargaining chip\"", "\"홀수 룬은 협상 카드입니다\"")).toBe("\"오드 루네는 협상 카드입니다\"");
  });
  it("ahead of 본문", () => {
    expect(fixKoreanTranslation("Futures are higher ahead of inflation data.", "미국 주가지수 선물은 인플레이션 데이터보다 앞서 더 높습니다.")).toBe("미국 주가지수 선물은 인플레이션 데이터 앞두고 더 높습니다.");
  });
});
