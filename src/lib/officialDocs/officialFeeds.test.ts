import { describe, expect, it } from "vitest";
import feedsJson from "@/data/officialFeeds.json";
import { isValidIssuerId, ORG_ISSUER_IDS } from "@/data/officialDocs";
import { docIssuerName } from "@/lib/officialDocs/issuerDisplay";
import { officialFeedSources } from "@/lib/officialDocs/ingestRows";
import { classifyPrimaryRecordUrl } from "@/lib/primaryRecordSource";

type FeedRow = {
  issuerId: string;
  url: string;
  label: string;
  format?: string;
  filter?: string;
  kind?: string;
};

const feeds = feedsJson as FeedRow[];
const FORMATS = new Set(["federal-register", "congress-bill"]);
const FILTERS = new Set(["security", "military-ops", "dod-contracts", "public-briefings", "defense-ops", "spokesperson"]);
const KINDS = new Set(["report", "briefing"]);

describe("officialFeeds.json 스키마", () => {
  it("모든 항목이 정해진 칸과 형식을 지킨다", () => {
    expect(feeds.length).toBeGreaterThanOrEqual(80);
    for (const f of feeds) {
      expect(isValidIssuerId(f.issuerId), f.label).toBe(true);
      expect(f.url, f.label).toMatch(/^https?:\/\//);
      expect(() => new URL(f.url), f.label).not.toThrow();
      expect(f.label.trim().length, f.url).toBeGreaterThan(0);
      if (f.format !== undefined) expect(FORMATS.has(f.format), `${f.label}: ${f.format}`).toBe(true);
      if (f.filter !== undefined) expect(FILTERS.has(f.filter), `${f.label}: ${f.filter}`).toBe(true);
      if (f.kind !== undefined) expect(KINDS.has(f.kind), `${f.label}: ${f.kind}`).toBe(true);
    }
  });

  it("주소가 겹치지 않고 수집원 목록과 같다", () => {
    const urls = feeds.map((f) => f.url);
    expect(new Set(urls).size).toBe(urls.length);
    const sources = officialFeedSources();
    expect(new Set(sources.map((s) => s.url)).size).toBe(sources.length);
    for (const f of feeds) {
      const hit = sources.find((s) => s.url === f.url);
      expect(hit, f.label).toBeTruthy();
      expect(hit).toMatchObject({ issuerId: f.issuerId, label: f.label });
    }
  });

  it("새로 넣은 의회·조사기관·유럽·국제기구 피드는 https이고, 연구·조사 피드는 report/briefing을 단다", () => {
    const byUrl = (part: string) => feeds.find((f) => f.url.includes(part));
    // 영국·독일·한국·일본 의회·조사기관
    expect(byUrl("bills.parliament.uk/rss/allbills.rss")).toMatchObject({ issuerId: "gb", filter: "security" });
    expect(byUrl("commonslibrary.parliament.uk/research-briefings/feed/")).toMatchObject({ issuerId: "gb", kind: "briefing" });
    expect(byUrl("bundestag.de/static/appdata/includes/rss/wissenschaftlichedienste.rss")).toMatchObject({ issuerId: "de", kind: "report" });
    expect(byUrl("assembly.go.kr/portal/rss/rss/meopenRss.do?brd_sctn=B2")).toMatchObject({ issuerId: "kr" });
    expect(byUrl("nabo.go.kr/rss/publications.do")).toMatchObject({ issuerId: "kr", kind: "report" });
    expect(byUrl("mod.go.jp/j/rss/news.xml")).toMatchObject({ issuerId: "jp" });
    expect(byUrl("ndl.go.jp/jp/diet/publication/rss/rss.xml")).toMatchObject({ issuerId: "jp", kind: "report" });
    // 미국 의회 보고서
    expect(byUrl("gao.gov/rss/reports.xml")).toMatchObject({ issuerId: "us", kind: "report" });
    expect(byUrl("cbo.gov/publications/all/rss.xml")).toMatchObject({ issuerId: "us", kind: "report" });
    // EU·유럽 국가
    expect(byUrl("consilium.europa.eu/en/rss/pressreleases.ashx")).toMatchObject({ issuerId: "eu" });
    expect(byUrl("eur-lex.europa.eu/EN/display-feed.rss?rssId=161")).toMatchObject({ issuerId: "eu" });
    expect(byUrl("exteriores.gob.es")).toMatchObject({ issuerId: "es" });
    expect(byUrl("governo.it/feed/rss")).toMatchObject({ issuerId: "it" });
    expect(byUrl("assemblee-nationale.fr/feeds/detail/ID_59047")).toMatchObject({ issuerId: "fr" });
    expect(byUrl("assemblee-nationale.fr/feeds/detail/ID_59046")).toMatchObject({ issuerId: "fr" });
    expect(byUrl("regeringen.se/Filter/RssFeed")).toMatchObject({ issuerId: "se" });
    expect(byUrl("regjeringen.no/en/rss/Rss/2581966")).toMatchObject({ issuerId: "no" });
    expect(byUrl("newsd.admin.ch/newsd/feeds/rss")).toMatchObject({ issuerId: "ch" });
    // 국제기구
    expect(byUrl("wto.org/library/rss/latest_news_e.xml")).toMatchObject({ issuerId: "wto" });
    expect(byUrl("bis.org/doclist/wppubls.rss")).toMatchObject({ issuerId: "bis", kind: "report" });
    expect(byUrl("api.oecd.org/webcms/search/rss")).toBeTruthy();
    expect(byUrl("opcw.org/rss.xml")).toMatchObject({ issuerId: "opcw" });
    expect(byUrl("iaea.org/feeds/publications")).toMatchObject({ issuerId: "iaea", kind: "report" });

    const added = feeds.filter((f) => f.url.startsWith("https://") && (f.filter === "security" || f.kind !== undefined));
    expect(added.length).toBeGreaterThanOrEqual(30);
    for (const f of added) expect(f.url.startsWith("https://"), f.label).toBe(true);
    for (const id of ORG_ISSUER_IDS) expect(isValidIssuerId(id)).toBe(true);
  });
});

describe("새 피드의 발행처 표시 이름과 1차 공식 원문 판별", () => {
  const cases: Array<[string, string, string]> = [
    ["https://bills.parliament.uk/rss/allbills.rss", "영국 의회 법안", "UK Parliament Bills"],
    ["https://commonslibrary.parliament.uk/research-briefings/feed/", "영국 하원 도서관", "House of Commons Library"],
    ["https://www.bundestag.de/static/appdata/includes/rss/pressemitteilungen.rss", "독일 연방의회", "German Bundestag"],
    ["https://www.assembly.go.kr/portal/rss/rss/meopenRss.do?brd_sctn=B2", "대한민국 국회", "National Assembly of the Republic of Korea"],
    ["https://www.nabo.go.kr/rss/publications.do", "국회예산정책처(NABO)", "National Assembly Budget Office (NABO)"],
    ["https://www.mod.go.jp/j/rss/news.xml", "일본 방위성·통합막료감부", "Japan Ministry of Defense / Joint Staff"],
    ["https://www.ndl.go.jp/jp/diet/publication/rss/rss.xml", "일본 국립국회도서관", "National Diet Library of Japan"],
    ["https://www.cbo.gov/publications/all/rss.xml", "미 의회예산처(CBO)", "Congressional Budget Office"],
    ["https://www.gao.gov/rss/reports.xml", "미 회계감사원(GAO)", "U.S. Government Accountability Office"],
    ["https://www.consilium.europa.eu/en/rss/pressreleases.ashx", "유럽연합 이사회", "Council of the European Union"],
    ["https://commission.europa.eu/node/2/rss_en", "유럽연합 집행위원회", "European Commission"],
    ["https://eur-lex.europa.eu/EN/display-feed.rss?rssId=161", "EUR-Lex(유럽연합 법령)", "EUR-Lex (European Union law)"],
    ["https://www.wto.org/library/rss/latest_news_e.xml", "세계무역기구(WTO)", "World Trade Organization"],
    ["https://api.oecd.org/webcms/search/rss?siteName=oecd", "경제협력개발기구(OECD)", "OECD"],
    ["https://www.bis.org/doclist/all_pressrels.rss", "국제결제은행(BIS)", "Bank for International Settlements"],
    ["https://www.opcw.org/rss.xml", "화학무기금지기구(OPCW)", "Organisation for the Prohibition of Chemical Weapons"],
    ["https://www.exteriores.gob.es/_layouts/15/MAEUEC.SP.PC.Components/RSSComunication.aspx", "스페인 외교부", "Spanish Ministry of Foreign Affairs"],
    ["https://www.lamoncloa.gob.es/Paginas/rss.aspx", "스페인 정부(라 몽클로아)", "Government of Spain (La Moncloa)"],
    ["https://www.governo.it/feed/rss", "이탈리아 총리실", "Italian Presidency of the Council of Ministers"],
    ["https://www2.assemblee-nationale.fr/feeds/detail/ID_59047/(type)/instance", "프랑스 국민의회", "French National Assembly"],
    ["https://www.regeringen.se/Filter/RssFeed?filterType=Taxonomy", "스웨덴 정부", "Government of Sweden"],
    ["https://www.regjeringen.no/en/rss/Rss/2581966/", "노르웨이 정부", "Government of Norway"],
    ["https://www.newsd.admin.ch/newsd/feeds/rss?lang=en&org-nr=1", "스위스 연방정부", "Swiss Federal Government"],
  ];

  it("국가 코드나 호스트가 아니라 기관 이름을 쓴다", () => {
    for (const [url, ko, en] of cases) {
      expect(docIssuerName({ issuerId: "", url }, "ko"), url).toBe(ko);
      expect(docIssuerName({ issuerId: "", url }, "en"), url).toBe(en);
    }
  });

  it("기구 이름에 '정부'를 붙이지 않는다", () => {
    expect(docIssuerName({ issuerId: "wto", agency: "", url: "" }, "ko")).toBe("세계무역기구(WTO)");
    expect(docIssuerName({ issuerId: "oecd", agency: "", url: "" }, "ko")).toBe("경제협력개발기구(OECD)");
    expect(docIssuerName({ issuerId: "bis", agency: "", url: "" }, "en")).toBe("Bank for International Settlements");
    expect(docIssuerName({ issuerId: "opcw", agency: "", url: "" }, "ko")).toBe("화학무기금지기구(OPCW)");
  });

  it("새 피드 발행처는 1차 공식 원문으로 판별된다", () => {
    for (const [url] of cases) {
      expect(classifyPrimaryRecordUrl(url), url).not.toBeNull();
    }
    expect(classifyPrimaryRecordUrl("https://www.wto.org/english/news_e/news26_e/x.htm")).toMatchObject({ authority: "organization", issuer: "World Trade Organization" });
    expect(classifyPrimaryRecordUrl("https://www.opcw.org/media-centre/news/2026/12/x")).toMatchObject({ authority: "organization", issuer: "OPCW" });
  });
});
