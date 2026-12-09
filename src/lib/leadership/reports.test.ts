import { describe, expect, it } from "vitest";
import { LEADERS } from "@/data/leadership";
import { parseCrsList, parseFeedDate, parseRss } from "./reportParse";
import { isLeadershipReport } from "./reportRelevance";
import { reportMentionsCountry, reportsForLeader } from "./reportMatch";
import { crsListUrl, crsProductUrl } from "./reportSources";
import type { LeadershipFeedItem } from "./types";

describe("보고서 수집", () => {
  it("RSS에서 제목·주소·날짜를 읽고 번역판 주소는 뺀다", () => {
    const xml = `<rss><channel>
      <item><title><![CDATA[Ukraine's new army chief &amp; the front]]></title><link>https://x.org/a</link><pubDate>Tue, 08 Dec 2026 18:55:50 +0000</pubDate></item>
      <item><title>Dos</title><link>https://x.org/es/b</link><pubDate>Tue, 08 Dec 2026 18:55:50 +0000</pubDate></item>
      <item><title>No date</title><link>https://x.org/c</link></item></channel></rss>`;
    const rows = parseRss(xml, { id: "atlantic-council", label: "Atlantic Council" });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ title: "Ukraine's new army chief & the front", url: "https://x.org/a", sourceId: "atlantic-council" });
  });

  it("Crisis Group식 날짜를 읽는다", () => {
    expect(parseFeedDate("Monday, December 7, 2026 - 13:59")).toBe("2026-12-07T13:59:00.000Z");
    expect(parseFeedDate("Jueves, Diciembre 3, 2026")).toBe("");
  });

  it("CRS 목록은 번호로 원문 주소를 만든다", () => {
    const rows = parseCrsList({ CRSReports: [{ id: "R49526", title: "U.S.-Cuba Policy", updateDate: "2026-12-02T00:00:00Z" }, { title: "번호 없음" }] }, { id: "crs", label: "CRS" });
    expect(rows).toHaveLength(1);
    expect(rows[0]!.url).toBe("https://www.congress.gov/crs-product/R49526");
  });

  it("CRS 목록 주소에는 열쇠가 들어가지 않는다", () => {
    const url = crsListUrl("2026-11-10T09:00:00Z");
    expect(url).toBe("https://api.congress.gov/v3/crsreport?format=json&limit=250&fromDateTime=2026-11-10T00%3A00%3A00Z");
    expect(url).not.toContain("api_key");
    expect(crsProductUrl("IF13067")).toBe("https://www.congress.gov/crs-product/IF13067");
  });
});

describe("조직·인물 동향 보고서 판별", () => {
  it("인사·지휘부를 다룬 제목은 남기고 일반 분석은 버린다", () => {
    expect(isLeadershipReport("Ukraine's new army chief helps stem the tide")).toBe(true);
    expect(isLeadershipReport("Kremlin reshuffle: who replaces the defense minister")).toBe(true);
    expect(isLeadershipReport("중국 군 수뇌부 교체의 의미")).toBe(true);
    expect(isLeadershipReport("Future Trajectories of Ransomware and Government Countermeasures")).toBe(false);
    expect(isLeadershipReport("Climate-Security Risks in the Kenya–Somalia Borderlands")).toBe(false);
  });
});

describe("보고서를 인물·나라에 잇기", () => {
  const rubio = LEADERS.find((row) => row.id === "rubio")!;
  const report = (id: string, title: string): LeadershipFeedItem => ({ id, kind: "report", title, url: `https://x/${id}`, source: "RUSI", at: "2026-12-08T00:00:00Z", sourceId: "rusi" });

  it("이름이 나온 보고서와 나라만 나온 보고서를 나눈다", () => {
    const rows = reportsForLeader(rubio, [report("1", "Rubio's State Department shake-up"), report("2", "American defense leadership after the budget deal"), report("3", "Russian generals purged")]);
    expect(rows.byName.map((r) => r.id)).toEqual(["1"]);
    expect(rows.byCountry.map((r) => r.id)).toEqual(["2"]);
  });

  it("나라 이름은 낱말 경계로 본다", () => {
    expect(reportMentionsCountry("Indiana governor replaced", "in")).toBe(false);
    expect(reportMentionsCountry("India's new army chief", "in")).toBe(true);
  });
});
