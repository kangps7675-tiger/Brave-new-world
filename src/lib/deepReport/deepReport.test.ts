import { describe, expect, it } from "vitest";
import { classifyItem } from "./classify";
import { cleanExcerpt, parseFeed, parseFeedDate, plainText } from "./feed";
import { extractQuotes, renderFootnote, renderQuote, toCitation, verifyQuote } from "./quotes";
import { DEEP_REPORT_FEEDS } from "./sources";

const SRC = { id: "ac", label: "Atlantic Council" };

const XML = `<?xml version="1.0"?><rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel>
<item>
  <title>NATO allies debate a new defense spending pledge &amp; summit plans</title>
  <link>https://www.atlanticcouncil.org/blogs/a1/</link>
  <pubDate>Tue, 08 Dec 2026 21:23:37 +0000</pubDate>
  <description><![CDATA[<p>Allies are weighing a higher defense spending target ahead of the next summit in Ankara. Several capitals say the pledge must come with credible delivery plans.</p><p>The post NATO allies debate appeared first on Atlantic Council.</p>]]></description>
</item>
<item>
  <title>Missing date</title>
  <link>https://www.atlanticcouncil.org/blogs/a2/</link>
  <description>x</description>
</item>
<item>
  <title>Translated copy</title>
  <link>https://www.atlanticcouncil.org/es/blogs/a1/</link>
  <pubDate>Tue, 08 Dec 2026 21:23:37 +0000</pubDate>
  <description>Texto.</description>
</item>
<item>
  <title>Short summary, long body</title>
  <link>https://ecfr.eu/article/b1/</link>
  <pubDate>Tue, 08 Dec 2026 16:42:36 +0000</pubDate>
  <description>Short.</description>
  <content:encoded><![CDATA[<p>The coalition talks in Saxony-Anhalt could reshape how Berlin approaches the next federal election. Analysts warn that the shift would be felt across Europe.</p>]]></content:encoded>
</item>
</channel></rss>`;

describe("연구기관 RSS 읽기", () => {
  it("제목·링크·날짜가 있는 글만 읽고, 번역판과 날짜 없는 글은 거른다", () => {
    const items = parseFeed(XML, SRC);
    expect(items.map((i) => i.url)).toEqual(["https://www.atlanticcouncil.org/blogs/a1/", "https://ecfr.eu/article/b1/"]);
    expect(items[0]!.title).toBe("NATO allies debate a new defense spending pledge & summit plans");
  });

  it("요약에서 태그와 「appeared first on」 군더더기를 걷어 낸다", () => {
    const [first] = parseFeed(XML, SRC);
    expect(first!.excerpt).toBe(
      "Allies are weighing a higher defense spending target ahead of the next summit in Ankara. Several capitals say the pledge must come with credible delivery plans.",
    );
    expect(cleanExcerpt("Good sentence here that is long enough to count. Read more")).toBe("Good sentence here that is long enough to count.");
  });

  it("요약이 너무 짧으면 content:encoded 앞부분을 쓴다", () => {
    const items = parseFeed(XML, SRC);
    expect(items[1]!.excerpt).toContain("coalition talks in Saxony-Anhalt");
  });

  it("두 가지 날짜 형식을 읽는다", () => {
    expect(parseFeedDate("Tue, 08 Dec 2026 21:23:37 +0000")).toBe("2026-12-08T21:23:37.000Z");
    expect(parseFeedDate("Monday, December 7, 2026 - 13:59")).toBe("2026-12-07T13:59:00.000Z");
    expect(parseFeedDate("garbage")).toBe("");
  });

  it("이중으로 이스케이프된 태그도 걷는다", () => {
    expect(plainText("&lt;p&gt;Hello &amp;amp; world&lt;/p&gt;")).toBe("Hello & world");
  });
});

describe("인용", () => {
  const [item] = parseFeed(XML, SRC);

  it("요약의 문장을 그대로 따오고 짧은 문장·말줄임 문장은 뺀다", () => {
    const quotes = extractQuotes(item!);
    expect(quotes).toEqual([
      "Allies are weighing a higher defense spending target ahead of the next summit in Ankara.",
      "Several capitals say the pledge must come with credible delivery plans.",
    ]);
    expect(extractQuotes({ ...item!, excerpt: "Too short. This sentence is long enough to quote but it ends with an ellipsis…" })).toEqual([]);
  });

  it("따온 문장은 검증을 통과하고 지어낸 문장·고친 문장은 거절한다", () => {
    const [quote] = extractQuotes(item!);
    expect(verifyQuote(quote!, item!)).toBe(true);
    expect(verifyQuote("Allies are weighing a lower defense spending target ahead of the next summit in Ankara.", item!)).toBe(false);
    expect(verifyQuote("The alliance has secretly agreed to double its defense budget by next year, officials say.", item!)).toBe(false);
    expect(verifyQuote("Too short.", item!)).toBe(false);
  });

  it("공백만 달라도 같은 문장으로 본다", () => {
    const [quote] = extractQuotes(item!);
    expect(verifyQuote(quote!.replace(/ /g, "  "), item!)).toBe(true);
  });

  it("본문 인용절과 주석 한 줄을 만든다", () => {
    const [quote] = extractQuotes(item!);
    const citation = { ...toCitation(item!, quote!), n: 1 };
    expect(renderQuote(citation)).toBe(`“${quote}” [1]`);
    expect(renderFootnote(citation)).toBe(
      "[1] Atlantic Council, “NATO allies debate a new defense spending pledge & summit plans”, 2026-12-08. https://www.atlanticcouncil.org/blogs/a1/",
    );
  });
});

describe("긴 요약", () => {
  it("전문을 통째로 싣는 피드의 요약은 앞부분만 둔다", () => {
    const long = "This is a long sentence about regional security and the balance of power in Asia today. ".repeat(200);
    const xml = `<rss><channel><item><title>Long</title><link>https://x.org/a</link><pubDate>Tue, 08 Dec 2026 21:23:37 +0000</pubDate><description>${long}</description></item></channel></rss>`;
    const [item] = parseFeed(xml, SRC);
    expect(item!.excerpt.length).toBeLessThanOrEqual(3000);
  });
});

describe("분야 나누기", () => {
  it("낱말이 충분히 겹칠 때만 분야를 붙인다", () => {
    const [item] = parseFeed(XML, SRC);
    expect(classifyItem(item!)).toContain("diplomacy");
    expect(classifyItem({ title: "A quiet week", excerpt: "Nothing much happened in general terms this week." })).toEqual([]);
  });

  it("핵 글은 핵·군비통제로, 해운 글은 해양 쪽으로 간다", () => {
    expect(classifyItem({ title: "New START expiry and the future of nuclear arms control", excerpt: "Warheads and deterrence dominate the debate." })[0]).toBe("nuclear");
    expect(classifyItem({ title: "Red Sea shipping attacks continue", excerpt: "Maritime insurers adjust as shipping lanes shift." })).toContain("domains");
  });

  it("문장 첫머리 대문자 낱말도 찾는다", () => {
    expect(classifyItem({ title: "Naval escorts in the Red Sea", excerpt: "Shipping lanes remain contested." })).toContain("domains");
  });

  it("한 글에 분야는 최대 두 개", () => {
    const many = classifyItem({
      title: "Sanctions, missiles, nuclear talks and elections in a wartime summit",
      excerpt: "Troops, drones, treaty, tariff and parliament all feature in the nuclear and arms control summit.",
    });
    expect(many.length).toBeLessThanOrEqual(2);
  });
});

describe("피드 목록", () => {
  it("직접 확인하지 못한 피드는 38 North·아산·ISW 셋뿐이다", () => {
    expect(DEEP_REPORT_FEEDS.filter((f) => f.verifiedAt === null).map((f) => f.id).sort()).toEqual(["38north", "asan", "isw"]);
  });

  it("직접 확인한 날짜가 있는 피드만 두고 주소가 겹치지 않는다", () => {
    expect(DEEP_REPORT_FEEDS.length).toBeGreaterThanOrEqual(20);
    expect(new Set(DEEP_REPORT_FEEDS.map((f) => f.url)).size).toBe(DEEP_REPORT_FEEDS.length);
    for (const f of DEEP_REPORT_FEEDS) {
      expect(f.url.startsWith("https://")).toBe(true);
      if (f.verifiedAt !== null) expect(f.verifiedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });
});
