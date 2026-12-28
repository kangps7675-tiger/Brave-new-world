import { describe, expect, it } from "vitest";
import { SITE_URL, absoluteUrl } from "@/lib/siteUrl";
import { safeJsonLd } from "@/lib/svgSafe";
import {
  SEO_DESCRIPTION_EN,
  homeLanguageAlternates,
  languageLandingMetadata,
  openGraphLocale,
  rootJsonLd,
} from "@/lib/seo/siteMeta";

const HANGUL = /[\uAC00-\uD7A3\u1100-\u11FF\u3130-\u318F]/;

describe("siteMeta — hreflang 대칭 묶음", () => {
  it("/, /en, /ko 세 URL이 서로를 절대 주소로 가리킨다", () => {
    expect(homeLanguageAlternates()).toEqual({
      en: absoluteUrl("/en"),
      ko: absoluteUrl("/ko"),
      "x-default": absoluteUrl("/"),
    });
  });
});

describe("siteMeta — 언어별 진입 페이지 메타데이터 (/en · /ko)", () => {
  it("/en: canonical은 자기 자신, 영문 메타, og:locale en_US · 대체 ko_KR", () => {
    const m = languageLandingMetadata("en");
    expect(m.alternates).toEqual({
      canonical: absoluteUrl("/en"),
      languages: homeLanguageAlternates(),
    });
    expect(m.openGraph).toMatchObject({
      url: absoluteUrl("/en"),
      locale: "en_US",
      alternateLocale: ["ko_KR"],
    });
    expect(String(m.description)).not.toMatch(HANGUL);
    expect(String(m.title)).not.toMatch(HANGUL);
    expect(m.twitter).toMatchObject({ card: "summary_large_image" });
    expect(JSON.stringify(m.twitter)).not.toMatch(HANGUL);
  });

  it("/ko: canonical은 자기 자신, 한국어 메타, og:locale ko_KR · 대체 en_US", () => {
    const m = languageLandingMetadata("ko");
    expect(m.alternates).toEqual({
      canonical: absoluteUrl("/ko"),
      languages: homeLanguageAlternates(),
    });
    expect(m.openGraph).toMatchObject({
      url: absoluteUrl("/ko"),
      locale: "ko_KR",
      alternateLocale: ["en_US"],
    });
    expect(String(m.description)).toMatch(HANGUL);
    expect(String(m.title)).toMatch(HANGUL);
  });

  it("openGraphLocale 은 언어에 따라 locale·alternateLocale 을 뒤집는다", () => {
    expect(openGraphLocale("en")).toEqual({ locale: "en_US", alternateLocale: ["ko_KR"] });
    expect(openGraphLocale("ko")).toEqual({ locale: "ko_KR", alternateLocale: ["en_US"] });
  });
});

describe("siteMeta — 루트 JSON-LD (순수 영문 · 사실만)", () => {
  const ld = rootJsonLd();
  const graph = ld["@graph"] as Array<Record<string, unknown>>;
  const serialized = JSON.stringify(ld);

  it("WebSite + Organization + SoftwareApplication 을 싣는다", () => {
    expect(ld["@context"]).toBe("https://schema.org");
    expect(graph.map((n) => n["@type"])).toEqual([
      "WebSite",
      "Organization",
      "SoftwareApplication",
    ]);
  });

  it("영문만 쓴다 — 한국어가 한 글자도 섞이지 않는다", () => {
    expect(serialized).not.toMatch(HANGUL);
  });

  it("확인할 수 없는 평점·리뷰·가격·사용자 수를 넣지 않는다", () => {
    expect(serialized).not.toMatch(/aggregateRating|reviewCount|ratingValue|offers|price|userCount/i);
  });

  it("url 은 SITE_URL 기준 절대 주소다", () => {
    expect(graph[0]?.url).toBe(`${SITE_URL}/`);
    expect(SEO_DESCRIPTION_EN.length).toBeGreaterThan(40);
  });

  it("safeJsonLd 출력은 그대로 JSON으로 파싱된다", () => {
    expect(JSON.parse(safeJsonLd(ld))).toEqual(ld);
  });
});
