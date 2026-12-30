import { describe, expect, it } from "vitest";
import { economyGenreContentMatches, isEconomySoftNoise } from "@/lib/news/economyGenres";

describe("29차 점검: 칸 분류·잡기사", () => {
  it("이더리움 gas fee는 에너지 칸에 넣지 않는다", () => {
    expect(economyGenreContentMatches("Ethereum gas fees drop to multi-year low as layer-2 activity grows", "energy")).toBe(false);
    expect(economyGenreContentMatches("Natural gas prices jump as cold snap hits Europe", "energy")).toBe(true);
    expect(economyGenreContentMatches("Gas prices rise at the pump", "energy")).toBe(true);
  });
  it("시장 낱말 없는 자연재해는 잡기사, 송유관·광산이 걸리면 남긴다", () => {
    expect(isEconomySoftNoise("Landslide in Ecuador kills 12, dozens missing")).toBe(true);
    expect(isEconomySoftNoise("Ecuador landslide forces halt of SOTE oil pipeline")).toBe(false);
    expect(isEconomySoftNoise("Chile earthquake halts copper mine output")).toBe(false);
  });
  it("연말 휴식 칼럼과 지역 관세 사기 선고는 잡기사", () => {
    expect(isEconomySoftNoise("Why you should switch off completely this Christmas")).toBe(true);
    expect(isEconomySoftNoise("Ohio importer sentenced to 3 years for customs fraud scheme")).toBe(true);
    expect(isEconomySoftNoise("US raises tariffs on Chinese EVs to 100%")).toBe(false);
  });
});

describe("29차: 과하게 거르지 않기", () => {
  it("공급 과잉 은유·연휴 앞 시장 기사는 남긴다", () => {
    expect(isEconomySoftNoise("China floods Europe with cheap steel")).toBe(false);
    expect(isEconomySoftNoise("Oil set for weekly gain for rest of week before Christmas holidays")).toBe(false);
  });
});
