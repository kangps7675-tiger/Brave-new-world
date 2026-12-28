import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  StockFinancialsDrawerView,
  foreignNotice,
  type StockFinancialsLoadState,
} from "@/components/globe/traderWall/StockFinancialsDrawer";
import { containsAdviceWording } from "@/components/globe/markets/SecFinancialsPanel";
import { resolveTraderFinancialsTarget } from "@/lib/marketsAssetFinancials";
import type { SecFinancialPeriod, SecFinancialsResponse } from "@/lib/secFinancials";

function period(
  label: string,
  kind: "quarter" | "annual",
  endDate: string,
  form: string,
  values: Partial<SecFinancialPeriod["values"]> = {},
): SecFinancialPeriod {
  return {
    label,
    kind,
    endDate,
    form,
    filedDate: "2026-10-22",
    accession: "0001628280-26-066928",
    sourceUrl: "https://www.sec.gov/Archives/edgar/data/936468/000162828026066928/lmt-20260927.htm",
    values: {
      revenue: null,
      grossProfit: null,
      operatingIncome: null,
      netIncome: null,
      cash: null,
      totalAssets: null,
      totalLiabilities: null,
      equity: null,
      ...values,
    },
  };
}

const Q3 = period("Q3 2026", "quarter", "2026-09-27", "10-Q", {
  revenue: 20_711_000_000,
  grossProfit: 2_436_000_000,
  operatingIncome: 2_443_000_000,
  netIncome: 1_845_000_000,
  cash: 5_960_000_000,
  totalAssets: 64_510_000_000,
  totalLiabilities: 54_447_000_000,
  equity: 10_063_000_000,
});
const Q2 = period("Q2 2026", "quarter", "2026-06-28", "10-Q", {
  revenue: 20_063_000_000,
  operatingIncome: 2_481_000_000,
  netIncome: 1_788_000_000,
  cash: 3_790_000_000,
  totalAssets: 62_470_000_000,
  totalLiabilities: 53_690_000_000,
  equity: 8_780_000_000,
});
const FY2025 = period("FY2025", "annual", "2025-12-31", "10-K", {
  revenue: 75_048_000_000,
  grossProfit: 7_615_000_000,
  operatingIncome: 7_669_000_000,
  netIncome: 5_035_000_000,
  cash: 4_120_000_000,
  totalAssets: 59_840_000_000,
  totalLiabilities: 53_140_000_000,
  equity: 6_700_000_000,
});

const PAYLOAD: SecFinancialsResponse = {
  ok: true,
  supported: true,
  ticker: "LMT",
  cik: "0000936468",
  companyName: "Lockheed Martin Corp",
  currency: "USD",
  standard: "us-gaap",
  summary: {
    basis: "quarter",
    period: Q3,
    priorPeriod: "Q3 2025",
    metrics: [
      { id: "revenue", value: 20_711_000_000, priorValue: 18_609_000_000, changePercent: 11.3, priorPeriod: "Q3 2025" },
      { id: "operatingIncome", value: 2_443_000_000, priorValue: 2_281_000_000, changePercent: 7.1, priorPeriod: "Q3 2025" },
      { id: "netIncome", value: 1_845_000_000, priorValue: 1_617_000_000, changePercent: 14.1, priorPeriod: "Q3 2025" },
      { id: "cash", value: 5_960_000_000, priorValue: 3_472_000_000, changePercent: 71.7, priorPeriod: "Q3 2025" },
      { id: "totalLiabilities", value: 54_447_000_000, priorValue: null, changePercent: null, priorPeriod: "Q3 2025" },
    ],
  },
  quarters: [Q3, Q2],
  annuals: [FY2025],
  filings: [
    {
      id: "0001628280-26-066928",
      category: "periodic",
      form: "10-Q",
      filingDate: "2026-10-22",
      reportDate: "2026-09-27",
      items: [],
      documentUrl: "https://www.sec.gov/Archives/edgar/data/936468/000162828026066928/lmt-20260927.htm",
      indexUrl: "https://www.sec.gov/Archives/edgar/data/936468/000162828026066928/0001628280-26-066928-index.htm",
    },
    {
      id: "0001628280-26-066780",
      category: "material",
      form: "8-K",
      filingDate: "2026-10-22",
      reportDate: "2026-10-22",
      items: ["2.02", "9.01"],
      documentUrl: "https://www.sec.gov/Archives/edgar/data/936468/000162828026066780/lmt-20261022.htm",
      indexUrl: "https://www.sec.gov/Archives/edgar/data/936468/000162828026066780/0001628280-26-066780-index.htm",
    },
    {
      id: "0001628280-26-004195",
      category: "periodic",
      form: "10-K",
      filingDate: "2026-01-29",
      reportDate: "2025-12-31",
      items: [],
      documentUrl: "https://www.sec.gov/Archives/edgar/data/936468/000162828026004195/lmt-20251231.htm",
      indexUrl: "https://www.sec.gov/Archives/edgar/data/936468/000162828026004195/0001628280-26-004195-index.htm",
    },
    {
      id: "0001225208-26-008538",
      category: "insider",
      form: "4",
      filingDate: "2026-10-27",
      reportDate: "2026-10-23",
      items: [],
      documentUrl: "https://www.sec.gov/Archives/edgar/data/936468/000122520826008538/xslF345X06/doc4.xml",
      indexUrl: "https://www.sec.gov/Archives/edgar/data/936468/000122520826008538/0001225208-26-008538-index.htm",
    },
    {
      id: "0001628280-26-077001",
      category: "periodic",
      form: "6-K",
      filingDate: "2026-11-01",
      reportDate: "2026-10-31",
      items: [],
      documentUrl: "https://www.sec.gov/Archives/edgar/data/936468/000162828026077001/tsm-20261101x6k.htm",
      indexUrl: "https://www.sec.gov/Archives/edgar/data/936468/000162828026077001/0001628280-26-077001-index.htm",
    },
  ],
  primaryFiling: null,
  policyDocs: [],
  policyDocsStatus: "none",
  concepts: {},
  fetchedAt: "2026-12-28T12:00:00.000Z",
};

function render(
  state: StockFinancialsLoadState,
  over: {
    symbol?: string;
    lang?: "ko" | "en";
    initialBasis?: "quarter" | "annual";
    onClose?: () => void;
    onRetry?: () => void;
  } = {},
): string {
  const symbol = over.symbol ?? "LMT";
  return renderToStaticMarkup(
    createElement(StockFinancialsDrawerView, {
      symbol,
      lang: over.lang ?? "ko",
      target: resolveTraderFinancialsTarget(symbol),
      state,
      onClose: over.onClose ?? (() => {}),
      onRetry: over.onRetry,
      initialBasis: over.initialBasis,
    }),
  );
}

describe("StockFinancialsDrawerView — SEC 재무제표 드로어", () => {
  it("미국 개별주 응답의 종목명·티커·CIK·기준 기간·핵심 지표·분기/연간 전환·공시 링크·출처를 렌더링한다", () => {
    const html = render({ status: "ready", data: PAYLOAD });
    expect(html).toContain('data-stock-financials-drawer="LMT"');
    expect(html).toContain('data-stock-financials-target="sec"');
    expect(html).toContain('data-stock-financials-state="ready"');
    expect(html).toContain("PRIMARY RECORD · SEC EDGAR");
    expect(html).toContain("Lockheed Martin Corp");
    expect(html).toContain("CIK 0000936468");
    expect(html).toContain("Q3 2026");
    expect(html).toContain("10-Q");
    expect(html).toContain("USD");
    expect(html).toContain("US-GAAP");

    for (const id of [
      "revenue",
      "grossProfit",
      "operatingIncome",
      "netIncome",
      "cash",
      "totalAssets",
      "totalLiabilities",
      "equity",
    ]) {
      expect(html, id).toContain(`data-stock-financials-metric="${id}"`);
    }
    for (const value of ["$20.71B", "$2.44B", "$1.85B", "$5.96B", "$64.51B", "$54.45B", "$10.06B"]) {
      expect(html, value).toContain(value);
    }
    expect(html).toContain("전년 동기 +11.3%");
    expect(html).toContain("전년 동기 +71.7%");
    expect(html).toMatch(/data-stock-financials-metric-change="totalLiabilities"[\s\S]*?미확인/);

    // 둘 다 있을 때만 분기/연간 전환 버튼이 뜬다
    expect(html).toContain("data-stock-financials-basis-toggle");
    expect(html).toContain('data-stock-financials-basis="quarter"');
    expect(html).toContain('data-stock-financials-basis="annual"');
    expect(html).toContain('data-stock-financials-table="quarter"');
    expect(html).toContain('data-stock-financials-row="revenue"');
    expect(html).toContain('data-stock-financials-cell="revenue:Q3 2026"');
    expect(html).toContain("Q2 2026");

    // 최근 공시 — 8-K·6-K·10-K·10-Q·Form 4
    for (const form of ["8-K", "6-K", "10-K", "10-Q", "Form 4"]) {
      expect(html, form).toContain(form);
    }
    expect(html).toContain("data-stock-financials-filing=\"10-Q\"");
    expect(html).toContain("data-stock-financials-filing=\"8-K\"");
    expect(html).toContain("data-stock-financials-filing=\"6-K\"");
    expect(html).toContain("data-stock-financials-filing=\"4\"");
    expect(html).toContain('href="https://www.sec.gov/Archives/edgar/data/936468/000162828026066928/lmt-20260927.htm"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');

    expect(html).toContain("data-stock-financials-source");
    expect(html).toContain("SEC EDGAR (공식 공개 자료 · 투자 권유 아님)");
    expect(html).toContain("data-stock-financials-close");
    expect(containsAdviceWording(html)).toBe(false);
  });

  it("연간 기준으로 전환하면 연간 재무제표 표를 보여 준다", () => {
    const html = render({ status: "ready", data: PAYLOAD }, { initialBasis: "annual" });
    expect(html).toContain('data-stock-financials-table="annual"');
    expect(html).toContain('data-stock-financials-period-col="FY2025"');
    expect(html).toContain('data-stock-financials-cell="revenue:FY2025"');
    expect(html).toContain("$75.05B");
    expect(html).not.toContain('data-stock-financials-table="quarter"');
  });

  it("분기만 있으면 전환 버튼 없이 단일 기준 안내만 보여 준다", () => {
    const onlyQuarter: SecFinancialsResponse = { ...PAYLOAD, annuals: [] };
    const html = render({ status: "ready", data: onlyQuarter });
    expect(html).not.toContain("data-stock-financials-basis-toggle");
    expect(html).toContain("data-stock-financials-basis-single");
    expect(html).toContain("분기 공시만 확인됩니다");
    expect(html).toContain('data-stock-financials-table="quarter"');
  });

  it("로딩 중에는 스켈레톤과 미확인 안내만 있고 숫자를 채우지 않는다", () => {
    const html = render({ status: "loading" });
    expect(html).toContain('data-stock-financials-state="loading"');
    expect(html).toContain("data-stock-financials-loading");
    expect(html).toContain("SEC EDGAR 재무제표를 불러오는 중");
    expect(html).toContain("animate-pulse");
    expect(html).not.toContain("data-stock-financials-summary");
    expect(html).not.toContain("$20.71B");
  });

  it("레이트 리밋·404·실패 상태는 종류별로 정직한 안내만 보여 준다", () => {
    const rate = render({ status: "failed", code: "rate_limited", httpStatus: 429 }, { onRetry: () => {} });
    expect(rate).toContain('data-stock-financials-failed="rate_limited"');
    expect(rate).toContain("레이트 리밋");
    expect(rate).toContain("data-stock-financials-retry");
    expect(rate).not.toContain("$20.71B");

    const missing = render({ status: "failed", code: "not_found", httpStatus: 404 });
    expect(missing).toContain('data-stock-financials-failed="not_found"');
    expect(missing).toContain("SEC EDGAR에서 이 종목을 찾지 못했습니다");
    expect(missing).not.toContain("$20.71B");

    const generic = render({ status: "failed", code: "network" });
    expect(generic).toContain('data-stock-financials-failed="network"');
    expect(generic).toContain("불러오지 못했습니다");
    expect(generic).not.toContain("$20.71B");
  });

  it("no_xbrl_financials 등 지원 대상 아님 응답은 빈 표 없이 안내 카드로 둔다", () => {
    const unsupported = render({
      status: "ready",
      data: {
        ...PAYLOAD,
        supported: false,
        summary: null,
        quarters: [],
        annuals: [],
        filings: [],
        reason: "no_xbrl_financials",
      },
    });
    expect(unsupported).toContain("data-stock-financials-unsupported");
    expect(unsupported).toContain("SEC EDGAR XBRL 재무 자료가 없습니다");
    expect(unsupported).toContain("no_xbrl_financials");
    expect(unsupported).not.toContain("$20.71B");

    const notListed = render({
      status: "ready",
      data: { ...PAYLOAD, supported: false, summary: null, reason: "not_listed_equity" },
    });
    expect(notListed).toContain("SEC EDGAR(미국 상장사)에서 이 티커를 찾지 못했습니다");
  });

  it("비미국 상장 개별주는 빈 창이 아니라 정직한 미지원 안내 카드를 띄운다", () => {
    for (const symbol of ["005930.KS", "000660.KS"]) {
      const html = render({ status: "loading" }, { symbol });
      expect(html, symbol).toContain(`data-stock-financials-drawer="${symbol}"`);
      expect(html, symbol).toContain('data-stock-financials-target="foreign-equity"');
      expect(html, symbol).toContain('data-stock-financials-foreign="KR"');
      expect(html, symbol).toContain("SEC EDGAR(미국 상장사) 대상 외 종목 · 한국 DART 재무제표 미연결");
      expect(html, symbol).not.toContain("data-stock-financials-loading");
      expect(html, symbol).not.toContain("data-stock-financials-summary");
    }
    expect(foreignNotice("0700.HK", "HK", false)).toContain("홍콩거래소");
    expect(foreignNotice("0700.HK", "HK", false)).toContain("SEC EDGAR(미국 상장사) 대상 외 종목");
    expect(foreignNotice("005930.KS", "KR", false)).toBe(
      "SEC EDGAR(미국 상장사) 대상 외 종목 · 한국 DART 재무제표 미연결",
    );
  });

  it("거시·ETF·선물·코인 등 제외 대상은 드로어를 그리지 않는다", () => {
    for (const symbol of ["NQ=F", "^VIX", "GC=F", "KRW=X", "BTC-USD", "SPY", "FXI", "^GSPC"]) {
      const html = render({ status: "loading" }, { symbol });
      expect(html, symbol).not.toContain("data-stock-financials-drawer");
    }
  });

  it("영어 화면에는 한국어가 남지 않고, 매매 의견 문구도 없다", () => {
    const html = render({ status: "ready", data: PAYLOAD }, { lang: "en" });
    expect(html).toContain("SEC EDGAR (official public filings · not investment advice)");
    expect(html).toContain("Quarterly statements");
    expect(html).toContain("Recent SEC filings");
    expect(html).not.toMatch(/[가-힣]/);
    expect(containsAdviceWording(html)).toBe(false);

    const foreign = render({ status: "loading" }, { symbol: "005930.KS", lang: "en" });
    expect(foreign).toContain("Outside SEC EDGAR (US-listed companies)");
    expect(foreign).not.toMatch(/[가-힣]/);
  });

  it("공시 링크가 http(s)가 아니면 링크를 만들지 않는다", () => {
    const bad: SecFinancialsResponse = {
      ...PAYLOAD,
      filings: [
        {
          ...PAYLOAD.filings[0]!,
          id: "bad",
          form: "8-K",
          documentUrl: "javascript:alert(1)",
          indexUrl: "",
        },
      ],
    };
    const html = render({ status: "ready", data: bad });
    expect(html).not.toContain("javascript:");
    expect(html).not.toContain('data-stock-financials-filing="8-K"');
  });
});
