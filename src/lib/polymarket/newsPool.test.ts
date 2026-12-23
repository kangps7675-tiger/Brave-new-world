import { describe, expect, it } from "vitest";
import { mergeNewsPool } from "@/lib/polymarket/newsPool";
import type { NewsStreamItem } from "@/lib/news/types";

const NOW = Date.parse("2026-12-15T00:00:00Z");

function item(overrides: Partial<NewsStreamItem> & { title: string; link: string; pubDate: string }): NewsStreamItem {
  return {
    id: overrides.title,
    source: "Reuters",
    theater: "middle-east",
    trustTier: 1,
    summary: "",
    ...overrides,
  } as NewsStreamItem;
}

function payload(items: NewsStreamItem[], fetchedAt = new Date(NOW).toISOString()) {
  return JSON.stringify({
    fetchedAt,
    hero: null,
    flashHeroes: [],
    verified: items,
    stateMedia: [],
    stats: { total: items.length, tier1: 0, tier2: 0, tier3: 0 },
  });
}

describe("mergeNewsPool", () => {
  it("스냅샷 여러 장을 링크 기준으로 합친다", () => {
    const pool = mergeNewsPool(
      [
        {
          cacheKey: "default:en",
          itemCount: 300,
          fetchedAt: "2026-12-14T23:00:00.000Z",
          payloadJson: payload([item({ title: "Iran airspace closes", link: "https://a/1", pubDate: "2026-12-14T22:00:00Z" })]),
        },
        {
          cacheKey: "conflict-watch:en",
          itemCount: 120,
          fetchedAt: "2026-12-14T22:30:00.000Z",
          payloadJson: payload([item({ title: "Tankers wait off Hormuz", link: "https://a/2", pubDate: "2026-12-14T21:00:00Z" })]),
        },
      ],
      NOW,
    );
    expect(pool.items.map((row) => row.url)).toEqual(["https://a/1", "https://a/2"]);
    expect(pool.sourceKeys).toEqual(["default:en", "conflict-watch:en"]);
    // 가장 최근에 만들어진 스냅샷을 기준 시각으로 남긴다
    expect(pool.asOf).toBe("2026-12-14T23:00:00.000Z");
  });

  it("작은 묶음이 마지막에 쓰였어도 큰 묶음의 기사를 버리지 않는다", () => {
    // 예전 구현은 «가장 최근에 쓰인 행» 하나만 읽어서 이 빈 묶음에 걸리면 보도 축이 0건이 됐다
    const pool = mergeNewsPool(
      [
        { cacheKey: "newfeeds-iran", itemCount: 1, fetchedAt: "2026-12-14T23:59:00.000Z", payloadJson: payload([]) },
        {
          cacheKey: "default:en",
          itemCount: 300,
          fetchedAt: "2026-12-14T20:00:00.000Z",
          payloadJson: payload([item({ title: "Iran airspace closes", link: "https://a/1", pubDate: "2026-12-14T19:00:00Z" })]),
        },
      ],
      NOW,
    );
    expect(pool.items).toHaveLength(1);
    expect(pool.emptyKeys).toEqual(["newfeeds-iran"]);
    expect(pool.asOf).toBe("2026-12-14T20:00:00.000Z");
  });

  it("깨진 payload는 조용히 건너뛰고 어느 키였는지 남긴다", () => {
    const pool = mergeNewsPool(
      [{ cacheKey: "broken", itemCount: 10, fetchedAt: "2026-12-14T23:00:00.000Z", payloadJson: "{" }],
      NOW,
    );
    expect(pool.items).toEqual([]);
    expect(pool.emptyKeys).toEqual(["broken"]);
    expect(pool.asOf).toBeNull();
  });

  it("같은 기사가 두 장에 있으면 번역 제목·본문이 있는 쪽을 남긴다", () => {
    const pool = mergeNewsPool(
      [
        {
          cacheKey: "a",
          itemCount: 2,
          fetchedAt: "2026-12-14T23:00:00.000Z",
          payloadJson: payload([item({ title: "Iran airspace closes", link: "https://a/1", pubDate: "2026-12-14T22:00:00Z" })]),
        },
        {
          cacheKey: "b",
          itemCount: 2,
          fetchedAt: "2026-12-14T22:00:00.000Z",
          payloadJson: payload([
            item({
              title: "Iran airspace closes",
              titleKo: "이란 공역 폐쇄",
              bodyKo: "이란 당국이 전 공역을 닫았다.",
              link: "https://a/1",
              pubDate: "2026-12-14T22:00:00Z",
            }),
          ]),
        },
      ],
      NOW,
    );
    expect(pool.items).toHaveLength(1);
    expect(pool.items[0]?.titleKo).toBe("이란 공역 폐쇄");
    expect(pool.items[0]?.summary).toContain("전 공역");
  });

  it("8일보다 오래된 기사, 링크·시각이 없는 항목은 뺀다", () => {
    const pool = mergeNewsPool(
      [
        {
          cacheKey: "a",
          itemCount: 3,
          fetchedAt: "2026-12-14T23:00:00.000Z",
          payloadJson: payload([
            item({ title: "Old story", link: "https://a/old", pubDate: "2026-11-30T00:00:00Z" }),
            item({ title: "No link", link: "  ", pubDate: "2026-12-14T20:00:00Z" }),
            item({ title: "Bad date", link: "https://a/bad", pubDate: "not a date" }),
            item({ title: "Fresh story", link: "https://a/new", pubDate: "2026-12-14T20:00:00Z" }),
          ]),
        },
      ],
      NOW,
    );
    expect(pool.items.map((row) => row.url)).toEqual(["https://a/new"]);
  });

  it("hero·flashHeroes·stateMedia도 후보에 넣는다", () => {
    const payloadJson = JSON.stringify({
      fetchedAt: new Date(NOW).toISOString(),
      hero: item({ title: "Hero", link: "https://a/hero", pubDate: "2026-12-14T21:00:00Z" }),
      flashHeroes: [item({ title: "Flash", link: "https://a/flash", pubDate: "2026-12-14T20:00:00Z" })],
      verified: [item({ title: "Verified", link: "https://a/v", pubDate: "2026-12-14T19:00:00Z" })],
      stateMedia: [item({ title: "State", link: "https://a/s", pubDate: "2026-12-14T18:00:00Z" })],
      stats: { total: 4, tier1: 0, tier2: 0, tier3: 0 },
    });
    const pool = mergeNewsPool([{ cacheKey: "a", itemCount: 4, fetchedAt: new Date(NOW).toISOString(), payloadJson }], NOW);
    expect(pool.items.map((row) => row.title)).toEqual(["Hero", "Flash", "Verified", "State"]);
  });
});

describe("newsItemsFromPayload", () => {
  it("verified가 배열이 아니면 payload로 보지 않는다", () => {
    expect(
      mergeNewsPool([{ cacheKey: "x", itemCount: 0, fetchedAt: null, payloadJson: JSON.stringify({ verified: null }) }], NOW)
        .emptyKeys,
    ).toEqual(["x"]);
  });
});
