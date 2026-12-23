import { describe, expect, it } from "vitest";
import {
  buildLeadLagSignals,
  evaluateLeadLagForMarket,
  evaluateLeadLagForMarkets,
  isLeadLagMarketCandidate,
  leadLagByMarketId,
  signalMatchesMarketPrepared,
  signalsForMarket,
  type LeadLagRaw,
  type LeadLagSignal,
} from "@/lib/marketLeadLag";
import type { OfficialRecord } from "@/lib/officialRecords";
import type { PolymarketMarket } from "@/lib/polymarket/types";

const NOW = Date.parse("2026-12-19T03:00:00Z");
const HOUR = 3_600_000;

function market(over: Partial<PolymarketMarket> & { id: string; question: string }): PolymarketMarket {
  return {
    eventId: `${over.id}-event`,
    eventSlug: `${over.id}-slug`,
    eventTitle: over.question,
    tags: "",
    topic: "conflict",
    probability: 0.31,
    change24h: 0.011,
    volume24h: 120_000,
    liquidity: 30_000,
    endDate: "2027-03-01T00:00:00Z",
    daysToClose: 70,
    tokenId: `${over.id}-yes`,
    noTokenId: null,
    conditionId: null,
    url: `https://polymarket.com/event/${over.id}`,
    focus: null,
    theater: null,
    keywordIds: [],
    subjects: { ko: [], en: [] },
    evidence: null,
    resolution: null,
    ...over,
  };
}

function dispatchRecord(over: Partial<OfficialRecord> = {}): OfficialRecord {
  return {
    id: "fr:2026-123",
    docNumber: "2026-123",
    agency: "Bureau of Industry and Security",
    source: "Federal Register",
    sourceId: "federal-register",
    publishedAt: "2026-12-18T09:00:00.000Z",
    tier: 1,
    importanceTier: 1,
    title: "Export controls on advanced semiconductor equipment to China",
    summary: "BIS adds export controls on chipmaking tools shipped to China",
    excerpt: "",
    sourceUrl: "https://www.federalregister.gov/documents/2026/12/18/2026-123",
    countries: ["CN"],
    matchedKeywords: ["bis-export-control"],
    bisExportControl: { matched: true, entityList: false, topics: [], score: 5 },
    ...over,
  };
}

function raw(over: Partial<LeadLagRaw> = {}): LeadLagRaw {
  return {
    portwatch: {
      transits: {
        "choke-hormuz": { recentAvg: 45.2, baselineAvg: 59.1, changePct: -23.5, latestDate: "2026-12-18" },
      },
    },
    euGas: {
      ok: true,
      eu: { ok: true, fillPct: 42.1, fillChangePctPt: -0.6, netWithdrawalGwhD: 1200, gasDay: "2026-12-18" },
    },
    powerGrid: {
      ok: true,
      markets: [
        {
          id: "de",
          nameKo: "독일",
          nameEn: "Germany",
          price: 182.4,
          unit: "€/MWh",
          change24hPct: 31.2,
          high24h: 190,
          low24h: 120,
          alerts: ["spike"],
          observedAt: "2026-12-19T02:00:00.000Z",
          sourceUrl: "https://www.smard.de/",
          sourceName: "Bundesnetzagentur | SMARD.de",
        },
      ],
    },
    macroDesk: {
      ok: true,
      indicators: [
        {
          id: "liquidity",
          series: [
            { ok: true, sourceId: "derived-net-liquidity", value: 2.81, weeklyChange: -0.12, date: "2026-12-17" },
          ],
        },
        {
          id: "risk",
          series: [{ ok: true, sourceId: "yahoo-move", value: 118.4, weeklyChange: 6.2, date: "2026-12-18" }],
        },
      ],
    },
    treasury: {
      ok: true,
      auctions: [
        {
          termId: "10Y",
          auctionDate: "2026-12-18",
          bidToCover: 2.1,
          previousBidToCover: 2.42,
          bidToCoverChange: -0.32,
          weakDemand: true,
          highYieldPct: 4.21,
          sourceUrl: "https://www.treasurydirect.gov/",
        },
      ],
    },
    dollarLiquidity: null,
    officialRecords: { records: [dispatchRecord()] },
    ...over,
  };
}

const hormuzSignal: LeadLagSignal = {
  id: "chokepoint:choke-hormuz",
  kind: "chokepoint",
  tags: ["hormuz", "iran", "oman", "qatar", "uae", "saudi", "iraq"],
  subjects: ["hormuz", "iran", "oman", "qatar", "uae", "saudi", "iraq"],
  actions: [],
  terms: [],
  label: "호르무즈 통항 −23.5%",
  detail: "최근 7일 일평균 45.2척 · 기준선 59.1척 대비 −23.5% (2026-12-18 기준)",
  statement: "호르무즈 통항 7일 평균이 기준선 59.1척 대비 −23.5%(45.2척)입니다.",
  source: "IMF PortWatch",
  at: Date.parse("2026-12-18T00:00:00Z"),
  tone: "alert",
  weight: 23.5,
  url: null,
};

const gasSignal: LeadLagSignal = {
  id: "energy:eu-gas",
  kind: "energy",
  tags: ["europe", "germany", "france", "italy", "netherlands"],
  subjects: ["europe", "germany", "france", "italy", "netherlands"],
  actions: [],
  terms: [],
  label: "EU 가스 저장고 42.1% (−0.60%p)",
  detail: "전일 −0.60%p (2026-12-18 기준)",
  statement: "EU 가스 저장고가 42.1%로 전일 대비 −0.60%p 빠졌습니다.",
  source: "Gas Infrastructure Europe (GIE)",
  at: Date.parse("2026-12-18T00:00:00Z"),
  tone: "alert",
  weight: 14,
  url: null,
};

const iranMarket = market({ id: "hormuz", question: "Will the Strait of Hormuz close to tanker traffic by March 2027?" });

describe("buildLeadLagSignals — 받아 온 피드에서만 신호를 센다", () => {
  it("해협 통항·EU 가스·전력·거시·국채·공식 문서를 기준을 넘은 것만 모은다", () => {
    const signals = buildLeadLagSignals(raw(), { now: NOW, lang: "ko" });
    const ids = signals.map((s) => s.id);
    expect(ids).toContain("chokepoint:choke-hormuz");
    expect(ids).toContain("energy:eu-gas");
    expect(ids).toContain("power:de");
    expect(ids).toContain("macro:net-liquidity");
    expect(ids).toContain("macro:move");
    expect(ids).toContain("treasury:10Y");
    expect(ids).toContain("dispatch:fr:2026-123");
    const chokepoint = signals.find((s) => s.id === "chokepoint:choke-hormuz")!;
    expect(chokepoint.label).toBe("호르무즈 통항 −23.5%");
    expect(chokepoint.tags).toContain("hormuz");
    expect(chokepoint.source).toBe("IMF PortWatch");
    expect(chokepoint.statement).toContain("−23.5%");
    // 평시 대비 배수 — 최근 7일 평균 45.2 ÷ 30일 평균 59.1
    expect(chokepoint.baseline).toMatchObject({ status: "ok", windowDays: 30 });
    if (chokepoint.baseline?.status === "ok") {
      expect(chokepoint.baseline.multiple).toBeCloseTo(45.2 / 59.1, 2);
      expect(chokepoint.baseline.zScore).toBeNull();
    }
    // 매크로 계열에 이력(history)이 없으면 숫자를 지어내지 않고 기준선 수집 중
    const macro = signals.find((s) => s.id === "macro:net-liquidity")!;
    expect(macro.baseline).toMatchObject({ status: "collecting", sampleCount: 0 });
    const bis = signals.find((s) => s.id === "dispatch:fr:2026-123")!;
    expect(bis.badge).toBe("BIS");
    expect(bis.subjects).toContain("china");
  });

  it("매크로 계열 이력이 있으면 현재 값의 평시 대비 배수·Z를 붙인다", () => {
    const history = Array.from({ length: 16 }, (_, i) => ({
      date: `2026-12-${String(i + 1).padStart(2, "0")}`,
      value: 5.8 + (i % 3) * 0.05,
    }));
    const signals = buildLeadLagSignals(
      raw({
        macroDesk: {
          ok: true,
          indicators: [
            {
              id: "liquidity",
              series: [
                {
                  ok: true,
                  sourceId: "derived-net-liquidity",
                  value: 6.4,
                  weeklyChange: -0.12,
                  date: "2026-12-16",
                  history,
                },
              ],
            },
          ],
        },
      }),
      { now: NOW, lang: "ko" },
    );
    const macro = signals.find((s) => s.id === "macro:net-liquidity")!;
    expect(macro.baseline?.status).toBe("ok");
    if (macro.baseline?.status !== "ok") return;
    expect(macro.baseline.sampleCount).toBe(15);
    expect(macro.baseline.multiple).toBeGreaterThan(1);
    expect(macro.baseline.windowDays).toBe(90);
  });

  it("피드가 비면 신호를 지어내지 않는다", () => {
    const signals = buildLeadLagSignals(
      {
        portwatch: null,
        euGas: null,
        powerGrid: null,
        macroDesk: null,
        dollarLiquidity: null,
        treasury: null,
        officialRecords: null,
      },
      { now: NOW, lang: "ko" },
    );
    expect(signals).toEqual([]);
  });

  it("기준 아래 신호는 세지 않는다 — 해협 8% 미만, 가스 완만, 전력 20% 미만", () => {
    const signals = buildLeadLagSignals(
      raw({
        portwatch: { transits: { "choke-hormuz": { recentAvg: 58, baselineAvg: 59, changePct: -1.7, latestDate: "2026-12-18" } } },
        euGas: { ok: true, eu: { ok: true, fillPct: 60, fillChangePctPt: 0.2, netWithdrawalGwhD: -100, gasDay: "2026-12-18" } },
        powerGrid: {
          ok: true,
          markets: [{ id: "de", price: 90, unit: "€/MWh", change24hPct: 5, alerts: [], observedAt: "2026-12-19T02:00:00.000Z" }],
        },
        macroDesk: null,
        treasury: null,
        officialRecords: { records: [] },
      }),
      { now: NOW, lang: "ko" },
    );
    expect(signals).toEqual([]);
  });

  it("1차 공식 문서는 7일 안의 BIS·OFAC·DoD·DSCA·UN·IAEA만 센다", () => {
    const old = dispatchRecord({ id: "fr:old", docNumber: "old", publishedAt: "2026-12-01T09:00:00.000Z" });
    const sec = dispatchRecord({
      id: "sec:1",
      docNumber: "1",
      sourceId: "sec",
      agency: "SEC EDGAR",
      bisExportControl: undefined,
      title: "Form 8-K",
      summary: "",
      publishedAt: "2026-12-18T10:00:00.000Z",
    });
    const signals = buildLeadLagSignals(
      raw({ officialRecords: { records: [dispatchRecord(), old, sec] } }),
      { now: NOW, lang: "ko" },
    );
    const dispatchIds = signals.filter((s) => s.kind === "dispatch").map((s) => s.id);
    expect(dispatchIds).toEqual(["dispatch:fr:2026-123"]);
  });

  it("속보는 격화 행위와 주체가 함께 걸린 최근 6시간 것만 전선 신호로 센다", () => {
    const signals = buildLeadLagSignals(
      raw({ portwatch: null, euGas: null, powerGrid: null, macroDesk: null, treasury: null, officialRecords: { records: [] } }),
      {
        now: NOW,
        lang: "ko",
        news: [
          { id: "n1", title: "Iran launches missile strikes on Gulf shipping routes", at: NOW - 30 * 60_000, source: "Reuters" },
          { id: "n2", title: "Fed holds rates steady", at: NOW - 20 * 60_000, source: "Reuters" },
          { id: "n3", title: "Iran missile drill reported", at: NOW - 9 * HOUR, source: "Reuters" },
        ],
      },
    );
    expect(signals.map((s) => s.id)).toEqual(["frontline:n1"]);
    expect(signals[0]!.subjects).toContain("iran");
    expect(signals[0]!.actions).toContain("missile");
    expect(signals[0]!.statement).toContain("Reuters");
  });
});

describe("evaluateLeadLagForMarket — 잠잠한 마켓 ↔ 이미 움직인 마켓", () => {
  it("실물 선행신호가 걸렸는데 24시간 변동이 2%p 미만이면 «잠잠»으로 세고 인사이트를 만든다", () => {
    const row = evaluateLeadLagForMarket(iranMarket, [hormuzSignal], NOW, "ko")!;
    expect(row).not.toBeNull();
    expect(row.state).toBe("muted");
    expect(row.count).toBe(1);
    expect(row.deltaPp).toBe(1.1);
    expect(row.badge).toBe("선행신호 1건 · 시장 +1.1%p");
    expect(row.insight).toContain("호르무즈 통항 7일 평균이 기준선 59.1척 대비 −23.5%(45.2척)입니다.");
    expect(row.insight).toContain("이 마켓은 24시간 +1.1%p로 거의 제자리였습니다.");
    expect(row.signals.map((s) => s.id)).toEqual(["chokepoint:choke-hormuz"]);
  });

  it("24시간 변동이 2%p 이상이면 «동반 반응»으로 가른다", () => {
    const moving = market({ id: "hormuz-moving", question: iranMarket.question, change24h: 0.064 });
    const row = evaluateLeadLagForMarket(moving, [hormuzSignal], NOW, "ko")!;
    expect(row.state).toBe("priced-in");
    expect(row.badge).toBe("동반 반응 · 시장 +6.4%p");
    expect(row.insight).toContain("이 마켓은 24시간 +6.4%p 움직였습니다.");
    expect(row.insight).not.toContain("제자리");
  });

  it("겹치는 선행신호가 없으면 아무것도 올리지 않는다", () => {
    const unrelated = market({ id: "fed", question: "Will the US federal budget pass by March?" });
    expect(evaluateLeadLagForMarket(unrelated, [hormuzSignal], NOW, "ko")).toBeNull();
    expect(evaluateLeadLagForMarket(unrelated, [], NOW, "ko")).toBeNull();
  });

  it("신호 개수는 실제로 걸린 것만 센다 — 걸린 신호가 2개면 2건", () => {
    const euMarket = market({ id: "eu-gas", question: "Will the EU end Russian gas imports by end of 2026?" });
    const row = evaluateLeadLagForMarket(euMarket, [hormuzSignal, gasSignal], NOW, "ko")!;
    expect(row.count).toBe(1);
    expect(row.badge).toBe("선행신호 1건 · 시장 +1.1%p");
    expect(row.insight).toContain("EU 가스 저장고가 42.1%");
    expect(row.insight).not.toContain("호르무즈");
  });

  it("행위어만 겹치는 연결(제재 문서 vs 제재 질문)은 버린다", () => {
    const ofacRussia: LeadLagSignal = {
      ...hormuzSignal,
      id: "dispatch:ofac:ru",
      kind: "dispatch",
      badge: "OFAC",
      tags: ["russia", "sanctions", "ofac"],
      subjects: ["russia"],
      actions: ["sanctions"],
      label: "[OFAC] Russia sanctions update",
      statement: "미 재무부 해외자산통제국(OFAC)가 2026-12-18에 「Russia sanctions update」 문서를 냈습니다.",
    };
    const iranSanctions = market({ id: "sanctions", question: "Will the US impose new sanctions on Iran by January?" });
    expect(signalMatchesMarketPrepared(ofacRussia, { ids: new Set(["iran", "sanctions"]), lower: "", signal: { ids: [], subjectIds: [], entityIds: [], actionIds: [], topic: "conflict" } })).toBe(false);
    expect(evaluateLeadLagForMarket(iranSanctions, [ofacRussia], NOW, "ko")).toBeNull();
    // 같은 나라 문서는 걸린다
    const russiaSanctions = market({ id: "ru-sanctions", question: "Will the EU adopt new Russia sanctions by January?" });
    expect(evaluateLeadLagForMarket(russiaSanctions, [ofacRussia], NOW, "ko")?.count).toBe(1);
  });

  it("거래가 너무 작거나 마감이 지난 마켓은 뺀다", () => {
    expect(isLeadLagMarketCandidate(market({ id: "a", question: "q", volume24h: 5_000 }), NOW)).toBe(false);
    expect(isLeadLagMarketCandidate(market({ id: "b", question: "q", endDate: "2026-12-01T00:00:00Z" }), NOW)).toBe(false);
    expect(isLeadLagMarketCandidate(market({ id: "c", question: "q", change24h: null }), NOW)).toBe(false);
    expect(isLeadLagMarketCandidate(iranMarket, NOW)).toBe(true);
  });

  it("여러 마켓 평가는 잠잠한 쪽을 먼저 세우고 최대 개수를 지킨다", () => {
    const moving = market({ id: "hormuz-moving", question: iranMarket.question, change24h: 0.064, volume24h: 900_000 });
    const rows = evaluateLeadLagForMarkets([moving, iranMarket], [hormuzSignal], NOW, "ko", 2);
    expect(rows.map((r) => r.market.id)).toEqual(["hormuz", "hormuz-moving"]);
    expect(rows.map((r) => r.state)).toEqual(["muted", "priced-in"]);
    expect(evaluateLeadLagForMarkets([moving, iranMarket], [hormuzSignal], NOW, "ko", 1)).toHaveLength(1);

    const byId = leadLagByMarketId([moving, iranMarket], [hormuzSignal], NOW, "ko");
    expect(byId.get("hormuz")?.state).toBe("muted");
    expect(byId.get("hormuz-moving")?.state).toBe("priced-in");
  });

  it("영어 화면 문구는 영어로만 쓴다 — 신호 문장은 신호를 만든 언어를 따른다", () => {
    const englishSignal = buildLeadLagSignals(raw(), { now: NOW, lang: "en" }).find(
      (s) => s.id === "chokepoint:choke-hormuz",
    )!;
    expect(englishSignal.statement).toContain("Hormuz 7-day transit average is −23.5%");
    const row = evaluateLeadLagForMarket(iranMarket, [englishSignal], NOW, "en")!;
    expect(row.badge).toBe("1 lead signal · market +1.1pp");
    expect(row.insight).not.toMatch(/[가-힣]/);
    expect(row.badge).not.toMatch(/[가-힣]/);
    const ko = evaluateLeadLagForMarket(iranMarket, [hormuzSignal], NOW, "ko")!;
    expect(ko.badge).toMatch(/[가-힣]/);
  });

  it("signalsForMarket은 겹치는 핵심어가 강한 순서로 자른다", () => {
    const out = signalsForMarket(iranMarket, [gasSignal, hormuzSignal], 1);
    expect(out.map((s) => s.id)).toEqual(["chokepoint:choke-hormuz"]);
  });
});
