import { describe, expect, it } from "vitest";
import { LEADERS } from "@/data/leadership";
import { parseCrsDetail, parseCrsList, parseFeedDate } from "./reportParse";
import { countriesInTitle, isLeadershipReport } from "./reportRelevance";
import { reportMentionsCountry, reportsForLeader } from "./reportMatch";
import { crsDetailUrl, crsListUrl, crsProductUrl } from "./reportSources";
import type { LeadershipFeedItem } from "./types";

describe("보고서 수집", () => {
  it("날짜를 ISO로 바꾸고 못 읽으면 빈 문자열이다", () => {
    expect(parseFeedDate("2026-12-02T00:00:00Z")).toBe("2026-12-02T00:00:00.000Z");
    expect(parseFeedDate("어제")).toBe("");
  });

  it("CRS 상세에서 요약과 주제만 꺼낸다", () => {
    const detail = parseCrsDetail({ CRSReport: { summary: "<p>Iran&#39;s <b>leadership</b> succession</p>", topics: [{ topic: "Foreign Affairs" }, { topic: "Defense" }] } });
    expect(detail.summary).toContain("leadership");
    expect(detail.summary).not.toContain("<");
    expect(detail.topics).toEqual(["Foreign Affairs", "Defense"]);
    expect(parseCrsDetail(null)).toEqual({ summary: "", topics: [] });
  });

  it("CRS 목록은 번호로 원문 주소를 만든다", () => {
    const rows = parseCrsList({ CRSReports: [{ id: "R49526", title: "U.S.-Cuba Policy", updateDate: "2026-12-02T00:00:00Z" }, { title: "번호 없음" }] }, { id: "crs", label: "CRS" });
    expect(rows).toHaveLength(1);
    expect(rows[0]!.url).toBe("https://www.congress.gov/crs-product/R49526");
  });

  it("CRS 목록 주소에는 열쇠가 들어가지 않는다", () => {
    const url = crsListUrl("2026-11-10T09:00:00Z");
    expect(url).toBe("https://api.congress.gov/v3/crsreport?format=json&limit=250&fromDateTime=2026-11-10T00%3A00%3A00Z");
    expect(crsListUrl("2026-11-10T09:00:00Z", 250, 500)).toContain("offset=500");
    expect(crsDetailUrl("R49526")).toBe("https://api.congress.gov/v3/crsreport/R49526?format=json");
    expect(url).not.toContain("api_key");
    expect(crsProductUrl("IF13067")).toBe("https://www.congress.gov/crs-product/IF13067");
  });
});

describe("조직·인물 동향 보고서 판별", () => {
  it("요약에 인사·조직 낱말이 서로 다른 것으로 둘 이상일 때만 남긴다", () => {
    expect(isLeadershipReport("Iran: Politics", "Covers succession to the supreme leader and the leadership of the IRGC")).toBe(true);
    expect(isLeadershipReport("China's Military Reorganization", "Describes the Central Military Commission restructuring and command structure")).toBe(true);
    expect(isLeadershipReport("Iran: Gulf Security", "Covers sanctions and leadership statements")).toBe(false);
    expect(isLeadershipReport("Russia: Economy", "GDP, trade and energy exports")).toBe(false);
  });

  it("제목의 나라를 읽는다", () => {
    expect(countriesInTitle("China-Philippines Tensions")).toContain("cn");
    expect(countriesInTitle("Defense Primer: The NDAA Process")).toEqual([]);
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

describe("연구기관 글 판별", () => {
  it("나라 이름이나 인물 이름이 제목에 있고 인사 낱말이 둘 이상일 때만 남긴다", async () => {
    const { thinkTankRows } = await import("./thinkTankReports");
    const at = "2026-12-08T00:00:00.000Z";
    const base = { sourceId: "merics", source: "MERICS", at };
    const rows = thinkTankRows([
      { ...base, id: "1", title: "The PRC's Politburo reshuffle", url: "https://e.org/1", excerpt: "A reshuffle of the Politburo and Central Military Commission leadership." },
      { ...base, id: "2", title: "Xi Jinping consolidates control of the party", url: "https://e.org/2", excerpt: "A purge of the Central Military Commission and a leadership shake-up." },
      { ...base, id: "3", title: "Soybean trade", url: "https://e.org/3", excerpt: "A reshuffle and leadership change at the ministry." },
      { ...base, id: "4", title: "China chip export controls", url: "https://e.org/4", excerpt: "New controls on advanced semiconductors." },
    ]);
    expect(rows.map((r) => r.url)).toEqual(["https://e.org/1", "https://e.org/2"]);
    expect(rows.every((r) => r.origin === "think-tank")).toBe(true);
  });
});
