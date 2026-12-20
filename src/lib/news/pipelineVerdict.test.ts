import { describe, expect, it } from "vitest";
import { computeFlashVerdict } from "@/lib/news/flashVerdict";
import { feedItemOutletVetted, resolveHeroStatus } from "@/lib/news/pipeline";

describe("resolveHeroStatus — 판정과 같은 셈", () => {
  it("1등급 한 곳뿐이면 hero도 확인이 아니다(판정은 유력)", () => {
    const cluster = [{ source: "Reuters", trustTier: 1 as const }];
    const verdict = computeFlashVerdict(cluster);
    expect(verdict.verdict).toBe("likely");
    expect(resolveHeroStatus(cluster[0]!, cluster, verdict)).toBe("breaking");
  });

  it("판정이 확인이면 hero도 확인", () => {
    const cluster = [
      { source: "Reuters", trustTier: 1 as const },
      { source: "Al Jazeera", trustTier: 2 as const },
    ];
    const verdict = computeFlashVerdict(cluster);
    expect(resolveHeroStatus(cluster[1]!, cluster, verdict)).toBe("confirmed");
  });

  it("국영 발표만 있으면 미확인", () => {
    const cluster = [{ source: "TASS", trustTier: 3 as const }];
    expect(resolveHeroStatus(cluster[0]!, cluster, computeFlashVerdict(cluster))).toBe("unverified");
  });
});

describe("feedItemOutletVetted", () => {
  it("정해 둔 피드가 자기 도메인 글을 내면 데스크가 있는 매체로 본다", () => {
    expect(
      feedItemOutletVetted("Kathimerini", "https://www.ekathimerini.com/news/1/x/", "https://www.ekathimerini.com/rss"),
    ).toBe(true);
    expect(feedItemOutletVetted("BBC Persian", "https://www.bbc.co.uk/persian/x", "https://feeds.bbc.co.uk/persian/rss.xml")).toBe(true);
  });

  it("구글 뉴스 모음 피드의 목록 밖 발행처는 아니다", () => {
    expect(
      feedItemOutletVetted(
        "Wanderlust Travel Diaries",
        "https://news.google.com/rss/articles/abc",
        "https://news.google.com/rss/search?q=hormuz",
      ),
    ).toBe(false);
  });

  it("피드 도메인과 다른 소셜 주소는 아니다", () => {
    expect(
      feedItemOutletVetted("Some Page", "https://www.facebook.com/somepage/posts/1", "https://example-news.com/rss"),
    ).toBe(false);
  });
});
