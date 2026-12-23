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

/**
 * 2026-12-23 5차 점검: hero·Flash 자리에 한 사건의 속보가 아닌 글이 올라왔다.
 * 실서버 `/api/news-stream`에서 본 제목과 요약을 그대로 쓴다.
 */
describe("하루치 모음·전망·기획은 속보 후보가 아니다", () => {
  it("Kyiv Post 「Ukraine War News Today」 모음 페이지를 뺀다", () => {
    expect(
      isHeroEligible(
        item({
          title: "Ukraine War News Today",
          link: "https://www.kyivpost.com/thread/93704",
          source: "Top Stories and Breaking Updates from Kyiv Post",
          summary:
            "Stay informed with the most important Ukraine breaking news today. This page compiles the top headlines and critical updates from across Ukraine.",
          theater: "russia-ukraine",
          trustTier: 1,
        }),
      ),
    ).toBe(false);
  });

  it("알자지라 「주요 사건 목록, n일째」도 모음이다", () => {
    expect(
      isHeroEligible(item({ title: "Russia-Ukraine war: List of key events, day 1,032", trustTier: 2 })),
    ).toBe(false);
  });

  it("연구소의 날짜 붙은 정기 보고서는 하루치 모음이다", () => {
    for (const title of [
      "Iran Update, December 22, 2026",
      "Ethiopia War Security Review, December 22, 2026",
      "Russian Offensive Campaign Assessment, December 22, 2026",
      "China-Taiwan Weekly Update, Dec. 19",
    ]) {
      expect(isHeroEligible(item({ title, source: "Institute for the Study of War", trustTier: 2 }))).toBe(false);
    }
  });

  it("사건이 제목에 든 업데이트는 그대로 후보다", () => {
    expect(
      isHeroEligible(
        item({
          title: "War update: 88 clashes along front line, 35 Russian troops killed in Pokrovsk sector",
          link: "https://www.ukrinform.net/rubric-ato/4198042-war-update.html",
          source: "Ukrinform",
          theater: "russia-ukraine",
        }),
      ),
    ).toBe(true);
  });

  it("연합뉴스 「[2027전망]」은 전망 기사라 뺀다", () => {
    expect(
      isHeroEligible(
        item({
          title: "[2027전망] 北핵무력 강화·남북단절 고착 속 북미대화 돌파구 찾을까",
          link: "https://www.yna.co.kr/view/AKR20261222179100504",
          source: "연합뉴스 북한",
          trustTier: 1,
        }),
      ),
    ).toBe(false);
  });

  it("WSJ 퇴역 핵잠 기획처럼 사건 동사가 없는 제목은 뺀다", () => {
    expect(
      isHeroEligible(
        item({
          title: "The Costly Fleets of Retired Nuclear Submarines Clogging Up Docks",
          link: "https://www.wsj.com/world/europe/the-costly-fleets-of-retired-nuclear-submarines-clogging-up-docks-586cd9b7",
          source: "WSJ",
          summary: "Vessels languish for years, costing the U.S. and other governments billions of dollars.",
          trustTier: 1,
        }),
      ),
    ).toBe(false);
  });

  it("사건이 제목에 들어간 생중계와 일반 속보는 남긴다", () => {
    const reuters = { source: "Reuters", trustTier: 1 as const, link: "https://www.reuters.com/world/x" };
    expect(
      isHeroEligible(item({ ...reuters, title: "Iran live updates: 3 Iranians killed in US strike in Iraq, Tehran says" })),
    ).toBe(true);
    expect(isHeroEligible(item({ ...reuters, title: "The US strikes Iranian militia targets in Iraq" }))).toBe(true);
    expect(
      isHeroEligible(item({ ...reuters, title: "A third oil tanker catches fire after a mine blast near Hormuz" })),
    ).toBe(true);
    expect(isHeroEligible(item({ ...reuters, title: "Russia pounds Ukraine’s Kyiv, Zaporizhzhia ahead of Christmas ceasefire" }))).toBe(true);
  });
});

describe("통계·설문 기사는 속보 칸 후보가 아니다 (2026-12-23)", () => {
  it("탈북민 고용률 통계는 빼고, 사상자 통계는 남긴다", () => {
    const fresh = { link: "https://www.yna.co.kr/view/AKR1", source: "연합뉴스", publisher: "연합뉴스", trustTier: 1 as const };
    expect(isHeroEligible(item({ ...fresh, title: "\"북한이탈주민, 임금·근속기간 늘었지만 고용률은 떨어져\"" }))).toBe(false);
    expect(isHeroEligible(item({ ...fresh, title: "Survey shows most Taiwanese oppose unification" }))).toBe(false);
    expect(isHeroEligible(item({ ...fresh, title: "UN survey: civilian casualties in Ukraine rose in November" }))).toBe(true);
  });
});

describe("6차 점검 — 안보 피드의 경제면 글", () => {
  it("「Economy」 칸 투자 소식은 속보 후보가 아니다", () => {
    expect(
      isHeroEligible(
        item({
          title: "U.S. investment fund Foresight launches $100 million initiative in Ukraine – State Property Fund",
          category: "Economy",
          feedTopic: "defense",
          theater: "russia-ukraine",
        }),
      ),
    ).toBe(false);
  });

  it("경제면이어도 제재·공격 소식은 그대로 후보다", () => {
    expect(
      isHeroEligible(
        item({
          title: "Russian drones strike Ukrainian grain terminal in Odesa",
          category: "Economy",
          feedTopic: "defense",
          theater: "russia-ukraine",
        }),
      ),
    ).toBe(true);
  });
});
