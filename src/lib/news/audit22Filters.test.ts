import { describe, it, expect } from "vitest";
import { groupSameEventKeys, isSameEventTitles, eventTokens } from "@/lib/news/clusterKey";
import { classifyDomesticNonSecurityNoise } from "@/lib/news/domesticNonSecurityNoise";
import { isEconomySoftNoise } from "@/lib/news/economyGenres";
import { fixKoreanTranslation, isKnownMistranslation, isMeaningFlip, prepareEnglishForKoreanMt } from "@/lib/news/translationKoPostEdit";

// 22차 점검에서 남은 항목들
describe("22차 점검: 번역", () => {
  const src = "Oil Returns Gains as Trump Says No Imminent Plans to Attack Iran";
  it("「returns gains」(상승분 반납)이 「수익 상승」이면 뒤집힘", () => {
    expect(isMeaningFlip(src, "트럼프가 이란을 공격할 임박한 계획이 없다고 말하면서 석유 수익이 상승했습니다.")).toBe(true);
    expect(isMeaningFlip(src, "트럼프 「이란 공격 계획 없다」에 유가 상승분 반납")).toBe(false);
  });
  it("용어집: returns gains → erases gains", () => {
    expect(prepareEnglishForKoreanMt(src)).toContain("Oil erases gains");
    expect(prepareEnglishForKoreanMt("Gold Gives Back Its Gains")).toContain("erases Its gains");
  });
  it("ahead of는 before로, 남은 「준비 기간에」는 「앞두고」로", () => {
    expect(prepareEnglishForKoreanMt("Gas rises ahead of cold snap")).toBe("Gas rises before cold snap");
    expect(fixKoreanTranslation("Natural gas climbs ahead of cold snap", "천연가스, 한파 준비 기간에 상승")).toBe("천연가스, 한파 앞두고 상승");
    expect(fixKoreanTranslation("Gold steadies ahead of data", "금값은 데이터를 준비하는 동안 안정")).toBe("금값은 데이터 앞두고 안정");
    expect(isKnownMistranslation("Gold steadies ahead of data", "금값은 데이터를 준비하는 동안 안정")).toBe(true);
  });
});

describe("22차 점검: 트레이더판 잡기사", () => {
  it.each([
    "My Christmas gold price analysis for swing traders (video)",
    "Forget Nvidia. This Stock Could Surprise Investors in 2027",
    "Disney price target raised to $140 at Morgan Stanley",
  ])("거름: %s", (t) => expect(isEconomySoftNoise(t)).toBe(true));
  it.each([
    "Nvidia price target raised to $250 at Morgan Stanley",
    "Oil Returns Gains as Trump Says No Imminent Plans to Attack Iran",
  ])("남김: %s", (t) => expect(isEconomySoftNoise(t)).toBe(false));
});

describe("22차 점검: 같은 금액 기사 묶기", () => {
  it("엔비디아 700억 달러 투자 두 기사는 한 사건", () => {
    const a = "Nvidia invested at least $70bn across 148 funding rounds in 2026";
    const b = "Nvidia’s investments exceed $70B in 2026 amid AI infrastructure boom";
    expect(isSameEventTitles(eventTokens(a), eventTokens(b))).toBe(true);
    const keys = groupSameEventKeys([
      { title: a, pubDate: "Wed, 23 Dec 2026 13:57:17 GMT" },
      { title: b, pubDate: "Wed, 23 Dec 2026 13:53:00 GMT" },
    ]);
    expect(keys[0]).toBe(keys[1]);
  });
  it("다른 회사 같은 금액은 따로", () => {
    expect(isSameEventTitles(eventTokens("Shell sells $3bn wind assets"), eventTokens("Apple buys $3bn chip stake"))).toBe(false);
  });
});

describe("22차 점검: 안보판 작은 잡음", () => {
  it("통치자 가벼운 수술", () => {
    expect(classifyDomesticNonSecurityNoise("Sharjah Ruler undergoes minor surgery, in good health")).toBe("health");
  });
  it("보안 업체 인수", () => {
    expect(classifyDomesticNonSecurityNoise("Arctic Wolf Acquires Rad Security to expand cloud detection")).toBe("market");
  });
  it("해킹 사건은 남김", () => {
    expect(classifyDomesticNonSecurityNoise("Chinese hackers breach US security firm")).not.toBe("market");
  });
});
