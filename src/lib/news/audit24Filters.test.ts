import { describe, it, expect } from "vitest";
import { classifyDomesticNonSecurityNoise } from "@/lib/news/domesticNonSecurityNoise";
import { isEconomySoftNoise } from "@/lib/news/economyGenres";
import { fixKoreanTranslation, isMeaningFlip, prepareEnglishForKoreanMt } from "@/lib/news/translationKoPostEdit";

// 24차 점검(새 주소 crosscheckglobe.com)에서 남은 항목들
describe("24차 점검: 뜻 뒤집힘", () => {
  it("재산이 날아갔는데 「달했다」", () => {
    const src = "Oracle's AI Spending Spree Torches $86 Billion of Larry Ellison's Fortune";
    expect(isMeaningFlip(src, "오라클의 AI 지출로 래리 엘리슨의 재산이 860억 달러에 달했습니다")).toBe(true);
    expect(isMeaningFlip(src, "오라클 AI 지출로 엘리슨 재산 860억 달러 증발")).toBe(false);
    expect(prepareEnglishForKoreanMt(src)).toContain("wipes out $86 Billion from");
  });
  it("공급이 느는데 「공급 감소」", () => {
    const src = "Oil Likely to Slip on Supply Gains Despite Hormuz Risks";
    expect(isMeaningFlip(src, "호르무즈 위험에도 원유 공급량이 감소할 가능성")).toBe(true);
    expect(prepareEnglishForKoreanMt(src)).toContain("fall as supply rises");
  });
  it("전력이 모자라는데 「맞먹는」", () => {
    const src = "America's Largest Power Grid Is Short the Equivalent of 16 Nuclear Reactors";
    expect(isMeaningFlip(src, "미국 최대 전력망은 원자로 16개에 맞먹는 전력망입니다")).toBe(true);
    expect(isMeaningFlip(src, "미국 최대 전력망, 원자로 16기만큼 전력 부족")).toBe(false);
  });
});

describe("24차 점검: 오역", () => {
  it("주식 stocks의 「재고」는 「주식」, 원유 재고는 그대로", () => {
    expect(fixKoreanTranslation("Rare-earth stocks surge on China curbs", "중국 규제로 희토류 재고가 급등")).toBe("중국 규제로 희토류 주식이 급등");
    expect(fixKoreanTranslation("ASML stock concerns are exaggerated", "ASML 재고 우려는 과장됐다")).toBe("ASML 주식 우려는 과장됐다");
    expect(fixKoreanTranslation("U.S. crude stocks fall as EIA reports draw", "EIA 보고에 미국 원유 재고 감소")).toBe("EIA 보고에 미국 원유 재고 감소");
  });
  it("용어집: Braces for, Supplies Post Weekly Increase", () => {
    expect(prepareEnglishForKoreanMt("Oaktree Braces for the Biggest Junk Maturity Wall")).toContain("prepares for");
    expect(prepareEnglishForKoreanMt("U.S. Crude Oil Supplies Post Weekly Increase")).toContain("Supplies show a Weekly Increase");
  });
  it("국민의 종, 러시아 내전", () => {
    expect(fixKoreanTranslation("Servant of the People faction splits", "인민의 종파 분열")).toBe("국민의 종 분열");
    expect(fixKoreanTranslation("Russian Civil War archive opened", "남북 전쟁 기록 공개")).toBe("러시아 내전 기록 공개");
  });
});

describe("24차 점검: 트레이더판 잡기사", () => {
  it.each([
    "Christmas hamper scheme collapses leaving savers out of pocket",
    "6 stats about Amazon's holiday season",
    "How to trade Chewy options ahead of earnings",
    "Meta Stock Could Hit $1,000 in 2027",
    "Cash-maxxing: why it pays to switch your savings account",
    "Gas prices in Mississippi drop before Christmas",
    "Перечень памятных монет, выпущенных Банком России",
  ])("거름: %s", (t) => expect(isEconomySoftNoise(t)).toBe(true));
  it("Meta 실적은 남김", () => expect(isEconomySoftNoise("Meta stock jumps after earnings beat")).toBe(false));
});

describe("24차 점검: 안보판 잡기사", () => {
  it.each([
    ["Tech Mahindra Global India Book Prize announces shortlist", "lifestyle"],
    ["UAE lowers speed limit on key highway", "municipal"],
    ["Moscow's Shukhov Tower restoration completed", "history"],
  ])("%s → %s", (t, k) => expect(classifyDomesticNonSecurityNoise(t)).toBe(k));
  it("폭격으로 부서진 성당은 남김", () => {
    expect(classifyDomesticNonSecurityNoise("Russian missile strike damaged cathedral awaiting restoration in Odesa")).toBeNull();
  });
});
