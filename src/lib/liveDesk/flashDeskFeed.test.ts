import { describe, expect, it } from "vitest";
import type { NewsStreamItem } from "@/lib/news/types";
import { isDeskInboxEligibleStackItem } from "./inboxEligibility";
import { accumulateFlashDeskItems, buildFlashDeskItems, FLASH_DESK_MAX_AGE_MS } from "./flashDeskFeed";

const NOW = Date.parse("2027-01-02T00:00:00Z");

function news(id: string, minutesAgo: number, over: Partial<NewsStreamItem> = {}): NewsStreamItem {
  return {
    id,
    title: `Strike reported near border ${id}`,
    link: `https://example.com/${id}`,
    source: "Example",
    publisher: "Example",
    pubDate: new Date(NOW - minutesAgo * 60_000).toISOString(),
    theater: "ukraine",
    trustTier: 1,
    feedTopic: "defense",
    ...over,
  } as NewsStreamItem;
}

describe("속보 탭 RSS 공급", () => {
  it("verified 최근 글을 모두 올린다 — hero·flashHeroes 열몇 건이 아니다", () => {
    const verified = Array.from({ length: 120 }, (_, i) => news(`n${i}`, i + 1));
    const out = buildFlashDeskItems({ hero: null, flashHeroes: [], verified }, false, () => null, NOW);
    expect(out).toHaveLength(120);
    expect(out.every((x) => x.source === "rss")).toBe(true);
    // 수신함 카드 가드를 통과한다 — 하드 카탈리스트가 아니어도
    expect(out.every((x) => isDeskInboxEligibleStackItem(x))).toBe(true);
    expect(out.every((x) => x.deskFill === true)).toBe(true);
  });

  it("24시간이 지난 글과 미래 시각 글은 뺀다", () => {
    const verified = [
      news("old", FLASH_DESK_MAX_AGE_MS / 60_000 + 5),
      news("future", -60),
      news("ok", 30),
    ];
    const out = buildFlashDeskItems({ hero: null, flashHeroes: [], verified }, false, () => null, NOW);
    expect(out.map((x) => x.id)).toEqual(["ok"]);
  });

  it("같은 id는 한 번만, 좌표는 리졸버가 준 것만 붙는다", () => {
    const verified = [news("a", 5), news("a", 5)];
    const out = buildFlashDeskItems(
      { hero: null, flashHeroes: [], verified },
      false,
      () => ({ lat: 50.4, lng: 30.5 }),
      NOW,
    );
    expect(out).toHaveLength(1);
    expect(out[0]!.lat).toBe(50.4);
    const none = buildFlashDeskItems({ hero: null, flashHeroes: [], verified: [news("b", 5)] }, false, () => null, NOW);
    expect(Number.isNaN(none[0]!.lat)).toBe(true);
  });

  it("경제·시장 피드의 일상 시황은 거른다", () => {
    const routine = news("eco", 5, {
      feedTopic: "economy",
      title: "Stocks edge higher as investors await Fed minutes",
    });
    const out = buildFlashDeskItems({ hero: null, flashHeroes: [], verified: [routine] }, false, () => null, NOW);
    expect(out).toHaveLength(0);
  });

  it("payload가 없으면 빈 목록", () => {
    expect(buildFlashDeskItems(null, true, () => null, NOW)).toEqual([]);
  });
});

describe("accumulateFlashDeskItems", () => {
  const now = Date.UTC(2027, 0, 2, 12);
  const mk = (id: string, ageMin: number, title = id) => ({ id, at: now - ageMin * 60_000, title });
  it("서버 창에서 밀려난 카드도 24시간 안이면 남긴다", () => {
    const out = accumulateFlashDeskItems([mk("a", 30), mk("b", 20)], [mk("c", 1)], now, 100);
    expect(out.map((x) => x.id)).toEqual(["c", "b", "a"]);
  });
  it("같은 id는 새 값으로 갈아 끼우고 24시간 넘은 카드는 버린다", () => {
    const out = accumulateFlashDeskItems([mk("a", 30), mk("old", 25 * 60)], [mk("a", 30, "new")], now, 100);
    expect(out).toHaveLength(1);
    expect(out[0]!.title).toBe("new");
  });
  it("상한을 넘으면 최신순으로 자른다", () => {
    const out = accumulateFlashDeskItems([mk("a", 3), mk("b", 2)], [mk("c", 1)], now, 2);
    expect(out.map((x) => x.id)).toEqual(["c", "b"]);
  });
});
