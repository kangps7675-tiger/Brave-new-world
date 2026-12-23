import { describe, expect, it } from "vitest";
import { computeBreakingGrade } from "@/lib/news/breakingGrade";
import type { NewsStreamItem } from "@/lib/news/types";

function item(over: Partial<NewsStreamItem> = {}): NewsStreamItem {
  return {
    id: "n1",
    title: "North Korea's Conventional Weapons Modernization: Implications for Its Posture",
    link: "https://www.38north.org/2026/12/nk-posture/",
    source: "38 North",
    pubDate: new Date().toISOString(),
    theater: "korea",
    trustTier: 2,
    ...over,
  };
}

/**
 * 연구소·청문 브리핑은 제목에 급보 낱말이 없어도 충격 3으로 올라간다.
 * 확인된 기관일 때만이고, 확실하지 않은(교차확인 없는) 곳에서는 S로 올라가지 않는다.
 */
describe("싱크탱크·정보 브리핑 등급", () => {
  it("안보 브리핑은 제목에 급보 낱말이 없어도 A까지 오른다", () => {
    const graded = computeBreakingGrade(item(), [item()], 20);
    expect(graded.axes.impact).toBe(3);
    expect(graded.grade).toBe(8);
    expect(graded.rank).toBe("A");
    expect(graded.urgencyScore).toBe(80);
  });

  it("같은 제목이라도 기관 확인이 없는 곳은 그대로 둔다", () => {
    const graded = computeBreakingGrade(
      item({ link: "https://www.reuters.com/world/asia/x", source: "Reuters", trustTier: 1 }),
      [item({ link: "https://www.reuters.com/world/asia/x", source: "Reuters", trustTier: 1 })],
      20,
    );
    expect(graded.axes.impact).toBe(0);
    expect(graded.rank).toBe("B");
    expect(graded.grade).toBe(5);
  });

  it("연구소가 내도 안보와 상관없는 글은 올리지 않는다", () => {
    const graded = computeBreakingGrade(
      item({
        title: "The 11 global economic debates",
        link: "https://www.brookings.edu/articles/global-economic-debates",
        source: "Brookings",
      }),
      [item({ link: "https://www.brookings.edu/articles/global-economic-debates" })],
      20,
    );
    expect(graded.axes.impact).toBe(0);
    expect(graded.rank).toBe("B");
  });

  it("한 기관 보도만으로는 S가 되지 않는다", () => {
    const single = item({ id: "only" });
    const graded = computeBreakingGrade(single, [single], 5);
    expect(graded.rank).not.toBe("S");
  });

  it("오래된 브리핑은 신선도에서 밀린다", () => {
    const fresh = computeBreakingGrade(item(), [item()], 20);
    const old = computeBreakingGrade(item(), [item()], 600);
    expect(old.grade).toBeLessThan(fresh.grade);
  });

  it("의회 정보위 청문도 같은 바닥값을 받는다", () => {
    const hearing = item({
      title: "Open Hearing: How China-linked Transnational Criminal Organizations Threaten the American People",
      link: "https://news.google.com/rss/articles/CBMiabc",
      source: "Senate Intelligence",
      publisher: "Senate Select Committee on Intelligence | (.gov)",
      theater: "global",
    });
    const graded = computeBreakingGrade(hearing, [hearing], 30);
    expect(graded.axes.impact).toBeGreaterThanOrEqual(3);
    expect(graded.rank).toBe("A");
  });
});
