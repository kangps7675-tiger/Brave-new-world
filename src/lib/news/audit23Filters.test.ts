import { describe, it, expect } from "vitest";
import { classifyDomesticNonSecurityNoise } from "@/lib/news/domesticNonSecurityNoise";
import { isEconomySoftNoise } from "@/lib/news/economyGenres";
import { fixKoreanTranslation, isKnownMistranslation, prepareEnglishForKoreanMt } from "@/lib/news/translationKoPostEdit";

// 23차 점검에서 남은 작은 항목들
describe("23차 점검: 번역", () => {
  it("Hit Chip Stocks Harder → hurt chip equities more", () => {
    const src = "Analyst Says OpenAI Hit Chip Stocks Harder Than Congress Did. Here's Why AMD Could Benefit";
    expect(prepareEnglishForKoreanMt(src)).toContain("OpenAI hurt Chip equities more Than Congress");
    expect(isKnownMistranslation(src, "분석가는 OpenAI Hit Chip이 의회보다 더 열심히 공유한다고 말합니다")).toBe(true);
  });
  it("Treasury yields의 「재무부」는 미 국채", () => {
    expect(fixKoreanTranslation("Treasury, European Bond Yields Climb After U.S. PCE Data", "재무부와 유럽 채권 수익률, 미국 PCE 데이터 이후 상승")).toBe("미 국채와 유럽 채권 수익률, 미국 PCE 데이터 이후 상승");
    expect(fixKoreanTranslation("Treasury Secretary Bessent speaks on sanctions", "재무부 장관 베센트, 제재 언급")).toBe("재무부 장관 베센트, 제재 언급");
  });
  it("indigenous 무기는 국산", () => {
    expect(fixKoreanTranslation("India Begins Construction on First Two Indigenous Project 77 Submarines", "인도, 최초의 원주민 프로젝트 77 잠수함 2척 건조 시작")).toBe("인도, 최초의 국산 프로젝트 77 잠수함 2척 건조 시작");
    expect(fixKoreanTranslation("Indigenous communities protest mine", "원주민 공동체, 광산에 항의")).toBe("원주민 공동체, 광산에 항의");
  });
  it("reportedly는 앞에 세우고, 빠진 캐시는 다시 번역", () => {
    expect(prepareEnglishForKoreanMt("Iran reportedly used Nvidia chips to attack U.S. targets")).toBe("Reports say Iran used Nvidia chips to attack U.S. targets");
    expect(isKnownMistranslation("Iran reportedly used Nvidia chips to attack U.S. targets", "이란, 미국 목표물 공격에 엔비디아 칩 사용")).toBe(true);
    expect(isKnownMistranslation("Iran reportedly used Nvidia chips to attack U.S. targets", "보도에 따르면 이란이 미국 목표물 공격에 엔비디아 칩 사용")).toBe(false);
  });
});

describe("23차 점검: 트레이더판 잡기사", () => {
  it.each([
    "Earn 4% with this CD and take your money out whenever you want",
    "3 Natural Gas Stocks for 2027 as LNG Export Capacity Expands Further",
    "Организации, осуществляющие распространение памятных и инвестиционных монет",
  ])("거름: %s", (t) => expect(isEconomySoftNoise(t)).toBe(true));
  it("러 중앙은행 결정은 남김", () => {
    expect(isEconomySoftNoise("Банк России повысил ключевую ставку до 18% годовых")).toBe(false);
  });
});

describe("23차 점검: 안보판 잡기사", () => {
  it.each([
    ["מקרה הכלבת ה-129 מתחילת השנה: תן נגוע אותר בעמק החולה", "health"],
    ["Songs of Freedom Releases New Recording of Ukrainian Masterpiece 'Shchedryk'", "lifestyle"],
    ["Ohio regulators OK two new data center tariffs", "data-center"],
    ["Amazon Secures Texas Approval for $5bn Nuclear-Powered Data Center", "data-center"],
    ["Navy rescues 24 people, detains two suspected human traffickers", "accident"],
  ])("%s → %s", (t, kind) => expect(classifyDomesticNonSecurityNoise(t)).toBe(kind));
  it("군 데이터센터 공격은 남김", () => {
    expect(classifyDomesticNonSecurityNoise("Russian drone strike hits data center in Kyiv")).toBeNull();
  });
});
