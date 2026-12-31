import { describe, expect, it } from "vitest";
import { INTEL_VIDEOS } from "@/data/intelVideos";
import {
  LIVE_OFFICIAL_VIDEO_MAX,
  officialVideoToIntel,
  pickLiveOfficialVideos,
} from "@/lib/officialVideoToIntel";
import { CRINK_VIDEO_TOPIC_RE, OFFICIAL_VIDEO_FEEDS } from "@/lib/news/videoFeedCatalog";
import type { VideoNewsItem } from "@/lib/news/videoTypes";

const NOW = Date.parse("2026-12-31T12:00:00Z");
const day = 86_400_000;

function item(videoId: string, ageDays: number, source = "NATO"): VideoNewsItem {
  return {
    id: `yt-${videoId}`,
    videoId,
    title: `Title ${videoId}`,
    link: `https://www.youtube.com/watch?v=${videoId}`,
    source,
    publishedAt: new Date(NOW - ageDays * day).toISOString(),
    thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    topic: "defense",
  };
}

describe("officialVideoToIntel", () => {
  it("상황실 카드에 자동으로 잇지 않고 출처·원문 주소·유튜브 ID를 그대로 싣는다", () => {
    const v = officialVideoToIntel(item("abc12345678", 1, "IAEA"));
    expect(v.kind).toBe("youtube");
    expect(v.youtubeId).toBe("abc12345678");
    expect(v.situationCards).toEqual([]);
    expect(v.espionageCards).toEqual([]);
    expect(v.sourceUrl).toBe("https://www.youtube.com/watch?v=abc12345678");
    expect(v.org).toBe("IAEA");
    expect(v.id.startsWith("live:")).toBe(true);
  });
});

describe("pickLiveOfficialVideos", () => {
  it("정적 목록에 이미 있는 영상·45일 넘은 영상·시각 없는 영상은 뺀다", () => {
    const staticId = INTEL_VIDEOS.find((v) => v.youtubeId)!.youtubeId!;
    const out = pickLiveOfficialVideos(
      [item(staticId, 1), item("old00000001", 60), item("good0000001", 2), { ...item("bad00000001", 1), publishedAt: "nope" }],
      INTEL_VIDEOS,
      NOW,
    );
    expect(out.map((v) => v.youtubeId)).toEqual(["good0000001"]);
  });

  it("최신순으로 정렬하고 상한을 넘기지 않으며 같은 영상은 한 번만 낸다", () => {
    const many = Array.from({ length: 30 }, (_, i) => item(`v${String(i).padStart(10, "0")}`, i + 1));
    const out = pickLiveOfficialVideos([...many, many[0]!], [], NOW);
    expect(out).toHaveLength(LIVE_OFFICIAL_VIDEO_MAX);
    expect(out[0]!.youtubeId).toBe("v0000000000");
    expect(new Set(out.map((v) => v.youtubeId)).size).toBe(out.length);
  });
});

describe("공식 채널 목록", () => {
  it("채널 ID가 UC로 시작하는 24자이고 겹치지 않는다", () => {
    const ids = OFFICIAL_VIDEO_FEEDS.map((f) => f.channelId);
    for (const id of ids) expect(id).toMatch(/^UC[\w-]{22}$/);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("넓은 채널(UN·EU 집행위)만 상황실 주제 낱말로 거른다", () => {
    const narrow = OFFICIAL_VIDEO_FEEDS.filter((f) => f.crinkOnly).map((f) => f.name);
    expect(narrow.sort()).toEqual(["European Commission", "United Nations"]);
    expect(CRINK_VIDEO_TOPIC_RE.test("Security Council meets on Iran nuclear programme")).toBe(true);
    expect(CRINK_VIDEO_TOPIC_RE.test("World Children's Day concert")).toBe(false);
  });
});
