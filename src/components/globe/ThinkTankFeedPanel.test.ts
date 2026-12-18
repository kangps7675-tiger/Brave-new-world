import { describe, expect, it } from "vitest";
import { groupThinkTankByDay, thinkTankFeedRows } from "./ThinkTankFeedPanel";
import type { ResearchItem } from "@/lib/mobileApp/deepReport";

function item(over: Partial<ResearchItem> = {}): ResearchItem {
  return {
    id: "csis-1",
    source: "CSIS",
    title: "China's Maritime Gray-Zone Campaign",
    url: "https://www.csis.org/analysis/china-gray-zone",
    at: "2026-12-18T09:00:00.000Z",
    categories: [],
    citations: [],
    ...over,
  };
}

describe("싱크탱크 피드 목록", () => {
  it("최신순으로 세우고, 주소·제목이 없거나 http(s)가 아닌 줄, 같은 주소 중복은 버린다", () => {
    const rows = thinkTankFeedRows([
      item({ id: "old", title: "Older piece", url: "https://www.rusi.org/a", at: "2026-12-16T08:00:00.000Z" }),
      item({ id: "new", title: "Newer piece", url: "https://www.csis.org/b", at: "2026-12-18T09:00:00.000Z" }),
      item({ id: "dup", title: "Duplicate URL", url: "https://www.csis.org/b", at: "2026-12-17T09:00:00.000Z" }),
      item({ id: "bad", title: "Bad URL", url: "javascript:alert(1)" }),
      item({ id: "none", title: "  ", url: "https://www.csis.org/c" }),
      item({ id: "nourl", title: "No URL", url: "" }),
      item({ id: "nodate", title: "No date", url: "https://www.iswresearch.org/d", at: "" }),
    ]);
    expect(rows.map((r) => r.title)).toEqual(["Newer piece", "Older piece", "No date"]);
    expect(rows[0]).toMatchObject({ org: "CSIS", url: "https://www.csis.org/b" });
  });

  it("같은 날(UTC) 글을 한 묶음으로, 최신 날이 먼저 온다", () => {
    const rows = thinkTankFeedRows([
      item({ id: "a", url: "https://x.org/a", at: "2026-12-18T21:00:00.000Z" }),
      item({ id: "b", url: "https://x.org/b", at: "2026-12-18T03:00:00.000Z" }),
      item({ id: "c", url: "https://x.org/c", at: "2026-12-17T12:00:00.000Z" }),
    ]);
    const groups = groupThinkTankByDay(rows);
    expect(groups.map((g) => g.day)).toEqual(["2026-12-18", "2026-12-17"]);
    expect(groups[0]!.rows.map((r) => r.url)).toEqual(["https://x.org/a", "https://x.org/b"]);
    expect(groups[1]!.rows).toHaveLength(1);
  });
});
