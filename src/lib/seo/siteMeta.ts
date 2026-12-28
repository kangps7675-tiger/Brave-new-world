import type { Metadata } from "next";
import { SITE_URL, absoluteUrl } from "@/lib/siteUrl";

/**
 * 사이트 공통 SEO 메타데이터 단일 출처.
 *
 * 2026-12-28 영문권 SEO 2단계:
 *  - 글로벌 루트 `/`는 영어 문서다 — description·og:description·twitter:description을
 *    순수 영문으로 두고, og:locale은 en_US(en_US의 대체 로케일 ko_KR)다.
 *  - `/en`·`/ko`는 같은 지구본 셸을 경로 언어로 프리셋해 여는 진입점이고,
 *    세 URL(`/`, `/en`, `/ko`)이 서로를 hreflang으로 가리킨다.
 *  - JSON-LD는 사실만 적는다 — 이름·주소·설명·무료 열람 여부. 평점·리뷰 수·가격·사용자 수 같은
 *    확인할 수 없는 값은 넣지 않는다.
 */

export const SITE_NAME = "CrossCheckGlobe";

/**
 * 브랜드 자산(엠블럼·OG 카드·앱 아이콘)을 새로 구울 때마다 올리는 버전.
 * Discord/X/Kakao는 URL이 그대로면 캐시된 옛 미리보기를 계속 보여 주므로 쿼리로 깬다.
 * 2026-12-24 새 원형 엠블럼 + CrossCheckGlobe OG 카드 = v2.
 */
export const BRAND_ASSET_VERSION = "2";
export const OG_IMAGE_PATH = `/brand/og-1200x630.png?v=${BRAND_ASSET_VERSION}`;
export const ICON_512_PATH = `/brand/icon-512.png?v=${BRAND_ASSET_VERSION}`;
export const APPLE_ICON_180_PATH = `/brand/apple-icon-180.png?v=${BRAND_ASSET_VERSION}`;

export const SEO_TITLE_EN = "CrossCheckGlobe — Geopolitical alerts, with the evidence, on a globe";
export const SEO_DESCRIPTION_EN =
  "A 3D globe that pins geopolitical alerts to where they happen, each with its sources and a check status. Conflict, diplomacy and market signals from public sources, cross-checked against primary records.";
export const SEO_OG_DESCRIPTION_EN =
  "Conflict, diplomacy, and election alerts with their sources and a check status, on one globe.";
export const SEO_TWITTER_DESCRIPTION_EN =
  "Geopolitical alerts with their sources and check status, on a single interactive 3D globe.";
export const OG_IMAGE_ALT_EN =
  "CrossCheckGlobe — Geopolitical alerts, each with its sources and check status, on a globe";

export const SEO_TITLE_KO = "CrossCheckGlobe — 지정학 속보, 어디까지 확인됐을까";
export const SEO_DESCRIPTION_KO =
  "지정학 속보를 출처와 확인 상태와 함께 지구본 위에서 보는 서비스. 전쟁·외교·선거 소식을 1차 원문과 대조해 확인된 것만 표시합니다.";
export const SEO_OG_DESCRIPTION_KO =
  "전쟁·외교·선거 소식을 출처와 확인 상태와 함께 보는 3D 지구본.";
export const SEO_TWITTER_DESCRIPTION_KO =
  "지정학 속보를 출처와 확인 상태와 함께, 하나의 3D 지구본에서.";
export const OG_IMAGE_ALT_KO =
  "CrossCheckGlobe — 출처와 확인 상태를 함께 보여 주는 지정학 속보 지구본";

export type SiteLanguage = "en" | "ko";

/**
 * `/`, `/en`, `/ko` 세 URL이 공유하는 hreflang 묶음 — 상호 대칭(reciprocal).
 *
 * - `en` → `/en` : 명시적 영문 진입점
 * - `ko` → `/ko` : 명시적 한국어 진입점
 * - `x-default` → `/` : 언어를 특정하지 않은 글로벌 기본(영문 문서)
 *
 * `/`를 `en`으로 또 적지 않는 이유: 같은 언어(영어)를 두 URL이 나눠 가지면
 * hreflang 묶음에 중복 언어가 생겨 Google이 어느 쪽을 골라야 할지 모호해진다.
 * 루트는 x-default 하나만, 영어는 `/en` 하나만 맡고, 셋 다 자기 자신을
 * 포함한 같은 묶음을 똑같이 싣는다. canonical은 각 URL이 자기 자신을 가리킨다.
 */
export function homeLanguageAlternates(): Record<string, string> {
  return {
    en: absoluteUrl("/en"),
    ko: absoluteUrl("/ko"),
    "x-default": absoluteUrl("/"),
  };
}

export function openGraphLocale(lang: SiteLanguage): {
  locale: string;
  alternateLocale: string[];
} {
  return lang === "en"
    ? { locale: "en_US", alternateLocale: ["ko_KR"] }
    : { locale: "ko_KR", alternateLocale: ["en_US"] };
}

function ogImageFor(lang: SiteLanguage) {
  return {
    url: OG_IMAGE_PATH,
    width: 1200,
    height: 630,
    alt: lang === "en" ? OG_IMAGE_ALT_EN : OG_IMAGE_ALT_KO,
  };
}

/**
 * `/en`·`/ko` 진입 페이지 메타데이터.
 * canonical은 자기 자신, alternates.languages는 세 URL 공통 묶음이다.
 */
export function languageLandingMetadata(lang: SiteLanguage): Metadata {
  const path = lang === "en" ? "/en" : "/ko";
  const title = lang === "en" ? SEO_TITLE_EN : SEO_TITLE_KO;
  const description = lang === "en" ? SEO_DESCRIPTION_EN : SEO_DESCRIPTION_KO;
  const ogDescription = lang === "en" ? SEO_OG_DESCRIPTION_EN : SEO_OG_DESCRIPTION_KO;
  const twitterDescription =
    lang === "en" ? SEO_TWITTER_DESCRIPTION_EN : SEO_TWITTER_DESCRIPTION_KO;

  return {
    title,
    description,
    alternates: {
      canonical: absoluteUrl(path),
      languages: homeLanguageAlternates(),
    },
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      title,
      description: ogDescription,
      url: absoluteUrl(path),
      ...openGraphLocale(lang),
      images: [ogImageFor(lang)],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: twitterDescription,
      images: [OG_IMAGE_PATH],
    },
  };
}

/**
 * 루트 레이아웃에 싣는 사이트 공통 JSON-LD — 순수 영문, 사실만.
 * WebSite + Organization + SoftwareApplication. 평점·리뷰·가격·사용자 수 없음.
 */
export function rootJsonLd(): Record<string, unknown> {
  const siteUrl = absoluteUrl("/");
  const orgId = `${siteUrl}#organization`;
  const siteId = `${siteUrl}#website`;

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": siteId,
        url: siteUrl,
        name: SITE_NAME,
        description: SEO_DESCRIPTION_EN,
        inLanguage: ["en", "ko"],
        publisher: { "@id": orgId },
      },
      {
        "@type": "Organization",
        "@id": orgId,
        name: SITE_NAME,
        url: siteUrl,
        logo: {
          "@type": "ImageObject",
          url: absoluteUrl(ICON_512_PATH),
          width: 512,
          height: 512,
        },
      },
      {
        "@type": "SoftwareApplication",
        name: SITE_NAME,
        url: siteUrl,
        applicationCategory: "NewsApplication",
        operatingSystem: "Web",
        browserRequirements: "Requires WebGL2 in a modern web browser.",
        description: SEO_DESCRIPTION_EN,
        inLanguage: ["en", "ko"],
        isAccessibleForFree: true,
        publisher: { "@id": orgId },
      },
    ],
  };
}

/** 사이트 절대 주소 — 테스트·다른 모듈이 같은 값을 보게 다시 내보낸다 */
export const CANONICAL_SITE_URL = SITE_URL;
