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

describe("feedCatalog — AI 사이버 해킹 / AI-enabled Cyber Ops RSS", () => {
  const direct = [
    ["Google Threat Intelligence · Mandiant", "https://cloudblog.withgoogle.com/topics/threat-intelligence/rss/"],
    ["Microsoft Security Blog", "https://www.microsoft.com/en-us/security/blog/feed/"],
    ["The Record", "https://therecord.media/feed"],
    ["BleepingComputer", "https://www.bleepingcomputer.com/feed/"],
    ["Krebs on Security", "https://krebsonsecurity.com/feed/"],
    ["The Hacker News", "https://feeds.feedburner.com/TheHackersNews"],
  ] as const;

  it("직접 RSS 6개와 Google News 질의가 등록되고 aiCyber로 표시된다", () => {
    for (const [name, url] of direct) {
      const feed = feedNamed(name);
      expect(feed.url, name).toBe(url);
      expect(feed.aiCyber, name).toBe(true);
      expect(feed.url.startsWith("https://"), name).toBe(true);
    }
    const queries = ALL_NEWS_FEEDS.filter((f) => f.name.startsWith("Google News · AI Cyber ·"));
    expect(queries.length).toBeGreaterThanOrEqual(8);
    expect(queries.map((f) => f.name)).toEqual(
      expect.arrayContaining([
        "Google News · AI Cyber · State-Backed AI Attacks",
        "Google News · AI Cyber · AI-enabled Cyber Ops",
        "Google News · AI Cyber · Deepfake Intrusion",
        "Google News · AI Cyber · Prompt Injection & AI Supply Chain",
        "Google News · AI Cyber · GTI & Microsoft Research",
        "Google News · AI Cyber · APT AI Phishing",
        "Google News · AI Cyber · Official Advisories",
        "Google News · AI Cyber · 한국어 보도",
      ]),
    );
    for (const feed of queries) {
      expect(feed.aiCyber, feed.name).toBe(true);
      expect(feed.theater, feed.name).toBe("global");
      expect(feed.url.startsWith("https://news.google.com/rss/search?q="), feed.name).toBe(true);
    }
  });

  it("AI 사이버 피드는 지정학 속보 패키지에 실려 나간다", () => {
    const names = feedsForPackages(["breaking"]).map((f) => f.name);
    expect(names).toContain("Microsoft Security Blog");
    expect(names).toContain("Google Threat Intelligence · Mandiant");
    expect(names).toContain("Google News · AI Cyber · State-Backed AI Attacks");
  });

  it("AI 낱말과 사이버 낱말이 함께 있는 제목만 통과시킨다", () => {
    const feed = feedNamed("Microsoft Security Blog");
    expect(
      isFeedItemRelevant(
        "China-Linked Hackers Use ARTEX AI Agents in ConnectWise Supply Chain Attack",
        undefined,
        feed,
      ),
    ).toBe(true);
    expect(
      isFeedItemRelevant(
        "FBI Says North Korean Hackers Stole Over $400 Million in Crypto Using Deepfake Video Calls",
        undefined,
        feed,
      ),
    ).toBe(true);
    expect(isFeedItemRelevant("Artificial intelligence chip sales grow in fourth quarter", undefined, feed)).toBe(false);
    expect(isFeedItemRelevant("Akira ransomware group disrupted in sweeping global crackdown", undefined, feed)).toBe(
      false,
    );
    // 다른 일반 피드에는 aiCyber 필터가 적용되지 않는다
    const other = feedNamed("Breaking Defense");
    expect(isFeedItemRelevant("Pentagon awards missile contract", undefined, other)).toBe(true);
  });
});

describe("데이터센터 기사는 경제 피드에서만 받는다 (2026-12-23)", () => {
  const econ = { url: "https://example.test/econ", name: "Econ DC", theater: "global" as const, topic: "economy" as const, econGenre: "infra" as const, unfiltered: true };
  const defense = { url: "https://example.test/def", name: "Defense", theater: "global" as const, unfiltered: true };
  const title = "Toronto halts large AI and cloud data center projects for two years";

  it("경제 피드는 데이터센터 건설 기사를 받는다", () => {
    expect(isFeedItemRelevant(title, undefined, econ)).toBe(true);
  });

  it("지정학 피드는 받지 않는다", () => {
    expect(isFeedItemRelevant(title, undefined, defense)).toBe(false);
  });
});

describe("여러 전장에 실린 세계면 피드 (2026-12-23)", () => {
  it("Reuters 세계면은 한 번만 남고 multiTheater 표시가 붙는다", async () => {
    const { ALL_NEWS_FEEDS } = await import("@/lib/news/feedCatalog");
    const reuters = ALL_NEWS_FEEDS.filter((f) => f.url === "https://feeds.reuters.com/Reuters/worldNews");
    expect(reuters).toHaveLength(1);
    expect(reuters[0]!.multiTheater).toBe(true);
  });
});
