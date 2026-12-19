import { describe, expect, it } from "vitest";
import type { PolymarketMarket } from "@/lib/polymarket/types";
import type { ResearchItem } from "@/lib/mobileApp/deepReport";
import { EMPTY_TRADER_RAW, type TraderAnomaly, type TraderIntelRaw } from "@/lib/insight/traderBrief";
import { buildLivePapers, kstSnapshotLabel, pickSignalRows, pressArticlesOf, researchItemsOf } from "./liveBrief";

const NOW = Date.parse("2026-12-19T07:20:00Z"); // 16:20 KST
const iso = (ms: number) => new Date(ms).toISOString();

const market = (
  id: string,
  change24h: number,
  volume24h: number,
  question: string,
  probability = 0.34,
): PolymarketMarket => ({
  id,
  eventId: `e${id}`,
  eventSlug: `s${id}`,
  eventTitle: question,
  question,
  tags: "Geopolitics",
  topic: "conflict",
  probability,
  change24h,
  volume24h,
  liquidity: 50_000,
  endDate: "2027-01-31T00:00:00.000Z",
  daysToClose: 43,
  tokenId: "1",
  noTokenId: "2",
  conditionId: `0x${id}`,
  url: `https://polymarket.com/event/${id}`,
  focus: null,
  theater: null,
  keywordIds: [],
  subjects: { ko: [], en: [] },
  evidence: null,
  resolution: null,
});

const pressItem = (title: string, titleKo: string | null, source: string, url: string) => ({
  title,
  titleKo,
  source,
  url,
  at: iso(NOW - 2 * 3_600_000),
});

const evidencePayload = (withPress: boolean) => ({
  ok: true,
  marketId: "m1",
  lang: "en",
  official: {
    status: "ok",
    match: "strict",
    closeDate: "2027-01-31",
    daysToClose: 43,
    docCount: 1,
    docWindowDays: 14,
    docs: [
      {
        title: "OFAC designates Iran oil network",
        titleKo: "미국 재무부 해외자산통제국, 이란 석유 네트워크 제재",
        url: "https://home.treasury.gov/news/press-releases/iran-oil",
        publishedAt: "2026-12-18",
        issuerId: "us",
      },
    ],
    upcoming: [],
  },
  physical: { status: "none", theater: null, windowDays: 14, days: 0, mentions: null, mentionsLast3d: null, mentionsPrevDays: null, changePct: null, fireCount: null, telegramCount: null, firmsFires: null, trend: "none" },
  press: {
    status: withPress ? "ok" : "none",
    match: withPress ? "strict" : "none",
    windowHours: 48,
    total: withPress ? 1 : 0,
    diplomacy: 0,
    escalation: withPress ? 1 : 0,
    lead: withPress ? "escalation" : "none",
    samples: withPress ? [pressItem("Iran moves to close Strait of Hormuz", "이란, 호르무즈 해협 봉쇄 움직임", "Reuters", "https://news.test/hormuz")] : [],
    items: withPress ? [pressItem("Iran moves to close Strait of Hormuz", "이란, 호르무즈 해협 봉쇄 움직임", "Reuters", "https://news.test/hormuz")] : [],
  },
  conclusion: null,
  gap: { kind: "none", detected: false, headline: "", summary: "", basis: [] },
  whalePosts: [],
  dataState: "full",
  fetchedAt: iso(NOW),
  notes: [],
});

const whalesPayload = {
  ok: true,
  conditionId: "0xm2",
  minUsd: 10_000,
  trades: [{ at: iso(NOW - 60_000), side: "buy", outcome: "Yes", shares: 50_000, price: 0.3, usd: 50_000, wallet: "0xabc", alias: null, walletFlag: null }],
  totalUsd: 50_000,
  yesUsd: 50_000,
  noUsd: 0,
  fetchedAt: iso(NOW),
  source: "data-api",
  notes: [],
};

function recordsPayload() {
  return {
    ok: true,
    records: [
      {
        id: "iaea:380",
        docNumber: "380",
        agency: "International Atomic Energy Agency (IAEA)",
        source: "IAEA",
        sourceId: "iaea",
        publishedAt: iso(NOW - 20 * 3_600_000),
        tier: 1,
        importanceTier: 1,
        title: "IAEA Director General Statement on Iran enrichment",
        summary: "Iran enrichment monitoring continues.",
        excerpt: "",
        sourceUrl: "https://www.iaea.org/newscenter/pressreleases/update-380",
        countries: ["IR"],
        matchedKeywords: ["iran"],
        urgent: true,
      },
    ],
  };
}

function rawFixture(): TraderIntelRaw {
  return {
    ...EMPTY_TRADER_RAW,
    polymarket: {
      markets: [
        market("m1", 0.124, 1_200_000, "Will Iran close the Strait of Hormuz by January 31?", 0.34),
        market("m2", -0.08, 300_000, "Will China blockade Taiwan by March 31?", 0.22),
        market("m3", 0.05, 90_000, "Will the Red Sea insurance rate double?", 0.41),
        market("m4", 0.4, 1_000, "Too thin to count?"), // 거래대금 기준 미달
      ],
    },
    kalshi: {
      matches: [
        { polymarketId: "m1", spreadPp: 7.0, kalshiProbability: 0.27, url: "https://kalshi.com/markets/hormuz" },
      ],
    },
    evidence: {
      m1: { evidence: evidencePayload(true), whales: null },
      m2: { evidence: evidencePayload(false), whales: whalesPayload },
    },
    portwatch: {
      transits: {
        "choke-hormuz": { changePct: 41.0, recentAvg: 21.0, baselineAvg: 15.0, latestDate: "2026-12-17" },
      },
    },
    euGas: { ok: true, eu: { ok: true, fillPct: 56.16, fillChangePctPt: -0.33, netWithdrawalGwhD: 4319.2, gasDay: "2026-12-17" } },
    powerGrid: { ok: true, markets: [] },
    treasury: { ok: true, auctions: [] },
    dollarLiquidity: { ok: true, net: { ok: true, weeklyDrainBn: 97.5, direction: "drain" }, tga: { ok: true, value: 902.9 }, rrp: { ok: true, value: 0.47 } },
    macroDesk: { ok: true, indicators: [] },
    officialRecords: recordsPayload(),
  };
}

const researchFixture: ResearchItem[] = [
  {
    id: "r1",
    source: "CSIS",
    title: "Iran and the Strait of Hormuz",
    url: "https://www.csis.org/analysis/iran-hormuz",
    at: "2026-12-18T00:00:00Z",
    categories: ["sanctions"],
    citations: [
      {
        quote: "Hormuz transit risk rose after the strikes.",
        source: "CSIS",
        title: "Iran and the Strait of Hormuz",
        url: "https://www.csis.org/analysis/iran-hormuz",
        publishedAt: "2026-12-18",
      },
    ],
  },
  {
    id: "r2",
    source: "RUSI",
    title: "Taiwan blockade economics",
    url: "https://www.rusi.org/taiwan",
    at: "2026-12-17T00:00:00Z",
    categories: ["military"],
    citations: [],
  },
  {
    id: "r3",
    source: "IISS",
    title: "Iran nuclear timeline",
    url: "https://www.iiss.org/iran-nuclear",
    at: "2026-12-16T00:00:00Z",
    categories: ["nuclear"],
    citations: [],
  },
];

describe("실시간 논문 입력 만들기", () => {
  it("급변 질문마다 한 편을 만들고, 첫 편이 가장 크게 움직인 질문이다", () => {
    const result = buildLivePapers({ raw: rawFixture(), research: researchFixture, lang: "ko", now: NOW, publicBase: "https://site.test" });
    expect(result).not.toBeNull();
    expect(result!.options.map((o) => o.id)).toEqual(["m1", "m2", "m3"]);
    expect(result!.options[0]!.title).toBe("Will Iran close the Strait of Hormuz by January 31?");
    expect(result!.papers).toHaveLength(3);

    const paper = result!.papers[0]!;
    expect(paper.anchorKind).toBe("live");
    expect(paper.title).toBe("Will Iran close the Strait of Hormuz by January 31?");
    expect(paper.dateLabel).toBe("2026-12-19 16:20 KST");
    expect(paper.verdict).toBeNull();
    expect(paper.counts.markets).toBe(3);
    expect(paper.snapshotId).toMatch(/^live:m1:/);

    // 시장 가격 — 1위 질문이 맨 앞이고, 나머지 급변 두 건은 맥락으로 붙는다
    expect(paper.marketRows!.map((r) => r.question)).toEqual([
      "Will Iran close the Strait of Hormuz by January 31?",
      "Will China blockade Taiwan by March 31?",
      "Will the Red Sea insurance rate double?",
    ]);
    expect(paper.marketRows![0]).toMatchObject({
      venue: "Polymarket",
      probabilityPct: 34,
      changePp24h: 12.4,
      volumeUsd: 1_200_000,
      causeKind: "news",
      kalshiProbabilityPct: 27,
      kalshiSpreadPp: 7,
      kalshiUrl: "https://kalshi.com/markets/hormuz",
    });
    expect(paper.marketRows![1]!.causeKind).toBe("whale");
    expect(paper.marketRows![1]!.kalshiProbabilityPct).toBeNull();

    // 실물·거시 지표 — 해협 통과량·EU 가스 저장고·달러 유동성
    expect(paper.signalRows!.length).toBeGreaterThanOrEqual(3);
    expect(paper.signalRows!.some((s) => s.label === "호르무즈 통항" && s.value === "+41.0%")).toBe(true);
    expect(paper.signalRows!.some((s) => s.source === "Gas Infrastructure Europe (GIE)")).toBe(true);
    expect(paper.signalRows!.some((s) => s.label === "달러 유동성 (TGA · ON RRP)")).toBe(true);

    // 보도 — 근거 응답의 엄격 매칭만, 한국어 제목
    expect(paper.articles).toHaveLength(1);
    expect(paper.articles[0]).toMatchObject({
      org: "Reuters",
      title: "이란, 호르무즈 해협 봉쇄 움직임",
      url: "https://news.test/hormuz",
    });

    // 공식 문서 — 질문에 맞물린 근거 문서와 낱말이 겹치는 1등급 원문(IAEA)
    expect(paper.officialDocs.length).toBeGreaterThanOrEqual(1);
    expect(paper.officialDocs[0]!.url).toBe("https://home.treasury.gov/news/press-releases/iran-oil");
    expect(paper.officialDocs.some((d) => d.url === "https://www.iaea.org/newscenter/pressreleases/update-380")).toBe(true);

    // 연구기관 — 질문 낱말이 겹치는 CSIS·IISS만, 대만 글은 빠진다
    expect(paper.researchItems.map((r) => r.org)).toEqual(["CSIS", "IISS"]);
    expect(paper.researchItems[0]!.quote).toBe("Hormuz transit risk rose after the strikes.");
    expect(paper.researchItems.some((r) => r.org === "RUSI")).toBe(false);

    expect(paper.marketState).toBe("ok");
    expect(paper.signalState).toBe("ok");
    expect(paper.checks).toHaveLength(3);
  });

  it("질문에 맞물린 연구기관 글이 없으면 비운 채로 빈칸에 적는다", () => {
    const result = buildLivePapers({
      raw: rawFixture(),
      research: researchFixture.filter((r) => r.id === "r2"),
      lang: "ko",
      now: NOW,
      publicBase: "https://site.test",
    });
    const paper = result!.papers[0]!;
    expect(paper.researchItems).toEqual([]);
    expect(paper.gaps!.join(" ")).toContain("연구기관 글을 찾지 못했습니다");
  });

  it("면접 보도·넓혀 셈 보도는 쓰지 않는다", () => {
    const widened = evidencePayload(true);
    widened.press.match = "fallback";
    expect(pressArticlesOf(widened as never, "ko")).toEqual([]);
    const strict = evidencePayload(true);
    expect(pressArticlesOf(strict as never, "ko")).toHaveLength(1);
  });

  it("영어 판은 영어 제목과 상태 문구를 쓴다", () => {
    const result = buildLivePapers({ raw: rawFixture(), research: researchFixture, lang: "en", now: NOW, publicBase: "https://site.test" });
    const paper = result!.papers[0]!;
    expect(paper.lang).toBe("en");
    expect(paper.articles[0]!.title).toBe("Iran moves to close Strait of Hormuz");
    expect(paper.place).toBe("Live market, physical and macro snapshot");
    expect(paper.checks!.join(" ")).toContain("The next update of chokepoint transit");
  });

  it("급변이 없으면 실물·거시 지표와 1차 공식 원문만으로 한 편을 만든다", () => {
    const raw = rawFixture();
    raw.polymarket = { markets: [] };
    const result = buildLivePapers({ raw, research: researchFixture, lang: "ko", now: NOW, publicBase: "https://site.test" });
    expect(result).not.toBeNull();
    expect(result!.papers).toHaveLength(1);
    expect(result!.options[0]!.id).toBe("overview");
    const paper = result!.papers[0]!;
    expect(paper.title).toBe("오늘의 실물·거시·공식 원문 기록");
    expect(paper.marketRows).toEqual([]);
    expect(paper.marketState).toBe("empty");
    expect(paper.signalRows!.length).toBeGreaterThan(0);
    expect(paper.officialDocs.length).toBeGreaterThan(0);
    expect(paper.gaps!.join(" ")).toContain("기준을 넘어 움직인 예측시장 질문이 없습니다");
  });

  it("세 자료를 모두 받지 못하면 null — 화면이 아카이브를 안내한다", () => {
    const raw: TraderIntelRaw = { ...EMPTY_TRADER_RAW, evidence: {} };
    expect(buildLivePapers({ raw, research: [], lang: "ko", now: NOW, publicBase: "https://site.test" })).toBeNull();
  });

  it("받긴 했으나 기준을 넘는 신호가 하나도 없으면 null", () => {
    const raw: TraderIntelRaw = {
      ...EMPTY_TRADER_RAW,
      evidence: {},
      polymarket: { markets: [] },
      portwatch: { transits: {} },
      euGas: { ok: true, eu: { ok: false } },
      powerGrid: { ok: true, markets: [] },
      treasury: { ok: true, auctions: [] },
      dollarLiquidity: { ok: true, net: { ok: false } },
      macroDesk: { ok: true, indicators: [] },
      officialRecords: { ok: true, records: [] },
    };
    expect(buildLivePapers({ raw, research: [], lang: "ko", now: NOW, publicBase: "https://site.test" })).toBeNull();
  });
});

describe("실물·거시 지표 고르기", () => {
  const a = (id: string, label: string): TraderAnomaly => ({
    id,
    label,
    value: "1.0",
    detail: "detail",
    source: "source",
    tone: "normal",
    url: null,
  });

  it("계열마다 돌아가며 골라 한 계열이 자리를 다 차지하지 않는다", () => {
    const rows = pickSignalRows(
      [
        a("chokepoint:choke-hormuz", "호르무즈"),
        a("chokepoint:choke-suez", "수에즈"),
        a("eu-gas", "EU 가스"),
        a("power:uk", "영국 전력"),
        a("power:de", "독일 전력"),
        a("us-net-liquidity", "미 연준 순유동성"),
        a("bond-move", "MOVE"),
        a("treasury:10Y", "국채 10년"),
      ],
      4,
    );
    // 2라운드가 아니라 1라운드에서 계열마다 하나씩 뽑혔다
    expect(rows.map((r) => r.label)).toEqual(["호르무즈", "EU 가스", "영국 전력", "미 연준 순유동성"]);
    expect(rows.some((r) => r.label === "수에즈")).toBe(false);
  });
});

describe("연구기관 글 고르기", () => {
  it("낱말이 겹치지 않으면 0건, 겹치면 확인된 인용이 있는 글을 먼저 고른다", () => {
    const query = new Set(["iran", "hormuz", "strait"]);
    expect(researchItemsOf(researchFixture, query, "ko", 3).map((r) => r.org)).toEqual(["CSIS", "IISS"]);
    expect(researchItemsOf(researchFixture, new Set(["nothing", "matches"]), "ko", 3)).toEqual([]);
    const withQuote = researchItemsOf(researchFixture, query, "ko", 1);
    expect(withQuote[0]!.quote).toBe("Hormuz transit risk rose after the strikes.");
  });
});

describe("스냅샷 시각 표기", () => {
  it("UTC를 한국시간(KST)으로 바꾼다", () => {
    expect(kstSnapshotLabel(NOW)).toBe("2026-12-19 16:20 KST");
    expect(kstSnapshotLabel(Date.parse("2026-12-31T15:05:00Z"))).toBe("2027-01-01 00:05 KST");
  });
});
