import { describe, expect, it, vi } from "vitest";
import { enrichExercisePhotos, isRelayArticleHost, pickPhotoSource } from "./exercisePhoto";
import type { MilitaryExercise } from "./militaryExercises";

function ex(id: string, sources: MilitaryExercise["sources"]): MilitaryExercise {
  return {
    id, title: id, summary: null, actors: [], coalition: null, theater: null, lat: 1, lng: 1, geojson: null,
    startsAt: null, endsAt: null, announcedAt: null, confidence: "unverified", sources, rfGapNote: null,
    active: true, ingestedAt: "2026-12-27T00:00:00.000Z",
  };
}

describe("exercisePhoto", () => {
  it("구글 뉴스 중계 주소와 깨진 주소는 사진을 찾지 않는다", () => {
    expect(isRelayArticleHost("https://news.google.com/rss/articles/abc")).toBe(true);
    expect(isRelayArticleHost("not a url")).toBe(true);
    expect(isRelayArticleHost("https://www.aa.com.tr/en/asia/x")).toBe(false);
    expect(pickPhotoSource([{ name: "G", url: "https://news.google.com/rss/articles/abc" }])).toBeNull();
  });

  it("출처 기사 사진을 찾아 그 출처에만 붙이고 원본은 바꾸지 않는다", async () => {
    const original = ex("a", [
      { name: "AA", url: "https://www.aa.com.tr/en/asia/x" },
      { name: "다른", url: "https://other.example/y" },
    ]);
    const fetcher = vi.fn(async () => "https://cdn.example/p.jpg");
    const out = await enrichExercisePhotos([original], fetcher);
    expect(fetcher).toHaveBeenCalledWith("https://www.aa.com.tr/en/asia/x");
    expect(out[0]!.sources[0]!.imageUrl).toBe("https://cdn.example/p.jpg");
    expect(out[0]!.sources[1]!.imageUrl).toBeUndefined();
    expect(original.sources[0]!.imageUrl).toBeUndefined();
  });

  it("앞 max건만 찾고, 실패하거나 빈 값이면 그대로 둔다", async () => {
    const list = ["a", "b", "c"].map((id) => ex(id, [{ name: id, url: `https://${id}.example/news/1234567` }]));
    const fetcher = vi.fn(async (url: string) => {
      if (url.includes("//b.")) throw new Error("boom");
      return "";
    });
    const out = await enrichExercisePhotos(list, fetcher, 2);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(out.every((e) => e.sources.every((s) => !s.imageUrl))).toBe(true);
  });

  it("이미 사진이 있으면 다시 찾지 않는다", async () => {
    const fetcher = vi.fn(async () => "x");
    await enrichExercisePhotos([ex("a", [{ name: "A", url: "https://a.example/z", imageUrl: "https://c/i.jpg" }])], fetcher);
    expect(fetcher).not.toHaveBeenCalled();
  });
});
