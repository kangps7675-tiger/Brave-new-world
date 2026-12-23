import { describe, expect, it, vi } from "vitest";

/**
 * 제목 끝 「- report」가 출처 칸에 들어가지 않는가(2026-12-23 6차 점검).
 * 실서버 Fox News 「Nvidia chips found inside Iranian drones…」 판정의 근거 매체가 「Fox News」·「report」 둘로 셌다.
 * rssParser는 꼬리를 제목에 남기지만, 파이프라인이 출처를 고를 때 같은 꼬리를 다시 떼어 냈다.
 */

const feedState = vi.hoisted(() => ({
  items: [] as Array<{ title: string; link: string; pubDate: string; publisher?: string }>,
}));

vi.mock("@/lib/news/rssParser", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/news/rssParser")>();
  return { ...real, fetchRssFeed: async () => feedState.items };
});

vi.mock("@/lib/news/enrichArticleImage", () => ({
  enrichNewsStreamImages: async (items: unknown[]) => items,
}));

vi.mock("@/lib/news/newfeedsIranNews", () => ({
  fetchNewfeedsIranNewsItems: async () => [],
}));

import { buildNewsStream } from "@/lib/news/pipeline";

describe("뉴스 스트림 — 제목 꼬리 출처", () => {
  it("「- report」 꼬리는 출처가 되지 않고, 매체 이름 꼬리는 그대로 출처가 된다", async () => {
    const at = new Date(Date.now() - 10 * 60_000).toISOString();
    feedState.items = [
      {
        title: "US agencies find Nvidia chips inside Iranian drones used to target US forces - report",
        link: "https://www.jpost.com/middle-east/iran-news/article-1",
        pubDate: at,
      },
      {
        title: "Iran navy seizes tanker near Strait of Hormuz - Reuters",
        link: "https://example.com/reuters-tanker",
        pubDate: at,
      },
    ];
    const payload = await buildNewsStream();
    const all = [...payload.verified, ...payload.stateMedia];
    const sources = all.map((i) => i.source);
    expect(sources).not.toContain("report");
    expect(sources).toContain("Reuters");
  });
});
