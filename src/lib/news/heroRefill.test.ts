import { describe, expect, it } from "vitest";
import { runNewsDesk } from "@/lib/news/newsDesk";
import type { NewsStreamItem, NewsStreamPayload } from "@/lib/news/types";

function item(id: string, title: string, extra: Partial<NewsStreamItem> = {}): NewsStreamItem {
  return {
    id,
    title,
    link: `https://example.com/${id}`,
    source: "Reuters",
    pubDate: new Date(Date.now() - 30 * 60_000).toUTCString(),
    theater: "global",
    trustTier: 1,
    outletVetted: true,
    feedTopic: "economy",
    ...extra,
  } as NewsStreamItem;
}

describe("30차: 대표 기사 빈칸 채우기", () => {
  it("hero·flash가 비면 여러 매체가 보도한 최근 기사를 B 등급으로 올린다", () => {
    const payload: NewsStreamPayload = {
      fetchedAt: new Date().toISOString(),
      hero: null,
      flashHeroes: [],
      verified: [
        item("a", "Tesla stock and two power plays"),
        item("b", "Iran reports more tanker fires after mine strikes in Strait of Hormuz", { alsoBy: ["Al Jazeera", "Anadolu", "Middle East Eye"] }),
      ],
      stateMedia: [],
    } as unknown as NewsStreamPayload;
    const out = runNewsDesk(payload);
    expect(out.hero?.id).toBe("b");
    expect(out.hero?.breakingRank).toBe("B");
    expect(out.verified.map((v) => v.id)).toEqual(["a"]);
  });
  it("교차 보도가 없으면 비워 둔다", () => {
    const payload = {
      fetchedAt: new Date().toISOString(),
      hero: null,
      flashHeroes: [],
      verified: [item("a", "Tesla stock and two power plays")],
      stateMedia: [],
    } as unknown as NewsStreamPayload;
    expect(runNewsDesk(payload).hero).toBeNull();
  });
});
