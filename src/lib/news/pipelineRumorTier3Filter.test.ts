import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * 2026-12-20 찌라시·미확인 루머 하드 차단 —
 *  1) 교차확인 없는 단독 Tier3는 속보 피드·Flash에서 빠진다 (Tier1 교차보도가 붙은 클러스터는 유지)
 *  2) 루머·타블로이드 패턴은 인제스트·파이프라인·Flash·등불에서 막힌다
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
import {
  computeBreakingGrade,
  dropUnconfirmedTier3Solo,
  heroHasTier1Confirmation,
  isUnconfirmedTier3Solo,
} from "@/lib/news/breakingGrade";
import { computeFlashVerdict } from "@/lib/news/flashVerdict";
import { shouldOpenBreakingFlash } from "@/lib/news/breakingFlash";
import { pickConflictLampNews } from "@/lib/news/periodicBriefing";
import type { HeroBreakingItem, NewsStreamItem } from "@/lib/news/types";

function rssItem(
  title: string,
  opts: { publisher?: string; link?: string; summary?: string } = {},
) {
  return {
    title,
    link: opts.link ?? `https://example.com/${encodeURIComponent(title.slice(0, 24))}`,
    pubDate: new Date(Date.now() - 12 * 60_000).toISOString(),
    publisher: opts.publisher ?? "Reuters",
    summary: opts.summary,
  };
}

function newfeedsItem(title: string, trustTier: 2 | 3 = 2) {
  return {
    id: `newfeeds-${title.slice(0, 12)}`,
    title,
    link: "https://newfeeds.example.com/a",
    source: "NewFeeds · JPost",
    publisher: "JPost",
    pubDate: new Date(Date.now() - 12 * 60_000).toISOString(),
    theater: "middle-east",
    trustTier,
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

function hero(partial: Partial<HeroBreakingItem> & Pick<HeroBreakingItem, "title">): HeroBreakingItem {
  const defaults: HeroBreakingItem = {
    id: "h1",
    title: partial.title,
    link: "https://example.com",
    source: "Reuters",
    publisher: partial.publisher,
    pubDate: new Date().toISOString(),
    theater: "russia-ukraine",
    trustTier: 1,
    heroStatus: "breaking",
    urgencyScore: 90,
    breakingGrade: 9,
    breakingRank: "S",
    ageMinutes: 15,
    summary: partial.summary,
    verdict: partial.verdict,
  };
  return { ...defaults, ...partial };
}

beforeEach(() => {
  feedState.items = [];
  feedState.newfeeds = [];
});

describe("단독 Tier3 차단 — 판정·필터", () => {
  it("교차확인이 없으면 Tier3 단독으로 본다 (Tier2 한 곳은 구제하지 못한다)", () => {
    const tass: NewsStreamItem = {
      id: "tass",
      title: "Russia launches missile strike on Kyiv energy grid",
      link: "https://tass.com/x",
      source: "TASS",
      pubDate: new Date().toISOString(),
      theater: "russia-ukraine",
      trustTier: 3,
    };
    const aljazeera: NewsStreamItem = {
      ...tass,
      id: "aj",
      source: "Al Jazeera",
      link: "https://www.aljazeera.com/x",
      trustTier: 2,
    };
    const reuters: NewsStreamItem = {
      ...tass,
      id: "reuters",
      title: "Russia launches missile strike on Kyiv energy grid, officials say",
      source: "Reuters",
      link: "https://www.reuters.com/x",
      trustTier: 1,
      outletVetted: true,
    };

    expect(isUnconfirmedTier3Solo(tass, [tass])).toBe(true);
    expect(isUnconfirmedTier3Solo(tass, [tass, aljazeera])).toBe(true);
    expect(isUnconfirmedTier3Solo(tass, [tass, reuters])).toBe(false);
    expect(isUnconfirmedTier3Solo(reuters, [tass, reuters])).toBe(false);

    // 등급 계산도 Tier1만 교차확인으로 센다 — Tier2와 묶여도 단독 상한 7
    expect(computeBreakingGrade(tass, [tass, aljazeera], 10).grade).toBeLessThanOrEqual(7);
  });

  it("dropUnconfirmedTier3Solo는 단독 Tier3만 빼고 Tier1 교차보도 클러스터는 남긴다", () => {
    const base = {
      pubDate: new Date().toISOString(),
      theater: "russia-ukraine" as const,
    };
    const tassSolo: NewsStreamItem = {
      ...base,
      id: "tass-solo",
      title: "Kremlin says US spy plane violated Russian airspace",
      link: "https://tass.com/a",
      source: "TASS",
      trustTier: 3,
    };
    const tassConfirmed: NewsStreamItem = {
      ...base,
      id: "tass-confirmed",
      title: "Russia launches missile strike on Kyiv energy grid",
      link: "https://tass.com/b",
      source: "TASS",
      trustTier: 3,
    };
    const reuters: NewsStreamItem = {
      ...base,
      id: "reuters",
      title: "Russia launches missile strike on Kyiv energy grid, officials say",
      link: "https://www.reuters.com/b",
      source: "Reuters",
      trustTier: 1,
      outletVetted: true,
    };
    const kept = dropUnconfirmedTier3Solo([tassSolo, tassConfirmed, reuters]);
    expect(kept.map((i) => i.id)).toEqual(["tass-confirmed", "reuters"]);
  });
});

describe("단독 Tier3 차단 — 뉴스 스트림 파이프라인", () => {
  it("교차확인 없는 Tier3(TASS 등)는 verified·stateMedia·hero에서 빠지고 Tier1만 남는다", async () => {
    feedState.items = [
      rssItem("Kremlin says US spy plane violated Russian airspace", {
        publisher: "TASS",
        link: "https://tass.com/defense/123",
      }),
      rssItem("Russian strikes kill 4, injure 21 in Dnipro region", {
        publisher: "Reuters",
        link: "https://www.reuters.com/world/europe/dnipro-strike",
      }),
    ];
    const payload = await buildNewsStream();
    const titles = ALL_TITLES(payload);
    expect(titles.some((t) => t?.includes("spy plane"))).toBe(false);
    expect(titles.some((t) => t?.includes("Dnipro"))).toBe(true);
    expect(payload.stateMedia).toHaveLength(0);
    expect(payload.stats.tier3).toBe(0);
    expect(payload.stats.total).toBe(payload.stats.tier1 + payload.stats.tier2 + payload.stats.tier3);
  });

  it("같은 사안을 Tier1 매체가 함께 보도한 Tier3는 stateMedia에 유지된다", async () => {
    feedState.items = [
      rssItem("Russia launches missile strike on Kyiv energy grid", {
        publisher: "TASS",
        link: "https://tass.com/defense/456",
      }),
      rssItem("Russia launches missile strike on Kyiv energy grid, officials say", {
        publisher: "Reuters",
        link: "https://www.reuters.com/world/europe/kyiv-strike",
      }),
    ];
    const payload = await buildNewsStream();
    expect(payload.stateMedia.map((i) => i.source)).toContain("TASS");
    expect(payload.verified.map((i) => i.source)).toContain("Reuters");
    expect(payload.stats.tier3).toBe(1);
    expect(payload.stats.tier1).toBe(1);
  });

  it("인제스트 단계에서 루머 제목과 타블로이드 매체를 받지 않는다", async () => {
    feedState.items = [
      rssItem("Rumors swirl over Iran's leadership change", {
        publisher: "Reuters",
        link: "https://www.reuters.com/world/middle-east/x",
      }),
      rssItem("Iran denies rumors of leadership change", {
        publisher: "Reuters",
        link: "https://www.reuters.com/world/middle-east/y",
      }),
      rssItem("Secret Iranian nuclear deal revealed", {
        publisher: "Daily Mail",
        link: "https://www.dailymail.co.uk/news/article-1",
      }),
    ];
    const payload = await buildNewsStream();
    const titles = ALL_TITLES(payload);
    expect(titles.some((t) => t?.startsWith("Rumors swirl"))).toBe(false);
    expect(titles.some((t) => t?.startsWith("Iran denies rumors"))).toBe(true);
    expect(titles.some((t) => t?.includes("Secret Iranian"))).toBe(false);
  });

  it("NewFeeds 경로로 들어온 루머도 파이프라인에서 걸러진다", async () => {
    feedState.items = [
      rssItem("Russian strikes kill 4, injure 21 in Dnipro region", {
        publisher: "Reuters",
        link: "https://www.reuters.com/x",
      }),
    ];
    feedState.newfeeds = [newfeedsItem("Unconfirmed reports: strike on Iranian nuclear site")];
    const payload = await buildNewsStream();
    expect(ALL_TITLES(payload).some((t) => t?.startsWith("Unconfirmed reports"))).toBe(false);
    expect(payload.stats.total).toBe(1);
  });

  it("isFeedItemRelevant가 Google News 중계 기사의 발행처·주소로 루머를 거른다", () => {
    const googleFeed: NewsFeedDef = {
      url: "https://news.google.com/rss/search?q=Iran",
      name: "Google News · Iran kinetic",
      theater: "middle-east",
      unfiltered: true,
    };
    expect(
      isFeedItemRelevant("Rumors swirl over leadership change", undefined, googleFeed, {
        publisher: "Reuters",
        link: "https://news.google.com/rss/articles/abc",
      }),
    ).toBe(false);
    expect(
      isFeedItemRelevant("Iran denies rumors of leadership change", undefined, googleFeed, {
        publisher: "Reuters",
        link: "https://news.google.com/rss/articles/def",
      }),
    ).toBe(true);
    expect(
      isFeedItemRelevant("Secret nuclear deal revealed", undefined, googleFeed, {
        publisher: "Daily Mail",
        link: "https://news.google.com/rss/articles/ghi",
      }),
    ).toBe(false);
  });
});

describe("단독 Tier3·루머 차단 — Flash 배너", () => {
  it("단독 Tier3는 S급이어도 Flash로 열리지 않는다", () => {
    const solo = hero({
      title: "Iran launches massive missile strike on Israel",
      trustTier: 3,
      source: "Press TV",
      publisher: "Press TV",
      link: "https://www.presstv.ir/x",
      heroStatus: "unverified",
      breakingGrade: 9,
      breakingRank: "S",
      verdict: computeFlashVerdict([{ source: "Press TV", trustTier: 3 }]),
    });
    expect(solo.verdict?.tier1Confirmed).toBe(false);
    expect(shouldOpenBreakingFlash(solo, false)).toBe(false);
  });

  it("Tier1 교차확인이 붙은 Tier3는 Flash 자격을 유지한다", () => {
    const verdict = computeFlashVerdict([
      { source: "Reuters", trustTier: 1 },
      { source: "Press TV", trustTier: 3 },
    ]);
    expect(verdict.tier1Confirmed).toBe(true);
    expect(verdict.verdict).toBe("likely");
    const confirmed = hero({
      title: "Iran launches massive missile strike on Israel, officials say",
      trustTier: 3,
      source: "Press TV",
      publisher: "Press TV",
      link: "https://www.presstv.ir/x",
      heroStatus: "breaking",
      breakingGrade: 9,
      breakingRank: "S",
      verdict,
    });
    expect(shouldOpenBreakingFlash(confirmed, false)).toBe(true);
  });

  it("루머·미확인 제목은 Flash로 열리지 않는다", () => {
    const rumor = hero({
      title: "Rumors swirl of Iranian missile strike on Israel",
      trustTier: 1,
      source: "Reuters",
      breakingGrade: 9,
      breakingRank: "S",
    });
    expect(shouldOpenBreakingFlash(rumor, false)).toBe(false);
  });

  it("옛 스냅샷(tier1Confirmed 없음)은 verdict·heroStatus로 되짚는다", () => {
    expect(
      heroHasTier1Confirmation({
        trustTier: 3,
        heroStatus: "unverified",
        verdict: { verdict: "likely" },
      }),
    ).toBe(false);
    expect(
      heroHasTier1Confirmation({
        trustTier: 3,
        heroStatus: "breaking",
        verdict: { verdict: "confirmed" },
      }),
    ).toBe(true);
    expect(heroHasTier1Confirmation({ trustTier: 2 })).toBe(true);
  });
});

describe("등불(periodicBriefing) — 루머·단독 Tier3 제외", () => {
  const base = (partial: Record<string, unknown> = {}) => ({
    id: "1",
    title: "Missile strike hits depot near front line",
    summary: "A".repeat(140),
    link: "https://www.reuters.com/world/asia-pacific/missile-strike-depot-frontline-2026-03-01/",
    source: "Reuters",
    publisher: "Reuters",
    pubDate: new Date().toISOString(),
    theater: "middle-east" as const,
    trustTier: 1 as const,
    imageUrl: "https://cdn.example.com/wire-photo.jpg",
    ...partial,
  });

  it("루머 제목과 교차확인 없는 Tier3는 등불 후보에서 빠진다", () => {
    const picked = pickConflictLampNews(
      [
        base({ id: "clean" }),
        base({ id: "rumor", title: "Rumors swirl of missile strike on Tehran depot" }),
        base({
          id: "tass-solo",
          title: "Kremlin says US spy plane violated Russian airspace over Black Sea",
          source: "TASS",
          publisher: "TASS",
          trustTier: 3 as const,
          link: "https://tass.com/defense/999",
        }),
        base({
          id: "confirmed-tier3",
          title: "Russian missile strike destroys depot near front line",
          source: "Sputnik",
          publisher: "Sputnik",
          trustTier: 3 as const,
          link: "https://sputniknews.com/2026/x",
        }),
      ],
      4,
      "ko",
    );
    const ids = picked.map((n) => n.id);
    expect(ids).toContain("clean");
    expect(ids).not.toContain("rumor");
    expect(ids).not.toContain("tass-solo");
  });
});
