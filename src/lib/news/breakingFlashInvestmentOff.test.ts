import { describe, expect, it } from "vitest";
import { shouldOpenBreakingFlash } from "@/lib/news/breakingFlash";
import type { HeroBreakingItem } from "@/lib/news/types";

function hero(title: string, feedTopic?: HeroBreakingItem["feedTopic"], trustTier: 1 | 2 | 3 = 1): HeroBreakingItem {
  return {
    id: title,
    title,
    link: "https://example.com",
    source: "Reuters",
    pubDate: new Date().toISOString(),
    theater: "middle-east",
    trustTier,
    heroStatus: "breaking",
    urgencyScore: 90,
    breakingGrade: 9,
    breakingRank: "S",
    ageMinutes: 20,
    feedTopic,
  } as HeroBreakingItem;
}

describe("투자 화면을 내린 기본 상태", () => {
  it("지경학 신속 속보(연준·시장)는 띄우지 않는다", () => {
    expect(shouldOpenBreakingFlash(hero("Fed signals aggressive rate cut path", "economy"), true)).toBe(false);
  });

  it("지정학 속보는 그대로 띄운다", () => {
    expect(shouldOpenBreakingFlash(hero("Missile strike hits port in Odesa"), false)).toBe(true);
  });

  it("국부펀드·미중 전략 투자는 경제 피드에서 와도 띄운다", () => {
    expect(shouldOpenBreakingFlash(hero("Saudi PIF takes stake in Asian data center operator", "economy"), true)).toBe(true);
    expect(shouldOpenBreakingFlash(hero("CFIUS blocks Chinese acquisition of US chip firm", "economy"), true)).toBe(true);
  });

  it("일반 기업 투자 소식은 경제 피드에서 오면 계속 내린다", () => {
    expect(shouldOpenBreakingFlash(hero("Local firm invests in new semiconductor fab", "economy"), true)).toBe(false);
  });

  it("전략 투자라도 Tier 3 단독 출처면 올리지 않는다", () => {
    expect(shouldOpenBreakingFlash(hero("Saudi PIF takes stake in Asian data center operator", "economy", 3), true)).toBe(false);
  });
});
