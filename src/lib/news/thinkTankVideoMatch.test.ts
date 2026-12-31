import { describe, expect, it } from "vitest";
import { THINKTANK_VIDEO_FEEDS, thinkTankKeyForOrg } from "@/lib/news/videoFeedCatalog";
import { pickThinkTankVideos } from "@/lib/news/thinkTankVideoMatch";
import type { VideoNewsItem } from "@/lib/news/videoTypes";

const NOW = Date.parse("2027-01-01T00:00:00Z");
function vid(id: string, source: string, title: string, daysAgo: number): VideoNewsItem {
  return {
    id: `yt-${id}`,
    videoId: id,
    title,
    link: `https://www.youtube.com/watch?v=${id}`,
    source,
    publishedAt: new Date(NOW - daysAgo * 86_400_000).toISOString(),
    thumbnailUrl: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    topic: "defense",
  };
}

describe("thinkTankKeyForOrg", () => {
  it("영문 이름·약칭·한국어 이름으로 기관을 찾는다", () => {
    expect(thinkTankKeyForOrg("CSIS")).toBe("csis");
    expect(thinkTankKeyForOrg("Center for Strategic & International Studies")).toBe("csis");
    expect(thinkTankKeyForOrg("CFR(미국 외교협회, Council on Foreign Relations)")).toBe("cfr");
    expect(thinkTankKeyForOrg("SIPRI(스톡홀름국제평화연구소)")).toBe("sipri");
    expect(thinkTankKeyForOrg("ODNI(미국 국가정보국장실)")).toBe("odni");
    expect(thinkTankKeyForOrg("USGS(미국 지질조사국)")).toBe("usgs");
  });
  it("모르는 기관과 빈 값은 null이다(영상을 붙이지 않는다)", () => {
    expect(thinkTankKeyForOrg("Chatham House")).toBeNull();
    expect(thinkTankKeyForOrg("USCC(미중 경제안보검토위원회)")).toBeNull();
    expect(thinkTankKeyForOrg("")).toBeNull();
    expect(thinkTankKeyForOrg(null)).toBeNull();
  });
  it("채널 ID는 UC로 시작하는 24자이고 키가 겹치지 않는다", () => {
    for (const f of THINKTANK_VIDEO_FEEDS) expect(f.channelId).toMatch(/^UC[A-Za-z0-9_-]{22}$/);
    expect(new Set(THINKTANK_VIDEO_FEEDS.map((f) => f.key)).size).toBe(THINKTANK_VIDEO_FEEDS.length);
  });
});

describe("pickThinkTankVideos", () => {
  const pool = [
    vid("aaaaaaaaaaa", "CSIS", "Taiwan Strait military balance after the exercises", 5),
    vid("bbbbbbbbbbb", "CSIS", "Podcast: critical minerals supply chains", 10),
    vid("ccccccccccc", "Council on Foreign Relations", "Taiwan Strait military balance after the exercises", 5),
    vid("ddddddddddd", "CSIS", "Old explainer", 400),
  ];
  it("제목이 비슷한 같은 기관 영상을 먼저 붙인다", () => {
    const pick = pickThinkTankVideos(
      { org: "CSIS", title: "Taiwan Strait military balance after exercises", at: NOW - 4 * 86_400_000 },
      pool,
      NOW,
    );
    expect(pick?.kind).toBe("similar");
    expect(pick?.videos.map((v) => v.videoId)).toEqual(["aaaaaaaaaaa"]);
  });
  it("비슷한 영상이 없으면 같은 기관 채널의 최신 영상을 붙인다", () => {
    const pick = pickThinkTankVideos({ org: "CSIS", title: "Unrelated budget memo", at: NOW }, pool, NOW);
    expect(pick?.kind).toBe("latest");
    expect(pick?.videos.map((v) => v.videoId)).toEqual(["aaaaaaaaaaa", "bbbbbbbbbbb"]);
  });
  it("다른 기관 영상은 섞지 않고 90일 넘은 영상은 최신으로 붙이지 않는다", () => {
    const pick = pickThinkTankVideos({ org: "CFR", title: null, at: null }, pool, NOW);
    expect(pick?.videos.map((v) => v.videoId)).toEqual(["ccccccccccc"]);
    expect(pickThinkTankVideos({ org: "CSIS", title: null, at: null }, [pool[3]!], NOW)).toBeNull();
  });
  it("기관을 모르거나 풀이 비면 null이다", () => {
    expect(pickThinkTankVideos({ org: "Chatham House" }, pool, NOW)).toBeNull();
    expect(pickThinkTankVideos({ org: "CSIS" }, [], NOW)).toBeNull();
  });
});
