import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FlowFactViewPanel } from "./FlowFactPanel";
import { AssetDetailCard } from "./AssetDetailCard";
import {
  FLOW_FACT_DISCLAIMER,
  buildFlowFactView,
  containsFlowAdviceWording,
  type FlowFactView,
} from "@/lib/flowFacts";
import type { CftcCotPayload } from "@/lib/cftcCot";
import { buildVolFuturesContrast } from "@/lib/marketVolFuturesContrast";
import type { SecForm4Payload } from "@/lib/secForm4";
import type { StockTickerItem } from "@/lib/stockTickers";

const NOW = Date.parse("2026-12-20T09:49:00Z");

function ticker(symbol: string, changePercent: number | null): StockTickerItem {
  return {
    symbol,
    label: symbol,
    price: 100,
    changePercent,
    changeBasis: "prev-day",
    asOf: "2026-12-18",
    sparkline: [],
  };
}

const TICKERS: StockTickerItem[] = [
  ticker("^OVX", 6.4),
  ticker("CL=F", 0.3),
  ticker("BZ=F", -0.1),
  ticker("^GVZ", 1.2),
  ticker("GC=F", 0.2),
  ticker("^VIX", -1.4),
  ticker("ES=F", 0.4),
  ticker("NQ=F", 0.5),
];

const COT: CftcCotPayload = {
  ok: true,
  fetchedAt: "2026-12-20T00:00:00.000Z",
  reportDate: "2026-12-15",
  windowWeeks: 260,
  markets: [
    {
      id: "wti",
      code: "067651",
      nameKo: "WTI 원유",
      nameEn: "WTI Crude",
      reportDate: "2026-12-15",
      openInterest: 1_800_000,
      nonCommercial: {
        long: 250_000,
        short: 150_000,
        net: 100_000,
        weeklyChange: 12_500,
        percentile: 92.4,
        sampleSize: 260,
        zone: "long-extreme",
        history: [1, 2, 3],
        reportDate: "2026-12-15",
      },
      leveraged: {
        long: 180_000,
        short: 120_000,
        net: 60_000,
        weeklyChange: -2_000,
        percentile: 61.5,
        sampleSize: 260,
        zone: "neutral",
        history: [1, 2, 3],
        reportDate: "2026-12-15",
      },
    },
  ],
  sources: [
    { id: "cftc-legacy", ok: true, count: 260 },
    { id: "cftc-disaggregated", ok: true, count: 260 },
  ],
  notes: [],
};

const SEC_FORM4: SecForm4Payload = {
  ok: true,
  supported: true,
  ticker: "LMT",
  cik: "0000936468",
  companyName: "LOCKHEED MARTIN CORP",
  fetchedAt: "2026-12-20T00:00:00.000Z",
  sources: [
    { id: "sec-submissions", ok: true, count: 2 },
    { id: "sec-form4-xml", ok: true, count: 2 },
  ],
  summary: {
    windowDays: 90,
    fromDate: "2026-09-22",
    toDate: "2026-12-21",
    filingsInWindow: 2,
    filingsProcessed: 2,
    filingsTruncated: 0,
    filingsFailed: 0,
    filingsWithTransactions: 2,
    insiderCount: 1,
    transactionCount: 3,
    acquisitions: { count: 1, shares: 1000, amountUsd: 500_000, unpricedCount: 0 },
    dispositions: { count: 1, shares: 200, amountUsd: 102_000, unpricedCount: 0 },
    otherCount: 1,
    otherCodes: [{ code: "M", count: 1 }],
    tenB5OneFilings: 0,
    recentTransactions: [
      {
        accessionNumber: "0001225208-26-009522",
        form: "4",
        filingDate: "2026-12-08",
        ownerCik: "0001218672",
        ownerName: "TAICLET JAMES D JR",
        securityTitle: "Common Stock",
        transactionDate: "2026-12-04",
        code: "P",
        acquiredDisposed: "A",
        shares: 1000,
        pricePerShare: 500,
        amountUsd: 500_000,
        derivative: false,
      },
    ],
  },
};

function commodityView(): FlowFactView {
  return buildFlowFactView({
    symbol: "CL=F",
    now: NOW,
    cot: COT,
    volModel: buildVolFuturesContrast(TICKERS, { now: NOW }),
    secForm4: null,
  });
}

function equityView(): FlowFactView {
  return buildFlowFactView({
    symbol: "LMT",
    now: NOW,
    cot: null,
    volModel: null,
    secForm4: SEC_FORM4,
  });
}

function render(view: FlowFactView, lang: "ko" | "en" = "ko"): string {
  return renderToStaticMarkup(createElement(FlowFactViewPanel, { view, lang }));
}

function visibleText(html: string): string {
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function countOccurrences(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1;
}

describe("FlowFactViewPanel — SSR 렌더", () => {
  it("원유 카드: 고지가 위아래 두 번, COT 비상업·관리형 머니·변동성 괴리 행을 렌더한다", () => {
    const html = render(commodityView());
    expect(html).toContain("data-flow-fact-panel");
    expect(html).toContain('data-flow-fact-kind="market"');
    expect(html).toContain("수급·포지션 팩트");
    expect(html).toContain('data-flow-fact-row="cot-noncommercial"');
    expect(html).toContain('data-flow-fact-row="cot-leveraged"');
    expect(html).toContain('data-flow-fact-row="volfut-contrast"');
    expect(html).toContain("92.4%ile");
    expect(html).toContain("비상업 롱 극단");
    expect(html).toContain("옵션 변동성 선행 · 선물 보합");
    expect(html).toContain('data-flow-fact-disclaimer="top"');
    expect(html).toContain('data-flow-fact-disclaimer="bottom"');
    expect(countOccurrences(html, FLOW_FACT_DISCLAIMER.ko)).toBe(2);
    expect(visibleText(html)).toContain("참고용 관측·실측 팩트 — 투자 권유나 매매 의견이 아닙니다.");
    expect(containsFlowAdviceWording(visibleText(html))).toBe(false);
  });

  it("영어 카드: 모든 문구가 영어이고 금지어가 없다", () => {
    const html = render(commodityView(), "en");
    expect(html).toContain("FLOW · POSITION FACTS");
    expect(html).toContain("Non-commercial long extreme");
    expect(html).toContain("Options volatility leads");
    expect(countOccurrences(html, FLOW_FACT_DISCLAIMER.en)).toBe(2);
    expect(containsFlowAdviceWording(visibleText(html))).toBe(false);
  });

  it("미국 개별주 카드: Form 4 공시·장내 취득·장내 처분·그 외 코드 행을 렌더한다", () => {
    const html = render(equityView());
    expect(html).toContain('data-flow-fact-kind="us-equity"');
    expect(html).toContain('data-flow-fact-row="sec-form4-filings"');
    expect(html).toContain('data-flow-fact-row="sec-form4-acquire"');
    expect(html).toContain('data-flow-fact-row="sec-form4-dispose"');
    expect(html).toContain('data-flow-fact-row="sec-form4-other"');
    expect(html).toContain("2건 · 내부자 1명");
    expect(html).toContain("$500.0K");
    expect(html).toContain("장내 취득 (코드 P)");
    expect(html).toContain("장내 처분 (코드 S)");
    expect(countOccurrences(html, FLOW_FACT_DISCLAIMER.ko)).toBe(2);
    expect(containsFlowAdviceWording(visibleText(html))).toBe(false);
  });

  it("불러오는 중에는 행 대신 로딩 문구만 보여 주고 고지는 그대로 붙인다", () => {
    const loadingView = buildFlowFactView({
      symbol: "CL=F",
      now: NOW,
      cot: null,
      volModel: null,
      secForm4: null,
      loading: true,
    });
    const html = render(loadingView);
    expect(html).toContain("data-flow-fact-loading");
    expect(html).toContain("불러오는 중");
    expect(html).not.toContain("data-flow-fact-rows");
    expect(html).not.toContain("미확인 — 자료 없음");
    expect(countOccurrences(html, FLOW_FACT_DISCLAIMER.ko)).toBe(2);
  });

  it("응답이 없으면 미확인 행을, 대응 자료가 없으면 해당 자료 없음 행을 렌더한다", () => {
    const missing = buildFlowFactView({
      symbol: "GC=F",
      now: NOW,
      cot: null,
      volModel: null,
      secForm4: null,
    });
    const missingHtml = render(missing);
    expect(missingHtml).toContain('data-flow-fact-state="unavailable"');
    expect(missingHtml).toContain("미확인");
    expect(containsFlowAdviceWording(visibleText(missingHtml))).toBe(false);

    const none = buildFlowFactView({
      symbol: "TTF",
      now: NOW,
      cot: null,
      volModel: null,
      secForm4: null,
    });
    const noneHtml = render(none);
    expect(noneHtml).toContain('data-flow-fact-kind="none"');
    expect(noneHtml).toContain('data-flow-fact-state="none"');
    expect(noneHtml).toContain("해당 자료 없음");
    expect(countOccurrences(noneHtml, FLOW_FACT_DISCLAIMER.ko)).toBe(2);
  });
});

describe("자산 상세 카드 연결", () => {
  function renderAssetDetail(symbol: string): string {
    const row: StockTickerItem = {
      ...ticker(symbol, 1.2),
      label: symbol,
      price: 500,
      asOf: "2026-12-18",
      sparkline: [490, 495, 500],
      sparklineAt: [NOW - 2 * 86_400_000, NOW - 86_400_000, NOW],
    };
    return renderToStaticMarkup(
      createElement(AssetDetailCard, {
        row,
        lang: "ko",
        signals: [],
        dispatches: [],
        news: [],
        now: NOW,
        onClose: () => {},
        onOpenDeepReport: () => {},
      }),
    );
  }

  it("데스크톱 자산 상세 카드에 수급 팩트·과거 실측 반응표가 함께 붙는다", () => {
    const html = renderAssetDetail("LMT");
    expect(html).toContain("data-asset-detail-card=\"LMT\"");
    expect(html).toContain("data-flow-fact-panel");
    expect(html).toContain("data-historical-reaction-panel");
    expect(html).toContain("수급·포지션 팩트");
    expect(html).toContain("과거 유사 사건 실측 반응");
    expect(html).not.toContain("<script");
  });

  it("원유 자산 상세 카드에서도 두 블록이 붙고 실측 표는 원유 행을 강조한다", () => {
    const html = renderAssetDetail("CL=F");
    expect(html).toContain("data-flow-fact-panel");
    expect(html).toContain("data-historical-reaction-panel");
    expect(html).toContain('data-historical-reaction-highlight="oil"');
    expect(html).toContain('data-historical-reaction-row="oil"');
  });
});
