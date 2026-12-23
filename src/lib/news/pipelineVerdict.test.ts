import { describe, expect, it } from "vitest";
import { computeFlashVerdict } from "@/lib/news/flashVerdict";
import { feedItemOutletVetted, outletLinkFor, resolveHeroStatus } from "@/lib/news/pipeline";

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

describe("구글 뉴스 글은 피드가 밝힌 실제 발행 매체로 가린다", () => {
  const gn = "https://news.google.com/rss/articles/CBMiabc";
  const feed = "https://news.google.com/rss/search?q=north+korea";

  it("발행 매체 주소가 등록 매체면 이름이 낯설어도 데스크가 있는 매체다", () => {
    expect(feedItemOutletVetted("코리아타임스 영문판", gn, feed, "https://www.koreatimes.co.kr")).toBe(true);
    expect(feedItemOutletVetted("時事ドットコム", gn, feed, "https://www.jiji.com")).toBe(true);
    expect(feedItemOutletVetted("i24NEWS English", gn, feed, "https://www.i24news.tv")).toBe(true);
  });

  it("여행 블로그·Facebook 같은 발행처는 계속 빠진다", () => {
    expect(feedItemOutletVetted("Travel Off Path", gn, feed, "https://www.traveloffpath.com")).toBe(false);
    expect(feedItemOutletVetted("Some Page", gn, feed, "https://www.facebook.com")).toBe(false);
  });

  it("발행 매체 주소가 없으면 이름으로만 본다", () => {
    expect(feedItemOutletVetted("The Korea Times", gn, feed)).toBe(true);
    expect(feedItemOutletVetted("Palestine Chronicle", gn, feed)).toBe(false);
  });

  it("구글 뉴스가 아닌 글은 글 주소를 그대로 쓴다", () => {
    expect(outletLinkFor("https://www.reuters.com/x", "https://www.reuters.com/rss", "https://www.koreatimes.co.kr")).toBe(
      "https://www.reuters.com/x",
    );
    expect(outletLinkFor(gn, feed, "https://www.koreatimes.co.kr")).toBe("https://www.koreatimes.co.kr");
    expect(outletLinkFor(gn, feed)).toBe(gn);
  });
});

