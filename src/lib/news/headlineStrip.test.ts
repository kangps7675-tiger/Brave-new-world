import { describe, expect, it } from "vitest";
import {
  headlineIndexForId,
  headlineStripCoords,
  headlineStripItems,
  stepHeadlineIndex,
} from "@/lib/news/headlineStrip";
import type { HeroBreakingItem, NewsStreamPayload } from "@/lib/news/types";

function hero(over: Partial<HeroBreakingItem> = {}): HeroBreakingItem {
  return {
    id: "h1",
    title: "Hezbollah chief of staff killed in Israeli strike",
    titleKo: "헤즈볼라 최고군사령관, 이스라엘 공습으로 사망",
    link: "https://example.com/a",
    source: "Reuters",
    pubDate: "2026-12-27T06:50:00.000Z",
    theater: "middle-east",
    trustTier: 1,
    heroStatus: "confirmed",
    urgencyScore: 70,
    breakingGrade: 7,
    breakingRank: "A",
    ageMinutes: 15,
    ...over,
  };
}

function payload(over: Partial<NewsStreamPayload> = {}): NewsStreamPayload {
  return {
    fetchedAt: "2026-12-27T07:00:00.000Z",
    hero: hero(),
    flashHeroes: [],
    verified: [],
    stateMedia: [],
    stats: { total: 0, tier1: 0, tier2: 0, tier3: 0, theaters: {} as NewsStreamPayload["stats"]["theaters"] },
    ...over,
  };
}

describe("headlineStripItems — 하단 헤드라인 띠가 넘겨 보는 목록", () => {
  it("지금 히어로가 0번, 이어서 전선별 급보 후보(flashHeroes) 순이다", () => {
    const items = headlineStripItems(
      payload({
        flashHeroes: [
          hero({ id: "h2", theater: "russia-ukraine", title: "Kyiv hit by missiles" }),
          hero({ id: "h3", theater: "korea", title: "DPRK missile launch" }),
        ],
      }),
    );
    expect(items.map((it) => it.id)).toEqual(["h1", "h2", "h3"]);
  });

  it("같은 id는 한 번만 싣는다 — 히어로가 flashHeroes에도 있어도 두 번 나오지 않는다", () => {
    const items = headlineStripItems(
      payload({ flashHeroes: [hero({ id: "h1" }), hero({ id: "h2" }), hero({ id: "h2" })] }),
    );
    expect(items.map((it) => it.id)).toEqual(["h1", "h2"]);
  });

  it("제목이 비어 있으면 싣지 않는다", () => {
    const items = headlineStripItems(
      payload({
        hero: hero({ id: "h1", title: "  ", titleKo: "" }),
        flashHeroes: [hero({ id: "h2", title: "Kyiv hit" })],
      }),
    );
    expect(items.map((it) => it.id)).toEqual(["h2"]);
  });

  it("payload가 없거나 비어 있으면 빈 목록 — 0건이면 띠가 그려지지 않는다", () => {
    expect(headlineStripItems(null)).toEqual([]);
    expect(headlineStripItems(payload({ hero: null, flashHeroes: [] }))).toEqual([]);
  });
});

describe("headlineStripCoords — [지도 ▸]는 실제 좌표가 있을 때만", () => {
  it("유한한 위경도가 있으면 그대로 돌려준다", () => {
    expect(headlineStripCoords({ lat: 33.8547, lng: 35.8623 })).toEqual({ lat: 33.8547, lng: 35.8623 });
  });

  it("좌표가 없거나 숫자가 아니거나 범위 밖이면 null — 가짜 좌표를 만들지 않는다", () => {
    expect(headlineStripCoords({})).toBeNull();
    expect(headlineStripCoords({ lat: 33.8 })).toBeNull();
    expect(headlineStripCoords({ lat: Number.NaN, lng: 35.8 })).toBeNull();
    expect(headlineStripCoords({ lat: 33.8, lng: Number.POSITIVE_INFINITY })).toBeNull();
    expect(headlineStripCoords({ lat: 95, lng: 35.8 })).toBeNull();
    expect(headlineStripCoords({ lat: 33.8, lng: 181 })).toBeNull();
    expect(headlineStripCoords(null)).toBeNull();
  });
});

describe("headlineIndexForId / stepHeadlineIndex — 직접 누를 때만 한 칸", () => {
  const items = [{ id: "h1" }, { id: "h2" }, { id: "h3" }];

  it("고른 id가 목록에 없으면 0번(지금 히어로)으로 돌아간다", () => {
    expect(headlineIndexForId(items, "h2")).toBe(1);
    expect(headlineIndexForId(items, "gone")).toBe(0);
    expect(headlineIndexForId(items, null)).toBe(0);
    expect(headlineIndexForId([], "h2")).toBe(0);
  });

  it("양 끝은 반대 끝으로 돌아간다 — 1/N ↔ N/N", () => {
    expect(stepHeadlineIndex(0, -1, 3)).toBe(2);
    expect(stepHeadlineIndex(2, 1, 3)).toBe(0);
    expect(stepHeadlineIndex(1, 1, 3)).toBe(2);
    expect(stepHeadlineIndex(1, -1, 3)).toBe(0);
  });

  it("1건이거나 0건이면 늘 0번", () => {
    expect(stepHeadlineIndex(0, 1, 1)).toBe(0);
    expect(stepHeadlineIndex(0, -1, 1)).toBe(0);
    expect(stepHeadlineIndex(0, 1, 0)).toBe(0);
  });
});
