import type { MetadataRoute } from "next";
import { isBotGuardOff } from "@/lib/botBlockGuard";
import { absoluteUrl } from "@/lib/siteUrl";

/** 환경 변수 `BOT_GUARD`를 요청 때 읽는다 */
export const dynamic = "force-dynamic";

/**
 * robots.txt — `/robots.txt` 로 서빙된다(`public/robots.txt` 는 두지 않는다).
 *
 * 검색 색인과 소셜 카드 미리보기는 열어 두고, AI 학습·수집 크롤러는 Disallow: /
 * 로 막는다. UA 를 속여 들어오는 AI 봇·스크래퍼는 미들웨어의 botBlockGuard 가
 * 403 으로 끊는다. `/api/`·`/admin/` 은 색인 가치가 없어 일반 크롤러에도 막는다.
 */

/** AI 학습·수집 크롤러 — 전부 차단 */
const AI_CRAWLERS = [
  "GPTBot",
  "ChatGPT-User",
  "OAI-SearchBot",
  "ClaudeBot",
  "Claude-Web",
  "Claude-User",
  "Claude-SearchBot",
  "anthropic-ai",
  "PerplexityBot",
  "Perplexity-User",
  "cohere-ai",
  "CCBot",
  "Bytespider",
  "Google-Extended",
  "Applebot-Extended",
  "Meta-ExternalAgent",
  "Diffbot",
  "Amazonbot",
];

/** 검색 색인·소셜 카드 미리보기 — 페이지와 공유 카드(`/api/og/`)를 읽는다 */
const SEARCH_AND_PREVIEW_CRAWLERS = [
  "Googlebot",
  "Twitterbot",
  "facebookexternalhit",
  "Threads",
  "LinkedInBot",
  "Slackbot",
  "Discordbot",
  "TelegramBot",
  "WhatsApp",
  "Applebot",
];

export default function robots(): MetadataRoute.Robots {
  if (isBotGuardOff()) {
    return {
      rules: [{ userAgent: "*", allow: "/", disallow: ["/api/", "/admin/"] }],
      sitemap: absoluteUrl("/sitemap.xml"),
      host: absoluteUrl("/"),
    };
  }
  return {
    rules: [
      {
        userAgent: AI_CRAWLERS,
        disallow: "/",
      },
      {
        userAgent: SEARCH_AND_PREVIEW_CRAWLERS,
        allow: ["/", "/api/og/"],
        disallow: ["/api/", "/admin/"],
      },
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/", "/admin/"],
      },
    ],
    sitemap: absoluteUrl("/sitemap.xml"),
    host: absoluteUrl("/"),
  };
}
