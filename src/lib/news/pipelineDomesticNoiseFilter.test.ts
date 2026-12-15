import { describe, expect, it, vi } from "vitest";

/**
 * 파이프라인 수준 확인 — 국내 정치·지역 소식이 `verified`·`stateMedia`·속보 후보·지구본 사건 핀의
 * 재료에서 빠지는가. 2026-12-15 실서버 `?lang=en`에 올라왔던 제목 그대로 쓴다.
 *
 * RSS로 들어온 기사는 `isFeedItemRelevant`에서 먼저 걸리므로, 여기서는 그 검사를 지나지 않는
 * NewFeeds(이란 전용) 경로로 소음을 넣어 파이프라인 자체의 그물을 확인한다.
 */

const feedState = vi.hoisted(() => ({
  items: [] as Array<{
    title: string;
    link: string;
    pubDate: string;
    summary?: string;
    publisher?: string;
    category?: string;
  }>,
  newfeeds: [] as Array<Record<string, unknown>>,
}));

vi.mock("@/lib/news/rssParser", () => ({
  fetchRssFeed: async () => feedState.items,
}));

vi.mock("@/lib/news/enrichArticleImage", () => ({
  enrichNewsStreamImages: async (items: unknown[]) => items,
}));

vi.mock("@/lib/news/newfeedsIranNews", () => ({
  fetchNewfeedsIranNewsItems: async () => feedState.newfeeds,
}));

import { buildNewsStream } from "@/lib/news/pipeline";
import { isFeedItemRelevant, type NewsFeedDef } from "@/lib/news/feedCatalog";

const HORMUZ =
  "Iran claims four tankers ablaze in Strait of Hormuz after hitting mines, total reaches eight";
const JERUSALEM_FIRE =
  "53 people were rescued from the fire in the tower in Jerusalem, 23 were evacuated for medical treatment";
const EXTRADITION =
  "Jerusalem man extradited from US over suspected sexual offenses after four-year legal battle";
const GOUT = "Just Two Drinks Raise Gout Flare Risk 40%, Doctors Warn";
const KNESSET =
  "The Knesset finally approved the repeal of the Ombudsman Law: 59 supported, 40 opposed";

function rssItem(title: string, opts: { publisher?: string } = {}) {
  return {
    title,
    link: `https://example.com/${encodeURIComponent(title.slice(0, 24))}`,
    pubDate: new Date(Date.now() - 12 * 60_000).toISOString(),
    publisher: opts.publisher ?? "Reuters",
  };
}

function newfeedsItem(title: string) {
  const at = new Date(Date.now() - 12 * 60_000).toISOString();
  return {
    id: `newfeeds-${title.slice(0, 12)}`,
    title,
    link: "https://newfeeds.example.com/a",
    source: "NewFeeds · JPost",
    publisher: "JPost",
    pubDate: at,
    theater: "middle-east",
    trustTier: 2,
    feedTopic: "defense",
    summary: "",
  };
}

const ALL_TITLES = (payload: Awaited<ReturnType<typeof buildNewsStream>>) => [
  payload.hero?.title,
  ...(payload.flashHeroes ?? []).map((h) => h.title),
  ...payload.verified.map((i) => i.title),
  ...payload.stateMedia.map((i) => i.title),
];

describe("뉴스 스트림 — 국내 정치·지역 소식 차단", () => {
  it("NewFeeds로 들어온 지역 소식이 속보·목록·지구본 핀 재료에서 빠진다", async () => {
    feedState.items = [rssItem(HORMUZ)];
    feedState.newfeeds = [
      newfeedsItem(JERUSALEM_FIRE),
      newfeedsItem(EXTRADITION),
      newfeedsItem(GOUT),
      newfeedsItem(KNESSET),
    ];
    const payload = await buildNewsStream();
    const titles = ALL_TITLES(payload);
    expect(titles.some((t) => t?.includes("rescued from the fire"))).toBe(false);
    expect(titles.some((t) => t?.includes("extradited"))).toBe(false);
    expect(titles.some((t) => t?.includes("Gout"))).toBe(false);
    expect(titles.some((t) => t?.includes("Ombudsman"))).toBe(false);
    // 안보 기사는 그대로 남아 지구본 핀의 재료가 된다
    expect(titles.some((t) => t?.includes("Strait of Hormuz"))).toBe(true);
  });

  it("덜어 낸 만큼 통계도 함께 줄어 목록 길이와 어긋나지 않는다", async () => {
    feedState.items = [];
    feedState.newfeeds = [newfeedsItem(JERUSALEM_FIRE), newfeedsItem(KNESSET)];
    const payload = await buildNewsStream();
    expect(payload.verified).toHaveLength(0);
    expect(payload.stats.total).toBe(0);
    expect(payload.stats.tier1 + payload.stats.tier2 + payload.stats.tier3).toBe(payload.stats.total);
    expect(payload.stats.theaters["middle-east"] ?? 0).toBe(0);
  });

  it("소음과 안보 기사가 함께 오면 안보 기사가 목록에 남는다", async () => {
    feedState.items = [rssItem(HORMUZ)];
    feedState.newfeeds = [newfeedsItem(GOUT)];
    const payload = await buildNewsStream();
    expect(payload.verified.map((i) => i.title)).toContain(HORMUZ);
    expect(payload.stats.total).toBe(1);
  });
});

describe("피드 단계 — 국내 소음은 받지도 않는다", () => {
  const feed: NewsFeedDef = {
    url: "https://www.jpost.com/rss/rssfeedsfrontpage.aspx",
    name: "JPost",
    theater: "middle-east",
    unfiltered: true,
  };

  it("unfiltered 피드라도 지역 소식은 걸러 낸다", () => {
    expect(isFeedItemRelevant(JERUSALEM_FIRE, undefined, feed)).toBe(false);
    expect(isFeedItemRelevant(GOUT, undefined, feed)).toBe(false);
    expect(isFeedItemRelevant(KNESSET, undefined, feed)).toBe(false);
  });

  it("전장 소식은 그대로 통과시킨다", () => {
    expect(isFeedItemRelevant(HORMUZ, undefined, feed)).toBe(true);
    expect(
      isFeedItemRelevant("IAF strikes underground Hezbollah weapons storage sites in Bekaa", undefined, feed),
    ).toBe(true);
  });
});
