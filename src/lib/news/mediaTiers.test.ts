import { describe, expect, it } from "vitest";
import { classifyMediaTier, isVettedOutlet } from "@/lib/news/mediaTiers";

describe("classifyMediaTier — 짧은 이름이 주소 속 단어에 걸리지 않는다", () => {
  it("주소에 report가 있어도 일반 매체를 국영(3)으로 보지 않는다", () => {
    expect(
      classifyMediaTier(
        "NBC News",
        "https://www.nbcnews.com/world/russia-ukraine/ukraine-russia-prisoner-swap-report-rcna1.html",
      ),
    ).toBe(2);
    expect(
      classifyMediaTier("WZTV", "https://fox17.com/news/world/airport-sport-short-story"),
    ).toBe(2);
  });

  it("주소에 option·reference가 있어도 와이어(1)로 올리지 않는다", () => {
    expect(
      classifyMediaTier("Some Blog", "https://example.com/option-reference-transaction"),
    ).toBe(2);
  });

  it("진짜 RT·TASS·DoD는 그대로 3등급", () => {
    expect(classifyMediaTier("RT", "https://www.rt.com/news/123")).toBe(3);
    expect(classifyMediaTier("TASS", "https://tass.com/world/1")).toBe(3);
    expect(classifyMediaTier("DoD", "https://www.defense.gov/News/1")).toBe(3);
  });

  it("진짜 1등급은 그대로", () => {
    expect(classifyMediaTier("Reuters", "https://www.reuters.com/world/x")).toBe(1);
    expect(classifyMediaTier("PTI", "https://www.ptinews.com/x")).toBe(1);
  });
});

describe("isVettedOutlet — 판정에 독립 매체로 세는 곳", () => {
  it("소셜·블로그 주소는 이름이 무엇이든 아니다", () => {
    expect(isVettedOutlet("Facebook", "https://www.facebook.com/page/posts/1")).toBe(false);
    expect(isVettedOutlet("Reuters", "https://www.facebook.com/Reuters/posts/1")).toBe(false);
    expect(isVettedOutlet("My Travels", "https://mytravels.blogspot.com/2026/12/x.html")).toBe(false);
  });

  it("등록 매체 도메인·정부 도메인·이름 목록은 그렇다", () => {
    expect(isVettedOutlet("NBC News", "https://www.nbcnews.com/world/x")).toBe(true);
    expect(isVettedOutlet("Pentagon", "https://www.defense.gov/News/1")).toBe(true);
    expect(isVettedOutlet("Al Jazeera", "https://news.google.com/rss/articles/abc")).toBe(true);
  });

  it("목록 밖 이름과 뉴스 모음 서비스 이름은 아니다", () => {
    expect(isVettedOutlet("Wanderlust Travel Diaries", "https://news.google.com/rss/articles/abc")).toBe(false);
    expect(isVettedOutlet("Google News", "https://news.google.com/rss/articles/abc")).toBe(false);
    expect(isVettedOutlet("", "")).toBe(false);
  });

  it("Ukrinform은 2등급 — 국가 통신사가 혼자 유력을 만들지 않는다", () => {
    expect(classifyMediaTier("Ukrinform", "https://www.ukrinform.net/rubric-ato/1.html")).toBe(2);
    expect(classifyMediaTier("Ukrinform")).toBe(2);
  });
});

describe("Google News 중계 — 한국 주요 언론·NHK 별칭도 확인 매체로 센다", () => {
  const relay = "https://news.google.com/rss/articles/CBMiabc";

  // 2026-12-20: 구글 뉴스로 들어온 정상 언론이 목록에 없어 outletVetted=false로 떨어지던 문제.
  // [발행처 표기, 기대 등급]
  it.each<[string, 1 | 2]>([
    ["코리아타임스", 2],
    ["The Korea Times", 2],
    ["조선일보", 2],
    ["Chosun Ilbo", 2],
    ["The Chosun Daily", 2],
    ["중앙일보", 2],
    ["Korea JoongAng Daily", 2],
    ["동아일보", 2],
    ["The Dong-A Ilbo", 2],
    ["한겨레", 2],
    ["The Hankyoreh", 2],
    ["경향신문", 2],
    ["매일경제", 2],
    ["Maeil Business Newspaper", 2],
    ["Pulse by Maeil Business News Korea", 2],
    ["한국경제", 2],
    ["The Korea Economic Daily", 2],
    ["KED Global", 2],
    ["코리아헤럴드", 2],
    ["The Korea Herald", 2],
    ["SBS", 1],
    ["SBS News", 1],
    ["KBS", 1],
    ["MBC", 1],
    ["YTN", 1],
    ["연합뉴스", 1],
    ["연합뉴스TV", 1],
    ["Yonhap News", 1],
    ["NHK WORLD-JAPAN", 1],
    ["NHK WORLD", 1],
    ["NHK NEWS WEB", 1],
  ])("%s — isVettedOutlet true · classifyMediaTier %i", (publisher, tier) => {
    expect(isVettedOutlet(publisher, relay)).toBe(true);
    expect(classifyMediaTier(publisher, relay)).toBe(tier);
  });

  it("별칭이 낱말 중간에는 걸리지 않는다 — 목록 밖 여행·가십 이름은 그대로 막힌다", () => {
    expect(isVettedOutlet("Wanderlust Travel Diaries", relay)).toBe(false);
    expect(isVettedOutlet("Google News", relay)).toBe(false);
    expect(isVettedOutlet("SBSA Gossip Column", relay)).toBe(false);
    expect(isVettedOutlet("Korea Timeshare Weekly", relay)).toBe(false);
    expect(isVettedOutlet("MKBS Radio", relay)).toBe(false);
    expect(isVettedOutlet("YTN9 Fanpage", relay)).toBe(false);
  });
});
