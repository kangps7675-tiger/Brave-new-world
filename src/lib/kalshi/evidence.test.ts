import { describe, expect, it } from "vitest";
import { attachKalshiEvidence, buildKalshiEvidence, kalshiEvidenceLabel } from "@/lib/kalshi/evidence";
import type { KalshiMarket } from "@/lib/kalshi/types";
import type { EvidenceContext, EvidenceNewsItem } from "@/lib/polymarket/types";

/**
 * Kalshi 마켓 하나하나에 붙는 근거 — Polymarket과 같은 엔진(같은 뉴스 묶음·같은 매칭 함수)을
 * 쓰는지, 붙을 자료가 없을 때 0건이라고 적는지, 아예 못 읽었을 때 null인지 본다.
 */

const NOW = Date.parse("2026-12-16T03:00:00Z");

function news(atHoursAgo: number, title: string, theater: EvidenceNewsItem["theater"] = "middle-east"): EvidenceNewsItem {
  return {
    title,
    titleKo: null,
    summary: "",
    source: "Reuters",
    url: `https://example.com/${encodeURIComponent(title)}`,
    at: new Date(NOW - atHoursAgo * 3_600_000).toISOString(),
    theater,
  };
}

const emptyCtx: EvidenceContext = {
  news: [],
  docs: [],
  signals: [],
  firmsByTheater: {},
  whalePosts: [],
  newsFailed: false,
  docsFailed: false,
  signalsFailed: false,
  whalePostsFailed: false,
  newsAsOf: null,
  docsAsOf: null,
};

const ctx: EvidenceContext = {
  ...emptyCtx,
  news: [
    news(3, "Israel and Iran agree ceasefire terms"),
    news(5, "Iran says talks with Israel resume in Doha"),
    news(40, "Suez transit calls fall for third week", "middle-east"),
  ],
  docs: [
    {
      title: "Joint statement on Israel-Iran ceasefire",
      titleKo: "이스라엘·이란 휴전 공동성명",
      summary: "",
      summaryKo: "",
      url: "https://example.com/doc",
      publishedAt: "2026-12-14",
      issuerId: "us",
    },
  ],
};

function kalshi(over: Partial<KalshiMarket> & { ticker: string; question: string }): KalshiMarket {
  return {
    eventTicker: "KXEVENT-27",
    seriesTicker: "KXEVENT",
    eventTitle: over.question,
    subtitle: "Before Jan 1, 2027",
    topic: "conflict",
    category: "Politics",
    probability: 0.4,
    priceBasis: "mid",
    yesBid: 0.39,
    yesAsk: 0.41,
    lastPrice: 0.4,
    volume24h: 1000,
    openInterest: 500,
    closeTime: "2027-01-01T15:00:00Z",
    daysToClose: 16,
    url: "https://kalshi.com/markets/kxevent",
    evidence: null,
    ...over,
  };
}

const ceasefire = kalshi({
  ticker: "KXCEASEFIRE-27",
  question: "Will Israel and Iran reach a ceasefire by December 31?",
  eventTitle: "Israel-Iran ceasefire?",
});

const cpi = kalshi({
  ticker: "KXCPI-26DEC-T3.3",
  question: "Will the rate of CPI inflation be above 3.3% for the year ending in December 2026?",
  eventTitle: "CPI YoY in December",
  topic: "other",
  category: "Economics",
});

/** 화면 문구 — 0건과 못 받음을 섞지 않는지 본다 */
function evidenceLineFor(market: KalshiMarket, en = false): string {
  return kalshiEvidenceLabel(market, en);
}

describe("buildKalshiEvidence", () => {
  it("휴전 마켓에는 휴전 기사와 공식문서가 붙는다", () => {
    const evidence = buildKalshiEvidence(ceasefire, ctx, NOW)!;
    expect(evidence.news).toBeGreaterThan(0);
    expect(evidence.official).toBeGreaterThan(0);
    expect(evidence.press.length).toBeGreaterThan(0);
    expect(evidence.press[0]!.url).toMatch(/^https:\/\/example\.com\//);
    expect(evidence.docs[0]!.url).toBe("https://example.com/doc");
    expect(evidence.total).toBe(evidence.news + evidence.official);
  });

  it("관계없는 마켓은 0건이라고 둔다 (기사를 지어 붙이지 않는다)", () => {
    const evidence = buildKalshiEvidence(cpi, ctx, NOW)!;
    expect(evidence.news).toBe(0);
    expect(evidence.official).toBe(0);
    expect(evidence.press).toEqual([]);
    expect(evidence.docs).toEqual([]);
    expect(evidence.match).toBe("none");
  });

  it("뉴스·문서 표를 둘 다 못 읽었으면 null — 0건과 구분한다", () => {
    const failed: EvidenceContext = { ...emptyCtx, newsFailed: true, docsFailed: true };
    expect(buildKalshiEvidence(ceasefire, failed, NOW)).toBeNull();
  });

  it("목록 전체에 근거를 붙이고, 못 읽은 환경에서는 null로 남긴다", () => {
    const attached = attachKalshiEvidence([ceasefire, cpi], ctx, NOW);
    expect(attached.map((row) => row.ticker)).toEqual(["KXCEASEFIRE-27", "KXCPI-26DEC-T3.3"]);
    expect(attached[0]!.evidence?.news).toBeGreaterThan(0);
    expect(attached[1]!.evidence?.total).toBe(0);

    const noneAttached = attachKalshiEvidence([ceasefire], { ...emptyCtx, newsFailed: true, docsFailed: true }, NOW);
    expect(noneAttached[0]!.evidence).toBeNull();
  });

  it("화면 문구는 붙은 근거 수를 그대로 적는다", () => {
    const withEvidence = attachKalshiEvidence([ceasefire], ctx, NOW)[0]!;
    expect(evidenceLineFor(withEvidence)).toContain(`속보 ${withEvidence.evidence!.news}`);
    expect(evidenceLineFor(withEvidence)).toContain(`문서 ${withEvidence.evidence!.official}`);
    expect(evidenceLineFor({ ...ceasefire, evidence: null })).toBe("근거 못 받음");
  });
});
