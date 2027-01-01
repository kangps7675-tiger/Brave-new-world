import { describe, expect, it } from "vitest";
import { mapVideosToFlashes, pickVideosForFlash, FLASH_VIDEO_MAX_PER_CARD } from "@/lib/news/flashVideoMatch";
import type { VideoNewsItem } from "@/lib/news/videoTypes";

const NOW = Date.parse("2026-12-31T06:00:00Z");

function video(over: Partial<VideoNewsItem> & { videoId: string; title: string }): VideoNewsItem {
  return {
    id: `yt:${over.videoId}`,
    link: `https://www.youtube.com/watch?v=${over.videoId}`,
    source: "BBC News",
    publishedAt: new Date(NOW - 2 * 3_600_000).toISOString(),
    thumbnailUrl: `https://i.ytimg.com/vi/${over.videoId}/hqdefault.jpg`,
    topic: "defense",
    ...over,
  };
}

describe("pickVideosForFlash — 속보 카드의 관련 영상 후보", () => {
  const flash = { title: "Russian drones strike Odesa port infrastructure overnight", at: NOW };

  it("같은 사건 제목이면 후보로 붙는다", () => {
    const v = video({ videoId: "aaa11111111", title: "Odesa port hit by Russian drones overnight" });
    expect(pickVideosForFlash(flash, [v]).map((x) => x.videoId)).toEqual(["aaa11111111"]);
  });

  it("낱말이 겹치지 않으면 붙이지 않는다", () => {
    const v = video({ videoId: "bbb11111111", title: "Fed holds rates steady as inflation cools" });
    expect(pickVideosForFlash(flash, [v])).toEqual([]);
  });

  it("게시 시각이 36시간 넘게 벌어지면 붙이지 않는다", () => {
    const old = video({
      videoId: "ccc11111111",
      title: "Odesa port hit by Russian drones overnight",
      publishedAt: new Date(NOW - 50 * 3_600_000).toISOString(),
    });
    expect(pickVideosForFlash(flash, [old])).toEqual([]);
  });

  it("시각을 읽을 수 없으면 붙이지 않는다", () => {
    const bad = video({ videoId: "ddd11111111", title: "Odesa port hit by Russian drones", publishedAt: "not-a-date" });
    expect(pickVideosForFlash(flash, [bad])).toEqual([]);
  });

  it("낱말이 두 개 미만인 제목은 후보를 만들지 않는다", () => {
    const v = video({ videoId: "eee11111111", title: "Odesa" });
    expect(pickVideosForFlash({ title: "Odesa", at: NOW }, [v])).toEqual([]);
  });

  it("시각이 가까운 순으로 최대 두 개, 같은 영상은 한 번만", () => {
    const vs = [
      video({ videoId: "f1", title: "Odesa port hit by Russian drones overnight", publishedAt: new Date(NOW - 10 * 3_600_000).toISOString() }),
      video({ videoId: "f2", title: "Russian drones hit Odesa port infrastructure", publishedAt: new Date(NOW - 1 * 3_600_000).toISOString() }),
      video({ videoId: "f3", title: "Odesa port drones strike Russian overnight attack", publishedAt: new Date(NOW - 5 * 3_600_000).toISOString() }),
      video({ videoId: "f2", title: "Russian drones hit Odesa port infrastructure" }),
    ];
    const got = pickVideosForFlash(flash, vs).map((x) => x.videoId);
    expect(got).toHaveLength(FLASH_VIDEO_MAX_PER_CARD);
    expect(got[0]).toBe("f2");
    expect(new Set(got).size).toBe(got.length);
  });
});

describe("mapVideosToFlashes", () => {
  it("영상이 없으면 빈 표, 후보 없는 카드는 넣지 않는다", () => {
    expect(mapVideosToFlashes([{ id: "a", queryTitle: "Odesa port drones strike", at: NOW }], []).size).toBe(0);
    const v = video({ videoId: "g1", title: "Odesa port hit by Russian drones overnight" });
    const map = mapVideosToFlashes(
      [
        { id: "hit", queryTitle: "Russian drones strike Odesa port overnight", at: NOW },
        { id: "miss", queryTitle: "Bank of Japan raises rates", at: NOW },
      ],
      [v],
    );
    expect([...map.keys()]).toEqual(["hit"]);
  });
});

describe("pickSupportingVideos — 제목이 안 맞아도 심층 영상으로 채운다", () => {
  const NOW = Date.parse("2027-01-02T00:00:00Z");
  const vid = (id: string, title: string, hoursAgo: number) =>
    ({
      id,
      videoId: id,
      title,
      link: `https://www.youtube.com/watch?v=${id}`,
      source: "BBC",
      publishedAt: new Date(NOW - hoursAgo * 3_600_000).toISOString(),
      thumbnailUrl: "https://i.ytimg.com/vi/x/hq.jpg",
      topic: "defense",
    }) as never;

  it("제목이 안 맞으면 72시간 안 최신 영상으로 채운다", async () => {
    const { pickSupportingVideos } = await import("./flashVideoMatch");
    const pool = [vid("a", "Weather report for Europe", 2), vid("b", "Tech news roundup", 5), vid("c", "Old clip", 200)];
    const out = pickSupportingVideos({ title: "Russia strikes Kharkiv power plant", at: NOW }, pool, NOW);
    expect(out.matched).toBe(0);
    expect(out.videos.map((v) => v.videoId)).toEqual(["a", "b"]);
  });

  it("영상 풀이 비면 빈 목록이다", async () => {
    const { pickSupportingVideos } = await import("./flashVideoMatch");
    expect(pickSupportingVideos({ title: "anything here now", at: NOW }, [], NOW)).toEqual({ videos: [], matched: 0 });
  });
});
