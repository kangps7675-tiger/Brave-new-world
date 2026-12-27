import { describe, expect, it } from "vitest";
import { classifyDomesticNonSecurityNoise } from "@/lib/news/domesticNonSecurityNoise";
import { fixKoreanTranslation, prepareEnglishForKoreanMt } from "@/lib/news/translationKoPostEdit";

describe("29차: 남은 오역", () => {
  it("히브리어 방치(הפקרה)를 무법으로 옮기지 않는다", () => {
    expect(fixKoreanTranslation("הפקרת תושבי הצפון", "북부 주민들의 무법")).toBe("북부 주민들의 방치");
    expect(fixKoreanTranslation("הפקרות בכבישים", "도로 위의 무법")).toBe("도로 위의 무법");
  });
  it("의원 이름 שלו는 샬레브로 맞춘다", () => {
    expect(fixKoreanTranslation('ח"כ שלו תקף את הממשלה', "샬루 의원이 정부를 공격했다")).toBe("샬레브 의원이 정부를 공격했다");
  });
  it("attributed는 원인 지목으로", () => {
    expect(prepareEnglishForKoreanMt("The blast was attributed to a gas leak")).toContain("was blamed on");
    expect(fixKoreanTranslation("Officials attributed the outage to sabotage", "관리들은 정전이 사보타주라고 생각했습니다")).toContain("사보타주라고 봤습니다");
  });
  it("Groundhog winters·diplomatic housing", () => {
    expect(prepareEnglishForKoreanMt("Ukraine faces Groundhog winters")).toContain("endlessly repeating winters");
    expect(fixKoreanTranslation("Ukraine faces Groundhog winters", "우크라이나, 성촉의 겨울")).toBe("우크라이나, 되풀이되는 겨울");
    expect(fixKoreanTranslation("Canada sells diplomatic housing in Ottawa", "캐나다, 오타와 외교관 매각")).toBe("캐나다, 오타와 외교관 숙소 매각");
    expect(fixKoreanTranslation("Canada sells diplomatic housing in Ottawa", "캐나다, 오타와 외교관 숙소 매각")).toBe("캐나다, 오타와 외교관 숙소 매각");
  });
});

describe("29차: 안보판 잡기사", () => {
  it("크네세트 보건위원장 임명은 국내 정치, 외교안보위원회는 남긴다", () => {
    expect(classifyDomesticNonSecurityNoise('מינוי יו"ר ועדת הבריאות בכנסת עורר סערה')).toBe("domestic-politics");
    expect(classifyDomesticNonSecurityNoise('יו"ר ועדת החוץ וביטחון: צה"ל מוכן')).toBeNull();
  });
  it("나이 없는 학자 부고는 생활, 정보기관장 부고는 남긴다", () => {
    expect(classifyDomesticNonSecurityNoise("Renowned Dead Sea Scrolls scholar Emanuel Tov dies")).toBe("lifestyle");
    expect(classifyDomesticNonSecurityNoise("Former Mossad chief and historian dies")).toBeNull();
  });
});
