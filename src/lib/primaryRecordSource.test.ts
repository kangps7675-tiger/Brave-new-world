import { describe, expect, it } from "vitest";
import {
  classifyPrimaryRecordUrl,
  isPrimaryRecordUrl,
  PRIMARY_RECORD_PUBLIC_LABEL,
  PRIMARY_RECORD_STAMP_EN,
  PRIMARY_RECORD_STAMP_KO,
} from "./primaryRecordSource";
import { CRINK_DIPLOMACY_CARDS, CRINK_WATCH_CARDS } from "@/data/crinkWatch";
import { ESPIONAGE_CARDS } from "@/data/espionageBlocs";

describe("PRIMARY RECORD · VERIFIED OSINT 스탬프 문구", () => {
  it("영문·한국어 문구와 공개 원문 표기를 한 곳에서 쓴다", () => {
    expect(PRIMARY_RECORD_STAMP_EN).toBe("PRIMARY RECORD · VERIFIED OSINT");
    expect(PRIMARY_RECORD_STAMP_KO).toBe("1차 공식 원문 · 검증 출처");
    expect(PRIMARY_RECORD_PUBLIC_LABEL.en).toBe("PUBLIC RECORD");
    expect(PRIMARY_RECORD_PUBLIC_LABEL.ko).toBe("공개 원문");
  });
});

describe("공식 1차 원문 호스트 판별", () => {
  it("미국 연방 기관·군·국제기구 공식 주소를 통과시킨다", () => {
    expect(classifyPrimaryRecordUrl("https://www.justice.gov/opa/pr/x")).toMatchObject({
      authority: "government",
      issuer: "U.S. Department of Justice",
      host: "justice.gov",
    });
    expect(classifyPrimaryRecordUrl("https://www.cisa.gov/news-events/cybersecurity-advisories/aa26-113a")).toMatchObject({
      authority: "government",
      issuer: "CISA",
    });
    expect(classifyPrimaryRecordUrl("https://ofac.treasury.gov/recent-actions/20261217")).toMatchObject({
      authority: "government",
      issuer: "U.S. Treasury OFAC",
    });
    expect(classifyPrimaryRecordUrl("https://www.federalregister.gov/documents/2026/12/18/2026-1/x")).toMatchObject({
      authority: "government",
      issuer: "Federal Register",
    });
    expect(classifyPrimaryRecordUrl("https://www.sec.gov/Archives/edgar/data/1/2/3.htm")).toMatchObject({
      authority: "government",
      issuer: "U.S. Securities and Exchange Commission",
    });
    expect(classifyPrimaryRecordUrl("https://www.war.gov/News/Contracts/")).toMatchObject({ authority: "government" });
    expect(classifyPrimaryRecordUrl("https://press.un.org/en/2026/sc1.doc.htm")).toMatchObject({
      authority: "organization",
      issuer: "UN",
    });
    expect(classifyPrimaryRecordUrl("https://www.iaea.org/newscenter/focus/iran")).toMatchObject({
      authority: "organization",
      issuer: "IAEA",
    });
    expect(classifyPrimaryRecordUrl("https://www.nato.int/")).toMatchObject({ authority: "organization", issuer: "NATO" });
    expect(classifyPrimaryRecordUrl("https://www.pacom.mil/")).toMatchObject({
      authority: "military",
      issuer: "U.S. Indo-Pacific Command",
    });
    expect(classifyPrimaryRecordUrl("https://eng.mil.ru/")).toMatchObject({
      authority: "military",
      issuer: "Russian Ministry of Defence",
    });
  });

  it("다른 나라 정부·검찰·경찰 주소와 officialSites 규칙 밖 국제기구를 통과시킨다", () => {
    expect(classifyPrimaryRecordUrl("https://www.bnd.bund.de/DE/Service/Presse/presse_node.html")).toMatchObject({
      authority: "government",
      issuer: "BND",
    });
    expect(classifyPrimaryRecordUrl("https://www.generalbundesanwalt.de/SharedDocs/Pressemitteilungen/DE/2026/a.html")).toMatchObject({
      authority: "government",
      issuer: "German Federal Prosecutor",
    });
    expect(classifyPrimaryRecordUrl("https://www.mi5.gov.uk/x")).toMatchObject({ authority: "government", issuer: "MI5" });
    expect(classifyPrimaryRecordUrl("https://www.cps.gov.uk/national-news/x")).toMatchObject({ authority: "government" });
    expect(classifyPrimaryRecordUrl("https://news.met.police.uk/news/x-516245")).toMatchObject({
      authority: "government",
      issuer: "Metropolitan Police",
    });
    expect(classifyPrimaryRecordUrl("https://www.ctbto.org/")).toMatchObject({ authority: "organization", issuer: "CTBTO" });
    expect(classifyPrimaryRecordUrl("https://portwatch.imf.org/")).toMatchObject({ authority: "organization", issuer: "IMF PortWatch" });
    expect(classifyPrimaryRecordUrl("https://www.ukmto.org/")).toMatchObject({ authority: "military", issuer: "UKMTO" });
    expect(classifyPrimaryRecordUrl("https://www.mnd.gov.tw/eng/")).toMatchObject({ authority: "government" });
    expect(classifyPrimaryRecordUrl("https://www.fmprc.gov.cn/eng/")).toMatchObject({ authority: "government" });
    expect(classifyPrimaryRecordUrl("http://en.kremlin.ru/")).toMatchObject({ authority: "government", issuer: "Kremlin" });
  });

  it("싱크탱크 공식 발표 호스트를 think-tank로 통과시킨다", () => {
    expect(classifyPrimaryRecordUrl("https://missilethreat.csis.org/country/dprk/")).toMatchObject({
      authority: "think-tank",
      issuer: "CSIS Missile Threat",
    });
    expect(classifyPrimaryRecordUrl("https://www.38north.org/")).toMatchObject({ authority: "think-tank", issuer: "38 North" });
    expect(classifyPrimaryRecordUrl("https://www.chathamhouse.org/")).toMatchObject({ authority: "think-tank" });
    expect(classifyPrimaryRecordUrl("https://www.rusi.org/")).toMatchObject({ authority: "think-tank", issuer: "RUSI" });
    expect(classifyPrimaryRecordUrl("https://www.crisisgroup.org/")).toMatchObject({ authority: "think-tank" });
    expect(classifyPrimaryRecordUrl("https://carnegieendowment.org/russia-eurasia/")).toMatchObject({ authority: "think-tank" });
    expect(classifyPrimaryRecordUrl("https://agsi.org/analysis/x/")).toMatchObject({ authority: "think-tank", issuer: "AGSI" });
  });

  it("일반 언론·통신·커뮤니티·기업·행사 사이트에는 배지를 달지 않는다", () => {
    for (const url of [
      "https://www.bbc.co.uk/news/articles/x",
      "https://www.france24.com/en/middle-east/x",
      "https://www.tagesschau.de/inland/x.html",
      "https://www.france24.com/",
      "https://aa.com.tr/en/turkiye/x",
      "https://tass.com/world/2092481",
      "https://www.news.cn/20240419/x/c.html",
      "https://www.yna.co.kr/view/x",
      "https://en.wikipedia.org/wiki/Nyongbyon",
      "https://www.wikidata.org/wiki/Q377158",
      "https://commons.wikimedia.org/wiki/File:X.jpg",
      "https://en.wikipedia.org/wiki/x",
      "https://radar.cloudflare.com/traffic/tw",
      "https://www.spacechina.com/",
      "https://thebulletin.org/nuclear-notebook/",
      "https://www.asml.com/en",
      "https://www.afd.de/",
      "https://brics-russia2024.ru/en/",
      "https://www.wam.ae/en/article/x",
      "https://qna.org.qa/en/news/x",
    ]) {
      expect(classifyPrimaryRecordUrl(url), url).toBeNull();
    }
  });

  it("주소가 아니거나 비었거나 정부 도메인인 척하는 호스트는 거절한다", () => {
    for (const bad of [
      "",
      "   ",
      "not a url",
      "/relative/path",
      "javascript:alert(1)",
      "data:text/html,hi",
      "https://justice.gov.evil.com/pr/x",
      "https://gov.example.com/x",
      "https://evil-gov.co.uk/x",
      "https://gov.co.uk/x",
    ]) {
      expect(classifyPrimaryRecordUrl(bad), bad).toBeNull();
      expect(isPrimaryRecordUrl(bad), bad).toBe(false);
    }
    expect(isPrimaryRecordUrl("https://www.justice.gov/opa/pr/x")).toBe(true);
  });

  it("상황실 「1차 원문 근거」 — 공식 호스트에만 표시하고 Wikipedia·Wikimedia·언론은 뺀다", () => {
    const all = [...CRINK_WATCH_CARDS, ...CRINK_DIPLOMACY_CARDS].flatMap((card) => card.primarySources);
    expect(all.length).toBeGreaterThan(20);
    expect(classifyPrimaryRecordUrl("https://www.iaea.org/newscenter/focus/iran")).not.toBeNull();
    expect(classifyPrimaryRecordUrl("https://www.eia.gov/international/analysis/country/IRN")).not.toBeNull();
    expect(classifyPrimaryRecordUrl("https://www.whitehouse.gov/")).not.toBeNull();
    expect(classifyPrimaryRecordUrl("https://www.consilium.europa.eu/en/policies/sanctions/")).not.toBeNull();
    expect(classifyPrimaryRecordUrl("https://www.unikorea.go.kr/")).not.toBeNull();
    expect(classifyPrimaryRecordUrl("https://en.wikipedia.org/wiki/Nyongbyon_Nuclear_Scientific_Research_Center")).toBeNull();
    expect(classifyPrimaryRecordUrl("https://commons.wikimedia.org/wiki/File:X.jpg")).toBeNull();
    expect(classifyPrimaryRecordUrl("https://www.wikidata.org/wiki/Q377158")).toBeNull();
    expect(classifyPrimaryRecordUrl("https://radar.cloudflare.com/traffic/tw")).toBeNull();
  });

  it("첩보전 「공개 1차 근거」 — 검찰·기관 보도자료는 통과하고 BBC·통신·현지 매체는 빠진다", () => {
    const all = ESPIONAGE_CARDS.flatMap((card) => card.sources);
    expect(all.some((s) => s.url.includes("justice.gov") && classifyPrimaryRecordUrl(s.url) !== null)).toBe(true);
    expect(all.some((s) => s.url.includes("cisa.gov") && classifyPrimaryRecordUrl(s.url) !== null)).toBe(true);
    expect(all.some((s) => s.url.includes("mi5.gov.uk") && classifyPrimaryRecordUrl(s.url) !== null)).toBe(true);
    expect(all.some((s) => s.url.includes("generalbundesanwalt.de") && classifyPrimaryRecordUrl(s.url) !== null)).toBe(true);
    for (const mediaHost of ["bbc.co.uk", "france24.com", "aa.com.tr", "tass.com", "news.cn", "wam.ae", "qna.org.qa", "wikipedia.org", "unn.ua", "dohanews.co"]) {
      const hit = all.filter((s) => new URL(s.url).hostname.endsWith(mediaHost));
      expect(hit.length, mediaHost).toBeGreaterThan(0);
      for (const s of hit) expect(classifyPrimaryRecordUrl(s.url), s.url).toBeNull();
    }
  });
});
