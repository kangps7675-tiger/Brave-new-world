import { describe, expect, it } from "vitest";
import { appliedSourceRules, candidatesOfBody, officialFeedSources, rowsFromOfficialFeed } from "./ingestRows";
import { isValidIssuerId } from "@/data/officialDocs";

const RSS = `<rss><channel>
<item><title>Joint Statement on the Strait of Hormuz</title><link>https://example.gov/a</link><pubDate>Wed, 11 Nov 2026 10:00:00 GMT</pubDate><description>Ministers discussed Hormuz shipping.</description></item>
<item><title>Remarks by the Secretary at a press availability</title><link>https://example.gov/b</link><pubDate>Wed, 11 Nov 2026 11:00:00 GMT</pubDate></item>
</channel></rss>`;

/** press.un.org/en/rss.xml 실제 응답의 항목 모양(제목 비보도문 = 보도문). */
const UN_PRESS = `<?xml version="1.0" encoding="utf-8"?>
<rss xmlns:dc="http://purl.org/dc/elements/1.1/" version="2.0" xml:base="https://press.un.org/en">
  <channel>
    <title>UN Meetings Coverage and Press Releases</title>
    <link>https://press.un.org/en</link>
    <item>
      <title>As Conflict Involving Vital Waterways Expose Seafarers to Intolerable Risks, Speakers in Security Council Urge Protection Measures</title>
      <link>https://press.un.org/en/2026/sc16524.doc.htm</link>
      <description>  As conflict and lawlessness choke vital waterways, civilian seafarers are being killed, injured and stranded at sea.</description>
      <pubDate>Thu, 03 Dec 2026 18:02:43 -0500</pubDate>
      <dc:creator>United Nations</dc:creator>
      <guid isPermaLink="true">https://press.un.org/en/2026/sc16524.doc.htm</guid>
    </item>
    <item>
      <title>Daily Press Briefing by the Office of the Spokesperson for the Secretary-General</title>
      <link>https://press.un.org/en/2026/db261204.doc.htm</link>
      <pubDate>Fri, 04 Dec 2026 14:48:25 -0500</pubDate>
    </item>
  </channel>
</rss>`;

describe("officialDocsIngest", () => {
  it("공동성명만 남기고 발언은 버리며 지명 태그를 붙인다", async () => {
    const rows = await rowsFromOfficialFeed(RSS, { issuerId: "us", url: "https://example.gov/feed", label: "테스트" });
    expect(rows).toHaveLength(1);
    expect(rows[0].kind).toBe("joint-statement");
    expect(rows[0].tags).toBe("hormuz");
    expect(rows[0].published_at).toBe("2026-11-11");
    expect(rows[0].id).toHaveLength(20);
  });

  it("등록된 피드와 내장 피드를 합쳐 중복 없이 돌려준다", () => {
    const sources = officialFeedSources();
    expect(sources.length).toBeGreaterThanOrEqual(14);
    // 당사자 피드 목록 페이지 2건 + 주요국 국방부·외교부 목록 2건이 더해져 cn이 8개, 폴란드·나토·라트비아·네덜란드·루마니아가 더해졌다
    expect(sources.filter((s) => s.page).map((s) => s.issuerId).sort()).toEqual(["au", "cn", "cn", "cn", "cn", "cn", "cn", "cn", "cn", "fr", "fr", "imo", "in", "ir", "jp", "jp", "jp", "kr", "kr", "kr", "kr", "lv", "nato", "nato", "nl", "pk", "pl", "pl", "pl", "qa", "qa", "ro", "sa", "sa", "tw", "tw", "tw", "tw", "ua"]);
    expect(new Set(sources.map((s) => s.url)).size).toBe(sources.length);
  });

  it("안보리 보도와 IMO 보도브리핑을 수집원으로 갖는다", () => {
    const sources = officialFeedSources();
    const unsc = sources.find((s) => s.url === "https://press.un.org/en/rss.xml");
    expect(unsc?.issuerId).toBe("un");
    expect(unsc?.page).toBeUndefined();
    const imo = sources.find((s) => s.issuerId === "imo");
    expect(imo?.page).toBe(true);
    expect(imo?.url).toBe("https://www.imo.org/en/MediaCentre/PressBriefings/Pages/Default.aspx");
  });

  it("피드 주소는 절대 주소이고, 새로 넣은 유엔·IMO 는 https 다", () => {
    for (const source of officialFeedSources()) {
      expect(source.url).toMatch(/^https?:\/\//);
      expect(() => new URL(source.url)).not.toThrow();
      expect(source.label.trim().length).toBeGreaterThan(0);
      expect(isValidIssuerId(source.issuerId), source.label).toBe(true);
    }
    // 기존 피드 중 http 인 곳(크렘린·중국 국방부)은 사이트가 https 로 안 열린다. 새로 넣은 곳은 https 만 쓴다.
    const added = officialFeedSources().filter((s) => s.url.includes("press.un.org") || s.url.includes("imo.org"));
    expect(added.length).toBeGreaterThanOrEqual(2);
    for (const source of added) expect(source.url.startsWith("https://")).toBe(true);
  });

  it("유엔 프레스 안보리 보도문을 보도자료라도 버리지 않는다", async () => {
    const rows = await rowsFromOfficialFeed(UN_PRESS, {
      issuerId: "un",
      url: "https://press.un.org/en/rss.xml",
      label: "유엔 프레스 — 안보리 회의·보도자료(영문, UN Meetings Coverage)",
    });
    expect(rows.map((r) => r.url)).toContain("https://press.un.org/en/2026/sc16524.doc.htm");
    const sc = rows.find((r) => r.url === "https://press.un.org/en/2026/sc16524.doc.htm");
    expect(sc?.issuer_id).toBe("un");
    expect(sc?.published_at).toBe("2026-12-03");
  });

  it("filter를 건 피드는 관련 항목만 남기고 보도자료도 성명과 같은 무게로 둔다", async () => {
    const xml = `<rss><channel>
<item><title>Council adopts new sanctions package against Russia</title><link>https://example.eu/a</link><pubDate>Thu, 17 Dec 2026 10:00:00 GMT</pubDate></item>
<item><title>Weekly canteen menu for staff</title><link>https://example.eu/b</link><pubDate>Thu, 17 Dec 2026 11:00:00 GMT</pubDate></item>
</channel></rss>`;
    const source = { issuerId: "eu", url: "https://example.eu/rss", label: "테스트", filter: "security" as const };
    const rows = await rowsFromOfficialFeed(xml, source);
    expect(rows.map((r) => r.url)).toEqual(["https://example.eu/a"]);
    expect(rows[0].kind).toBe("statement");
    expect(rows[0].weight).toBe("unilateral");
  });

  it("kind를 고정한 피드는 조사 보고서·브리핑으로 분류한다", async () => {
    const xml = `<rss><channel>
<item><title>Defence budget outlook 2027</title><link>https://example.org/reports/1</link><pubDate>Thu, 17 Dec 2026 10:00:00 GMT</pubDate></item>
<item><title>Weekly canteen menu for staff</title><link>https://example.org/reports/2</link><pubDate>Thu, 17 Dec 2026 11:00:00 GMT</pubDate></item>
</channel></rss>`;
    const report = { issuerId: "oecd", url: "https://example.org/rss", label: "보고서", filter: "security" as const, kind: "report" as const };
    const rows = await rowsFromOfficialFeed(xml, report);
    expect(rows).toHaveLength(1);
    expect(rows[0].kind).toBe("report");
    const parsed = candidatesOfBody(xml, { issuerId: "gb", url: "https://example.org/rss", label: "브리핑" });
    expect(parsed).toHaveLength(2);
    expect(appliedSourceRules(parsed, { issuerId: "gb", url: "https://example.org/rss", label: "브리핑", kind: "briefing" })[0].kind).toBe("briefing");
  });
});
