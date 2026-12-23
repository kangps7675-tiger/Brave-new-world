import { describe, expect, it } from "vitest";
import type { CountryBrief } from "../countryBrief/types";
import { needsCountrySection, renderCountryImpactSection } from "./countryBriefMail";

/**
 * 「내 나라에 닿는 것」 칸 — 메일에서는 화면보다 짧게, 갈래마다 이유 한 줄과 링크만.
 * 자국 발표가 적으면 그 사실을 그대로 적고, 실을 것이 없으면 칸을 만들지 않는다.
 */

const NOW = Date.parse("2026-12-08T07:00:00Z");

const brief = (o: Partial<CountryBrief> = {}): CountryBrief => ({
  country: "JP",
  countryName: "日本",
  lang: "ko",
  generatedAt: NOW,
  newestAt: NOW - 3_600_000,
  axes: [
    {
      id: "energy",
      title: "에너지 수입",
      why: "호르무즈를 지나는 원유가 일본 발전의 큰 몫을 맡습니다.",
      watch: "원유 도입선이 바뀌는지 봅니다.",
      risk: "",
      news: [
        { id: "n1", title: "일본 정유사, 호르무즈 통항 재개", source: "NHK", link: "https://news.test/j1", at: NOW - 3_600_000, age: "1시간 전", why: "" },
        { id: "n2", title: "海上輸送の保険料が上昇", source: "Nikkei", link: "https://news.test/j2", at: NOW - 7_200_000, age: "2시간 전", why: "" },
        { id: "n3", title: "세 번째 기사", source: "Kyodo", link: "https://news.test/j3", at: NOW - 10_000_000, age: "3시간 전", why: "" },
      ],
      docs: [
        { id: "d1", title: "Statement on the Strait of Hormuz", issuer: "MOFA", issuerId: "jp", kind: "statement", link: "https://docs.test/jp1", at: NOW - 9_000_000, age: "3시간 전", date: "2026-12-08", past: false, own: true },
      ],
      newsCount: 3,
      docCount: 1,
      active: true,
    },
    {
      id: "china",
      title: "중국·대만",
      why: "대만해협 항로가 일본 남쪽 물류에 닿습니다.",
      watch: "",
      risk: "",
      news: [
        { id: "n4", title: "日本の海運、台湾海峡の航路を再検討", source: "Nikkei", link: "https://news.test/j4", at: NOW - 5_400_000, age: "1시간 전", why: "" },
      ],
      docs: [],
      newsCount: 1,
      docCount: 0,
      active: true,
    },
    {
      id: "quiet",
      title: "조용한 갈래",
      why: "",
      watch: "",
      risk: "",
      news: [],
      docs: [],
      newsCount: 0,
      docCount: 0,
      active: false,
    },
  ],
  ownDocs: { shown: 1, available: 1, note: "자국 공식 발표가 1건뿐입니다. 나머지는 다른 나라 공식 문서와 교차 검증 보도로 정리했습니다." },
  headline: "지금 日本에 닿는 소식은 4건, 공식 문서는 1건입니다.",
  focus: { lat: 36, lng: 138, altitude: 2 },
  droppedStale: 0,
  engine: "profile",
  ...o,
});

describe("내 나라에 닿는 것 칸", () => {
  it("나라 이름·요약·갈래마다 이유와 링크를 싣는다", () => {
    const section = renderCountryImpactSection(brief(), { lang: "ko", publicBase: "https://site.test" })!;
    expect(section.text).toContain("내 나라에 닿는 것 · 日本");
    expect(section.text).toContain("지금 日本에 닿는 소식은 4건");
    expect(section.text).toContain("에너지 수입");
    expect(section.text).toContain("호르무즈를 지나는 원유가");
    expect(section.text).toContain("https://news.test/j1");
    expect(section.text).toContain("지켜볼 것: 원유 도입선이 바뀌는지 봅니다.");
    expect(section.text).toContain("자국 공식 발표가 1건뿐입니다");
    expect(section.html).toContain("https://docs.test/jp1");
    expect(section.html).toContain("공식 문서");
  });

  it("링크는 갈래마다 두 건까지만 싣고, 조용한 갈래는 뺀다", () => {
    const section = renderCountryImpactSection(brief(), { lang: "ko", publicBase: "https://site.test" })!;
    expect(section.text).toContain("https://news.test/j2");
    expect(section.text).not.toContain("https://news.test/j3");
    expect(section.text).not.toContain("조용한 갈래");
  });

  it("실을 갈래가 없으면 칸을 만들지 않는다", () => {
    const empty = brief({ axes: [] });
    expect(renderCountryImpactSection(empty, { lang: "ko", publicBase: "https://site.test" })).toBeNull();
  });

  it("영어 메일에는 영어 라벨로 같은 값을 적는다", () => {
    const section = renderCountryImpactSection(brief({ lang: "en", countryName: "Japan" }), {
      lang: "en",
      publicBase: "https://site.test",
    })!;
    expect(section.text).toContain("What reaches Japan");
    expect(section.text).toContain("Watch: 원유 도입선이 바뀌는지 봅니다.");
    expect(section.text).toContain("Open your country panel on the globe");
  });

  it("한국은 메일 본문이 이미 한국 시사점이라 칸을 따로 만들지 않는다", () => {
    expect(needsCountrySection("KR")).toBe(false);
    expect(needsCountrySection("JP")).toBe(true);
    expect(needsCountrySection(null)).toBe(false);
  });
});
