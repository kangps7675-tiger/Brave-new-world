import { describe, expect, it } from "vitest";
import robots from "./robots";

function ruleFor(userAgent: string) {
  const rules = robots().rules;
  const list = Array.isArray(rules) ? rules : rules ? [rules] : [];
  return list.find((rule) => {
    const agents = Array.isArray(rule.userAgent) ? rule.userAgent : [rule.userAgent];
    return agents.includes(userAgent);
  });
}

describe("robots.ts — AI 크롤러 차단·검색·미리보기 허용", () => {
  it.each([
    "GPTBot",
    "ChatGPT-User",
    "OAI-SearchBot",
    "ClaudeBot",
    "Claude-Web",
    "anthropic-ai",
    "PerplexityBot",
    "CCBot",
    "Bytespider",
    "Google-Extended",
    "Applebot-Extended",
    "Meta-ExternalAgent",
    "Diffbot",
    "Amazonbot",
  ])("%s 는 Disallow: /", (agent) => {
    const rule = ruleFor(agent);
    expect(rule).toBeTruthy();
    expect(rule!.disallow).toBe("/");
  });

  it.each(["Googlebot", "Twitterbot", "facebookexternalhit", "Threads"])(
    "%s 는 검색·미리보기를 위해 허용한다",
    (agent) => {
      const rule = ruleFor(agent);
      expect(rule).toBeTruthy();
      expect(rule!.disallow).toEqual(expect.arrayContaining(["/api/", "/admin/"]));
      expect(Array.isArray(rule!.allow) ? rule!.allow : [rule!.allow]).toEqual(
        expect.arrayContaining(["/", "/api/og/"]),
      );
    },
  );

  it("일반 크롤러(*)는 루트를 허용하고 sitemap·host 를 싣는다", () => {
    const rule = ruleFor("*");
    expect(rule).toBeTruthy();
    expect(rule!.allow).toBe("/");
    const output = robots();
    expect(output.sitemap).toContain("/sitemap.xml");
    expect(output.host).toBeTruthy();
  });
});

describe("robots.ts — BOT_GUARD=off", () => {
  it("off 면 AI 크롤러 Disallow 없이 전체 허용(/api/·/admin/ 제외)", () => {
    process.env.BOT_GUARD = "off";
    try {
      expect(ruleFor("ClaudeBot")).toBeUndefined();
      expect(ruleFor("*")).toMatchObject({ allow: "/", disallow: ["/api/", "/admin/"] });
    } finally {
      delete process.env.BOT_GUARD;
    }
  });
});
