import { describe, expect, it } from "vitest";
import {
  NAVAL_NEWS_FEEDS,
  navalNewsFeedUrl,
  type NavalNewsFeed,
} from "@/lib/maritime/navalNewsFeeds";

function googleFeeds(): Array<Extract<NavalNewsFeed, { kind: "google" }>> {
  return NAVAL_NEWS_FEEDS.filter(
    (feed): feed is Extract<NavalNewsFeed, { kind: "google" }> => feed.kind === "google",
  );
}

describe("navalNewsFeedUrl — 언어별 Google News 로케일", () => {
  it("sends each query to the market that speaks that language", () => {
    const base = { kind: "google" as const, label: "x", query: "test when:14d" };
    expect(navalNewsFeedUrl({ ...base, lang: "en" })).toContain("hl=en-US&gl=US&ceid=US:en");
    expect(navalNewsFeedUrl({ ...base, lang: "ko" })).toContain("hl=ko&gl=KR&ceid=KR:ko");
    expect(navalNewsFeedUrl({ ...base, lang: "zh" })).toContain("hl=zh-CN&gl=CN&ceid=CN:zh-Hans");
    expect(navalNewsFeedUrl({ ...base, lang: "ru" })).toContain("hl=ru&gl=RU&ceid=RU:ru");
  });

  it("keeps the query encoded and leaves RSS feeds untouched", () => {
    const url = navalNewsFeedUrl({
      kind: "google",
      lang: "zh",
      label: "x",
      query: "中国海军 OR 中国海警 when:14d",
    });
    expect(url).toContain("q=%E4%B8%AD%E5%9B%BD%E6%B5%B7%E5%86%9B");
    expect(navalNewsFeedUrl({ kind: "rss", label: "USNI News", url: "https://news.usni.org/feed" })).toBe(
      "https://news.usni.org/feed",
    );
  });
});

describe("NAVAL_NEWS_FEEDS — 중국·러시아·나토 질의 분리", () => {
  const queries = googleFeeds();

  it("does not bundle China, Russia and India into one query any more", () => {
    expect(queries.some((feed) => feed.label === "China · Russia · India navy")).toBe(false);
  });

  it("asks China in English and in Chinese, plus Taiwan's daily PLA releases", () => {
    const labels = queries.map((feed) => feed.label);
    expect(labels).toContain("China navy · coast guard");
    expect(labels).toContain("중국 해군·해경");
    expect(labels).toContain("Taiwan strait · PLA");
    expect(queries.some((feed) => feed.lang === "zh" && feed.query.includes("中国海警"))).toBe(true);
    expect(
      queries.some((feed) => feed.query.includes("China Coast Guard") && feed.lang === "en"),
    ).toBe(true);
  });

  it("asks Russia in English and in Russian", () => {
    expect(queries.some((feed) => feed.lang === "en" && feed.query.includes("\"Black Sea Fleet\""))).toBe(
      true,
    );
    expect(queries.some((feed) => feed.lang === "ru" && feed.query.includes("Черноморский флот"))).toBe(
      true,
    );
  });

  it("asks NATO-led maritime activity separately from member navies", () => {
    expect(queries.some((feed) => feed.label === "NATO maritime")).toBe(true);
    expect(queries.some((feed) => feed.query.includes("SNMG1"))).toBe(true);
    expect(queries.some((feed) => feed.query.includes("Baltic Sentry"))).toBe(true);
  });

  it("keeps India on its own query", () => {
    expect(queries.some((feed) => feed.query.includes("\"Indian Navy\""))).toBe(true);
  });

  it("runs every Google query inside the two-week window", () => {
    for (const feed of queries) expect(feed.query, feed.label).toContain("when:14d");
  });
});

describe("NAVAL_NEWS_FEEDS — 대만군 질의", () => {
  const queries = googleFeeds();

  it("asks Taiwan's own navy and coast guard apart from the PLA query", () => {
    expect(queries.some((feed) => feed.label === "Taiwan navy · coast guard" && feed.lang === "en")).toBe(true);
    expect(queries.some((feed) => feed.lang === "zh-tw" && feed.query.includes("海巡署"))).toBe(true);
  });

  it("sends Traditional Chinese queries to the Taiwan market", () => {
    const url = navalNewsFeedUrl({ kind: "google", lang: "zh-tw", label: "x", query: "海軍 when:14d" });
    expect(url).toContain("hl=zh-TW&gl=TW&ceid=TW:zh-Hant");
  });
});
