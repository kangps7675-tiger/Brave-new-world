import { describe, expect, it } from "vitest";
import { mediaByHost, mediaByName } from "@/lib/news/mediaRegistry";
import { classifyMediaTier, describeMedia, isVettedOutlet } from "@/lib/news/mediaTiers";

describe("도메인 기준 매체 구별", () => {
  it("정부·군 공식 사이트는 이름이 뭐든 당사자(3등급)다", () => {
    expect(classifyMediaTier("Foreign Ministry", "https://www.mofa.go.kr/a")).toBe(3);
    expect(classifyMediaTier("", "https://www.centcom.mil/MEDIA/PRESS-RELEASES/")).toBe(3);
    expect(classifyMediaTier("", "https://www.gov.uk/government/news/x")).toBe(3);
    expect(classifyMediaTier("", "https://en.kremlin.ru/events/president/news/1")).toBe(3);
  });

  it("등록된 매체는 이름이 아니라 도메인으로 잡고 하위 도메인도 잡는다", () => {
    expect(classifyMediaTier("", "https://en.yna.co.kr/view/1")).toBe(1);
    expect(classifyMediaTier("아무 이름", "https://tass.com/world/1")).toBe(3);
    expect(classifyMediaTier("", "https://www.reuters.com/world/x")).toBe(1);
    expect(classifyMediaTier("", "https://www.nbcnews.com/x")).toBe(2);
  });

  it("비슷한 이름의 다른 사이트에 속지 않는다", () => {
    expect(classifyMediaTier("", "https://reuters.com.fake-news.example/x")).toBe(2);
    expect(classifyMediaTier("", "https://nottass.com/x")).toBe(2);
  });

  it("성격 라벨을 풀어 주고, 주소가 없으면 지어내지 않는다", () => {
    expect(describeMedia("TASS", "https://tass.com/x").label).toBe("러시아 국영");
    expect(describeMedia("", "https://www.state.gov/x").label).toBe("미국 정부 1차 원문");
    expect(describeMedia("", "https://www.centcom.mil/x").label).toBe("미국 군 1차 원문");
    expect(describeMedia("", "https://www.nato.int/x").label).toBe("나토 기구 1차 원문");
    expect(describeMedia("Reuters", "https://www.reuters.com/x").label).toBe("통신사");
    expect(describeMedia("TASS", "").label).toBeNull();
  });

  it("한국 주요 언론을 도메인으로 등록한다 — 하위 도메인·영문판 포함", () => {
    expect(classifyMediaTier("", "https://www.koreatimes.co.kr/www/nation/1.html")).toBe(2);
    expect(classifyMediaTier("", "https://www.chosun.com/english/2026/12/20/x/")).toBe(2);
    expect(classifyMediaTier("", "https://www.chosunbiz.com/x")).toBe(2);
    expect(classifyMediaTier("", "https://www.koreajoongangdaily.com/x")).toBe(2);
    expect(classifyMediaTier("", "https://koreajoongangdaily.joins.com/x")).toBe(2);
    expect(classifyMediaTier("", "https://www.joongang.co.kr/article/1")).toBe(2);
    expect(classifyMediaTier("", "https://www.donga.com/news/1")).toBe(2);
    expect(classifyMediaTier("", "https://www.hani.co.kr/arti/1.html")).toBe(2);
    expect(classifyMediaTier("", "https://www.khan.co.kr/article/1")).toBe(2);
    expect(classifyMediaTier("", "https://www.koreaherald.com/article/1")).toBe(2);
    expect(classifyMediaTier("", "https://www.mk.co.kr/news/1")).toBe(2);
    expect(classifyMediaTier("", "https://www.pulsenews.co.kr/x")).toBe(2);
    expect(classifyMediaTier("", "https://www.hankyung.com/article/1")).toBe(2);
    expect(classifyMediaTier("", "https://www.kedglobal.com/1")).toBe(2);
    expect(classifyMediaTier("", "https://www.jtbc.co.kr/news/1")).toBe(2);
    expect(classifyMediaTier("", "https://www.hankookilbo.com/1")).toBe(2);
    expect(classifyMediaTier("", "https://www.seoul.co.kr/1")).toBe(2);
    expect(classifyMediaTier("", "https://www.kmib.co.kr/1")).toBe(2);
    expect(classifyMediaTier("", "https://www.sbs.co.kr/news/1")).toBe(1);
    expect(classifyMediaTier("", "https://news.kbs.co.kr/news/1")).toBe(1);
    expect(classifyMediaTier("", "https://imnews.imbc.com/news/1")).toBe(1);
    expect(classifyMediaTier("", "https://content.mbc.co.kr/x")).toBe(1);
    expect(classifyMediaTier("", "https://www.ytn.co.kr/_ln/1")).toBe(1);
    expect(classifyMediaTier("", "https://www.yonhapnewstv.co.kr/news/1")).toBe(1);
    expect(classifyMediaTier("", "https://www.newsis.com/1")).toBe(1);
    expect(classifyMediaTier("", "https://www.news1.kr/1")).toBe(1);
  });

  it("한국 주요 언론의 성격 라벨", () => {
    expect(describeMedia("", "https://news.kbs.co.kr/x")).toMatchObject({ label: "공영 매체", countryCode: "kr" });
    expect(describeMedia("", "https://imnews.imbc.com/x")).toMatchObject({ label: "공영 매체", countryCode: "kr" });
    expect(describeMedia("", "https://www.sbs.co.kr/x")).toMatchObject({ label: "민간 언론", countryCode: "kr" });
    expect(describeMedia("", "https://www.chosun.com/x")).toMatchObject({ label: "민간 언론", countryCode: "kr" });
    expect(describeMedia("", "https://www.yna.co.kr/x")).toMatchObject({ label: "통신사", countryCode: "kr" });
  });

  it("별칭(mediaByName)으로 NHK 변형 표기를 같은 매체로 찾는다", () => {
    expect(mediaByName("NHK WORLD-JAPAN")?.name).toBe("NHK");
    expect(mediaByName("NHK WORLD")?.name).toBe("NHK");
    expect(mediaByName("NHK NEWS WEB")?.name).toBe("NHK");
    expect(mediaByName("조선일보")?.name).toBe("Chosun Ilbo");
    expect(mediaByName("Wanderlust Travel Diaries")).toBeNull();
    expect(mediaByName("Google News")).toBeNull();
  });
});

describe("정상 언론 7곳 추가(2026-12-20)", () => {
  it.each([
    ["Gulf News", "gulfnews.com"],
    ["Washington Times", "washingtontimes.com"],
    ["India Today", "indiatoday.in"],
    ["Il Sole 24 ORE", "ilsole24ore.com"],
    ["Firstpost", "firstpost.com"],
    ["서울경제", "sedaily.com"],
    ["The Media Line", "themedialine.org"],
  ])("%s는 이름과 도메인으로 2등급 등록 매체다", (name, host) => {
    expect(mediaByName(name)?.tier).toBe(2);
    expect(mediaByHost(host)?.tier).toBe(2);
    expect(isVettedOutlet(name, "https://news.google.com/rss/articles/x")).toBe(true);
  });

  it("비슷한 이름의 다른 매체에 걸리지 않는다", () => {
    expect(mediaByName("The Washington Post")?.name).toBe("The Washington Post");
    expect(mediaByName("Gulf Times")).toBeNull();
  });
});
