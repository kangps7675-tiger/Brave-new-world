import { describe, expect, it } from "vitest";
import { applyDprkMediaPolicy, DPRK_GIST_KO, isKrBlockedDprkUrl } from "@/lib/dprkMedia";

describe("북한 매체 표시 원칙 (2026-12-23)", () => {
  it("국내 접속 차단 매체 주소를 가린다", () => {
    expect(isKrBlockedDprkUrl("http://www.kcna.kp/en/article/detail/abc")).toBe(true);
    expect(isKrBlockedDprkUrl("https://rodong.rep.kp/ko/index.php")).toBe(true);
    expect(isKrBlockedDprkUrl("https://www.yna.co.kr/view/AKR2026")).toBe(false);
    expect(isKrBlockedDprkUrl("https://kcna.kp.example.com/x")).toBe(false);
  });

  it("본문·사진을 덜어 내고 제목·링크·차단 표시만 남긴다", () => {
    const out = applyDprkMediaPolicy({
      title: "Respected Comrade inspects munitions factory",
      titleKo: "공장 현지지도",
      link: "http://www.kcna.kp/en/article/detail/abc",
      summary: "Full propaganda paragraph ...",
      bodyKo: "선전 문단 전체",
      imageUrl: "http://www.kcna.kp/photo.jpg",
      imageCaption: "caption",
    });
    expect(out.title).toBe("Respected Comrade inspects munitions factory");
    expect(out.titleKo).toBe("공장 현지지도");
    expect(out.link).toBe("http://www.kcna.kp/en/article/detail/abc");
    expect(out.bodyKo).toBe(DPRK_GIST_KO);
    expect(out.summary).not.toContain("propaganda");
    expect("imageUrl" in out).toBe(false);
    expect("imageCaption" in out).toBe(false);
    expect(out.krBlocked).toBe(true);
  });

  it("다른 매체 글은 그대로 둔다", () => {
    const item = { link: "https://www.reuters.com/x", summary: "s", imageUrl: "i" };
    expect(applyDprkMediaPolicy(item)).toBe(item);
  });
});

describe("편집 데스크가 북한 매체 글을 다듬는다", () => {
  it("목록의 조선중앙통신 글은 사진·본문 없이 차단 표시가 붙는다", async () => {
    const { runNewsDesk } = await import("@/lib/news/newsDesk");
    const out = runNewsDesk({
      fetchedAt: new Date().toISOString(),
      hero: null,
      flashHeroes: [],
      verified: [
        {
          id: "k1",
          title: "DPRK missile administration conducts test-fire of new-type cruise missile",
          titleKo: "북한 미사일총국, 신형 순항미사일 시험사격",
          link: "http://www.kcna.kp/en/article/detail/xyz",
          source: "KCNA",
          pubDate: new Date().toUTCString(),
          theater: "korea",
          trustTier: 2,
          outletVetted: true,
          feedTopic: "defense",
          summary: "long propaganda text",
          bodyKo: "긴 선전 문단",
          imageUrl: "http://www.kcna.kp/photo.jpg",
        },
      ],
      stateMedia: [],
      stats: { total: 1, tier1: 0, tier2: 1, tier3: 0, theaters: {} as never },
    });
    const item = out.verified[0];
    expect(item).toBeDefined();
    expect(item?.krBlocked).toBe(true);
    expect(item?.imageUrl).toBeUndefined();
    expect(item?.bodyKo).toBe(DPRK_GIST_KO);
    expect(item?.titleKo).toBe("북한 미사일총국, 신형 순항미사일 시험사격");
  });
});
