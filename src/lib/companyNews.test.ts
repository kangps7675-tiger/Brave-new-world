import { describe, expect, it, vi } from "vitest";
import {
  COMPANY_NEWS_USER_AGENT,
  buildBingCompanyNewsUrl,
  buildGoogleCompanyNewsUrl,
  classifyCompanyNewsOutlet,
  hasCompanyNewsAdviceWording,
  loadCompanyNews,
  parseCompanyNewsRss,
  unwrapBingNewsLink,
} from "@/lib/companyNews";

function googleItem(title: string, link: string, pubDate: string, source: string): string {
  return `<item><title>${title}</title><link>${link}</link><guid>${link}</guid><pubDate>${pubDate}</pubDate><description><a href="${link}">${title}</a>&nbsp;&nbsp;<font color="#6f6f6f">${source}</font></description><source url="https://example.com">${source}</source></item>`;
}

function bingItem(title: string, originalUrl: string, pubDate: string, source: string): string {
  const link = `http://www.bing.com/news/apiclick.aspx?ref=FexRss&aid=&url=${encodeURIComponent(originalUrl)}&c=1&mkt=en-us`;
  return `<item><title>${title}</title><link>${link}</link><description>snippet</description><pubDate>${pubDate}</pubDate><News:Source>${source}</News:Source></item>`;
}

function rss(items: string[]): string {
  return `<rss version="2.0"><channel><title>search</title>${items.join("")}</channel></rss>`;
}

const GOOGLE_XML = rss([
  googleItem(
    "Lockheed Martin wins Pentagon contract for missile defense sensors - Reuters",
    "https://news.google.com/rss/articles/CBMiAAA1",
    "Fri, 18 Dec 2026 14:05:00 GMT",
    "Reuters",
  ),
  googleItem(
    "Why Lockheed Martin Stock Is a Buy Now - The Motley Fool",
    "https://news.google.com/rss/articles/CBMiAAA2",
    "Fri, 18 Dec 2026 13:00:00 GMT",
    "The Motley Fool",
  ),
  googleItem(
    "Lockheed Martin takeover rumor swirls - Daily Mail",
    "https://news.google.com/rss/articles/CBMiAAA3",
    "Fri, 18 Dec 2026 12:00:00 GMT",
    "Daily Mail",
  ),
  googleItem(
    "Lockheed Martin F-35 backlog grows - Bloomberg",
    "https://news.google.com/rss/articles/CBMiAAA4",
    "Thu, 17 Dec 2026 09:00:00 GMT",
    "Bloomberg",
  ),
  googleItem(
    "Lockheed Martin raises outlook for defense unit - TASS",
    "https://news.google.com/rss/articles/CBMiAAA5",
    "Thu, 17 Dec 2026 08:00:00 GMT",
    "TASS",
  ),
  googleItem(
    "Lockheed Martin stock rises after Army award - MarketWatch",
    "https://news.google.com/rss/articles/CBMiAAA6",
    "Wed, 16 Dec 2026 15:00:00 GMT",
    "MarketWatch",
  ),
  googleItem(
    "Lockheed Martin delivers first upgraded radar - Defense News",
    "https://news.google.com/rss/articles/CBMiAAA7",
    "Tue, 15 Dec 2026 07:00:00 GMT",
    "Defense News",
  ),
  googleItem(
    "Apple unveils new laptop - Reuters",
    "https://news.google.com/rss/articles/CBMiAAA8",
    "Tue, 15 Dec 2026 06:00:00 GMT",
    "Reuters",
  ),
  googleItem(
    "Lockheed Martin wins Pentagon contract for missile defense sensors - Reuters",
    "https://news.google.com/rss/articles/CBMiAAA9",
    "Mon, 14 Dec 2026 06:00:00 GMT",
    "Reuters",
  ),
]);

const BING_XML = rss([
  bingItem(
    "Lockheed Martin secures Navy radar order",
    "https://www.defensenews.com/industry/2026/12/19/lmt-radar/",
    "Sat, 19 Dec 2026 10:00:00 GMT",
    "Defense News",
  ),
  bingItem(
    "Should you buy Lockheed Martin stock?",
    "https://www.fool.com/investing/2026/12/19/lmt/",
    "Sat, 19 Dec 2026 09:00:00 GMT",
    "The Motley Fool",
  ),
  bingItem(
    "Lockheed Martin quarterly earnings beat estimates",
    "https://www.reuters.com/business/lmt-earnings-20261218/",
    "Fri, 18 Dec 2026 11:00:00 GMT",
    "Reuters",
  ),
  bingItem(
    "Lockheed Martin stock chatter",
    "https://unknown-blog.example/lmt",
    "Fri, 18 Dec 2026 10:00:00 GMT",
    "Unknown Trading Blog",
  ),
]);

describe("companyNews — 주소와 매체 필터", () => {
  it("Google·Bing 검색 주소는 법인 접미사를 뗀 회사 이름과 티커로 만든다", () => {
    const google = buildGoogleCompanyNewsUrl("LMT", "LOCKHEED MARTIN CORP");
    expect(google.startsWith("https://news.google.com/rss/search?q=")).toBe(true);
    expect(decodeURIComponent(google)).toContain('("LOCKHEED MARTIN" OR LMT) (stock OR shares OR earnings OR contract OR SEC OR quarterly) when:30d');
    expect(google).toContain("hl=en-US&gl=US&ceid=US:en");

    const bing = buildBingCompanyNewsUrl("LMT", "Lockheed Martin Corporation");
    expect(bing.startsWith("https://www.bing.com/news/search?q=")).toBe(true);
    expect(decodeURIComponent(bing)).toContain('"Lockheed Martin" OR LMT stock');
    expect(bing).toContain("format=RSS");

    // 법인명과 기사 표기가 다른 회사는 대표 별칭도 검색어·매칭에 넣는다
    const tsm = buildGoogleCompanyNewsUrl("TSM", "Taiwan Semiconductor Manufacturing Co Ltd");
    expect(decodeURIComponent(tsm)).toContain('"Taiwan Semiconductor Manufacturing" OR "TSMC" OR TSM');
  });

  it("Bing News 링크에서 발행처 원문 주소를 꺼낸다", () => {
    const original = "https://www.reuters.com/business/lmt-20261218/?a=1";
    const wrapped = `http://www.bing.com/news/apiclick.aspx?ref=FexRss&url=${encodeURIComponent(original)}&c=1`;
    expect(unwrapBingNewsLink(wrapped)).toBe(original);
    expect(unwrapBingNewsLink("https://www.reuters.com/direct")).toBe("https://www.reuters.com/direct");
    expect(unwrapBingNewsLink("http://www.bing.com/news/apiclick.aspx?ref=FexRss")).toBeNull();
    expect(unwrapBingNewsLink("not a url")).toBeNull();
  });

  it("확인 매체만 통과 — 등록 매체·Tier1·보완 목록, 국영(Tier3)·모르는 매체·소셜은 뺀다", () => {
    expect(classifyCompanyNewsOutlet("Reuters", "https://news.google.com/rss/articles/x")).toEqual({ ok: true, tier: 1 });
    expect(classifyCompanyNewsOutlet("Bloomberg", "https://www.bloomberg.com/x")).toEqual({ ok: true, tier: 1 });
    expect(classifyCompanyNewsOutlet("Defense News", "https://www.defensenews.com/x")).toEqual({ ok: true, tier: 2 });
    expect(classifyCompanyNewsOutlet("MarketWatch", "https://www.marketwatch.com/x")).toEqual({ ok: true, tier: 2 });
    expect(classifyCompanyNewsOutlet("TASS", "https://tass.com/x")).toEqual({ ok: false, tier: 3 });
    expect(classifyCompanyNewsOutlet("The Motley Fool", "https://www.fool.com/x").ok).toBe(false);
    expect(classifyCompanyNewsOutlet("Unknown Trading Blog", "https://unknown-blog.example/x").ok).toBe(false);
    expect(classifyCompanyNewsOutlet("Some User", "https://www.facebook.com/x").ok).toBe(false);
    expect(classifyCompanyNewsOutlet("", "https://www.reuters.com/x").ok).toBe(false);
  });

  it("투자 권유 문구가 제목에 있으면 거른다", () => {
    expect(hasCompanyNewsAdviceWording("Is Lockheed Martin a Buy Now?")).toBe(true);
    expect(hasCompanyNewsAdviceWording("Analysts recommend selling this stock")).toBe(true);
    expect(hasCompanyNewsAdviceWording("Lockheed Martin price target raised")).toBe(true);
    expect(hasCompanyNewsAdviceWording("방산주 매수 추천 top 3")).toBe(true);
    expect(hasCompanyNewsAdviceWording("Lockheed Martin wins Pentagon contract")).toBe(false);
    expect(hasCompanyNewsAdviceWording("Lockheed Martin announces $2B buyback")).toBe(false);
  });
});

describe("companyNews — RSS 파싱", () => {
  it("Google News RSS: 찌라시·타블로이드·투자 권유·국영·무관 기사·중복을 빼고 최신순으로 남긴다", () => {
    const items = parseCompanyNewsRss("google", GOOGLE_XML, "LMT", "LOCKHEED MARTIN CORP");
    expect(items.map((i) => i.source)).toEqual(["Reuters", "Bloomberg", "MarketWatch", "Defense News"]);
    expect(items[0]!.title).toBe("Lockheed Martin wins Pentagon contract for missile defense sensors");
    expect(items[0]!.link).toBe("https://news.google.com/rss/articles/CBMiAAA1");
    expect(items[0]!.publishedAt).toBe("2026-12-18T14:05:00.000Z");
    expect(items[0]!.tier).toBe(1);
    // Motley Fool(확인 매체 아님)·Daily Mail(타블로이드)·TASS(국영)·Apple(회사 무관)·중복 제목은 없다
    expect(items.some((i) => /Motley|Daily Mail|TASS|Apple/i.test(`${i.title} ${i.source}`))).toBe(false);
    expect(items).toHaveLength(4);
  });

  it("Bing News RSS: 원문 주소로 바꾸고 News:Source 매체로 거른다", () => {
    const items = parseCompanyNewsRss("bing", BING_XML, "LMT", "LOCKHEED MARTIN CORP");
    expect(items.map((i) => i.source)).toEqual(["Defense News", "Reuters"]);
    expect(items[0]!.link).toBe("https://www.defensenews.com/industry/2026/12/19/lmt-radar/");
    expect(items[1]!.title).toBe("Lockheed Martin quarterly earnings beat estimates");
    expect(items.some((i) => /buy/i.test(i.title))).toBe(false);
    expect(items.some((i) => i.source.includes("Unknown"))).toBe(false);
  });

  it("최대 5건으로 자른다", () => {
    const many = Array.from({ length: 9 }, (_, i) =>
      googleItem(
        `Lockheed Martin update number ${i} - Reuters`,
        `https://news.google.com/rss/articles/CBMiMANY${i}`,
        `Fri, 18 Dec 2026 0${i}:00:00 GMT`,
        "Reuters",
      ),
    );
    const items = parseCompanyNewsRss("google", rss(many), "LMT", "LOCKHEED MARTIN CORP");
    expect(items).toHaveLength(5);
  });

  it("회사 이름은 법인 접미사가 붙은 SEC 이름이어도 고유 토큰으로 찾는다", () => {
    const xml = rss([
      googleItem("Taiwan Semiconductor raises capex - Reuters", "https://news.google.com/rss/articles/CBMiTSM1", "Fri, 18 Dec 2026 14:00:00 GMT", "Reuters"),
    ]);
    const items = parseCompanyNewsRss("google", xml, "TSM", "Taiwan Semiconductor Manufacturing Co Ltd");
    expect(items).toHaveLength(1);
    expect(items[0]!.source).toBe("Reuters");
  });
});

describe("companyNews — 두 RSS 이어 읽기", () => {
  it("Google 결과가 3건 미만이면 Bing으로 채워 합치고 중복은 한 번만 싣는다", async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
      void _init;
      const url = String(input);
      if (url.startsWith("https://news.google.com/rss/search")) {
        return new Response(
          rss([
            googleItem(
              "Lockheed Martin wins Pentagon contract - Reuters",
              "https://news.google.com/rss/articles/CBMiA1",
              "Fri, 18 Dec 2026 14:05:00 GMT",
              "Reuters",
            ),
          ]),
          { status: 200 },
        );
      }
      if (url.startsWith("https://www.bing.com/news/search")) {
        return new Response(BING_XML, { status: 200 });
      }
      return new Response("unexpected", { status: 404 });
    });
    const result = await loadCompanyNews("LMT", "LOCKHEED MARTIN CORP", { fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(result.provider).toBe("google+bing");
    expect(result.items.map((i) => i.source)).toEqual(["Defense News", "Reuters", "Reuters"]);
    expect(result.items.map((i) => i.title)).toEqual([
      "Lockheed Martin secures Navy radar order",
      "Lockheed Martin wins Pentagon contract",
      "Lockheed Martin quarterly earnings beat estimates",
    ]);
    expect(result.sources.map((s) => [s.id, s.ok])).toEqual([
      ["google", true],
      ["bing", true],
    ]);
    // 두 요청 모두 앱을 밝히는 User-Agent를 붙인다
    for (const call of fetchImpl.mock.calls) {
      const init = call[1] as RequestInit | undefined;
      expect((init?.headers as Record<string, string>)["User-Agent"]).toBe(COMPANY_NEWS_USER_AGENT);
    }
  });

  it("Google이 3건 이상이면 Bing을 부르지 않는다", async () => {
    const fetchImpl = vi.fn(async () => new Response(GOOGLE_XML, { status: 200 }));
    const result = await loadCompanyNews("LMT", "LOCKHEED MARTIN CORP", { fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(result.provider).toBe("google");
    expect(result.items).toHaveLength(4);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("Google이 실패하면 Bing만으로 답한다", async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith("https://news.google.com/")) return new Response("rate limited", { status: 429 });
      return new Response(BING_XML, { status: 200 });
    });
    const result = await loadCompanyNews("LMT", "LOCKHEED MARTIN CORP", { fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(result.provider).toBe("bing");
    expect(result.items).toHaveLength(2);
    expect(result.sources.map((s) => [s.id, s.ok])).toEqual([
      ["google", false],
      ["bing", true],
    ]);
  });

  it("두 RSS 다 실패하면 예외 — 라우트가 ok:false로 감싼다", async () => {
    const fetchImpl = vi.fn(async () => new Response("blocked", { status: 429 }));
    await expect(
      loadCompanyNews("LMT", "LOCKHEED MARTIN CORP", { fetchImpl: fetchImpl as unknown as typeof fetch }),
    ).rejects.toThrow("company_news_fetch_failed");
  });
});
