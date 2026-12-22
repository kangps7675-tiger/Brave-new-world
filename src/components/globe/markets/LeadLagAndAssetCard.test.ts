import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AssetDetailCard } from "@/components/globe/markets/AssetDetailCard";
import { LeadLagBadge, LeadLagRadarStrip } from "@/components/globe/markets/LeadLagRadarStrip";
import { deepReportTargetForAsset } from "@/lib/assetSignalLink";
import type { LeadLagNewsItem, LeadLagSignal, MarketLeadLag } from "@/lib/marketLeadLag";
import type { OfficialRecord } from "@/lib/officialRecords";
import type { PolymarketMarket } from "@/lib/polymarket/types";
import type { StockTickerItem } from "@/lib/stockTickers";
import { resolveInitialIssueId } from "@/components/globe/DeepReportSidebar";

const NOW = Date.parse("2026-12-19T03:00:00Z");
const DAY = 86_400_000;

function ticker(over: Partial<StockTickerItem> = {}): StockTickerItem {
  return {
    symbol: "CL=F",
    label: "WTI crude",
    price: 81.32,
    changePercent: -0.854,
    changeBasis: "prev-day",
    asOf: null,
    sparkline: Array.from({ length: 30 }, (_, i) => 78 + Math.sin(i / 3) * 4),
    sparklineAt: Array.from({ length: 30 }, (_, i) => Date.parse("2026-11-20T00:00:00Z") + i * DAY),
    ...over,
  };
}

const hormuz: LeadLagSignal = {
  id: "chokepoint:choke-hormuz",
  kind: "chokepoint",
  tags: ["hormuz", "iran"],
  subjects: ["hormuz", "iran"],
  actions: [],
  terms: [],
  label: "호르무즈 통항 −23.5%",
  detail: "최근 7일 일평균 45.2척 · 기준선 59.1척 대비 −23.5% (2026-12-18 기준)",
  statement: "호르무즈 통항 7일 평균이 기준선 59.1척 대비 −23.5%(45.2척)입니다.",
  source: "IMF PortWatch",
  at: NOW - DAY,
  tone: "alert",
  weight: 23.5,
  url: null,
};

const dodRecord: OfficialRecord = {
  id: "dod:contracts:2026-12-10:1",
  docNumber: "1",
  agency: "U.S. DoD Contracts",
  source: "U.S. DoD Contracts",
  sourceId: "dod-contracts",
  publishedAt: "2026-12-10T00:00:00.000Z",
  tier: 1,
  importanceTier: 1,
  title: "Lockheed Martin awarded $412.5M for missile defense",
  summary: "Missile defense contract",
  excerpt: "",
  sourceUrl: "https://www.war.gov/News/Contracts/Contract/Article/x",
  countries: ["US"],
  matchedKeywords: [],
  urgent: true,
};

const lmt: LeadLagSignal = {
  id: "dispatch:dod:contracts:2026-12-10:1",
  kind: "dispatch",
  badge: "DoD",
  tags: ["defense", "united-states"],
  subjects: [],
  actions: [],
  terms: [],
  label: "[DoD] Lockheed Martin awarded $412.5M for missile defense",
  detail: "U.S. DoD Contracts · 2026-12-10 · 긴급",
  statement: "미 국방부가 2026-12-10에 「Lockheed Martin awarded $412.5M for missile defense」 문서를 냈습니다.",
  source: "U.S. DoD Contracts",
  at: Date.parse("2026-12-10T00:00:00Z"),
  tone: "alert",
  weight: 50,
  url: "https://www.war.gov/News/Contracts/Contract/Article/x",
  recordId: "dod:contracts:2026-12-10:1",
};

function market(over: Partial<PolymarketMarket> = {}): PolymarketMarket {
  return {
    id: "hormuz-market",
    eventId: "ev",
    eventSlug: "ev",
    eventTitle: "Hormuz",
    question: "Will the Strait of Hormuz close to tanker traffic by March 2027?",
    tags: "",
    topic: "maritime",
    probability: 0.31,
    change24h: 0.011,
    volume24h: 150_000,
    liquidity: 30_000,
    endDate: "2027-03-01T00:00:00Z",
    daysToClose: 70,
    tokenId: "token",
    noTokenId: null,
    conditionId: null,
    url: "https://polymarket.com/event/ev",
    focus: null,
    theater: null,
    keywordIds: [],
    subjects: { ko: [], en: [] },
    evidence: null,
    resolution: null,
    ...over,
  };
}

function evaluation(over: Partial<MarketLeadLag> = {}): MarketLeadLag {
  return {
    market: market(),
    deltaPp: 1.1,
    state: "muted",
    signals: [hormuz],
    count: 1,
    badge: "선행신호 1건 · 시장 +1.1%p",
    insight: `${hormuz.statement} 이 마켓은 24시간 +1.1%p로 거의 제자리였습니다.`,
    ...over,
  };
}

describe("LeadLagRadarStrip — 실물 선행신호 ↔ 시장 시차", () => {
  it("잠잠한 마켓을 «선행신호 N건 · 시장 +x%p» 배지와 인사이트로 세운다", () => {
    const html = renderToStaticMarkup(
      createElement(LeadLagRadarStrip, { evaluations: [evaluation()], lang: "ko", variant: "terminal" }),
    );
    expect(html).toContain('data-leadlag-radar="terminal"');
    expect(html).toContain('data-leadlag-state="muted"');
    expect(html).toContain('data-leadlag-badge="muted"');
    expect(html).toContain("선행신호 1건 · 시장 +1.1%p");
    expect(html).toContain("호르무즈 통항 7일 평균이 기준선 59.1척 대비 −23.5%(45.2척)입니다.");
    expect(html).toContain("이 마켓은 24시간 +1.1%p로 거의 제자리였습니다.");
    expect(html).toContain("걸린 신호");
    expect(html).toContain("IMF PortWatch");
  });

  it("이미 함께 움직인 마켓은 동반 반응으로 가른다", () => {
    const html = renderToStaticMarkup(
      createElement(LeadLagRadarStrip, {
        evaluations: [evaluation({ state: "priced-in", deltaPp: 6.4, badge: "동반 반응 · 시장 +6.4%p" })],
        lang: "ko",
        variant: "paper",
      }),
    );
    expect(html).toContain('data-leadlag-radar="paper"');
    expect(html).toContain('data-leadlag-state="priced-in"');
    expect(html).toContain("동반 반응 · 시장 +6.4%p");
  });

  it("평가가 없으면 아무것도 그리지 않는다", () => {
    const html = renderToStaticMarkup(createElement(LeadLagRadarStrip, { evaluations: [], lang: "ko" }));
    expect(html).toBe("");
  });

  it("영어 화면에는 한국어가 없다", () => {
    const html = renderToStaticMarkup(
      createElement(LeadLagRadarStrip, {
        evaluations: [
          evaluation({
            badge: "1 lead signal · market +1.1pp",
            insight: "Hormuz 7-day transit average is −23.5%. This market moved only +1.1pp in 24h.",
            signals: [
              {
                ...hormuz,
                label: "Hormuz transits −23.5%",
                statement: "Hormuz 7-day transit average is −23.5%.",
              },
            ],
          }),
        ],
        lang: "en",
      }),
    );
    expect(html).toContain("Physical leads ↔ market lag");
    expect(html).not.toMatch(/[가-힣]/);
  });

  it("줄에도 같은 배지·인사이트가 붙는다", () => {
    const html = renderToStaticMarkup(createElement(LeadLagBadge, { evaluation: evaluation(), lang: "ko" }));
    expect(html).toContain('data-leadlag-badge-row="hormuz-market"');
    expect(html).toContain("선행신호 1건 · 시장 +1.1%p");
  });
});

describe("AssetDetailCard — 개별 자산 상세 카드와 심층 보고서 열기", () => {
  function render(over: { row?: StockTickerItem; lang?: "ko" | "en"; signals?: LeadLagSignal[]; news?: LeadLagNewsItem[] } = {}) {
    return renderToStaticMarkup(
      createElement(AssetDetailCard, {
        row: over.row ?? ticker(),
        lang: over.lang ?? "ko",
        signals: over.signals ?? [hormuz, lmt],
        dispatches: [dodRecord],
        news: over.news ?? [],
        now: NOW,
        onClose: () => {},
        onOpenBreaking: () => {},
        onOpenDeepReport: () => {},
      }),
    );
  }

  it("현재 숫자가 실시간·지연·프리마켓·휴장 어느 값인지 상세 카드에 배지로 적는다", () => {
    // 선물이 정규장 밖(프리마켓 시간대)에도 거래 중이면 휴장이 아니라 15분 지연이다.
    // 평일(수) 거래 시간으로 시계를 맞춘다 — 주말이면 CME 휴장이라 「휴장」이 맞다(quoteStatus.ts)
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-16T12:10:00.000Z"));
    const futuresTrading = render({
      row: ticker({ marketState: "PRE", exchangeDataDelayedBy: 15, quoteTime: "2026-12-16T12:05:00.000Z" }),
    });
    vi.useRealTimers();
    expect(futuresTrading).toContain('data-quote-status="delayed"');
    expect(futuresTrading).toContain("15m 지연");
    expect(futuresTrading).not.toContain("휴장");

    // 주말 전면 휴장이면 마지막 체결 기준 시각을 붙인다
    const closed = render({
      row: ticker({ marketState: "CLOSED", exchangeDataDelayedBy: 15, quoteTime: "2026-12-18T21:00:00.000Z" }),
    });
    expect(closed).toContain('data-quote-status="closed"');
    expect(closed).toContain("휴장 · 12/19 06:00 KST");

    // 상장 종목 프리마켓
    const pre = render({
      row: ticker({ symbol: "NVDA", label: "NVIDIA", marketState: "PRE", exchangeDataDelayedBy: 15 }),
    });
    expect(pre).toContain('data-quote-status="pre"');
    expect(pre).toContain("프리마켓");

    // 크립토는 24시간 실시간
    const live = render({
      row: ticker({ symbol: "BTC-USD", label: "Bitcoin", marketState: "REGULAR", exchangeDataDelayedBy: 0 }),
    });
    expect(live).toContain('data-quote-status="live"');
    expect(live).toContain("실시간");

    // 메타가 없으면 배지를 지어내지 않는다
    const noMeta = render();
    expect(noMeta).not.toContain("data-quote-status");
  });

  it("자산 이름·현재가·등락률과 큰 호가창 차트를 그린다", () => {
    const html = render();
    expect(html).toContain('data-asset-detail-card="CL=F"');
    expect(html).toContain("WTI 원유");
    expect(html).toContain("81.32");
    expect(html).toContain("−0.85%");
    expect(html).toContain('data-ob-variant="large"');
    expect(html).toContain("가격 사다리 · 1개월 종가");
    expect(html).toContain('data-ob-chart-svg="ticker"');
  });

  it("인사이트 한 줄이 신호의 사실과 그날 등락률을 잇는다", () => {
    const html = render();
    expect(html).toContain("data-asset-insight");
    expect(html).toContain("호르무즈 통항 7일 평균이 기준선 59.1척 대비 −23.5%(45.2척)입니다.");
    expect(html).toContain("원유 수송로에 바로 닿는 WTI 원유는 전일 대비 −0.85%(81.32)입니다.");
  });

  it("이 자산에 맞는 신호만 목록에 올린다", () => {
    const html = render();
    expect(html).toContain('data-asset-signal="chokepoint"');
    expect(html).toContain("호르무즈 통항");
    expect(html).not.toContain("Lockheed Martin awarded");
  });

  it("맞는 신호가 없으면 없다고 적고 인사이트를 지어내지 않는다", () => {
    const html = render({ row: ticker({ symbol: "ES=F", label: "S&P 500 Futures", price: 5800.5, changePercent: 1.24 }), signals: [] });
    expect(html).toContain("data-asset-insight-empty");
    expect(html).toContain("선행신호가 없습니다");
    expect(html).toContain("data-asset-signals-empty");
    expect(html).not.toContain("data-asset-insight-text");
  });

  it("「심층 보고서 열기」는 자산에 걸린 지역의 장기 사안을 연다", () => {
    const html = render();
    expect(html).toContain("data-asset-open-deep-report");
    expect(html).toContain('data-deep-report-target="issue:iran-hormuz"');
    expect(html).toContain("심층 보고서 열기 →");
    expect(deepReportTargetForAsset("CL=F", [hormuz])).toEqual({ kind: "issue", id: "iran-hormuz" });
  });

  it("방산 자산은 국방부 계약 문서를 촉발 마커와 신호로 받는다", () => {
    const html = render({
      row: ticker({
        symbol: "LMT",
        label: "Lockheed Martin",
        price: 512.4,
        changePercent: 1.24,
        sparklineAt: Array.from({ length: 30 }, (_, i) => Date.parse("2026-11-20T00:00:00Z") + i * DAY),
      }),
      signals: [lmt],
    });
    expect(html).toContain('data-asset-detail-card="LMT"');
    expect(html).toContain('data-catalyst-marker="dispatch"');
    expect(html).toContain("미 국방부가 2026-12-10에");
    expect(html).toContain("방산 수주·지정학에 바로 닿는 록히드마틴은 전일 대비 +1.24%(512.40)입니다.");
  });

  it("영어 화면에는 한국어가 없다", () => {
    const html = renderText();
    expect(html).not.toMatch(/[가-힣]/);

    function renderText(): string {
      return renderToStaticMarkup(
        createElement(AssetDetailCard, {
          row: ticker({ symbol: "ES=F", label: "S&P 500 Futures", price: 5800.5, changePercent: 1.24 }),
          lang: "en",
          signals: [],
          dispatches: [],
          news: [],
          now: NOW,
          onClose: () => {},
          onOpenDeepReport: () => {},
        }),
      );
    }
  });
});

describe("resolveInitialIssueId — 심층 보고서를 장기 사안으로 바로 연다", () => {
  it("지정한 사안이 있으면 그것을, 없으면 속보 앵커, 그다음 첫 사안을 고른다", () => {
    expect(resolveInitialIssueId(null, "iran-hormuz")).toBe("iran-hormuz");
    expect(resolveInitialIssueId({ kind: "case", id: "x" }, "taiwan-strait")).toBe("taiwan-strait");
    expect(resolveInitialIssueId({ kind: "case", id: "x" }, null)).toBeNull();
    expect(resolveInitialIssueId(null, null)).toBe("russia-ukraine");
    // 레지스트리에 없는 id는 무시하고 다음 규칙으로 넘어간다
    expect(resolveInitialIssueId({ kind: "case", id: "x" }, "nope")).toBeNull();
    expect(resolveInitialIssueId(null, "nope")).toBe("russia-ukraine");
  });
});
