import { describe, expect, it } from "vitest";
import { buildTodayBriefing, buildTodayBriefingFromHero } from "@/lib/news/todayBriefing";
import type { HeroBreakingItem, NewsStreamPayload } from "@/lib/news/types";

function hero(over: Partial<HeroBreakingItem> = {}): HeroBreakingItem {
  return {
    id: "hero-1",
    title: "Strait of Hormuz closed after tanker seizure",
    titleKo: "유조선 나포 후 호르무즈 해협 봉쇄",
    link: "https://example.com/hero",
    source: "Reuters",
    pubDate: "2026-12-21T08:00:00Z",
    theater: "middle-east",
    trustTier: 1,
    heroStatus: "confirmed",
    urgencyScore: 90,
    breakingGrade: 9,
    breakingRank: "S",
    ageMinutes: 12,
    ...over,
  } as HeroBreakingItem;
}

const payload = (h: HeroBreakingItem): NewsStreamPayload => ({
  fetchedAt: "2026-12-21T08:12:00Z",
  hero: h,
  flashHeroes: [],
  verified: [],
  stateMedia: [],
  stats: {
    total: 0,
    tier1: 1,
    tier2: 0,
    tier3: 0,
    theaters: {} as NewsStreamPayload["stats"]["theaters"],
    genres: {},
  },
});

describe("오늘 핫한 곳 — 한국어 번역 제목", () => {
  it("한국어 화면에서는 원문 title 대신 titleKo를 헤드라인·요약줄에 쓴다", () => {
    const b = buildTodayBriefingFromHero(hero(), payload(hero()), "ko");
    expect(b.headline).toBe("유조선 나포 후 호르무즈 해협 봉쇄");
    expect(b.lines[0]).toContain("유조선 나포 후 호르무즈 해협 봉쇄");
    expect(b.lines[0]).not.toContain("Strait of Hormuz");
  });

  it("titleKo가 없으면 클라이언트 번역(localizeTitle)을 쓴다", () => {
    const h = hero({ titleKo: undefined });
    const b = buildTodayBriefing(payload(h), "ko", () => "호르무즈 해협 봉쇄 (클라 번역)");
    expect(b!.headline).toBe("호르무즈 해협 봉쇄 (클라 번역)");
    expect(b!.lines[0]).toContain("호르무즈 해협 봉쇄 (클라 번역)");
  });

  it("영문 화면(en)은 원문 제목을 그대로 둔다", () => {
    const b = buildTodayBriefingFromHero(hero(), payload(hero()), "en");
    expect(b.headline).toBe("Strait of Hormuz closed after tanker seizure");
  });
});
