import type { MetadataRoute } from "next";
import { CHOKEPOINTS } from "@/data/chokepoints";
import { absoluteUrl } from "@/lib/siteUrl";
import { homeLanguageAlternates } from "@/lib/seo/siteMeta";

/**
 * sitemap.xml — 지금까지 아예 없었다.
 *
 * 지구본(`/`)만 있었을 때는 사실 사이트맵이 있어도 색인할 게 없었다.
 * `/chokepoints/*`가 생기면서 비로소 의미가 생긴다.
 *
 * `?scene=` 딥링크는 넣지 않는다 — 조합이 사실상 무한이고,
 * 크롤 예산을 태우면서 중복 콘텐츠 신호만 만든다.
 *
 * 2026-12-28 영문권 SEO 2단계: 영문 진입 `/en`·한국어 진입 `/ko`를 더한다.
 * `/`·`/en`·`/ko` 세 URL에는 서로를 가리키는 xhtml:link hreflang(en·ko·x-default)을
 * 싣는다 — 페이지 메타의 alternates.languages와 같은 대칭 묶음이다.
 * 초크포인트·/korea 처럼 대응 언어 URL이 없는 페이지에는 hreflang을 걸지 않는다
 * (없는 404 주소를 hreflang으로 가리키면 안 된다).
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const languages = homeLanguageAlternates();

  return [
    {
      url: absoluteUrl("/"),
      lastModified: now,
      changeFrequency: "daily",
      priority: 1,
      alternates: { languages },
    },
    {
      url: absoluteUrl("/en"),
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.95,
      alternates: { languages },
    },
    {
      url: absoluteUrl("/ko"),
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.9,
      alternates: { languages },
    },
    {
      url: absoluteUrl("/korea"),
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: absoluteUrl("/investigate"),
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.95,
    },
    {
      url: absoluteUrl("/leadership"),
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.95,
    },
    {
      url: absoluteUrl("/sources"),
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.6,
    },
    {
      url: absoluteUrl("/chokepoints"),
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    ...CHOKEPOINTS.map((cp) => ({
      url: absoluteUrl(`/chokepoints/${cp.slug}`),
      lastModified: now,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
  ];
}
