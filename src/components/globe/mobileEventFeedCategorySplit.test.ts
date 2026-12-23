import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MobileEventFeed } from "@/components/globe/MobileEventFeed";
import type { StackItem } from "@/lib/incidentStack/build";
import type { LiveuamapEvent } from "@/lib/liveuamap/types";
import {
  MOBILE_FEED_CATEGORIES,
  filterMobileFeedByCategory,
  mobileFeedCategoryCounts,
  type MobileFeedRow,
} from "@/lib/mobileFeed/feedModel";

/**
 * 폰 사건 피드의 갈래 분리 — 속보 뉴스와 피격·전술 전보.
 * 웹 속보수신함(LiveFlashDesk)과 같은 분류(`classifyFlashItem`)를 쓴다.
 */

const NOW = Date.parse("2026-12-20T09:00:00Z");

function ev(id: string, title: string): LiveuamapEvent {
  return {
    id,
    regionId: "ukraine",
    resid: 1,
    theater: "russia-ukraine",
    lat: 48.5,
    lng: 35.0,
    title,
    body: "",
    titleKo: "",
    bodyKo: "",
    sourceUrl: `https://t.me/example/${id}`,
    publishedAt: new Date(NOW - 60_000).toISOString(),
    tags: [],
  };
}

const news: StackItem = {
  id: "rss-news",
  source: "rss",
  at: NOW - 30_000,
  title: "Iran signals willingness to resume nuclear talks",
  place: "Vienna",
  lat: Number.NaN,
  lng: Number.NaN,
  sea: null,
  sourceLabel: "Reuters",
};

const strike: StackItem = {
  id: "strike",
  source: "liveua",
  at: NOW - 60_000,
  title: "Drone struck the airport, fire reported",
  place: "Kharkiv",
  lat: 48.5,
  lng: 35.0,
  sea: null,
  liveua: ev("strike", "Drone struck the airport, fire reported"),
};

const diplomacy: StackItem = {
  id: "diplomacy",
  source: "liveua",
  at: NOW - 120_000,
  title: "Ukraine and Russia hold peace talks in Istanbul",
  place: "Istanbul",
  lat: 41.0,
  lng: 29.0,
  sea: null,
  liveua: ev("diplomacy", "Ukraine and Russia hold peace talks in Istanbul"),
};

const maritime: StackItem = {
  id: "ukmto:1",
  source: "ukmto",
  at: NOW - 180_000,
  title: "Merchant vessel attacked off Aden",
  place: "Gulf of Aden",
  lat: 12.5,
  lng: 45.0,
  sea: "gulf_of_aden",
  detail: "UKMTO advisory",
};

const items: StackItem[] = [news, strike, diplomacy, maritime];

function feed(props: {
  lang?: "ko" | "en";
  initialCategory?: "all" | "news" | "field";
  list?: StackItem[];
} = {}): string {
  return renderToString(
    createElement(MobileEventFeed, {
      lang: props.lang ?? "ko",
      items: props.list ?? items,
      pane: "feed",
      onPaneChange: () => {},
      onOpen: () => {},
      initialCategory: props.initialCategory,
    }),
  );
}

function row(id: string, category: MobileFeedRow["category"]): MobileFeedRow {
  return {
    id,
    title: id,
    place: "베이루트",
    at: NOW,
    lat: 33.89,
    lng: 35.5,
    verdict: "likely",
    sourceCount: 1,
    docCount: 0,
    summary: "",
    category,
  };
}

describe("폰 사건 피드 · 갈래 모델", () => {
  it("갈래 칩 순서는 전체 → 속보 뉴스 → 피격·전술 전보", () => {
    expect(MOBILE_FEED_CATEGORIES).toEqual(["all", "news", "field"]);
  });

  it("갈래로 거르고 갈래별 건수를 센다", () => {
    const rows = [row("a", "news"), row("b", "field"), row("c", "field")];
    expect(mobileFeedCategoryCounts(rows)).toEqual({ all: 3, news: 1, field: 2 });
    expect(filterMobileFeedByCategory(rows, "all").map((r) => r.id)).toEqual(["a", "b", "c"]);
    expect(filterMobileFeedByCategory(rows, "news").map((r) => r.id)).toEqual(["a"]);
    expect(filterMobileFeedByCategory(rows, "field").map((r) => r.id)).toEqual(["b", "c"]);
  });
});

describe("폰 사건 피드 · 갈래 탭", () => {
  it("갈래 탭 세 개가 건수와 함께 서고, 전체 카드에는 갈래 표시가 붙는다", () => {
    const html = feed();
    expect(html).toContain("data-mobile-feed-cats");
    expect(html).toMatch(/data-mobile-feed-cat-tab="all" data-mobile-feed-cat-count="4"/);
    expect(html).toMatch(/data-mobile-feed-cat-tab="news" data-mobile-feed-cat-count="2"/);
    expect(html).toMatch(/data-mobile-feed-cat-tab="field" data-mobile-feed-cat-count="2"/);
    expect(html).toContain('data-mobile-feed-cat="news"');
    expect(html).toContain('data-mobile-feed-cat="field"');
  });

  it("속보 뉴스 갈래는 뉴스(언론·외교)만 보여 준다", () => {
    const html = feed({ initialCategory: "news" });
    expect(html).toContain('data-mobile-feed-id="rss-news"');
    expect(html).toContain('data-mobile-feed-id="diplomacy"');
    expect(html).not.toContain('data-mobile-feed-id="strike"');
    expect(html).not.toContain('data-mobile-feed-id="ukmto:1"');
    // 갈래로 걸러 보는 중에는 카드마다 같은 갈래 표시를 되풀이하지 않는다
    expect(html).not.toContain("data-mobile-feed-cat=");
  });

  it("피격·전술 전보 갈래는 타격·해상 피격만 보여 준다", () => {
    const html = feed({ initialCategory: "field" });
    expect(html).toContain('data-mobile-feed-id="strike"');
    expect(html).toContain('data-mobile-feed-id="ukmto:1"');
    expect(html).not.toContain('data-mobile-feed-id="rss-news"');
    expect(html).not.toContain('data-mobile-feed-id="diplomacy"');
  });

  it("영어 화면에는 갈래 이름이 영어로 나오고 한글이 섞이지 않는다", () => {
    const html = feed({ lang: "en" });
    expect(html).toContain("News");
    expect(html).toContain("Strike &amp; tactical");
    expect(html).not.toMatch(/[가-힣]/);
  });

  it("갈래에 사건이 없으면 다른 갈래를 안내한다", () => {
    const html = feed({ initialCategory: "news", list: [strike, maritime] });
    expect(html).toContain("지금 받은 사건 가운데 뉴스가 없습니다");
    expect(html).toContain("피격·전술 전보 탭에서 전보를 볼 수 있습니다");
  });
});
