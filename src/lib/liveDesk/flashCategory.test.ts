import { describe, expect, it } from "vitest";
import {
  FLASH_CATEGORY_TABS,
  classifyFlashItem,
  countFlashCategories,
  filterFlashCategory,
  type FlashClassifyInput,
} from "@/lib/liveDesk/flashCategory";
import type { LiveuamapEvent } from "@/lib/liveuamap/types";

/** 시험용 LiveUAMap 전보 — 제목·본문·좌표만 바꿔 끼운다 */
function ev(over: Partial<LiveuamapEvent> = {}): LiveuamapEvent {
  return {
    id: "ev-1",
    regionId: "ukraine",
    resid: 1,
    theater: "russia-ukraine",
    lat: 48.5,
    lng: 35.0,
    title: "",
    body: "",
    titleKo: "",
    bodyKo: "",
    sourceUrl: "https://t.me/example/1",
    publishedAt: "2026-12-20T09:00:00Z",
    tags: [],
    ...over,
  };
}

function liveua(over: Partial<LiveuamapEvent> = {}): FlashClassifyInput {
  return { source: "liveua", liveua: ev(over) };
}

describe("classifyFlashItem — 속보 뉴스와 피격·전술 전보", () => {
  it("RSS·언론 속보는 제목에 타격 표현이 있어도 속보 뉴스다", () => {
    expect(classifyFlashItem({ source: "rss", liveua: undefined })).toBe("news");
    expect(
      classifyFlashItem({ source: "rss", liveua: ev({ title: "Missile strike on Kyiv kills three" }) }),
    ).toBe("news");
  });

  it("LiveUAMap 공습·피격 전보는 피격·전술 전보다", () => {
    // 공항에 드론이 떨어져 불이 난 큰 타격
    expect(classifyFlashItem(liveua({ title: "Drone struck the airport, fire reported" }))).toBe("field");
    // 큰 타격 판정 밖이어도 전선 교전·폭발 전보는 전보 쪽
    expect(classifyFlashItem(liveua({ title: "Explosions reported in Kharkiv" }))).toBe("field");
    expect(classifyFlashItem(liveua({ title: "Russian forces shelled the village" }))).toBe("field");
  });

  it("외교·담화·훈련·기소·폐쇄·항의 전보는 속보 뉴스다", () => {
    expect(
      classifyFlashItem(liveua({ title: "Ukraine and Russia hold peace talks in Istanbul" })),
    ).toBe("news");
    expect(
      classifyFlashItem(liveua({ title: "Putin warns of crushing response to long-range strikes" })),
    ).toBe("news");
    expect(classifyFlashItem(liveua({ title: "Russia announces military drills in Belarus" }))).toBe("news");
    expect(classifyFlashItem(liveua({ title: "SBU arrested a man for espionage" }))).toBe("news");
    expect(classifyFlashItem(liveua({ title: "Iran closes airspace over Tehran" }))).toBe("news");
  });

  it("해상 피격 경보·물리 센서·내 케이스는 피격·전술 전보다", () => {
    for (const source of ["ukmto", "nga", "newfeeds", "case"] as const) {
      expect(classifyFlashItem({ source, liveua: undefined }), source).toBe("field");
    }
  });

  it("원본 이벤트가 없는 전보는 전보 쪽으로 둔다", () => {
    expect(classifyFlashItem({ source: "liveua", liveua: undefined })).toBe("field");
  });
});

describe("countFlashCategories / filterFlashCategory", () => {
  const items: FlashClassifyInput[] = [
    { source: "rss", liveua: undefined },
    liveua({ id: "a", title: "Explosions reported in Kharkiv" }),
    liveua({ id: "b", title: "Drone struck the airport, fire reported" }),
    liveua({ id: "c", title: "Ukraine and Russia hold peace talks in Istanbul" }),
    { source: "ukmto", liveua: undefined },
    { source: "newfeeds", liveua: undefined },
  ];

  it("탭 건수는 전체·속보 뉴스·피격·전술 전보를 따로 센다", () => {
    expect(countFlashCategories(items)).toEqual({ all: 6, news: 2, field: 4 });
  });

  it("탭 순서는 전체 → 속보 뉴스 → 피격·전술 전보", () => {
    expect(FLASH_CATEGORY_TABS).toEqual(["all", "news", "field"]);
  });

  it("갈래로 거를 때 입력 순서를 지키고 전체는 하나도 빼지 않는다", () => {
    expect(filterFlashCategory(items, "all")).toHaveLength(6);
    expect(filterFlashCategory(items, "field").map((i) => i.liveua?.id ?? i.source)).toEqual([
      "a",
      "b",
      "ukmto",
      "newfeeds",
    ]);
    expect(filterFlashCategory(items, "news").map((i) => i.liveua?.id ?? i.source)).toEqual([
      "rss",
      "c",
    ]);
  });
});
