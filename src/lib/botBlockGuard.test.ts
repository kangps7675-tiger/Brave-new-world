import { afterEach, describe, expect, it } from "vitest";
import {
  isAllowedBotUserAgent,
  isBlockedBotUserAgent,
  isBotBlockExemptPath,
  rejectBlockedBot,
} from "./botBlockGuard";

const BLOCKED_UAS = [
  "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; GPTBot/1.2; +https://openai.com/gptbot",
  "Mozilla/5.0 (compatible; ClaudeBot/1.0; +claudebot@anthropic.com)",
  "Claude-Web/1.0",
  "anthropic-ai/1.0",
  "cohere-ai/1.0",
  "CCBot/2.0 (https://commoncrawl.org/faq/)",
  "Mozilla/5.0 (Linux; Android 5.0) AppleWebKit/537.36 (KHTML, like Gecko) Mobile Safari/537.36 (compatible; Bytespider)",
  "Diffbot/1.0",
  "Amazonbot/0.1",
  "meta-externalagent/1.1",
  "python-requests/2.31.0",
  "Python-urllib/3.12",
  "Scrapy/2.11.0 (+https://scrapy.org)",
  "aiohttp/3.9.1",
  "httpx/0.27.0",
  "Go-http-client/1.1",
  "axios/1.7.2",
  "node-fetch/1.0 (+https://github.com/bitinn/node-fetch)",
];

const ALLOWED_UAS = [
  "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
  "OAI-SearchBot/1.0",
  "ChatGPT-User/1.0",
  "Mozilla/5.0 (compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)",
  "Perplexity-User/1.0",
  "Claude-SearchBot/1.0",
  "Claude-User/1.0",
  "Twitterbot/1.0",
  "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
  "Threads/0.1",
  "LinkedInBot/1.0",
  "Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)",
  "Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)",
  "TelegramBot (like TwitterBot)",
  "WhatsApp/2.24",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 ConflictViewApp/1",
  "vercel-cron/1.0",
  "Cloudflare-Workers",
  "CrossCheckGlobe/1.0 (contact@crosscheckglobe.com)",
  "VerdictGlobe/1.0 (contact@verdictglobe.com)",
  "StraitDesk/1.0 (+https://conflict-view.vercel.app)",
  "curl/8.5.0",
  "",
];

describe("botBlockGuard — User-Agent 판정", () => {
  it.each(BLOCKED_UAS)("차단 UA: %s", (ua) => {
    expect(isBlockedBotUserAgent(ua)).toBe(true);
  });

  it.each(ALLOWED_UAS)("허용 UA: %s", (ua) => {
    expect(isBlockedBotUserAgent(ua)).toBe(false);
  });

  it("허용 목록이 차단 목록보다 우선한다", () => {
    const combined = "Mozilla/5.0 (compatible; Googlebot/2.1) GPTBot/1.2";
    expect(isAllowedBotUserAgent(combined)).toBe(true);
    expect(isBlockedBotUserAgent(combined)).toBe(false);
  });

  it("UA 가 없으면 차단하지 않는다", () => {
    expect(isBlockedBotUserAgent(null)).toBe(false);
    expect(isBlockedBotUserAgent(undefined)).toBe(false);
  });
});

describe("botBlockGuard — 경로·응답", () => {
  it("/robots.txt 는 예외다", () => {
    expect(isBotBlockExemptPath("/robots.txt")).toBe(true);
    expect(isBotBlockExemptPath("/")).toBe(false);
    expect(rejectBlockedBot("/robots.txt", "GPTBot/1.2")).toBeNull();
  });

  it("차단 대상이면 403 + Cache-Control: no-store", async () => {
    const res = rejectBlockedBot("/api/news-stream", "GPTBot/1.2");
    expect(res).not.toBeNull();
    expect(res!.status).toBe(403);
    expect(res!.headers.get("cache-control")).toBe("no-store");
    expect(res!.headers.get("x-bot-guard")).toBe("blocked");
    const json = (await res!.json()) as { error: string };
    expect(json.error).toBe("bot_blocked");
  });

  it("허용 UA 는 null 을 돌려준다", () => {
    expect(rejectBlockedBot("/", "Twitterbot/1.0")).toBeNull();
    expect(rejectBlockedBot("/api/news-stream", "Googlebot/2.1")).toBeNull();
  });
});

describe("BOT_GUARD=off 스위치", () => {
  const prev = process.env.BOT_GUARD;
  afterEach(() => {
    if (prev === undefined) delete process.env.BOT_GUARD;
    else process.env.BOT_GUARD = prev;
  });

  it("값이 없으면 평소처럼 막는다", () => {
    delete process.env.BOT_GUARD;
    expect(rejectBlockedBot("/", "ClaudeBot/1.0")?.status).toBe(403);
  });

  it("off 면 차단 UA도 통과시킨다", () => {
    process.env.BOT_GUARD = "off";
    expect(rejectBlockedBot("/", "ClaudeBot/1.0")).toBeNull();
    expect(rejectBlockedBot("/", "python-requests/2.31.0")).toBeNull();
  });

  it("다른 값이면 막는다", () => {
    process.env.BOT_GUARD = "on";
    expect(rejectBlockedBot("/", "ClaudeBot/1.0")?.status).toBe(403);
  });
});
