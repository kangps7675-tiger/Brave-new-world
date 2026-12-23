import { describe, expect, it } from "vitest";
import { isHeroEligible } from "@/lib/news/pipeline";
import type { NewsStreamItem } from "@/lib/news/types";

function item(over: Partial<NewsStreamItem> = {}): NewsStreamItem {
  return {
    id: "n1",
    title: "North Korea's Conventional Weapons Modernization: Implications for Its Posture",
    link: "https://www.38north.org/2026/12/nk-posture/",
    source: "38 North",
    publisher: "38 North",
    pubDate: new Date().toISOString(),
    theater: "korea",
    trustTier: 2,
    ...over,
  };
}

/**
 * 연구소·청문 호스트는 분석 글 차단 목록에 있어 왔다. 그대로 두면 북한·중국 태세를 먼저 짚는
 * 브리핑이 속보 후보에서 아예 빠진다. 안보 사안일 때만 후보로 되살린다.
 */
describe("속보 후보 자격", () => {
  it("확인된 연구소의 안보 브리핑은 후보가 된다", () => {
    expect(isHeroEligible(item())).toBe(true);
    expect(isHeroEligible(item({ link: "https://www.understandingwar.org/backgrounder/x" }))).toBe(true);
  });

  it("같은 연구소라도 안보와 상관없는 분석 글은 여전히 빠진다", () => {
    expect(
      isHeroEligible(
        item({
          link: "https://www.csis.org/analysis/global-economic-debates",
          title: "The 11 global economic debates",
          source: "CSIS",
        }),
      ),
    ).toBe(false);
  });

  it("분석 차단 목록에 없는 기관은 예전처럼 통과한다", () => {
    expect(
      isHeroEligible(
        item({
          link: "https://www.reuters.com/world/asia/x",
          source: "Reuters",
          trustTier: 1,
        }),
      ),
    ).toBe(true);
  });

  it("오래된 글은 후보가 아니다", () => {
    const old = new Date(Date.now() - 7 * 3_600_000).toISOString();
    expect(isHeroEligible(item({ pubDate: old }))).toBe(false);
  });
});

describe("팟캐스트·방송 회차는 속보 후보가 아니다", () => {
  it("RUSI «Episode 9: Sanctions in 2026»을 뺀다", () => {
    expect(
      isHeroEligible(
        item({
          title: "Episode 9: Sanctions in 2026",
          link: "https://www.rusi.org/podcasts/sanctions-2026",
          source: "RUSI",
        }),
      ),
    ).toBe(false);
  });

  it("제목에 podcast가 있거나 스포티파이 주소면 뺀다", () => {
    expect(isHeroEligible(item({ title: "Podcast: Russia sanctions outlook" }))).toBe(false);
    expect(isHeroEligible(item({ link: "https://open.spotify.com/episode/abc" }))).toBe(false);
  });

  it("episode가 들어가도 일반 속보 제목은 남긴다", () => {
    expect(
      isHeroEligible(
        item({
          title: "Ceasefire talks enter new episode as Iran strikes Gulf tanker",
          link: "https://www.reuters.com/world/x",
          source: "Reuters",
          trustTier: 1,
        }),
      ),
    ).toBe(true);
  });
});
