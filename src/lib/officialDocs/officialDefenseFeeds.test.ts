import { describe, expect, it } from "vitest";
import feedsJson from "@/data/officialFeeds.json";
import listPagesJson from "@/data/officialListPages.json";
import { isValidIssuerId } from "@/data/officialDocs";
import { docIssuerName } from "@/lib/officialDocs/issuerDisplay";
import { classifyPrimaryRecordUrl } from "@/lib/primaryRecordSource";
import { rowsFromOfficialFeed, type OfficialDocFeedSource } from "@/lib/officialDocs/ingestRows";

type FeedRow = { issuerId: string; url: string; label: string; filter?: string; page?: boolean; format?: string };

const feeds = feedsJson as FeedRow[];
const listPages = listPagesJson as FeedRow[];
const ourFeeds = feeds.filter((f) => f.filter === "defense-ops" || f.filter === "spokesperson");

const REQUIRED_FEED_URLS = [
  "https://www.mod.go.jp/j/rss/update.xml",
  "https://www.mod.go.jp/j/rss/news.xml",
  "https://www.mnd.gov.tw/RSS",
  "https://www.mnd.go.kr/bbs/mnd/13000005/rssList.do?row=50",
  "https://www.bmvg.de/service/rss/de/17680/feed",
  "https://www.bundeswehr.de/service/rss/de/517054/feed",
  "https://www.regjeringen.no/en/rss/Rss/2581966/?documentType=aktuelt&owner=380",
  "https://www.regjeringen.no/no/rss/Rss/2581966/?documentType=aktuelt&owner=380",
  "https://www.kaitseministeerium.ee/en/rss-feeds/rss.xml",
  "https://mil.ee/en/rss/",
  "https://www.defensa.gob.es/comun/rssChannel/rssNotasPrensa.xml",
  "https://www.kantei.go.jp/index-jnews.rdf",
  "https://unikorea.go.kr/web/unikorea/rss/bbs_0000000000000004",
  "https://unikorea.go.kr/web/unikorea/rss/bbs_0000000000000164",
  "https://en.mofa.gov.tw/OpenData.aspx?SN=3273AA376FB01416",
  "https://en.mofa.gov.tw/OpenData.aspx?SN=E57623EED610E7DF",
  "https://en.mofa.gov.tw/OpenData.aspx?SN=07564A7F01D47BAD",
];

const REQUIRED_LIST_URLS = [
  "https://www.gov.pl/web/obrona-narodowa/aktualnosci5",
  "https://www.nato.int/content/nato/en/news-and-events/articles/news/jcr:content/root/container/general_search.search.json?searchText=&searchType=wcm&sortBy=dateDesc&pageSize=25&page=1",
  "http://www.mod.gov.cn/gfbw/qwfb/index.html",
  "https://www.mfa.gov.cn/web/wjdt_674879/gjldrhd_674881/",
  "https://www.mod.gov.lv/lv/zinas",
  "https://www.mapn.ro/cpresa/",
  "https://www.defensie.nl/nieuws",
];

describe("주요국 국방부·대변인 공식 소스 목록", () => {
  it("defense-ops·spokesperson 피드는 라벨·발행처·필터 값이 유효하고 https 다", () => {
    expect(ourFeeds.length).toBeGreaterThanOrEqual(REQUIRED_FEED_URLS.length);
    for (const f of ourFeeds) {
      expect(f.url.startsWith("https://"), f.url).toBe(true);
      expect(() => new URL(f.url)).not.toThrow();
      expect(f.label.trim().length, f.url).toBeGreaterThan(0);
      expect(isValidIssuerId(f.issuerId), `${f.issuerId} ${f.url}`).toBe(true);
      expect(["defense-ops", "spokesperson"], f.url).toContain(f.filter);
    }
  });

  it("검증한 필터 피드 주소가 모두 들어가고 공개 소스 주소가 겹치지 않는다", () => {
    const urls = new Set(feeds.map((f) => f.url));
    for (const url of REQUIRED_FEED_URLS) expect(urls.has(url), url).toBe(true);
    const flat = [...feeds, ...listPages].map((f) => f.url);
    expect(new Set(flat).size).toBe(flat.length);
  });

  it("목록 페이지 소스도 검증한 주소가 모두 들어가고 발행처가 유효하다", () => {
    const byUrl = new Map(listPages.map((f) => [f.url, f]));
    for (const url of REQUIRED_LIST_URLS) {
      const row = byUrl.get(url);
      expect(row, url).toBeTruthy();
      expect(isValidIssuerId(row!.issuerId)).toBe(true);
      expect(row!.label.trim().length).toBeGreaterThan(0);
    }
    expect(byUrl.get("https://www.gov.pl/web/obrona-narodowa/aktualnosci5")?.filter).toBe("defense-ops");
    expect(byUrl.get("https://www.mfa.gov.cn/web/wjdt_674879/gjldrhd_674881/")?.filter).toBe("spokesperson");
    // 나머지 주요국·러시아·중국 국방부 목록은 방어부 작전 필터를 쓴다
    for (const url of REQUIRED_LIST_URLS.filter((u) => !u.includes("mfa.gov.cn/web/"))) {
      expect(byUrl.get(url)?.filter, url).toBe("defense-ops");
    }
  });
});

describe("주요국 국방부·대변인 기관 표시명", () => {
  it("원문 주소로 기관 이름을 부른다", () => {
    expect(docIssuerName({ issuerId: "kr", agency: "", url: "https://www.mnd.go.kr/bbs/mnd/1/x" }, "ko")).toBe("대한민국 국방부");
    expect(docIssuerName({ issuerId: "kr", agency: "", url: "https://www.jcs.mil.kr/jcs2/4752/x" }, "ko")).toBe("대한민국 합동참모본부");
    expect(docIssuerName({ issuerId: "jp", agency: "", url: "https://www.mod.go.jp/j/press/news/x.html" }, "ko")).toBe("일본 방위성·통합막료감부");
    expect(docIssuerName({ issuerId: "tw", agency: "", url: "https://www.mnd.gov.tw/publication/1" }, "ko")).toBe("대만 국방부");
    expect(docIssuerName({ issuerId: "de", agency: "", url: "https://www.bmvg.de/de/presse/x" }, "ko")).toBe("독일 연방 국방부");
    expect(docIssuerName({ issuerId: "de", agency: "", url: "https://www.bundeswehr.de/de/meldungen/x" }, "en")).toBe(
      "German Armed Forces (Bundeswehr)",
    );
    expect(docIssuerName({ issuerId: "es", agency: "", url: "https://www.defensa.gob.es/gabinete/notasPrensa/2026/12/x.html" }, "ko")).toBe(
      "스페인 국방부",
    );
    expect(docIssuerName({ issuerId: "no", agency: "", url: "https://www.regjeringen.no/en/whats-new/x/id1" }, "ko")).toBe("노르웨이 정부");
    expect(docIssuerName({ issuerId: "ee", agency: "", url: "https://kaitseministeerium.ee/en/news/x" }, "ko")).toBe("에스토니아 국방부");
    expect(docIssuerName({ issuerId: "ee", agency: "", url: "https://mil.ee/en/news/x/" }, "en")).toBe("Estonian Defence Forces");
    expect(docIssuerName({ issuerId: "jp", agency: "", url: "https://www.kantei.go.jp/jp/105/statement/2026/1218kaiken.html" }, "ko")).toBe(
      "일본 총리관저·내각관방",
    );
    expect(docIssuerName({ issuerId: "kr", agency: "", url: "https://unikorea.go.kr/web/unikorea/bbs/bbs_0000000000000004/1" }, "ko")).toBe(
      "대한민국 통일부",
    );
    expect(docIssuerName({ issuerId: "tw", agency: "", url: "https://en.mofa.gov.tw/News_Content.aspx?n=1329&s=1" }, "ko")).toBe("대만 외교부");
    expect(docIssuerName({ issuerId: "pl", agency: "", url: "https://www.gov.pl/web/obrona-narodowa/x" }, "ko")).toBe("폴란드 국방부");
    expect(docIssuerName({ issuerId: "pl", agency: "", url: "https://www.gov.pl/web/diplomacy/x" }, "ko")).not.toBe("폴란드 국방부");
    expect(docIssuerName({ issuerId: "kp", agency: "", url: "http://www.kcna.kp/en/article/detail/abc" }, "ko")).toBe("조선중앙통신(KCNA)");
    expect(docIssuerName({ issuerId: "ru", agency: "", url: "https://tass.com/defense/1" }, "ko")).toBe("타스 통신(국영)");
    expect(docIssuerName({ issuerId: "ru", agency: "", url: "http://kremlin.ru/events/president/news/1" }, "ko")).toBe("크렘린(러시아 대통령실)");
    expect(docIssuerName({ issuerId: "cn", agency: "", url: "http://www.mod.gov.cn/gfbw/qwfb/1.html" }, "ko")).toBe("중국 국방부");
    expect(docIssuerName({ issuerId: "cn", agency: "", url: "https://www.mfa.gov.cn/web/x" }, "ko")).toBe("중국 외교부");
    expect(docIssuerName({ issuerId: "ir", agency: "", url: "https://en.mfa.ir/portal/newsview/1" }, "ko")).toBe("이란 외무부");
    expect(docIssuerName({ issuerId: "ro", agency: "", url: "https://www.mapn.ro/cpresa/1" }, "ko")).toBe("루마니아 국방부");
    expect(docIssuerName({ issuerId: "nl", agency: "", url: "https://www.defensie.nl/nieuws/1" }, "ko")).toBe("네덜란드 국방부");
    expect(docIssuerName({ issuerId: "nato", agency: "", url: "https://www.nato.int/en/news-and-events/articles/news/1" }, "ko")).toBe("나토");
    expect(docIssuerName({ issuerId: "in", agency: "", url: "https://www.mod.gov.in/x" }, "en")).toBe("Ministry of Defence of India");
  });

  it("국방부·군·대변인 주소가 1차 공식 원문으로 분류된다", () => {
    const cases: Array<[string, "government" | "military" | "organization"]> = [
      ["https://www.mnd.go.kr/bbs/mnd/1/x", "government"],
      ["https://www.jcs.mil.kr/jcs2/4752/x", "military"],
      ["https://www.mod.go.jp/j/press/news/x.html", "government"],
      ["https://www.mnd.gov.tw/publication/1", "government"],
      ["https://www.bmvg.de/de/presse/x", "government"],
      ["https://www.bundeswehr.de/de/meldungen/x", "government"],
      ["https://www.defensa.gob.es/gabinete/x.html", "government"],
      ["https://www.regjeringen.no/en/whats-new/x/id1", "government"],
      ["https://kaitseministeerium.ee/en/news/x", "government"],
      ["https://mil.ee/en/news/x/", "military"],
      ["https://www.kantei.go.jp/jp/105/statement/x.html", "government"],
      ["https://unikorea.go.kr/web/unikorea/bbs/1", "government"],
      ["https://en.mofa.gov.tw/News_Content.aspx?n=1329&s=1", "government"],
      ["https://www.mod.gov.in/x", "government"],
      ["https://www.mod.gov.lv/lv/zinas/x", "government"],
      ["https://www.mod.mil.gr/x", "military"],
      ["https://www.mapn.ro/cpresa/1", "government"],
      ["https://www.defensie.nl/nieuws/1", "government"],
      ["https://www.forsvarsmakten.se/aktuellt/nyheter/1", "government"],
      ["http://www.kcna.kp/en/article/detail/1", "government"],
      ["http://www.mod.gov.cn/gfbw/qwfb/1.html", "government"],
      ["https://www.mfa.gov.cn/web/x", "government"],
      ["http://kremlin.ru/events/president/news/1", "government"],
      ["https://www.nato.int/en/news-and-events/articles/news/1", "organization"],
      ["https://www.gov.pl/web/obrona-narodowa/x", "government"],
    ];
    for (const [url, authority] of cases) {
      const rec = classifyPrimaryRecordUrl(url);
      expect(rec, url).not.toBeNull();
      expect(rec?.authority, url).toBe(authority);
      expect(rec?.issuer.length, url).toBeGreaterThan(2);
    }
  });
});

describe("국방부 필터를 건 피드의 저장 행", () => {
  const source: OfficialDocFeedSource = {
    issuerId: "de",
    url: "https://www.bundeswehr.de/service/rss/de/517054/feed",
    label: "독일 연방군(Bundeswehr) 소식",
    filter: "defense-ops",
  };
  const xml = `<rss><channel>
    <item><title>Bundeswehr verlegt Truppen und übt Manöver in der Ostsee</title>
      <link>https://www.bundeswehr.de/de/meldungen/a</link><pubDate>Fri, 18 Dec 2026 10:00:00 GMT</pubDate>
      <description>Truppenübung an der Ostsee.</description>
      <enclosure url="https://www.bundeswehr.de/img/a.jpg" type="image/jpeg"/></item>
    <item><title>Gemeindetag des Zentralrats: Pistorius erinnert an Verantwortung</title>
      <link>https://www.bundeswehr.de/de/meldungen/b</link><pubDate>Fri, 18 Dec 2026 11:00:00 GMT</pubDate></item>
    <item><title>Marine übt Manöver in der Ostsee mit neuen Drohnen</title>
      <link>https://www.bundeswehr.de/de/meldungen/c</link><pubDate>Fri, 18 Dec 2026 12:00:00 GMT</pubDate>
      <media:content url="https://www.bundeswehr.de/v/raketen.mp4" type="video/mp4"/>
      <media:thumbnail url="https://www.bundeswehr.de/v/raketen.jpg"/></item>
  </channel></rss>`;

  it("작전 항목만 남기고 보도자료를 성명 무게로 올리며 공식 미디어를 붙인다", async () => {
    const rows = await rowsFromOfficialFeed(xml, source);
    expect(rows.map((r) => r.url)).toEqual([
      "https://www.bundeswehr.de/de/meldungen/a",
      "https://www.bundeswehr.de/de/meldungen/c",
    ]);
    expect(rows[0]).toMatchObject({
      kind: "statement",
      weight: "unilateral",
      media_url: "https://www.bundeswehr.de/img/a.jpg",
      media_type: "image",
    });
    expect(rows[1]).toMatchObject({
      media_url: "https://www.bundeswehr.de/v/raketen.mp4",
      media_type: "video",
      media_thumb_url: "https://www.bundeswehr.de/v/raketen.jpg",
    });
  });

  it("목록 페이지 소스에도 대변인 필터와 무게 승격이 적용된다", async () => {
    const html = `<html><body>
      <a href="./202612/t20261220_12083152.shtml">王毅会见吉尔吉斯斯坦外长库鲁巴耶夫（2026-12-20）</a>
      <a href="./202612/t20261219_12081001.shtml">外交部举办庆祝活动（2026-12-19）</a>
    </body></html>`;
    const rows = await rowsFromOfficialFeed(html, {
      issuerId: "cn",
      url: "https://www.mfa.gov.cn/web/wjdt_674879/gjldrhd_674881/",
      label: "중국 외교부 지도자 활동(중문)",
      filter: "spokesperson",
      page: true,
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      title: "王毅会见吉尔吉斯斯坦外长库鲁巴耶夫",
      url: "https://www.mfa.gov.cn/web/wjdt_674879/gjldrhd_674881/202612/t20261220_12083152.shtml",
      published_at: "2026-12-20",
      kind: "statement",
      weight: "unilateral",
    });
  });
});
