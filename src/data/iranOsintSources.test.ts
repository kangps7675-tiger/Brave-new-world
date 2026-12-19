import { describe, expect, it } from "vitest";
import { CRINK_SOURCES, crinkSourcesForHub, isCrinkBlockedImageHost } from "./crinkSourceRegistry";
import { ALL_NEWS_FEEDS } from "@/lib/news/feedCatalog";

describe("대이란 OSINT 소스·피드", () => {
  it("이란 허브에 핵·제재·사이버·해외 공작 소스가 등록돼 있다", () => {
    const ids = new Set(crinkSourcesForHub("IRN").map((s) => s.id));
    for (const id of [
      "iaea-iran",
      "centcom",
      "ofac-iran",
      "isw-iran",
      "isis-wisconsin",
      "iran-international",
      "irna-en",
      "tasnim-en",
      "critical-threats",
      "cisa-iran-cyber",
      "fbi-iran",
      "uk-iran-plots",
      "europol-iran",
    ]) {
      expect(ids.has(id), id).toBe(true);
    }
  });

  it("이란 인터내셔널 RSS는 실제 피드 주소(/en/feed)를 쓴다", () => {
    const row = CRINK_SOURCES.find((s) => s.id === "iran-international");
    expect(row?.feedUrl).toBe("https://www.iranintl.com/en/feed");
  });

  it("모든 신규 소스가 never-source-asset이고 상업 메모가 있다", () => {
    for (const id of ["iaea-iran", "centcom", "ofac-iran", "isw-iran", "irna-en", "tasnim-en", "cisa-iran-cyber"]) {
      const row = CRINK_SOURCES.find((s) => s.id === id)!;
      expect(row.imagePolicy, id).toBe("never-source-asset");
      expect(row.commercialNote.length, id).toBeGreaterThan(5);
    }
    expect(isCrinkBlockedImageHost("www.centcom.mil")).toBe(true);
    expect(isCrinkBlockedImageHost("www.iranintl.com")).toBe(true);
  });

  it("뉴스 카탈로그에 이란 OSINT 검색 피드와 RSS가 들어 있다", () => {
    const names = new Set(ALL_NEWS_FEEDS.map((f) => f.name));
    for (const name of [
      "IAEA · Iran",
      "CENTCOM · Iran",
      "Google News · OFAC Iran",
      "ISW · Iran Update",
      "CTP · Iran Update",
      "ISIS · Iran nuclear",
      "Iran International",
      "IRNA",
      "Tasnim · Iran",
      "CISA · Iran cyber",
      "FBI · Iran",
      "Google News · Iran Cyber Advisory",
      "Google News · Iran UK Covert Plots",
      "Google News · Iran Europe Plots",
      "Google News · Iran STS · Shandong",
      "Google News · OFAC Iran Tankers",
      "Google News · Iran Rial",
      "Google News · Iran Power · Gas Shortage",
      "Google News · Iran Protests",
      "Google News · Iran Strike Corridor NOTAM",
      "Google News · Iran Corridor Flight Diversions",
      "Google News · Shahed Parts Smuggling",
    ]) {
      expect(names.has(name), name).toBe(true);
    }
    const urls = ALL_NEWS_FEEDS.map((f) => f.url);
    expect(new Set(urls).size).toBe(urls.length);
  });
});
