import { describe, expect, it } from "vitest";
import type { NewsStreamItem } from "@/lib/news/types";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import type { StackItem } from "@/lib/incidentStack/build";
import {
  EVIDENCE_WINDOW_MS,
  buildEvidencePool,
  evidenceCount,
  evidenceFromPool,
  evidenceSummaryLabel,
  profileOf,
  relatedCoverage,
} from "./intelBriefEvidence";

const NOW = Date.parse("2026-12-15T09:00:00Z");
const hoursAgo = (h: number) => new Date(NOW - h * 3_600_000).toISOString();

function news(title: string, link: string, pubDate: string, trustTier: 1 | 2 | 3 = 2): NewsStreamItem {
  return {
    id: link,
    title,
    link,
    source: "Test",
    publisher: "Test",
    pubDate,
    theater: "korea",
    trustTier,
  };
}

const DPRK_BRIEF =
  "North Korea's Conventional Weapons Modernization: Implications for Its Nuclear Posture";

const NEWS: NewsStreamItem[] = [
  news("North Korea fires ballistic missile toward East Sea", "https://a/missile", hoursAgo(3), 1),
  news("Seoul court rules in defector extradition case", "https://a/court", hoursAgo(4)),
  news("Taiwan's Legislative Yuan passes budget", "https://a/budget", hoursAgo(9), 1),
  news("China conducts live-fire drills around Taiwan", "https://a/drills", hoursAgo(6), 1),
  news("Taiwan detects 12 PLA aircraft near island", "https://a/aircraft", hoursAgo(7)),
  news("US and South Korea resume joint drills amid North Korea threat", "https://a/rok", hoursAgo(30), 1),
  news("Oil prices slip as demand worries persist", "https://a/oil", hoursAgo(2), 1),
];

const SIGNALS: StackItem[] = [
  {
    id: "sig-1",
    source: "liveua",
    at: NOW - 5 * 3_600_000,
    title: "North Korea missile launch detected near Wonsan",
    place: "Wonsan",
    lat: 39.1,
    lng: 127.4,
    sea: null,
  },
  {
    id: "sig-2",
    source: "liveua",
    at: NOW - 8 * 3_600_000,
    title: "Protest in Paris over pension reform",
    place: "Paris",
    lat: 48.8,
    lng: 2.3,
    sea: null,
  },
];

function polledDoc(over: Partial<PolledDoc> = {}): PolledDoc {
  return {
    id: "doc-1",
    issuerId: "us",
    kind: "press-release",
    weight: "unilateral",
    title: "North Korea nuclear posture and missile programs assessment",
    url: "https://www.defense.gov/News/Releases/north-korea/",
    publishedAt: hoursAgo(20).slice(0, 10),
    summary: "North Korea conventional weapons modernization and nuclear posture review.",
    tags: "",
    feed: "defense.gov",
    agency: "DoD",
    ...over,
  };
}

/** 같은 모양이지만 사안이 다른 문서 — 붙으면 안 된다 */
const FRANCE_DOC = polledDoc({
  id: "doc-fr",
  issuerId: "fr",
  title: "France pension reform statement",
  url: "https://www.diplomatie.gouv.fr/pension",
  summary: "Statement on pension reform and labour talks.",
});

describe("같은 사안으로 보는가", () => {
  const profile = (text: string) => profileOf(text);

  it("북한 브리핑에는 북한 군사 보도가 붙는다", () => {
    const brief = profile(DPRK_BRIEF);
    expect(relatedCoverage(brief, profile("North Korea fires ballistic missile toward East Sea"))).toBe(true);
    expect(
      relatedCoverage(brief, profile("US and South Korea resume joint drills amid North Korea threat")),
    ).toBe(true);
  });

  it("같은 나라라도 안보와 상관없는 소식은 붙이지 않는다", () => {
    const brief = profile(DPRK_BRIEF);
    expect(relatedCoverage(brief, profile("Seoul court rules in defector extradition case"))).toBe(false);
    expect(relatedCoverage(brief, profile("Oil prices slip as demand worries persist"))).toBe(false);
  });

  it("전선이 다르면 다른 사안으로 본다", () => {
    const taiwan = profile("China's PLA posture around Taiwan: what the latest drills show");
    expect(relatedCoverage(taiwan, profile("Russia strikes power grid in Ukraine"))).toBe(false);
    expect(relatedCoverage(taiwan, profile("Taiwan detects 12 PLA aircraft near island"))).toBe(true);
  });
});

describe("브리핑에 붙는 근거", () => {
  const pool = () => buildEvidencePool({ news: NEWS, docs: [polledDoc(), FRANCE_DOC], signals: SIGNALS });

  it("보도·공식 문서·현장 신호를 함께 모은다", () => {
    const evidence = evidenceFromPool(pool(), {
      text: DPRK_BRIEF,
      at: NOW,
      url: "https://www.38north.org/2026/12/nk-posture/",
    });
    expect(evidence.articles.map((a) => a.url).sort()).toEqual(["https://a/missile", "https://a/rok"]);
    expect(evidence.docs.map((d) => d.id)).toEqual(["doc-1"]);
    expect(evidence.signals.map((s) => s.id)).toEqual(["sig-1"]);
    expect(evidenceCount(evidence)).toBe(evidence.articles.length + evidence.docs.length + evidence.signals.length);
  });

  it("브리핑 자신의 주소는 근거에서 뺀다", () => {
    const evidence = evidenceFromPool(pool(), {
      text: DPRK_BRIEF,
      at: NOW,
      url: "https://a/missile",
    });
    expect(evidence.articles.some((a) => a.url === "https://a/missile")).toBe(false);
  });

  it("창(5일) 밖의 자료는 붙이지 않는다", () => {
    const old = evidenceFromPool(pool(), {
      text: DPRK_BRIEF,
      at: NOW + 30 * 86_400_000,
      url: "https://www.38north.org/x/",
    });
    expect(evidenceCount(old)).toBe(0);
    expect(EVIDENCE_WINDOW_MS).toBe(5 * 86_400_000);
  });

  it("겹치는 단서가 없으면 0건이다", () => {
    const evidence = evidenceFromPool(pool(), {
      text: "Global economic debates for 2026",
      at: NOW,
      url: "https://www.brookings.edu/articles/global-economic-debates",
    });
    expect(evidenceCount(evidence)).toBe(0);
  });

  it("보도는 매체 등급이 높은 쪽부터, 현장 신호는 최신부터 세운다", () => {
    const evidence = evidenceFromPool(pool(), { text: DPRK_BRIEF, at: NOW });
    const tiers = evidence.articles.map((a) => a.tier);
    expect([...tiers].sort()).toEqual(tiers);
    expect(evidence.signals[0]!.id).toBe("sig-1");
  });
});

describe("근거 요약 문구", () => {
  const evidence = {
    articles: [
      { id: "1", title: "t", url: "https://a/1", source: "S", at: NOW, tier: 1 as const },
      { id: "2", title: "t", url: "https://a/2", source: "S", at: NOW, tier: 2 as const },
    ],
    docs: [
      { id: "d", title: "doc", issuerId: "us", url: "https://d/1", publishedAt: "2026-12-01" },
    ],
    signals: [{ id: "s", title: "sig", at: NOW, place: "Wonsan" }],
  };

  it("국문은 건수를 그대로 적는다", () => {
    expect(evidenceSummaryLabel(evidence, "ko")).toBe("연관 보도 2건 · 공식문서 1건 · 현장 신호 1건");
  });

  it("영문에는 한국어가 섞이지 않는다", () => {
    const label = evidenceSummaryLabel(evidence, "en");
    expect(label).toBe("2 related reports · 1 official docs · 1 field signals");
    expect(label).not.toMatch(/[가-힣]/);
    expect(evidenceSummaryLabel({ articles: [], docs: [], signals: [] }, "en")).toBe("No linked evidence");
    expect(evidenceSummaryLabel({ articles: [], docs: [], signals: [] }, "ko")).toBe("연관 근거 0건");
  });
});
