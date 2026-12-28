import type { MetadataRoute } from "next";
import { isBotGuardOff } from "@/lib/botBlockGuard";
import { absoluteUrl } from "@/lib/siteUrl";

/** 환경 변수 `BOT_GUARD`를 요청 때 읽는다 */
export const dynamic = "force-dynamic";

/**
 * robots.txt — `/robots.txt` 로 서빙된다(`public/robots.txt` 는 두지 않는다).
 *
 * 검색 색인·소셜 카드 미리보기와 **AI 검색·인용봇**(답변에 출처를 달기 위해 페이지를
 * 읽는 봇)은 열어 두고, AI 학습·수집 크롤러는 Disallow: / 로 막는다. UA 를 속여
 * 들어오는 학습·수집 봇과 스크래퍼는 미들웨어의 botBlockGuard 가 403 으로 끊는다.
 * `/api/`·`/admin/` 은 색인 가치가 없어 일반 크롤러에도 막는다.
 */

/** AI 학습·수집 크롤러 — 전부 차단 */
const AI_TRAINING_CRAWLERS = [
  "GPTBot",
  "ClaudeBot",
  "Claude-Web",
  "anthropic-ai",
  "cohere-ai",
  "CCBot",
  "Bytespider",
  "Google-Extended",
  "Applebot-Extended",
  "Meta-ExternalAgent",
  "Diffbot",
  "Amazonbot",
];

/** AI 검색·인용봇 — 검색·미리보기 크롤러와 같은 규칙으로 페이지와 공유 카드를 읽는다 */
const AI_SEARCH_CRAWLERS = [
  "OAI-SearchBot",
  "ChatGPT-User",
  "PerplexityBot",
  "Perplexity-User",
  "Claude-SearchBot",
  "Claude-User",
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
        userAgent: AI_TRAINING_CRAWLERS,
        disallow: "/",
      },
      {
        userAgent: [...SEARCH_AND_PREVIEW_CRAWLERS, ...AI_SEARCH_CRAWLERS],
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
