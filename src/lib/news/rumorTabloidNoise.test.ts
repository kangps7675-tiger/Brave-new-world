import { describe, expect, it } from "vitest";
import {
  classifyRumorTabloid,
  dropRumorTabloidNoiseFromPayload,
  isRumorTabloidNoise,
} from "@/lib/news/rumorTabloidNoise";
import type { NewsStreamItem, NewsStreamPayload } from "@/lib/news/types";

function item(over: Partial<NewsStreamItem> = {}): NewsStreamItem {
  return {
    id: over.id ?? "n1",
    title: over.title ?? "Russian strikes kill 4 in Dnipro region",
    link: over.link ?? "https://www.reuters.com/world/europe/strikes-dnipro",
    source: over.source ?? "Reuters",
    publisher: over.publisher,
    pubDate: new Date().toISOString(),
    theater: "russia-ukraine",
    trustTier: 1,
    ...over,
  };
}

function payload(over: Partial<NewsStreamPayload> = {}): NewsStreamPayload {
  const verified = over.verified ?? [];
  const stateMedia = over.stateMedia ?? [];
  return {
    fetchedAt: new Date().toISOString(),
    hero: over.hero ?? null,
    flashHeroes: over.flashHeroes ?? [],
    verified,
    stateMedia,
    stats: over.stats ?? {
      total: verified.length + stateMedia.length,
      tier1: [...verified, ...stateMedia].filter((i) => i.trustTier === 1).length,
      tier2: [...verified, ...stateMedia].filter((i) => i.trustTier === 2).length,
      tier3: [...verified, ...stateMedia].filter((i) => i.trustTier === 3).length,
      economy: 0,
      theaters: {} as NewsStreamPayload["stats"]["theaters"],
    },
  };
}

describe("찌라시·루머·미확인 카더라 판정", () => {
  it("영어 루머·미확인 제목을 거른다", () => {
    for (const title of [
      "Rumors swirl over Iran's leadership change",
      "Unconfirmed reports say North Korean troops crossed the border",
      "Hearsay and gossip fuel panic in Tehran",
      "Wild rumors claim a coup in Moscow",
      "Anonymous source claims secret nuclear deal with Iran",
    ]) {
      expect(isRumorTabloidNoise({ title, source: "Reuters" }), title).toBe(true);
    }
  });

  it("한국어 카더라·~설·소문·미확인·익명 단독 제목을 거른다", () => {
    for (const title of [
      "김정은 사망설 확산…북한 내부 동요",
      "[카더라] 대통령 사퇴설 파문",
      "미확인 보도에 시장 출렁…정부 '확인 중'",
      "익명 소식통 단독 보도…이란 핵시설 타격설",
      "대만 침공설에 아시아 증시 흔들",
      "이란 쿠데타설이 일고 있다",
      "찌라시 확산에 유가 들썩",
      "北, 수해로 대규모 사망했다는 소문 돌아",
    ]) {
      expect(isRumorTabloidNoise({ title, source: "연합뉴스" }), title).toBe(true);
    }
  });

  it("타블로이드·가십·가짜뉴스 도메인과 매체 이름을 거른다", () => {
    expect(
      classifyRumorTabloid({
        title: "Iran ready for war",
        link: "https://www.dailymail.co.uk/news/article-1",
        source: "Daily Mail",
      }),
    ).toBe("tabloid");
    expect(
      isRumorTabloidNoise({ title: "Strikes reported", link: "https://www.thesun.co.uk/news/x" }),
    ).toBe(true);
    expect(isRumorTabloidNoise({ title: "Attack imminent", link: "https://www.tmz.com/x" })).toBe(true);
    expect(isRumorTabloidNoise({ title: "Attack imminent", link: "https://www.nationalenquirer.com/x" })).toBe(true);
    // Google News 중계 주소라도 발행처 이름이 타블로이드면 막는다
    expect(
      isRumorTabloidNoise({
        title: "Secret deal revealed",
        link: "https://news.google.com/rss/articles/abc",
        publisher: "Daily Mail",
      }),
    ).toBe(true);
    expect(
      isRumorTabloidNoise({
        title: "Secret deal revealed",
        link: "https://news.google.com/rss/articles/abc",
        publisher: "National Enquirer",
      }),
    ).toBe(true);
    // 주소 경로가 가십·루머 칸이면 막는다
    expect(isRumorTabloidNoise({ title: "Plain title", link: "https://example.com/gossip/secret" })).toBe(true);
  });

  it("평범한 사실 보도는 통과시킨다", () => {
    for (const input of [
      { title: "Russian strikes kill 4, injure 21 in Dnipro region", source: "Reuters", link: "https://www.reuters.com/world/europe/x" },
      { title: "Iran fires missiles at Israel's Natanz facility", source: "AP", link: "https://apnews.com/x" },
      { title: "우크라이나, 러시아 정유시설 공습…화재 발생", source: "연합뉴스", link: "https://www.yna.co.kr/x" },
      { title: "Russia announces military drills near border", source: "Reuters", link: "https://www.reuters.com/x" },
      { title: "소문자 코드가 포함된 고객 정보 100만건 유출", source: "BBC", link: "https://www.bbc.com/x" },
    ]) {
      expect(isRumorTabloidNoise(input), input.title).toBe(false);
    }
  });

  it("Tier 1 공식 매체의 루머 부인·반박·팩트체크 기사는 오탐으로 날리지 않는다", () => {
    for (const input of [
      { title: "Fact check: Viral rumor of Iranian coup is false", source: "Reuters", link: "https://www.reuters.com/fact-check/x" },
      { title: "Iran denies rumors of leadership change", source: "BBC", link: "https://www.bbc.com/news/x" },
      { title: "Pentagon debunks unconfirmed report of troops in Tehran", source: "AP", link: "https://apnews.com/x" },
      { title: "이란, 사퇴설 부인…\"사실 아니다\"", source: "연합뉴스", link: "https://www.yna.co.kr/x" },
    ]) {
      expect(isRumorTabloidNoise(input), input.title).toBe(false);
    }
  });

  it("Tier 1이 아닌 매체의 부인 보도, 그리고 부인 없는 Tier 1의 루머 제목은 거른다", () => {
    expect(
      isRumorTabloidNoise({
        title: "Iran denies rumors of leadership change",
        source: "The National",
        link: "https://www.thenationalnews.com/x",
      }),
    ).toBe(true);
    expect(isRumorTabloidNoise({ title: "Rumors swirl over Iran leadership", source: "Reuters" })).toBe(true);
  });

  it("페이로드에서 루머 기사를 덜어 내고 통계를 되돌린다", () => {
    const rumor = item({ id: "rumor", title: "Rumors swirl over coup in Tehran", source: "Reuters", publisher: "Reuters" });
    const clean = item({ id: "clean" });
    const before = payload({ verified: [rumor, clean] });
    const after = dropRumorTabloidNoiseFromPayload(before);
    expect(after.verified.map((i) => i.id)).toEqual(["clean"]);
    expect(after.stats.total).toBe(1);
    expect(after.stats.tier1).toBe(1);
  });

  it("루머 hero는 다음 flashHero로 넘기고, 뺄 것이 없으면 같은 객체를 돌려준다", () => {
    const rumorHero = { ...item({ id: "hero", title: "Unconfirmed reports of strike on Tehran" }), heroStatus: "breaking" as const, urgencyScore: 90, breakingGrade: 9, breakingRank: "S" as const, ageMinutes: 5 };
    const backup = { ...item({ id: "backup", title: "Russian strikes kill 4 in Dnipro" }), heroStatus: "breaking" as const, urgencyScore: 80, breakingGrade: 8, breakingRank: "A" as const, ageMinutes: 10 };
    const before = payload({ hero: rumorHero, flashHeroes: [backup] });
    const after = dropRumorTabloidNoiseFromPayload(before);
    expect(after.hero?.id).toBe("backup");

    const clean = payload({ verified: [item()] });
    expect(dropRumorTabloidNoiseFromPayload(clean)).toBe(clean);
  });
});
