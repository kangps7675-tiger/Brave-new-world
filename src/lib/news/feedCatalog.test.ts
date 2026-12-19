import { describe, expect, it } from "vitest";
import {
  ALL_NEWS_FEEDS,
  feedsForPackages,
  isFeedItemRelevant,
  type NewsFeedDef,
} from "@/lib/news/feedCatalog";

const feedNamed = (name: string): NewsFeedDef => {
  const feed = ALL_NEWS_FEEDS.find((f) => f.name === name);
  if (!feed) throw new Error(`missing feed: ${name}`);
  return feed;
};

describe("feedCatalog — 무결성", () => {
  it("모든 피드 URL은 겹치지 않는다", () => {
    const urls = ALL_NEWS_FEEDS.map((f) => f.url);
    expect(new Set(urls).size).toBe(urls.length);
  });

  it("새로 넣은 전선 피드를 포함해 모든 URL이 https다", () => {
    // 예전부터 있던 CNN 중동 피드 하나만 http로 남아 있다(https 주소가 응답하지 않는다)
    const legacyHttp = new Set(["http://rss.cnn.com/rss/edition_meast.rss"]);
    for (const feed of ALL_NEWS_FEEDS) {
      if (legacyHttp.has(feed.url)) continue;
      expect(feed.url.startsWith("https://"), feed.name).toBe(true);
    }
  });

  it("모든 피드에 이름과 전장이 있다", () => {
    for (const feed of ALL_NEWS_FEEDS) {
      expect(feed.name.trim().length, feed.url).toBeGreaterThan(0);
      expect(feed.theater.trim().length, feed.name).toBeGreaterThan(0);
    }
  });
});

describe("feedCatalog — 실시간 전선·군사작전 보강", () => {
  it("전선 전술(교전·진격·반격·후퇴·기습) 질의가 이름으로 모두 들어 있다", () => {
    const names = ALL_NEWS_FEEDS.map((f) => f.name);
    expect(names).toEqual(
      expect.arrayContaining([
        "Google News · Frontline · Ukraine Combat",
        "Google News · Frontline · Ukraine Maneuver",
        "Google News · Frontline · Ukraine Counterattack & Retreat",
        "Google News · Frontline · Ukraine Raids & Ambush",
        "Google News · Frontline · Gaza & Lebanon",
        "Google News · Frontline · Yemen & Red Sea",
        "Google News · Frontline · Syria & Iraq",
        "Google News · Frontline · Iran Strikes & Air Defense",
        "Google News · Frontline · Taiwan Strait Ops",
        "Google News · Frontline · Korean Peninsula",
        "Google News · Frontline · Myanmar",
        "Google News · Frontline · Sudan",
        "Google News · Frontline · Sahel & Somalia",
        "Google News · Frontline · Congo & M23",
        "Google News · Frontline · Global Front Advances",
        "Google News · Frontline · Global Counterattacks",
        "Google News · Frontline · Global Ambush & Raids",
        "Google News · Frontline · Global Retreats",
        "Google News · Frontline · Encirclement & River Crossings",
      ]),
    );
  });

  it("전선 전문 매체의 공개 RSS가 지역과 함께 등록돼 있다", () => {
    const expected: Array<[string, NewsFeedDef["theater"]]> = [
      ["Militarnyi", "russia-ukraine"],
      ["MilitaryLand", "russia-ukraine"],
      ["The Defense Post", "global"],
      ["Defence Blog", "global"],
      ["DefenseScoop", "global"],
      ["The Irrawaddy", "southeast-asia"],
      ["Myanmar Now", "southeast-asia"],
      ["Radio Dabanga", "africa"],
    ];
    for (const [name, theater] of expected) {
      const feed = feedNamed(name);
      expect(feed.theater, name).toBe(theater);
      expect(feed.url.startsWith("https://"), name).toBe(true);
    }
  });

  it("전선 질의는 지정학 속보 패키지에 실려 나간다", () => {
    const names = feedsForPackages(["breaking"]).map((f) => f.name);
    expect(names).toContain("Google News · Frontline · Ukraine Combat");
    expect(names).toContain("Google News · Frontline · Gaza & Lebanon");
    expect(names).toContain("Militarnyi");
  });

  it("전선 질의는 방어 주제로 표시된다", () => {
    for (const feed of ALL_NEWS_FEEDS.filter((f) => f.name.startsWith("Google News · Frontline ·"))) {
      expect(feed.topic, feed.name).toBe("defense");
      expect(feed.unfiltered, feed.name).toBe(true);
    }
  });
});

describe("feedCatalog — 전선 기사 판별", () => {
  it("전선 교전·진격·반격·후퇴·기습 제목이 새 질의 피드를 통과한다", () => {
    const uk = feedNamed("Google News · Frontline · Ukraine Combat");
    const me = feedNamed("Google News · Frontline · Gaza & Lebanon");
    const ko = feedNamed("Google News · Frontline · Korean Peninsula");
    expect(
      isFeedItemRelevant(
        "Ukrainian forces advance near Pokrovsk as Russian troops retreat, counterattack recaptures village",
        undefined,
        uk,
      ),
    ).toBe(true);
    expect(
      isFeedItemRelevant(
        "Ukraine ambush wipes out Russian column; special forces raid behind enemy lines",
        undefined,
        uk,
      ),
    ).toBe(true);
    expect(
      isFeedItemRelevant(
        "Israeli raid in south Lebanon ends in clash with Hezbollah fighters, ambush reported",
        undefined,
        me,
      ),
    ).toBe(true);
    expect(
      isFeedItemRelevant("North Korean troops spotted near DMZ, South Korean military fires warning shots", undefined, ko),
    ).toBe(true);
  });

  it("전선 질의라도 국내 정치 소식은 거른다", () => {
    const ko = feedNamed("Google News · Frontline · Korean Peninsula");
    expect(
      isFeedItemRelevant(
        "The Knesset finally approved the repeal of the Ombudsman Law: 59 supported, 40 opposed",
        undefined,
        ko,
      ),
    ).toBe(false);
  });

  it("미얀마·수단 전선 매체의 군사작전 제목이 지역 필터를 통과한다", () => {
    const irrawaddy = feedNamed("The Irrawaddy");
    const dabanga = feedNamed("Radio Dabanga");
    expect(
      isFeedItemRelevant("Kachin Forces Beat Back Myanmar Regime Advance in Battle for Bhamo", undefined, irrawaddy),
    ).toBe(true);
    expect(isFeedItemRelevant("Arakan Army Rejects Myanmar Regime Boss’ Demand to Lay Down Arms", undefined, irrawaddy)).toBe(
      true,
    );
    expect(isFeedItemRelevant("‘SAF drone strikes kill 16 civilians in West Kordofan’", undefined, dabanga)).toBe(true);
    expect(
      isFeedItemRelevant("Eight countries warn against military escalation on Sudan’s eastern borders", undefined, dabanga),
    ).toBe(true);
  });
});
