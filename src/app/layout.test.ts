import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// next/font/local 은 Next 빌드 밖에서 부르면 throw 하므로 테스트에서는 빈 객체를 돌려준다.
vi.mock("next/font/local", () => ({
  default: () => ({ variable: "--font-mock" }),
}));

import { VerificationMeta } from "next/dist/lib/metadata/generate/basic";
import { resolveVerification } from "next/dist/lib/metadata/resolvers/resolve-basics";
import { metadata } from "./layout";
import { rootJsonLd } from "@/lib/seo/siteMeta";

const NAVER_SITE_VERIFICATION = "67452f579aeb23d372de82ab285d6bac53d8fbc1";
const HANGUL = /[\uAC00-\uD7A3\u1100-\u11FF\u3130-\u318F]/;

describe("layout metadata — 네이버 서치어드바이저 소유확인", () => {
  it("verification.other 에 naver-site-verification 토큰을 싣는다", () => {
    const other = metadata.verification?.other as Record<string, string> | undefined;
    expect(other?.["naver-site-verification"]).toBe(NAVER_SITE_VERIFICATION);
  });

  it("Next 메타 렌더러가 소유확인 태그를 그대로 출력한다", () => {
    const html = renderToStaticMarkup(
      createElement(VerificationMeta, {
        verification: resolveVerification(metadata.verification),
      }),
    );
    expect(html).toContain(
      `<meta name="naver-site-verification" content="${NAVER_SITE_VERIFICATION}"/>`,
    );
  });
});

describe("layout metadata — 브랜드 OG 카드·아이콘 캐시 갱신 버전", () => {
  it("OG·Twitter 이미지와 아이콘 URL에 새 엠블럼 세대(?v=2)가 붙는다", () => {
    const og = metadata.openGraph?.images;
    const ogList = Array.isArray(og) ? og : og ? [og] : [];
    const first = ogList[0] as { url?: string | URL } | string | undefined;
    const ogUrl = typeof first === "string" ? first : first?.url;
    expect(String(ogUrl)).toContain("/brand/og-1200x630.png?v=2");
    expect(metadata.twitter?.images).toEqual(["/brand/og-1200x630.png?v=2"]);
    expect(JSON.stringify(metadata.icons)).toContain("/brand/icon-512.png?v=2");
    expect(JSON.stringify(metadata.icons)).toContain("/brand/apple-icon-180.png?v=2");
  });
});

describe("layout metadata — 영문권 SEO 1단계(루트 en 기본값·영문 메타·JSON-LD)", () => {
  const og = metadata.openGraph as {
    locale?: string;
    alternateLocale?: string[];
    description?: string;
    title?: string;
  };
  const twitter = metadata.twitter as { description?: string; title?: string } | null | undefined;

  it("description·og:description·twitter:description 에 한국어가 섞이지 않는다", () => {
    expect(String(metadata.description)).not.toMatch(HANGUL);
    expect(String(og.description)).not.toMatch(HANGUL);
    expect(String(twitter?.description)).not.toMatch(HANGUL);
    expect(String(metadata.title)).not.toMatch(HANGUL);
    expect(String(og.title)).not.toMatch(HANGUL);
    expect(String(twitter?.title)).not.toMatch(HANGUL);
  });

  it("og:locale 은 en_US, 대체 로케일은 ko_KR", () => {
    expect(og.locale).toBe("en_US");
    expect(og.alternateLocale).toEqual(["ko_KR"]);
  });

  it("canonical·hreflang 은 페이지가 싣는다 — 레이아웃이 물려주지 않는다", () => {
    expect(metadata.alternates).toBeUndefined();
  });

  it("루트 레이아웃은 미들웨어 헤더로 <html lang>을 정하고 JSON-LD를 싣는다", () => {
    const src = readFileSync("src/app/layout.tsx", "utf8");
    expect(src).toContain("parseHtmlLangHeader(headers().get(HTML_LANG_HEADER))");
    expect(src).toContain("<html lang={lang}");
    expect(src).toContain('type="application/ld+json"');
    expect(src).toContain("safeJsonLd(rootJsonLd())");
    // 기존 네이버 소유확인 메타태그는 그대로 남는다
    expect(src).toContain(NAVER_SITE_VERIFICATION);
  });

  it("루트 JSON-LD 는 순수 영문이고 사실만 적는다", () => {
    const serialized = JSON.stringify(rootJsonLd());
    expect(serialized).not.toMatch(HANGUL);
    expect(serialized).toContain("WebSite");
    expect(serialized).toContain("SoftwareApplication");
  });
});
