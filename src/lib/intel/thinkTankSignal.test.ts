import { describe, expect, it } from "vitest";
import {
  INTEL_BRIEF_ORGS,
  INTEL_BRIEF_STRIP_LABEL,
  intelBriefFor,
  intelBriefImpactFloor,
  intelBriefKindLabel,
  intelOrgForPublisher,
  intelOrgForUrl,
  intelOrgLongName,
  intelOrgName,
  isSecurityIntelText,
  pickLatestIntelBriefs,
} from "./thinkTankSignal";

const HANGUL = /[가-힣]/;

describe("기관 등록부", () => {
  it("id와 호스트가 겹치지 않는다", () => {
    const ids = new Set<string>();
    for (const org of INTEL_BRIEF_ORGS) {
      expect(ids.has(org.id)).toBe(false);
      ids.add(org.id);
    }
    const hosts = new Map<string, string>();
    for (const org of INTEL_BRIEF_ORGS) {
      for (const host of org.hosts) {
        // gov.uk는 국방부만 경로로 좁혀 쓰므로 예외
        if (host === "gov.uk") continue;
        expect(hosts.has(host)).toBe(false);
        hosts.set(host, org.id);
      }
    }
  });

  it("모든 기관에 한국어·영어 이름이 따로 있다", () => {
    for (const org of INTEL_BRIEF_ORGS) {
      expect(org.nameEn.trim().length).toBeGreaterThan(0);
      expect(org.nameKo.trim().length).toBeGreaterThan(0);
      expect(HANGUL.test(org.nameEn)).toBe(false);
      expect(HANGUL.test(intelOrgLongName(org, "en"))).toBe(false);
    }
  });

  it("영문 이름표에 한국어가 없고, 국문 이름표는 한국어로 쓴다", () => {
    for (const kind of ["think-tank", "hearing", "intel-agency"] as const) {
      expect(HANGUL.test(intelBriefKindLabel(kind, "en"))).toBe(false);
      expect(HANGUL.test(intelBriefKindLabel(kind, "ko"))).toBe(true);
    }
    expect(HANGUL.test(INTEL_BRIEF_STRIP_LABEL.en)).toBe(false);
    expect(intelOrgName(INTEL_BRIEF_ORGS[0]!, "en")).toBe(INTEL_BRIEF_ORGS[0]!.nameEn);
    expect(intelOrgName(INTEL_BRIEF_ORGS[0]!, "ko")).toBe(INTEL_BRIEF_ORGS[0]!.nameKo);
  });

  it("문제에서 짚은 기관이 모두 들어 있다", () => {
    const ids = new Set(INTEL_BRIEF_ORGS.map((o) => o.id));
    for (const id of [
      "csis",
      "isw",
      "brookings",
      "atlantic-council",
      "chatham-house",
      "rand",
      "iiss",
      "scsp",
      "us-senate-intel",
      "us-house-intel",
      "odni",
      "cia",
      "mi6",
      "uk-mod",
    ]) {
      expect(ids.has(id)).toBe(true);
    }
  });
});

describe("주소로 기관 알아보기", () => {
  it("기관 도메인과 하위 도메인을 잡는다", () => {
    expect(intelOrgForUrl("https://www.csis.org/analysis/x")?.id).toBe("csis");
    expect(intelOrgForUrl("https://amti.csis.org/preview/")?.id).toBe("csis");
    expect(intelOrgForUrl("https://beyondparallel.csis.org/feed/")?.id).toBe("csis");
    expect(intelOrgForUrl("https://www.understandingwar.org/backgrounder/x")?.id).toBe("isw");
    expect(intelOrgForUrl("https://www.38north.org/2026/12/x/")?.id).toBe("38-north");
    expect(intelOrgForUrl("https://www.chathamhouse.org/2026/12/x")?.id).toBe("chatham-house");
    expect(intelOrgForUrl("https://intelligence.senate.gov/hearings/x")?.id).toBe("us-senate-intel");
  });

  it("공용 도메인은 부서 경로로 가른다", () => {
    expect(
      intelOrgForUrl(
        "https://www.gov.uk/government/organisations/ministry-of-defence/news/mod-brief",
      )?.id,
    ).toBe("uk-mod");
    // 같은 gov.uk라도 국방부 문서가 아니다
    expect(intelOrgForUrl("https://www.gov.uk/government/news/tax-changes")).toBeNull();
    expect(intelOrgForUrl("https://www.gov.uk/government/organisations/department-for-transport")).toBeNull();
  });

  it("비슷하게 생긴 다른 주소는 잡지 않는다", () => {
    expect(intelOrgForUrl("https://csis.org.evil.example/x")).toBeNull();
    expect(intelOrgForUrl("https://notcsis.org/x")).toBeNull();
    expect(intelOrgForUrl("https://understandingwar.org.phish.example/x")).toBeNull();
    expect(intelOrgForUrl("https://www.reuters.com/world/x")).toBeNull();
    expect(intelOrgForUrl("")).toBeNull();
    expect(intelOrgForUrl(null)).toBeNull();
    expect(intelOrgForUrl("not a url")).toBeNull();
    expect(intelOrgForUrl("javascript:alert(1)")).toBeNull();
  });
});

describe("발행처 이름으로 기관 알아보기", () => {
  it("등록된 이름과 정확히 같을 때만 잡는다", () => {
    expect(intelOrgForPublisher("CSIS")?.id).toBe("csis");
    expect(intelOrgForPublisher("csis")?.id).toBe("csis");
    expect(intelOrgForPublisher("ISW")?.id).toBe("isw");
    expect(intelOrgForPublisher("Institute for the Study of War")?.id).toBe("isw");
    // 구글 뉴스는 " - 이름 | (.gov)" 꼴로 준다
    expect(intelOrgForPublisher("Senate Select Committee on Intelligence | (.gov)")?.id).toBe(
      "us-senate-intel",
    );
    expect(
      intelOrgForPublisher("House Permanent Select Committee on Intelligence (.gov)")?.id,
    ).toBe("us-house-intel");
  });

  it("이름이 겹쳐 보여도 다른 곳은 잡지 않는다", () => {
    expect(intelOrgForPublisher("Reuters")).toBeNull();
    expect(intelOrgForPublisher("CSIS Watchdog Blog")).toBeNull();
    expect(intelOrgForPublisher("ISWAP Monitor")).toBeNull();
    expect(intelOrgForPublisher("")).toBeNull();
    expect(intelOrgForPublisher(null)).toBeNull();
  });
});

describe("한 건이 어느 기관 자료인지", () => {
  const northKorea =
    "North Korea's Conventional Weapons Modernization: Implications for Its Posture";

  it("기관 도메인 주소는 주소로 확인한다", () => {
    const signal = intelBriefFor({
      link: "https://www.38north.org/2026/12/nk-posture/",
      title: northKorea,
      publisher: "38 North",
    });
    expect(signal?.matchedBy).toBe("url");
    expect(signal?.org.id).toBe("38-north");
    expect(signal?.securityRelevant).toBe(true);
  });

  it("구글 뉴스 중계 주소는 발행처로 확인한다", () => {
    const signal = intelBriefFor({
      link: "https://news.google.com/rss/articles/CBMiabc",
      publisher: "Senate Select Committee on Intelligence | (.gov)",
      title: "Open Hearing: How China-linked Transnational Criminal Organizations Threaten the American People",
    });
    expect(signal?.matchedBy).toBe("publisher");
    expect(signal?.org.id).toBe("us-senate-intel");
    expect(signal?.securityRelevant).toBe(true);
  });

  it("중계 주소가 아닌데 발행처만 맞으면 확인하지 않는다", () => {
    expect(
      intelBriefFor({
        link: "https://example.com/story",
        publisher: "CSIS",
        title: northKorea,
      }),
    ).toBeNull();
    expect(intelBriefFor({ link: "", publisher: "CSIS", title: northKorea })).toBeNull();
  });

  it("안보와 상관없는 글은 안보 브리핑으로 보지 않는다", () => {
    expect(isSecurityIntelText(northKorea)).toBe(true);
    expect(isSecurityIntelText("The 11 global economic debates")).toBe(false);
    expect(isSecurityIntelText("Global trade flows and tariff design")).toBe(false);
    expect(isSecurityIntelText("How cities finance public transit")).toBe(false);
    const signal = intelBriefFor({
      link: "https://www.csis.org/analysis/global-economic-debates",
      title: "The 11 global economic debates",
    });
    expect(signal?.org.id).toBe("csis");
    expect(signal?.securityRelevant).toBe(false);
    expect(intelBriefImpactFloor({ link: "https://www.csis.org/analysis/global-economic-debates", title: "The 11 global economic debates" })).toBe(0);
    expect(intelBriefImpactFloor({ link: "https://www.38north.org/2026/12/nk-posture/", title: northKorea })).toBe(3);
    expect(intelBriefImpactFloor({ link: "https://www.reuters.com/world/x", title: northKorea })).toBe(0);
  });
});

describe("목록 위 줄 고르기", () => {
  const now = Date.parse("2026-12-15T09:00:00Z");
  const at = (hoursAgo: number) => new Date(now - hoursAgo * 3_600_000).toISOString();
  const item = (over: Record<string, unknown>) => ({
    id: String(over.id ?? "x"),
    title: "North Korea missile posture assessment",
    link: "https://www.38north.org/2026/12/x/",
    pubDate: at(1),
    ...over,
  });

  it("기관마다 가장 최근 한 건만 남긴다", () => {
    const picks = pickLatestIntelBriefs(
      [
        item({ id: "old", pubDate: at(10), title: "North Korea older brief" }),
        item({ id: "new", pubDate: at(2), title: "North Korea newer brief" }),
        item({ id: "csis", link: "https://www.csis.org/analysis/y", title: "China missile assessment" }),
      ],
      { now },
    );
    expect(picks.map((p) => p.item.id)).toEqual(["csis", "new"]);
  });

  it("최신순으로 자르고, 안보 사안이 아니거나 오래된 글은 뺀다", () => {
    const picks = pickLatestIntelBriefs(
      [
        item({ id: "fresh", at: 0, pubDate: at(1) }),
        item({ id: "stale", link: "https://www.understandingwar.org/x", pubDate: at(72) }),
        item({
          id: "noise",
          link: "https://www.brookings.edu/articles/global-economic-debates",
          title: "The 11 global economic debates",
          pubDate: at(1),
        }),
        item({
          id: "future",
          link: "https://www.cnas.org/x",
          pubDate: new Date(now + 5 * 3_600_000).toISOString(),
        }),
      ],
      { now, limit: 4 },
    );
    expect(picks.map((p) => p.item.id)).toEqual(["fresh"]);
  });

  it("상한을 지킨다", () => {
    const picks = pickLatestIntelBriefs(
      [
        item({ id: "a", link: "https://www.csis.org/a", pubDate: at(1) }),
        item({ id: "b", link: "https://www.rand.org/b", pubDate: at(2) }),
        item({ id: "c", link: "https://www.iiss.org/c", pubDate: at(3) }),
        item({ id: "d", link: "https://www.rusi.org/d", pubDate: at(4) }),
        item({ id: "e", link: "https://www.cnas.org/e", pubDate: at(5) }),
      ],
      { now, limit: 3 },
    );
    expect(picks).toHaveLength(3);
    expect(picks[0]!.item.id).toBe("a");
  });
});
