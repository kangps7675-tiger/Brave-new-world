import { describe, expect, it } from "vitest";
import type { FeedItem } from "@/lib/deepReport/feed";
import { thinkTankRows } from "./thinkTankReports";

const NOW = Date.parse("2026-12-10T00:00:00Z");
const item = (over: Partial<FeedItem>): FeedItem => ({
  id: "x", sourceId: "csis", source: "CSIS", title: "China purges its military leadership and the Central Military Commission", url: "https://www.csis.org/analysis/a", at: "2026-12-05T00:00:00Z",
  excerpt: "The leadership of the commission and the minister of defense were removed in a purge of senior officials.", ...over,
});

describe("연구기관 글 수집 정리", () => {
  it("행사 안내 페이지와 반년 넘은 글은 후보에서 뺀다", () => {
    expect(thinkTankRows([item({})], NOW)).toHaveLength(1);
    expect(thinkTankRows([item({ url: "https://www.csis.org/events/statesmens-forum-wang-yi" })], NOW)).toHaveLength(0);
    expect(thinkTankRows([item({ at: "2016-02-19T22:13:26Z" })], NOW)).toHaveLength(0);
  });
});
