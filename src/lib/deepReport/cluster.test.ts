import { describe, expect, it } from "vitest";
import { clusterItems, sameStory, significantTerms } from "./cluster";
import type { FeedItem } from "./feed";
import { DEEP_REPORT_FEEDS } from "./sources";
import { DEEP_REPORT_CATEGORIES } from "@/lib/deepReportCategories";

const at = "2026-12-08T10:00:00.000Z";
const mk = (sourceId: string, n: number, title: string, excerpt: string): FeedItem => ({
  id: `${sourceId}-${n}`,
  sourceId,
  source: sourceId,
  title,
  url: `https://example.org/${sourceId}/${n}`,
  at,
  excerpt,
});

const RED_SEA = [
  mk("csis", 1, "Red Sea shipping attacks and Houthi missile strikes on commercial vessels", "Houthi missile strikes on commercial vessels in the Red Sea have forced shipping companies to reroute around Africa. Insurers have raised war risk premiums sharply this quarter."),
  mk("lowy", 1, "Houthi attacks in the Red Sea reshape Indo-Pacific shipping routes", "Houthi missile strikes on commercial vessels in the Red Sea are pushing shipping companies to reroute, and Asian importers are bracing for higher costs. Insurers are charging higher war risk premiums."),
  mk("rusi", 1, "Naval escorts in the Red Sea: what Houthi strikes on commercial vessels reveal", "European naval escorts have struggled to stop Houthi missile strikes on commercial vessels in the Red Sea. Shipping companies continue to reroute around Africa despite the escorts."),
  mk("sipri", 1, "Trends in global arms transfers to the Gulf", "Arms transfers to Gulf states rose again this year according to new data on deliveries and orders. Analysts expect the trend to continue into the next budget cycle."),
];

describe("같은 사안 묶기", () => {
  it("서로 다른 기관이 같은 사안을 다룬 글만 묶는다", () => {
    expect(sameStory(RED_SEA[0]!, RED_SEA[1]!)).toBe(true);
    expect(sameStory(RED_SEA[0]!, RED_SEA[3]!)).toBe(false);
  });

  it("같은 기관의 글끼리는 같은 사안으로 세지 않는다", () => {
    const twin = { ...RED_SEA[0]!, id: "csis-2", url: "https://example.org/csis/2" };
    expect(sameStory(RED_SEA[0]!, twin)).toBe(false);
  });

  it("의미 없는 낱말은 겹침에 세지 않는다", () => {
    const terms = significantTerms({ title: "This is about the new year", excerpt: "That would have been said before" });
    expect(terms.size).toBe(0);
  });
});

describe("다각도 묶음", () => {
  it("서로 다른 기관 3곳 이상이 다룬 묶음만 돌려주고 기관마다 인용 문장이 있다", () => {
    const clusters = clusterItems(RED_SEA, "domains");
    expect(clusters).toHaveLength(1);
    const c = clusters[0]!;
    expect(c.orgs).toBe(3);
    expect(c.regions.sort()).toEqual(["asia-pacific", "europe", "north-america"]);
    expect(c.members.every((m) => m.citations.length > 0)).toBe(true);
    expect(c.specialists).toBe(3);
  });

  it("두 곳뿐이면 묶음이 되지 않는다", () => {
    expect(clusterItems(RED_SEA.slice(0, 2), "domains")).toEqual([]);
    expect(clusterItems(RED_SEA.slice(0, 2), "domains", 2)).toHaveLength(1);
  });

  it("인용할 문장이 없는 글은 근거가 아니라서 기관 수에 세지 않는다", () => {
    const noQuote = { ...RED_SEA[2]!, excerpt: "Short." };
    expect(clusterItems([RED_SEA[0]!, RED_SEA[1]!, noQuote], "domains")).toEqual([]);
  });

  it("한 기관이 같은 사안을 두 편 써도 한 곳으로 센다", () => {
    const extra = mk("csis", 2, "More on Red Sea shipping attacks and Houthi missile strikes", "Houthi missile strikes on commercial vessels in the Red Sea keep forcing shipping companies to reroute. Insurers have raised war risk premiums again.");
    const clusters = clusterItems([...RED_SEA.slice(0, 3), extra], "domains");
    expect(clusters[0]!.orgs).toBe(3);
  });
});

describe("관계 없는 글 막기", () => {
  const A = mk("csis", 1, "Houthi missile strikes disrupt Red Sea shipping and force rerouting", "Houthi missile strikes on commercial vessels in the Red Sea have forced shipping companies to reroute around Africa this quarter. Insurers have raised war risk premiums sharply.");
  const B = mk("lowy", 1, "Houthi strikes and the Suez Canal revenue collapse in Egypt", "Houthi missile strikes on commercial vessels have collapsed Suez Canal revenue and pushed Egypt toward a currency crisis this quarter. Egyptian officials are negotiating with the IMF.");
  const C = mk("rusi", 1, "Egypt currency crisis deepens as Suez Canal revenue collapses", "Egypt currency crisis deepens as Suez Canal revenue collapses and IMF negotiations stall in Cairo this quarter. Egyptian officials blame the shipping disruption for the shortfall.");

  it("화제가 서서히 번지는 연결(A~B, B~C)로 서로 다른 사안을 한 묶음에 넣지 않는다", () => {
    // A와 C는 서로 다른 사안(홍해 해운 vs 이집트 외환위기)이고 B만 둘 사이에 걸쳐 있다
    expect(sameStory(A, B)).toBe(true);
    expect(sameStory(B, C)).toBe(true);
    expect(sameStory(A, C)).toBe(false);
    expect(clusterItems([A, B, C], "domains")).toEqual([]);
  });

  it("묶음마다 왜 한 사안으로 묶였는지 핵심어를 돌려준다", () => {
    const [c] = clusterItems(RED_SEA, "domains");
    expect(c!.anchor.length).toBeGreaterThanOrEqual(2);
    expect(c!.anchor).toContain("houthi");
  });

  it("사안과 상관없는 인용 문장은 같은 글이어도 붙이지 않는다", () => {
    const off = mk("csis", 9, "Red Sea shipping attacks and Houthi missile strikes on commercial vessels", "Our annual gala will be held at the Ronald Reagan Building this spring with remarks from senior board members. Houthi missile strikes on commercial vessels in the Red Sea have forced shipping companies to reroute around Africa.");
    const [c] = clusterItems([off, RED_SEA[1]!, RED_SEA[2]!], "domains");
    const quotes = c!.members.find((m) => m.item.sourceId === "csis")!.citations.map((x) => x.quote);
    expect(quotes.some((q) => q.includes("gala"))).toBe(false);
    expect(quotes.some((q) => q.includes("Houthi"))).toBe(true);
  });
});

describe("피드 메타", () => {
  it("분야는 모두 정의된 분야이고, 기관(org)마다 지역이 일정하다", () => {
    const ids = new Set(DEEP_REPORT_CATEGORIES.map((c) => c.id as string));
    for (const f of DEEP_REPORT_FEEDS) for (const c of f.focus) expect(ids.has(c)).toBe(true);
    const regionByOrg = new Map<string, string>();
    for (const f of DEEP_REPORT_FEEDS) {
      expect(regionByOrg.get(f.org) ?? f.region).toBe(f.region);
      regionByOrg.set(f.org, f.region);
    }
  });

  it("분야마다 전문 기관이 둘 이상 있다", () => {
    for (const c of DEEP_REPORT_CATEGORIES) {
      const orgs = new Set(DEEP_REPORT_FEEDS.filter((f) => f.focus.includes(c.id)).map((f) => f.org));
      expect(orgs.size).toBeGreaterThanOrEqual(2);
    }
  });
});
