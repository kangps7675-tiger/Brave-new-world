import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * 파이프라인 수준 확인 — 장문 특집·인물 기획이 속보(hero·flashHeroes)로 올라가지 않는가.
 * 2026-12-15 실서버 `?lang=en`의 `verified` 1번(The Star 특집)과 hero(연합뉴스 북한 인물 기획) 그대로 쓴다.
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

const FEATURE = "The hunt for Russia’s shadow fleet";
const BREAKING = "Russian strikes kill 4, injure 21 in Dnipro region";

function item(
  title: string,
  opts: { minutesAgo?: number; publisher?: string } = {},
) {
  return {
    title,
    link: `https://example.com/${encodeURIComponent(title.slice(0, 24))}`,
    pubDate: new Date(Date.now() - (opts.minutesAgo ?? 10) * 60_000).toISOString(),
    publisher: opts.publisher ?? "Reuters",
    summary: undefined as string | undefined,
  };
}

describe("뉴스 스트림 — 기획·해설 기사 속보 승격 차단", () => {
  beforeEach(() => {
    feedState.items = [];
  });

  it("특집 기사만 있으면 속보 후보가 비어 있다", async () => {
    feedState.items = [item(FEATURE, { publisher: "The Star" })];
    const payload = await buildNewsStream();
    expect(payload.hero).toBeNull();
    expect(payload.flashHeroes ?? []).toHaveLength(0);
  });

  it("더 새로 올라온 특집이 있어도 실제 속보가 hero가 된다", async () => {
    feedState.items = [
      item(FEATURE, { minutesAgo: 2, publisher: "The Star" }),
      item(BREAKING, { minutesAgo: 40, publisher: "Reuters" }),
    ];
    const payload = await buildNewsStream();
    expect(payload.hero?.title).toBe(BREAKING);
    expect((payload.flashHeroes ?? []).every((h) => h.title !== FEATURE)).toBe(true);
  });

  it("verified는 속보를 먼저 두고 특집을 뒤로 미룬다 (지우지는 않는다)", async () => {
    feedState.items = [
      item(FEATURE, { minutesAgo: 1, publisher: "The Star" }),
      item(BREAKING, { minutesAgo: 30, publisher: "Reuters" }),
    ];
    const payload = await buildNewsStream();
    const titles = payload.verified.map((i) => i.title);
    expect(titles).toContain(FEATURE);
    expect(titles.indexOf(BREAKING)).toBeLessThan(titles.indexOf(FEATURE));
    expect(payload.verified[0].title).toBe(BREAKING);
  });
});
