import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * 파이프라인 수준 확인 — 크리켓 기사가 속보 후보(hero·flashHeroes)로 올라가지 않는가.
 * 2026-12-13 실서버 `?lang=en` Live flashes 상단에 올라온 기사 그대로 쓴다.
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
}));

vi.mock("@/lib/news/rssParser", () => ({
  fetchRssFeed: async () => feedState.items,
}));

vi.mock("@/lib/news/enrichArticleImage", () => ({
  enrichNewsStreamImages: async (items: unknown[]) => items,
}));

vi.mock("@/lib/news/newfeedsIranNews", () => ({
  fetchNewfeedsIranNewsItems: async () => [],
}));

import { buildNewsStream } from "@/lib/news/pipeline";

const CRICKET_TITLE =
  "IND vs SL: Virat Kohli's 53rd ODI ton lights up India-Sri Lanka clash";

function item(title: string, opts: { summary?: string; publisher?: string } = {}) {
  return {
    title,
    link: `https://example.com/${encodeURIComponent(title.slice(0, 24))}`,
    pubDate: new Date(Date.now() - 10 * 60_000).toISOString(),
    publisher: opts.publisher ?? "The Economic Times",
    summary: opts.summary,
  };
}

describe("뉴스 스트림 — 스포츠 기사 속보 승격 차단", () => {
  beforeEach(() => {
    feedState.items = [];
  });

  it("크리켓 기사만 있으면 속보 후보가 비어 있다", async () => {
    feedState.items = [item(CRICKET_TITLE)];
    const payload = await buildNewsStream();
    expect(payload.hero).toBeNull();
    expect(payload.flashHeroes ?? []).toHaveLength(0);
  });

  it("군사 보도와 함께 와도 크리켓 기사가 hero로 뽑히지 않는다", async () => {
    feedState.items = [
      item(CRICKET_TITLE),
      item("Clashes erupt along India-Pakistan border, two soldiers killed", {
        publisher: "Reuters",
      }),
    ];
    const payload = await buildNewsStream();
    expect(payload.hero?.title).toBeTruthy();
    expect(payload.hero?.title).not.toContain("Kohli");
    expect((payload.flashHeroes ?? []).every((h) => !h.title.includes("Kohli"))).toBe(true);
  });

  it("실제 교전 기사는 그대로 속보 후보가 된다", async () => {
    feedState.items = [
      item("Clashes erupt along India-Pakistan border, two soldiers killed", {
        publisher: "Reuters",
      }),
    ];
    const payload = await buildNewsStream();
    expect(payload.hero?.title).toContain("Clashes erupt");
  });
});
