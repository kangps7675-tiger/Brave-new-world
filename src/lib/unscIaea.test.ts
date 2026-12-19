import { afterEach, describe, expect, it, vi } from "vitest";
import {
  IAEA_NEWS_RSS_URL,
  IAEA_TOP_NEWS_RSS_URL,
  loadUnscIaeaFeed,
  parseFeedDate,
  parseIaeaRss,
  parseUnPressRss,
  UN_PRESS_RSS_URL,
  unscTags,
} from "./unscIaea";

/* 2026-12-19 라이브 응답에서 가져온 구조 */
const UN_RSS = `<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/"><channel>
  <title>UN Meetings Coverage and Press Releases</title>
  <item>
    <title>Daily Press Briefing by the Office of the Spokesperson for the Secretary-General</title>
    <link>https://press.un.org/en/2026/db261218.doc.htm</link>
    <description>In Ukraine, OCHA facilitated an aid convoy today.</description>
    <pubDate>Fri, 18 Dec 2026 18:42:33 -0500</pubDate>
  </item>
  <item>
    <title>Unanimously Adopting Resolution 2845 (2026), Security Council Renews Mandate of Stabilization Mission in Democratic Republic of the Congo</title>
    <link>https://press.un.org/en/2026/sc16550.doc.htm</link>
    <description>The Security Council today extended the mandate of MONUSCO until 20 December 2027.</description>
    <pubDate>Fri, 18 Dec 2026 18:16:37 -0500</pubDate>
  </item>
  <item>
    <title>Adopting Resolution 2844 (2026), Security Council Authorizes United Nations Interim Force in Lebanon to Carry Out More Tasks</title>
    <link>https://press.un.org/en/2026/sc16549.doc.htm</link>
    <description>The Security Council today authorized UNIFIL to undertake additional tasks during its drawdown.</description>
    <pubDate>Fri, 18 Dec 2026 16:29:50 -0500</pubDate>
  </item>
  <item>
    <title>Continue Reforming United Nations to Ensure It Delivers for Humanity, Secretary-General Tells General Assembly</title>
    <link>https://press.un.org/en/2026/sgsm23420.doc.htm</link>
    <description>UN Secretary-General remarks to the General Assembly.</description>
    <pubDate>Fri, 18 Dec 2026 13:05:35 -0500</pubDate>
  </item>
  <item>
    <title>Security Council Must Stand with Peacekeepers, Speakers Stress in Wake of Deadly Golan Incident</title>
    <link>https://press.un.org/en/2026/sc16548.doc.htm</link>
    <description>Israeli military fire killed four Nepali peacekeepers serving in the Golan.</description>
    <pubDate>Fri, 18 Dec 2026 11:46:07 -0500</pubDate>
  </item>
</channel></rss>`;

const IAEA_NEWS_RSS = `<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0"><channel><title>Top Stories From the International Atomic Energy Agency</title>
  <item>
    <title>Update 380 – IAEA Director General Statement on Situation in Ukraine</title>
    <link>http://www.iaea.org/newscenter/pressreleases/update-380-iaea-director-general-statement-on-situation-in-ukraine</link>
    <description><![CDATA[]]></description>
    <category>Press Release</category>
    <guid isPermaLink="false">node/290877</guid>
    <pubDate>Fri, 18 Dec 26 10:57:15 +0100</pubDate>
  </item>
  <item>
    <title>IAEA Supports Introduction of Improved Wheat Varieties in Egypt</title>
    <link>http://www.iaea.org/newscenter/news/iaea-supports-introduction-of-improved-wheat-varieties-in-egypt</link>
    <description><![CDATA[]]></description>
    <category>News Story</category>
    <guid isPermaLink="false">node/290871</guid>
    <pubDate>Thu, 17 Dec 26 13:52:00 +0100</pubDate>
  </item>
  <item>
    <title>IAEA Director General Statement on Iran Safeguards Verification</title>
    <link>http://www.iaea.org/newscenter/pressreleases/iaea-director-general-statement-on-iran-safeguards-verification</link>
    <description><![CDATA[The Agency continues verification activities in Iran.]]></description>
    <category>Press Release</category>
    <guid isPermaLink="false">node/290800</guid>
    <pubDate>Wed, 16 Dec 26 09:00:00 +0100</pubDate>
  </item>
</channel></rss>`;

const IAEA_TOP_RSS = `<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0"><channel><title>IAEA Top News</title>
  <item>
    <title>Update 380 – IAEA Director General Statement on Situation in Ukraine</title>
    <link>http://www.iaea.org/newscenter/pressreleases/update-380-iaea-director-general-statement-on-situation-in-ukraine</link>
    <description><![CDATA[]]></description>
    <guid isPermaLink="false">290877</guid>
    <pubDate>
26-12-18  10:57
</pubDate>
  </item>
  <item>
    <title>What is Radiation?</title>
    <link>http://www.iaea.org/newscenter/news/what-is-radiation</link>
    <description>Radiation is energy that moves from one place to another.</description>
    <guid isPermaLink="false">100373</guid>
    <pubDate>
26-12-15  08:30
</pubDate>
  </item>
</channel></rss>`;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("날짜·태그 파서", () => {
  it("UN·IAEA의 여러 날짜 표기를 UTC ISO로 옮긴다", () => {
    expect(parseFeedDate("Fri, 18 Dec 2026 18:16:37 -0500")).toBe("2026-12-18T23:16:37.000Z");
    expect(parseFeedDate("Fri, 18 Dec 26 10:57:15 +0100")).toBe("2026-12-18T09:57:15.000Z");
    expect(parseFeedDate("26-12-18  10:57")).toBe("2026-12-18T09:57:00.000Z");
    expect(parseFeedDate("not a date")).toBe("");
  });

  it("안보리 문서에서 결의·제재·핵 태그를 뽑는다", () => {
    expect(unscTags("Adopting Resolution 2843 (2026), Security Council Imposes Sanctions")).toEqual(
      expect.arrayContaining(["sanctions", "resolution"]),
    );
    expect(unscTags("Council calls for ceasefire in Gaza")).toContain("ceasefire");
    expect(unscTags("Security Council discusses mandate").includes("nuclear")).toBe(false);
  });
});

describe("UN 안보리 RSS 파서", () => {
  it("안보리 보도자료만 읽고 일일 브리핑·총회 연설은 뺀다", () => {
    const items = parseUnPressRss(UN_RSS);
    expect(items.map((i) => i.docNumber)).toEqual(["SC16550", "SC16549", "SC16548"]);
    expect(items.every((i) => i.kind === "unsc")).toBe(true);
    expect(items[0]).toMatchObject({
      title: expect.stringContaining("Resolution 2845"),
      url: "https://press.un.org/en/2026/sc16550.doc.htm",
      publishedAt: "2026-12-18T23:16:37.000Z",
    });
    expect(items[0]!.summary).toContain("MONUSCO");
    expect(items[0]!.tags).toContain("resolution");
    expect(items[2]!.urgent).toBe(true);
  });

  it("안보리에서 한 사무총장 발언은 제목에 Security Council이 있을 때만 싣는다", () => {
    const xml = `<rss><channel><item>
      <title>Past Decade Has Tested Security Council, Secretary-General Says</title>
      <link>https://press.un.org/en/2026/sgsm23418.doc.htm</link>
      <description>Following are Secretary-General remarks to the Security Council.</description>
      <pubDate>Thu, 17 Dec 2026 17:54:42 -0500</pubDate>
    </item></channel></rss>`;
    const items = parseUnPressRss(xml);
    expect(items).toHaveLength(1);
    expect(items[0]!.docNumber).toBe("SGSM23418");
  });
});

describe("IAEA RSS 파서", () => {
  it("핵시설·사찰·이란·우크라이나 관련 항목만 남기고 밀·방사선 해설은 뺀다", () => {
    const news = parseIaeaRss(IAEA_NEWS_RSS, "news");
    expect(news.map((i) => i.docNumber)).toEqual(["290877", "290800"]);
    expect(news[0]!.url).toBe(
      "https://www.iaea.org/newscenter/pressreleases/update-380-iaea-director-general-statement-on-situation-in-ukraine",
    );
    expect(news[0]!.category).toBe("Press Release");
    expect(news[0]!.publishedAt).toBe("2026-12-18T09:57:15.000Z");
    expect(news[0]!.tags).toContain("ukraine");
    expect(news[1]!.tags).toEqual(expect.arrayContaining(["iran", "safeguards"]));
    expect(news[1]!.urgent).toBe(true);
    expect(news[1]!.summary).toContain("verification activities in Iran");
  });

  it("Top News의 다른 날짜 형식도 읽는다", () => {
    const top = parseIaeaRss(IAEA_TOP_RSS, "topnews");
    expect(top).toHaveLength(1);
    expect(top[0]!.publishedAt).toBe("2026-12-18T09:57:00.000Z");
    expect(top[0]!.category).toBe("Top News");
  });
});

function rssResponse(text: string): Response {
  return new Response(text, { status: 200, headers: { "content-type": "application/rss+xml" } });
}

describe("UN 안보리·IAEA 통합 로더", () => {
  it("세 피드를 합쳐 겹치는 IAEA 항목을 하나로 줄이고 최신순으로 돌려준다", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === UN_PRESS_RSS_URL) return rssResponse(UN_RSS);
        if (url === IAEA_NEWS_RSS_URL) return rssResponse(IAEA_NEWS_RSS);
        if (url === IAEA_TOP_NEWS_RSS_URL) return rssResponse(IAEA_TOP_RSS);
        return new Response("missing", { status: 404 });
      }),
    );
    const feed = await loadUnscIaeaFeed(new Date("2026-12-19T03:00:00.000Z"));
    expect(feed.ok).toBe(true);
    expect(feed.sources.every((s) => s.ok)).toBe(true);
    expect(feed.items.filter((i) => i.kind === "unsc")).toHaveLength(3);
    expect(feed.items.filter((i) => i.kind === "iaea")).toHaveLength(2);
    expect(feed.items[0]!.publishedAt >= feed.items[feed.items.length - 1]!.publishedAt).toBe(true);
  });

  it("한 피드가 죽어도 나머지 피드의 항목을 돌려주고 실패를 sources에 남긴다", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === UN_PRESS_RSS_URL) return rssResponse(UN_RSS);
        if (url === IAEA_NEWS_RSS_URL) return new Response("blocked", { status: 403 });
        if (url === IAEA_TOP_NEWS_RSS_URL) return rssResponse(IAEA_TOP_RSS);
        return new Response("missing", { status: 404 });
      }),
    );
    const feed = await loadUnscIaeaFeed();
    expect(feed.ok).toBe(true);
    expect(feed.items.some((i) => i.kind === "unsc")).toBe(true);
    expect(feed.items.some((i) => i.kind === "iaea")).toBe(true);
    const status = Object.fromEntries(feed.sources.map((s) => [s.id, s]));
    expect(status["iaea-news"]).toMatchObject({ ok: false, httpStatus: 403 });
    expect(status["un-press"]).toMatchObject({ ok: true });
  });

  it("우크라이나 상황 Update 시리즈는 최신 2건만 남기고 다른 핵 항목에 자리를 내준다", async () => {
    const updateItem = (n: number, day: string) => `<item>
      <title>Update ${n} – IAEA Director General Statement on Situation in Ukraine</title>
      <link>http://www.iaea.org/newscenter/pressreleases/update-${n}-ukraine</link>
      <description><![CDATA[]]></description>
      <category>Press Release</category>
      <guid isPermaLink="false">node/${n}</guid>
      <pubDate>${day}</pubDate>
    </item>`;
    const irregular = `<item>
      <title>IAEA Director General Statement on Iran Safeguards Verification</title>
      <link>http://www.iaea.org/newscenter/pressreleases/iran-safeguards-verification</link>
      <description><![CDATA[The Agency continues verification activities in Iran.]]></description>
      <category>Press Release</category>
      <guid isPermaLink="false">node/999</guid>
      <pubDate>Fri, 18 Dec 26 09:00:00 +0100</pubDate>
    </item>`;
    const xml = `<rss><channel>${updateItem(381, "Fri, 18 Dec 26 10:00:00 +0100")}${updateItem(380, "Thu, 17 Dec 26 10:00:00 +0100")}${irregular}${updateItem(379, "Wed, 16 Dec 26 10:00:00 +0100")}${updateItem(378, "Tue, 15 Dec 26 10:00:00 +0100")}</channel></rss>`;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === IAEA_NEWS_RSS_URL) return rssResponse(xml);
        return rssResponse("<rss version=\"2.0\"><channel></channel></rss>");
      }),
    );
    const feed = await loadUnscIaeaFeed();
    const iaea = feed.items.filter((i) => i.kind === "iaea");
    expect(iaea.map((i) => i.docNumber)).toEqual(["381", "999", "380"]);
  });

  it("세 피드 모두 실패하면 ok:false와 빈 목록이다", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("down", { status: 503 })));
    const feed = await loadUnscIaeaFeed();
    expect(feed.ok).toBe(false);
    expect(feed.items).toEqual([]);
    expect(feed.sources).toHaveLength(3);
    expect(feed.sources.every((s) => !s.ok)).toBe(true);
  });
});
