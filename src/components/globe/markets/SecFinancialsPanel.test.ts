import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  CompanyNewsList,
  SecFinancialsPanelView,
  containsAdviceWording,
  formatSecChangePercent,
  formatSecFinancialAmount,
  formatSecFinancialExact,
} from "@/components/globe/markets/SecFinancialsPanel";
import { AssetDetailCard } from "@/components/globe/markets/AssetDetailCard";
import type { OfficialRecord } from "@/lib/officialRecords";
import type { SecFinancialPeriod, SecFinancialsResponse } from "@/lib/secFinancials";
import type { CompanyNewsItem } from "@/lib/companyNews";
import {
  containsCausalClaimWording,
  stockWindowCluesEmpty,
  stockWindowCluesNote,
  stockWindowCluesTitle,
} from "@/lib/stockWindowClues";
import type { StockTickerItem } from "@/lib/stockTickers";

const NOW = Date.parse("2026-12-20T09:00:00Z");

function period(
  label: string,
  kind: "quarter" | "annual",
  endDate: string,
  form: string,
  values: Partial<SecFinancialPeriod["values"]>,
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

const QUARTERS: SecFinancialPeriod[] = [
  period("Q3 2026", "quarter", "2026-09-27", "10-Q", {
    revenue: 20_711_000_000,
    grossProfit: 2_436_000_000,
    operatingIncome: 2_443_000_000,
    netIncome: 1_845_000_000,
    cash: 5_960_000_000,
    totalAssets: 64_510_000_000,
    totalLiabilities: 54_447_000_000,
    equity: 10_063_000_000,
  }),
  // 매출총이익 태그가 없는 분기 — 「—」로 비워야 한다
  period("Q2 2026", "quarter", "2026-06-28", "10-Q", {
    revenue: 20_063_000_000,
    operatingIncome: 2_481_000_000,
    netIncome: 1_788_000_000,
    cash: 3_790_000_000,
    totalAssets: 62_470_000_000,
    totalLiabilities: 53_690_000_000,
    equity: 8_780_000_000,
  }),
  period("Q1 2026", "quarter", "2026-03-29", "10-Q", {
    revenue: 18_021_000_000,
    operatingIncome: 2_143_000_000,
    netIncome: 1_494_000_000,
  }),
  period("Q3 2025", "quarter", "2025-09-28", "10-Q", {
    revenue: 18_609_000_000,
    operatingIncome: 2_281_000_000,
    netIncome: 1_617_000_000,
    cash: 3_472_000_000,
  }),
];

const ANNUALS: SecFinancialPeriod[] = [
  period("FY2025", "annual", "2025-12-31", "10-K", {
    revenue: 75_048_000_000,
    grossProfit: 7_615_000_000,
    operatingIncome: 7_669_000_000,
    netIncome: 5_035_000_000,
    cash: 4_120_000_000,
    totalAssets: 59_840_000_000,
    totalLiabilities: 53_140_000_000,
    equity: 6_700_000_000,
  }),
  period("FY2024", "annual", "2024-12-31", "10-K", { revenue: 71_043_000_000 }),
  period("FY2023", "annual", "2023-12-31", "10-K", { revenue: 67_571_000_000 }),
];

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
    period: QUARTERS[0]!,
    priorPeriod: "Q3 2025",
    metrics: [
      { id: "revenue", value: 20_711_000_000, priorValue: 18_609_000_000, changePercent: 11.3, priorPeriod: "Q3 2025" },
      { id: "operatingIncome", value: 2_443_000_000, priorValue: 2_281_000_000, changePercent: 7.1, priorPeriod: "Q3 2025" },
      { id: "netIncome", value: 1_845_000_000, priorValue: 1_617_000_000, changePercent: 14.1, priorPeriod: "Q3 2025" },
      { id: "cash", value: 5_960_000_000, priorValue: 3_472_000_000, changePercent: 71.7, priorPeriod: "Q3 2025" },
      { id: "totalLiabilities", value: 54_447_000_000, priorValue: null, changePercent: null, priorPeriod: "Q3 2025" },
    ],
  },
  quarters: QUARTERS,
  annuals: ANNUALS,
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
  ],
  primaryFiling: null,
  policyDocs: [
    {
      id: "2026-25632",
      title: "Arms Sales Notification",
      publishedDate: "2026-11-20",
      agency: "Defense Department",
      type: "Notice",
      url: "https://www.federalregister.gov/documents/2026/11/20/2026-25632/arms-sales-notification",
      summary: "The DoD is publishing the unclassified text of an arms sales notification.",
      bisExportControl: false,
    },
    {
      id: "2026-99999",
      title: "Export Administration Regulations: Entity List additions",
      publishedDate: "2026-12-01",
      agency: "Industry and Security Bureau",
      type: "Rule",
      url: "https://www.federalregister.gov/documents/2026/12/01/2026-99999/export-administration-regulations",
      summary: "BIS adds entities to the Entity List.",
      bisExportControl: true,
    },
  ],
  policyDocsStatus: "ok",
  concepts: {
    revenue: "us-gaap:Revenues",
    grossProfit: "us-gaap:GrossProfit",
    operatingIncome: "us-gaap:OperatingIncomeLoss",
    netIncome: "us-gaap:NetIncomeLoss",
    cash: "us-gaap:CashAndCashEquivalentsAtCarryingValue",
    totalAssets: "us-gaap:Assets",
    totalLiabilities: "us-gaap:Liabilities",
    equity: "us-gaap:StockholdersEquity",
  },
  fetchedAt: "2026-12-20T09:00:00.000Z",
};
PAYLOAD.primaryFiling = PAYLOAD.filings[0]!;

function render(over: Partial<Parameters<typeof SecFinancialsPanelView>[0]> = {}): string {
  return renderToStaticMarkup(
    createElement(SecFinancialsPanelView, {
      ticker: "LMT",
      lang: "ko",
      state: "ready",
      payload: PAYLOAD,
      expanded: false,
      onToggle: () => {},
      ...over,
    }),
  );
}

function tickerRow(symbol: string): StockTickerItem {
  return {
    symbol,
    label: symbol,
    price: symbol === "LMT" ? 512.4 : 81.32,
    changePercent: 1.24,
    changeBasis: "prev-day",
    asOf: null,
    sparkline: [500, 505, 510, 512],
    sparklineAt: [NOW - 3 * 86_400_000, NOW - 2 * 86_400_000, NOW - 86_400_000, NOW],
  };
}

function renderAssetCard(symbol: string, lang: "ko" | "en" = "ko"): string {
  return renderToStaticMarkup(
    createElement(AssetDetailCard, {
      row: tickerRow(symbol),
      lang,
      signals: [],
      dispatches: [],
      news: [],
      now: NOW,
      onClose: () => {},
      onOpenDeepReport: () => {},
    }),
  );
}

describe("SecFinancialsPanelView — 기본 요약(5초 스캔)", () => {
  it("PRIMARY RECORD · SEC EDGAR 배지, 기준 기간, 핵심 5개 지표와 전년 동기 대비 증감, 원문 열기 버튼", () => {
    const html = render();
    expect(html).toContain("data-sec-financials");
    expect(html).toContain('data-sec-financials-ticker="LMT"');
    expect(html).toContain("PRIMARY RECORD · SEC EDGAR");
    expect(html).toContain("SEC EDGAR 공식 재무 요약");
    expect(html).toContain("Q3 2026");
    expect(html).toContain("10-Q");
    expect(html).toContain("USD");
    expect(html).toContain("US-GAAP");

    // 핵심 5개 지표 — 매출·영업이익·순이익·현금성자산·총부채
    for (const id of ["revenue", "operatingIncome", "netIncome", "cash", "totalLiabilities"]) {
      expect(html).toContain(`data-sec-financials-metric="${id}"`);
    }
    for (const label of ["매출", "영업이익", "순이익", "현금성자산", "총부채"]) {
      expect(html).toContain(label);
    }
    expect(html).toContain("$20.71B");
    expect(html).toContain("$2.44B");
    expect(html).toContain("$1.85B");
    expect(html).toContain("$5.96B");
    expect(html).toContain("$54.45B");
    // 직전(전년 동기) 대비 증감 — 값이 있는 지표만 계산해 적는다
    expect(html).toContain("Q3 2025 대비 +11.3%");
    expect(html).toContain("+7.1%");
    expect(html).toContain("+71.7%");
    // 직전 값이 없는 총부채는 증감을 지어내지 않는다
    expect(html).toMatch(/data-sec-metric-change="totalLiabilities"[\s\S]*?미확인/);

    // 최근 10-K/10-Q 원문 열기 버튼
    expect(html).toContain("data-sec-financials-primary-filing=\"10-Q\"");
    expect(html).toContain("최근 10-Q 원문 열기 ↗");
    expect(html).toContain('href="https://www.sec.gov/Archives/edgar/data/936468/000162828026066928/lmt-20260927.htm"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');

    // 더보기 버튼은 접힌 상태
    expect(html).toContain("data-sec-financials-toggle");
    expect(html).toContain("재무제표 · 기업 뉴스 더보기 ▾");
    expect(html).toContain('aria-expanded="false"');
    // 기본 화면에는 상세 표·공시 목록·기업 뉴스가 없다
    expect(html).not.toContain("data-sec-financials-detail");
    expect(html).not.toContain("data-sec-financials-table");
    expect(html).not.toContain("data-sec-filings-list");
    expect(html).not.toContain("data-company-news");
  });

  it("기본 첫 화면 — 지정학·안보 공시 요약(BIS·DSCA·최근 8-K)과 5지표가 먼저 선다", () => {
    const html = render();
    expect(html).toContain("data-sec-geo-digest");
    expect(html).toContain("지정학·안보 공시 요약");
    expect(html).toContain('data-sec-geo-badge="bis"');
    expect(html).toContain("BIS 수출통제");
    expect(html).toContain('data-sec-geo-badge="dsca"');
    expect(html).toContain("DSCA 무기수출");
    expect(html).toContain('data-sec-geo-badge="8k"');
    expect(html).toContain('data-sec-geo-8k-items="2.02,9.01"');
    // 요약이 5지표보다 먼저 서고, 회사 뉴스·상세는 접힘
    expect(html.indexOf("data-sec-geo-digest")).toBeLessThan(html.indexOf("data-sec-financials-summary"));
    expect(html).not.toContain("data-company-news");
    // 영어 화면에도 한국어가 남지 않는다
    const en = render({ lang: "en" });
    expect(en).toContain("Geopolitics · security disclosure digest");
    expect(en).toContain("BIS export control");
    expect(en).toContain("DSCA arms sale");
    expect(en).not.toMatch(/[가-힣]/);
  });

  it("면책 문구는 요청한 문장 그대로다 — 투자 권유·매매 의견이 아니다", () => {
    const ko = render();
    expect(ko).toContain("data-sec-financials-disclaimer");
    expect(ko).toContain("SEC EDGAR 1차 공시 데이터 원문 대조용이며 투자 권유·매매 의견이 아닙니다");
    const en = render({ lang: "en" });
    expect(en).toContain("Primary SEC EDGAR filing data for factual reference only — not investment advice.");
  });

  it("매수·매도·추천 같은 투자 의견 문구가 없다", () => {
    for (const html of [render(), render({ expanded: true }), render({ lang: "en", expanded: true })]) {
      expect(containsAdviceWording(html)).toBe(false);
    }
  });

  it("불러오는 중·실패 상태는 숫자 없이 미확인만 적는다", () => {
    const loading = render({ state: "loading", payload: null });
    expect(loading).toContain("data-sec-financials-loading");
    expect(loading).toContain("SEC EDGAR 공시를 불러오는 중");
    expect(loading).not.toContain("$20.71B");
    expect(loading).not.toContain("data-sec-financials-toggle");
    expect(loading).not.toContain("data-sec-financials-disclaimer");

    const failed = render({ state: "failed", payload: null });
    expect(failed).toContain("data-sec-financials-failed");
    expect(failed).toContain("미확인");
    expect(failed).not.toContain("$20.71B");

    const okFalse = render({ state: "ready", payload: { ...PAYLOAD, ok: false, supported: false } });
    expect(okFalse).toContain("data-sec-financials-failed");
    expect(okFalse).not.toContain("$20.71B");

    const unsupported = render({
      state: "ready",
      payload: { ...PAYLOAD, ok: true, supported: false, summary: null, quarters: [], annuals: [], reason: "no_xbrl_financials" },
    });
    expect(unsupported).toContain("data-sec-financials-unsupported");
    expect(unsupported).toContain("미확인");
    expect(unsupported).not.toContain("$20.71B");
  });
});

describe("SecFinancialsPanelView — 「재무제표 더보기」 상세", () => {
  it("최근 4분기와 최근 3개년 손익계산서·재무상태표 비교표를 펼친다", () => {
    const html = render({ expanded: true });
    expect(html).toContain("data-sec-financials-detail");
    expect(html).toContain("재무제표 · 기업 뉴스 접기 ▴");
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain("최근 4분기");
    expect(html).toContain("최근 3개년");
    // 펼치면 맨 아래 「기업 뉴스」 목록도 함께 열린다
    expect(html).toContain("data-company-news");
    expect(html.indexOf("data-sec-financials-detail")).toBeLessThan(html.indexOf("data-company-news"));

    const quartersTable = html.slice(html.indexOf('data-sec-financials-table="quarters"'));
    const annualsTable = html.slice(html.indexOf('data-sec-financials-table="annuals"'));
    for (const label of ["Q3 2026", "Q2 2026", "Q1 2026", "Q3 2025"]) {
      expect(quartersTable).toContain(`data-sec-period="${label}"`);
    }
    for (const label of ["FY2025", "FY2024", "FY2023"]) {
      expect(annualsTable).toContain(`data-sec-period="${label}"`);
    }
    // 손익계산서 4개 + 재무상태표 4개 행
    for (const metric of ["revenue", "grossProfit", "operatingIncome", "netIncome", "cash", "totalAssets", "totalLiabilities", "equity"]) {
      expect(quartersTable).toContain(`data-sec-row="${metric}"`);
      expect(annualsTable).toContain(`data-sec-row="${metric}"`);
    }
    expect(quartersTable).toContain("매출총이익");
    expect(quartersTable).toContain("재무상태표");
    expect(quartersTable).toContain("$20.71B");
    expect(annualsTable).toContain("$75.05B");

    // 없는 값은 —로 두고 계산하지 않는다
    const q2Gross = html.slice(html.indexOf('data-sec-cell="grossProfit:Q2 2026"'));
    expect(q2Gross).toContain('data-sec-cell-empty="1"');
    expect(q2Gross.slice(0, q2Gross.indexOf("</td>"))).toContain(">—");
    // 4분기(10-K 연차만 태깅)를 계산해 채우지 않는다는 안내
    expect(html).toContain("data-sec-financials-quarters-note");
    expect(html).toContain("10-K·20-F는 연차만 태깅하므로 4분기를 계산해 채우지 않습니다");
  });

  it("「중요 문서 · OSINT 공시 메뉴」 — 정기·8-K·내부자(Form 4)·정책 탭과 건수가 나온다", () => {
    const html = render({ expanded: true });
    for (const id of ["periodic", "material", "insider", "policy"]) {
      expect(html).toContain(`data-sec-filing-tab="${id}"`);
    }
    expect(html).toContain("중요 문서 · OSINT 공시 메뉴");
    expect(html).toContain("정기 보고서");
    expect(html).toContain("중대 사건 · 8-K");
    expect(html).toContain("내부자 · Form 4");
    expect(html).toContain("정책·규제");
    // 기본 탭은 정기 보고서 — 10-Q·10-K만 보이고 8-K는 다른 탭에 있다
    expect(html).toContain('data-sec-filing-panel="periodic"');
    expect(html).toContain('data-sec-filing-form="10-Q"');
    expect(html).toContain('data-sec-filing-form="10-K"');
    expect(html).not.toContain('data-sec-filing="0001628280-26-066780"');
  });

  it("중대 사건 탭: 8-K 공시와 항목 코드·원문 직링크를 보여 준다", () => {
    const html = render({ expanded: true, initialFilingTab: "material" });
    expect(html).toContain('data-sec-filing-panel="material"');
    expect(html).toContain('data-sec-filing="0001628280-26-066780"');
    expect(html).toContain('data-sec-filing-form="8-K"');
    expect(html).toContain('data-sec-filing-category="material"');
    expect(html).toContain('data-sec-filing-items="2.02,9.01"');
    expect(html).toContain("실적");
    expect(html).toContain('data-sec-filing-link="0001628280-26-066780"');
    expect(html).toContain('href="https://www.sec.gov/Archives/edgar/data/936468/000162828026066780/lmt-20261022.htm"');
    expect(html).not.toContain('data-sec-filing-form="10-Q"');
  });

  it("내부자 탭: Form 4 공시와 지분 변동 보고서 안내·원문 직링크를 보여 준다", () => {
    const html = render({ expanded: true, initialFilingTab: "insider" });
    expect(html).toContain('data-sec-filing-panel="insider"');
    expect(html).toContain('data-sec-filing-form="4"');
    expect(html).toContain('data-sec-filing-category="insider"');
    expect(html).toContain("임원·내부자 지분 변동 보고서");
    expect(html).toContain('href="https://www.sec.gov/Archives/edgar/data/936468/000122520826008538/xslF345X06/doc4.xml"');
    expect(html).not.toContain('data-sec-filing-form="8-K"');
  });

  it("정책·규제 탭: 연방관보 문서와 BIS 수출통제 배지·원문 링크를 보여 준다", () => {
    const html = render({ expanded: true, initialFilingTab: "policy" });
    expect(html).toContain('data-sec-filing-panel="policy"');
    expect(html).toContain('data-sec-policy-list');
    expect(html).toContain('data-sec-policy-doc="2026-25632"');
    expect(html).toContain("Arms Sales Notification");
    expect(html).toContain("Defense Department");
    expect(html).toContain('data-sec-policy-doc="2026-99999"');
    expect(html).toContain('data-sec-policy-bis');
    expect(html).toContain("BIS 수출통제");
    expect(html).toContain('href="https://www.federalregister.gov/documents/2026/11/20/2026-25632/arms-sales-notification"');
    expect(html).toContain("미 연방관보 Federal Register");
  });

  it("정책 문서가 없거나 연방관보 조회가 실패하면 지어내지 않고 미확인으로 적는다", () => {
    const none = render({
      expanded: true,
      initialFilingTab: "policy",
      payload: { ...PAYLOAD, policyDocs: [], policyDocsStatus: "none" },
    });
    expect(none).toContain("data-sec-financials-policy-empty");
    expect(none).toContain("관련 연방관보 규제·정책 문서 없음 — 미확인");
    expect(none).not.toContain("data-sec-policy-doc");

    const failed = render({
      expanded: true,
      initialFilingTab: "policy",
      payload: { ...PAYLOAD, policyDocs: [], policyDocsStatus: "unavailable" },
    });
    expect(failed).toContain("연방관보 조회 실패 — 미확인");
    expect(failed).toContain('data-sec-policy-status="unavailable"');
  });

  it("공시가 없는 카테고리는 빈 목록 문구를 미확인으로 보여 준다", () => {
    const html = render({
      expanded: true,
      initialFilingTab: "insider",
      payload: { ...PAYLOAD, filings: PAYLOAD.filings.filter((f) => f.category !== "insider") },
    });
    expect(html).toContain('data-sec-filings-empty="insider"');
    expect(html).toContain("최근 Form 4 내부자 공시 없음 — 미확인.");
  });

  it("분기 태그가 없는 외국 발행사(TSM형)는 분기 표 대신 안내만 두고 3개년 연차 표를 보여 준다", () => {
    const tsm: SecFinancialsResponse = {
      ...PAYLOAD,
      ticker: "TSM",
      companyName: "Taiwan Semiconductor Manufacturing Co Ltd",
      currency: "USD",
      standard: "ifrs",
      summary: {
        basis: "annual",
        period: ANNUALS[0]!,
        priorPeriod: "FY2024",
        metrics: [
          { id: "revenue", value: 88_268_000_000, priorValue: 70_599_000_000, changePercent: 25, priorPeriod: "FY2024" },
          { id: "operatingIncome", value: 40_319_000_000, priorValue: 30_100_000_000, changePercent: 34, priorPeriod: "FY2024" },
          { id: "netIncome", value: 35_327_000_000, priorValue: 27_800_000_000, changePercent: 27.1, priorPeriod: "FY2024" },
          { id: "cash", value: 64_887_000_000, priorValue: 47_900_000_000, changePercent: 35.6, priorPeriod: "FY2024" },
          { id: "totalLiabilities", value: 73_574_000_000, priorValue: 67_900_000_000, changePercent: 8.4, priorPeriod: "FY2024" },
        ],
      },
      quarters: [],
      filings: [
        {
          id: "0001628280-26-025362",
          category: "periodic",
          form: "20-F",
          filingDate: "2026-04-16",
          reportDate: "2025-12-31",
          items: [],
          documentUrl: "https://www.sec.gov/Archives/edgar/data/1046179/000162828026025362/tsm-20251231.htm",
          indexUrl: "https://www.sec.gov/Archives/edgar/data/1046179/000162828026025362/0001628280-26-025362-index.htm",
        },
      ],
      primaryFiling: null,
      policyDocs: [],
      policyDocsStatus: "none",
      concepts: { revenue: "ifrs-full:Revenue", netIncome: "ifrs-full:ProfitLossAttributableToOwnersOfParent" },
    };
    tsm.primaryFiling = tsm.filings[0]!;
    const html = render({ ticker: "TSM", payload: tsm, expanded: true });
    expect(html).toContain("IFRS (20-F)");
    expect(html).toContain("data-sec-financials-no-quarters");
    expect(html).toContain("SEC XBRL에 분기 태그가 없습니다");
    expect(html).not.toContain('data-sec-financials-table="quarters"');
    expect(html).toContain('data-sec-financials-table="annuals"');
    expect(html).toContain("$88.27B");
    expect(html).toContain("FY2024 대비 +25.0%");
    expect(html).toContain("최근 20-F 원문 열기 ↗");
    expect(html).toContain("ifrs-full:Revenue");
  });

  it("영어 화면에는 한국어가 남지 않는다", () => {
    const collapsed = render({ lang: "en", expanded: false });
    expect(collapsed).not.toMatch(/[가-힣]/);
    expect(collapsed).toContain("SEC EDGAR official financial summary");
    expect(collapsed).toContain("More financials &amp; company news ▾");
    expect(collapsed).toContain("Open latest 10-Q ↗");

    const html = render({ lang: "en", expanded: true });
    expect(html).not.toMatch(/[가-힣]/);
    expect(html).toContain("Hide financials &amp; company news ▴");
    expect(html).toContain("Last 4 quarters");
    expect(html).toContain("Last 3 fiscal years");
    expect(html).toContain("Important filings · OSINT menu");
    expect(html).toContain("Periodic reports");
    expect(html).toContain("vs Q3 2025 +11.3%");
  });
});

describe("SecFinancialsPanelView — 숫자 서식", () => {
  it("금액은 통화 기호와 B/M/T 단위로 줄이고, 없는 값은 —로 둔다", () => {
    expect(formatSecFinancialAmount(20_711_000_000, "USD")).toBe("$20.71B");
    expect(formatSecFinancialAmount(5_960_000_000, "USD")).toBe("$5.96B");
    expect(formatSecFinancialAmount(-2_500_000_000, "USD")).toBe("−$2.50B");
    expect(formatSecFinancialAmount(2_894_307_700_000, "TWD")).toBe("NT$2.89T");
    expect(formatSecFinancialAmount(32_667_300_000, "EUR")).toBe("€32.67B");
    expect(formatSecFinancialAmount(12_340_000, "USD")).toBe("$12.3M");
    expect(formatSecFinancialAmount(0, "USD")).toBe("$0");
    expect(formatSecFinancialAmount(null, "USD")).toBe("—");
    expect(formatSecFinancialAmount(undefined, "USD")).toBe("—");
    expect(formatSecFinancialAmount(Number.NaN, "USD")).toBe("—");
    // 통화를 모르면 단위만 적는다
    expect(formatSecFinancialAmount(1_500_000_000, null)).toBe("1.50B");
  });

  it("정확한 원값과 증감률 서식 — 0 이하·없는 값은 증감률을 만들지 않는다", () => {
    expect(formatSecFinancialExact(20_711_000_000, "USD")).toBe("20,711,000,000 USD");
    expect(formatSecFinancialExact(null, "USD")).toBe("");
    expect(formatSecChangePercent(11.3)).toBe("+11.3%");
    expect(formatSecChangePercent(-4.25)).toBe("−4.3%");
    expect(formatSecChangePercent(0)).toBe("0.0%");
    expect(formatSecChangePercent(123.4)).toBe("+123%");
    expect(formatSecChangePercent(null)).toBe("—");
  });
});

describe("CompanyNewsList — 모달 하단 「기업 뉴스」", () => {
  const NEWS: CompanyNewsItem[] = [
    {
      id: "https://www.reuters.com/business/aerospace-defense/lmt-contract-20261218/",
      title: "Lockheed Martin wins Pentagon contract for missile defense sensors",
      source: "Reuters",
      tier: 1,
      publishedAt: "2026-12-18T14:05:00.000Z",
      link: "https://www.reuters.com/business/aerospace-defense/lmt-contract-20261218/",
    },
    {
      id: "https://www.defensenews.com/industry/2026/12/17/lmt/" ,
      title: "Lockheed Martin delivers first upgraded radar",
      source: "Defense News",
      tier: 2,
      publishedAt: "2026-12-17T08:30:00.000Z",
      link: "https://www.defensenews.com/industry/2026/12/17/lmt/",
    },
  ];

  function renderNews(over: Partial<Parameters<typeof CompanyNewsList>[0]> = {}): string {
    return renderToStaticMarkup(
      createElement(CompanyNewsList, {
        ticker: "LMT",
        lang: "ko",
        status: "ready",
        items: NEWS,
        provider: "google",
        ...over,
      }),
    );
  }

  it("기사 제목·매체·날짜와 「원문 열기」 버튼만 보여 주고 URL 문자열을 본문에 노출하지 않는다", () => {
    const html = renderNews();
    expect(html).toContain("data-company-news");
    expect(html).toContain('data-company-news-ticker="LMT"');
    expect(html).toContain("기업 뉴스");
    expect(html).toContain("data-company-news-item");
    expect(html).toContain("Lockheed Martin wins Pentagon contract for missile defense sensors");
    expect(html).toContain("Reuters");
    expect(html).toContain("2026-12-18");
    expect(html).toContain("Defense News");
    expect(html).toContain("원문 열기 ↗");
    expect(html).toContain('data-company-news-link');
    expect(html).toContain('href="https://www.reuters.com/business/aerospace-defense/lmt-contract-20261218/"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain("Google News RSS");
    // 표시 문구(태그 밖 텍스트)에는 주소를 쓰지 않는다
    const visibleText = html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
    expect(visibleText).not.toContain("http");
    expect(visibleText).not.toContain("www.");
    expect(visibleText).not.toContain(".com");
    expect(containsAdviceWording(visibleText)).toBe(false);
  });

  it("불러오는 중에는 확인 중 안내, 실패·0건이면 「확인된 최신 기업 뉴스 없음」", () => {
    const loading = renderNews({ status: "loading", items: [], provider: null });
    expect(loading).toContain("data-company-news-loading");
    expect(loading).toContain("기업 뉴스 확인 중…");
    expect(loading).not.toContain("data-company-news-item");

    const empty = renderNews({ status: "ready", items: [], provider: null });
    expect(empty).toContain("data-company-news-empty");
    expect(empty).toContain("확인된 최신 기업 뉴스 없음");
    expect(empty).not.toContain("data-company-news-item");

    const failed = renderNews({ status: "failed", items: [], provider: null });
    expect(failed).toContain("data-company-news-empty");
    expect(failed).toContain("확인된 최신 기업 뉴스 없음");
  });

  it("영어 화면 문구 — 한국어가 남지 않는다", () => {
    const html = renderNews({ lang: "en" });
    expect(html).not.toMatch(/[가-힣]/);
    expect(html).toContain("Company news");
    expect(html).toContain("Open original ↗");
    const empty = renderNews({ lang: "en", status: "ready", items: [], provider: null });
    expect(empty).toContain("No confirmed recent company news");
    expect(empty).not.toMatch(/[가-힣]/);
  });

  it("주소가 http(s)가 아닌 기사에는 링크 버튼을 만들지 않는다", () => {
    const bad: CompanyNewsItem[] = [{ ...NEWS[0]!, link: "javascript:alert(1)", id: "bad" }];
    const html = renderNews({ items: bad });
    expect(html).not.toContain("data-company-news-link");
    expect(html).not.toContain("javascript:");
  });
});

describe("AssetDetailCard — 미국 상장 개별주만 SEC 재무 요약을 연다", () => {
  it("LMT 자산 카드에는 SEC EDGAR 재무 요약 자리가 생긴다(불러오는 중에는 미확인 안내만)", () => {
    const html = renderAssetCard("LMT");
    expect(html).toContain('data-sec-financials-ticker="LMT"');
    expect(html).toContain("PRIMARY RECORD · SEC EDGAR");
    expect(html).toContain("SEC EDGAR 공식 재무 요약");
    expect(html).toContain("data-sec-financials-loading");
    // 서버 렌더에서는 fetch를 하지 않으므로 숫자를 지어내지 않는다
    expect(html).not.toContain("data-sec-financials-summary");
  });

  it("영어 LMT 카드의 로딩 문구에도 한국어가 없다", () => {
    const html = renderAssetCard("LMT", "en");
    expect(html).toContain("SEC EDGAR official financial summary");
    expect(html).toContain("Loading SEC EDGAR filings…");
    expect(html.slice(html.indexOf("data-sec-financials"))).not.toMatch(/[가-힣]/);
  });

  it("새로 노출되는 상장 개별주(PLTR·AVAV·GS 등)도 동적으로 SEC 재무 요약 자리가 생긴다", () => {
    for (const symbol of ["PLTR", "AVAV", "GS"]) {
      const html = renderAssetCard(symbol);
      expect(html, symbol).toContain(`data-sec-financials-ticker="${symbol}"`);
      expect(html, symbol).toContain("SEC EDGAR 공식 재무 요약");
    }
  });

  it("원자재(CL=F)·ETF(ITA·URA)·신탁(BDRY)·한국 종목(012450.KS) 자산 카드에는 재무 요약 버튼이 없다", () => {
    for (const symbol of ["CL=F", "GC=F", "ITA", "URA", "BDRY", "SMH", "JETS", "012450.KS", "KRW=X", "BTC-USD"]) {
      const html = renderAssetCard(symbol);
      expect(html, symbol).toContain(`data-asset-detail-card="${symbol}"`);
      expect(html, symbol).not.toContain("data-sec-financials");
      expect(html, symbol).not.toContain("SEC EDGAR 공식 재무 요약");
      expect(html, symbol).not.toContain("재무제표 더보기");
    }
  });
});

describe("SecFinancialsPanelView — 최근 24~72h 동시간대 확인된 단서", () => {
  // NOW = 2026-12-20T09:00Z → 창 시작 = 2026-12-17T09:00Z
  const IN_WINDOW_PAYLOAD: SecFinancialsResponse = {
    ...PAYLOAD,
    filings: [
      {
        id: "in-8k",
        category: "material",
        form: "8-K",
        filingDate: "2026-12-19",
        reportDate: "2026-12-19",
        items: ["2.02"],
        documentUrl: "https://www.sec.gov/Archives/edgar/data/936468/in-8k.htm",
        indexUrl: "https://www.sec.gov/Archives/edgar/data/936468/in-8k-index.htm",
      },
      {
        id: "in-4",
        category: "insider",
        form: "4",
        filingDate: "2026-12-18",
        reportDate: "2026-12-17",
        items: [],
        documentUrl: "https://www.sec.gov/Archives/edgar/data/936468/in-4/doc4.xml",
        indexUrl: "https://www.sec.gov/Archives/edgar/data/936468/in-4-index.htm",
      },
      {
        id: "old-8k",
        category: "material",
        form: "8-K",
        filingDate: "2026-12-14",
        reportDate: "2026-12-14",
        items: ["1.01"],
        documentUrl: "https://www.sec.gov/Archives/edgar/data/936468/old-8k.htm",
        indexUrl: "https://www.sec.gov/Archives/edgar/data/936468/old-8k-index.htm",
      },
    ],
    policyDocs: [
      {
        id: "in-bis",
        title: "Export Administration Regulations: Entity List additions",
        publishedDate: "2026-12-19",
        agency: "Industry and Security Bureau",
        type: "Rule",
        url: "https://www.federalregister.gov/documents/2026/12/19/2026-in-bis/entity-list",
        summary: "BIS adds entities to the Entity List.",
        bisExportControl: true,
      },
    ],
  };
  IN_WINDOW_PAYLOAD.primaryFiling = IN_WINDOW_PAYLOAD.filings[0]!;

  const IN_WINDOW_NEWS: CompanyNewsItem[] = [
    {
      id: "https://www.reuters.com/business/aerospace-defense/lmt-in-1/",
      title: "Lockheed Martin wins Pentagon contract for missile defense sensors",
      source: "Reuters",
      tier: 1,
      publishedAt: "2026-12-19T14:05:00.000Z",
      link: "https://www.reuters.com/business/aerospace-defense/lmt-in-1/",
    },
    {
      id: "https://www.defensenews.com/industry/2026/12/18/lmt-in-2/",
      title: "Lockheed Martin delivers first upgraded radar",
      source: "Defense News",
      tier: 2,
      publishedAt: "2026-12-18T08:30:00.000Z",
      link: "https://www.defensenews.com/industry/2026/12/18/lmt-in-2/",
    },
    {
      id: "https://www.reuters.com/business/aerospace-defense/lmt-in-3/",
      title: "Lockheed Martin opens new integration line",
      source: "Reuters",
      tier: 1,
      publishedAt: "2026-12-17T10:00:00.000Z",
      link: "https://www.reuters.com/business/aerospace-defense/lmt-in-3/",
    },
    // 72시간 밖(73시간 전)
    {
      id: "https://www.reuters.com/business/aerospace-defense/lmt-old/",
      title: "Stale Article From Last Week",
      source: "Reuters",
      tier: 1,
      publishedAt: "2026-12-17T08:00:00.000Z",
      link: "https://www.reuters.com/business/aerospace-defense/lmt-old/",
    },
    // 발행 시각 없음 — 넣지 않는다
    {
      id: "https://www.reuters.com/business/aerospace-defense/lmt-undated/",
      title: "Undated Article Without Timestamp",
      source: "Reuters",
      tier: 1,
      publishedAt: null,
      link: "https://www.reuters.com/business/aerospace-defense/lmt-undated/",
    },
  ];

  const IN_WINDOW_OFFICIAL: OfficialRecord[] = [
    {
      id: "dod-contracts:in-award:01",
      docNumber: "DOD-in-award-01",
      agency: "U.S. Department of Defense · Contracts",
      source: "U.S. DoD Contracts",
      sourceId: "dod-contracts",
      publishedAt: "2026-12-18T21:00:00.000Z",
      tier: 1,
      importanceTier: 1,
      title: "U.S. Army · Lockheed Martin Corp — $250.0M",
      summary: "2026-12-18 Army contract award.",
      excerpt: "Lockheed Martin Corp was awarded a $250,000,000 contract.",
      sourceUrl: "https://www.war.gov/News/Contracts/Contract/Article/in-award/",
      countries: [],
      matchedKeywords: ["LMT"],
      tickers: ["LMT"],
    },
    {
      id: "dod-contracts:other:01",
      docNumber: "DOD-other-01",
      agency: "U.S. Department of Defense · Contracts",
      source: "U.S. DoD Contracts",
      sourceId: "dod-contracts",
      publishedAt: "2026-12-18T22:00:00.000Z",
      tier: 1,
      importanceTier: 1,
      title: "U.S. Navy · Other Company — $90.0M",
      summary: "Unrelated contractor award.",
      excerpt: "Other Company was awarded a contract.",
      sourceUrl: "https://www.war.gov/News/Contracts/Contract/Article/other/",
      countries: [],
      matchedKeywords: ["RTX"],
      tickers: ["RTX"],
    },
    {
      id: "dod-contracts:old:01",
      docNumber: "DOD-old-01",
      agency: "U.S. Department of Defense · Contracts",
      source: "U.S. DoD Contracts",
      sourceId: "dod-contracts",
      publishedAt: "2026-12-10T21:00:00.000Z",
      tier: 1,
      importanceTier: 1,
      title: "U.S. Air Force · Lockheed Martin Corp — old award",
      summary: "Old award.",
      excerpt: "Lockheed Martin Corp old award.",
      sourceUrl: "https://www.war.gov/News/Contracts/Contract/Article/old-award/",
      countries: [],
      matchedKeywords: ["LMT"],
      tickers: ["LMT"],
    },
  ];

  function renderClues(over: Partial<Parameters<typeof SecFinancialsPanelView>[0]> = {}): string {
    return render({
      payload: IN_WINDOW_PAYLOAD,
      clueNews: IN_WINDOW_NEWS,
      clueNewsStatus: "ready",
      clueOfficialRecords: IN_WINDOW_OFFICIAL,
      clueNow: NOW,
      expanded: false,
      ...over,
    });
  }

  it("접힌 기본 화면에서도 72시간 안 공시·공식 원문·보도를 최신순으로 보여 주고, 6건 상한을 적는다", () => {
    const html = renderClues();
    expect(html).toContain("data-stock-window-clues");
    expect(html).toContain('data-stock-window-clues-ticker="LMT"');
    expect(html).toContain('data-stock-window-clues-state="ready"');
    expect(html).toContain("최근 24~72h 동시간대 확인된 단서");
    expect(html).toContain("최근 72시간");
    // 상세를 펼치지 않아도 붙는다
    expect(html).not.toContain("data-sec-financials-detail");
    expect(html).not.toContain("data-company-news");

    // 72시간 창 안 7건(8-K·Form 4·BIS 정책·DoD 계약·보도 3) → 최신 6건만
    const chunks = html.split("data-stock-clue-item").slice(1);
    const items = chunks.map((chunk) => chunk.slice(0, chunk.indexOf("</li>")));
    expect(items).toHaveLength(6);
    // 최신순: 보도(19일 14:05Z) → 8-K(19일 0시) → BIS 정책(19일 0시) → DoD 계약(18일 21:00Z) → 보도(18일 08:30Z) → Form 4(18일 0시)
    expect(items[0]).toContain("Lockheed Martin wins Pentagon contract for missile defense sensors");
    expect(items[0]).toContain('data-stock-clue-kind="news"');
    expect(items[0]).toContain("Reuters");
    expect(items[0]).toContain("2026-12-19 14:05 UTC");
    expect(items[0]).toContain('href="https://www.reuters.com/business/aerospace-defense/lmt-in-1/"');
    expect(items[1]).toMatch(/data-stock-clue-badge[^>]*>8-K</);
    expect(items[1]).toContain('data-stock-clue-kind="filing"');
    expect(items[1]).toContain("SEC EDGAR");
    expect(items[1]).toContain(">2026-12-19<");
    expect(items[1]).toContain("실적");
    expect(items[1]).toContain('href="https://www.sec.gov/Archives/edgar/data/936468/in-8k.htm"');
    expect(items[2]).toMatch(/data-stock-clue-badge[^>]*>BIS</);
    expect(items[2]).toContain("Federal Register");
    expect(items[2]).toContain("Export Administration Regulations: Entity List additions");
    expect(items[3]).toMatch(/data-stock-clue-badge[^>]*>국방부 계약</);
    expect(items[3]).toContain("U.S. DoD Contracts");
    expect(items[3]).toContain("2026-12-18 21:00 UTC");
    expect(items[3]).toContain("U.S. Army · Lockheed Martin Corp — $250.0M");
    expect(items[4]).toContain("Lockheed Martin delivers first upgraded radar");
    expect(items[4]).toContain("Defense News");
    expect(items[5]).toContain('data-stock-clue-kind="insider"');
    expect(items[5]).toContain("임원·내부자 지분 변동 보고서");
    // 창 밖 항목·다른 회사·날짜 없는 기사는 단서 판 안에 없다(복합 패널의 다른 곳에는 있어도 된다)
    const clueStart = html.indexOf("data-stock-window-clues");
    const clueHtml = html.slice(clueStart, html.indexOf("</section>", clueStart));
    expect(clueHtml).not.toContain("Stale Article From Last Week");
    expect(clueHtml).not.toContain("Undated Article Without Timestamp");
    expect(clueHtml).not.toContain("lmt-old");
    expect(clueHtml).not.toContain("old-8k.htm");
    expect(clueHtml).not.toContain("Other Company");
    expect(clueHtml).not.toContain("old-award");
    // 잘렸다는 안내 — 72시간 안 7건 중 최신 6건
    expect(clueHtml).toContain("data-stock-window-clues-truncated");
    expect(clueHtml).toContain("최신 6건만 표시 · 72시간 안 7건");
    // 링크는 새 탭 + noopener
    expect(items[0]).toContain('target="_blank"');
    expect(items[0]).toContain('rel="noopener noreferrer"');
    expect(items[0]).toContain("원문 열기 ↗");
    // 표시 문구에는 주소를 쓰지 않는다
    const visibleText = clueHtml.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
    expect(visibleText).not.toContain("http");
    expect(visibleText).not.toContain("www.");
    expect(visibleText).not.toContain(".com");
    // 문구·제목 어디에도 인과 단정·매매 의견이 없다
    for (const banned of ["상승 이유", "하락 이유", "때문에", "매수", "매도"]) {
      expect(clueHtml).not.toContain(banned);
      expect(visibleText).not.toContain(banned);
    }
    expect(containsCausalClaimWording(visibleText)).toBe(false);
    expect(visibleText).toContain(stockWindowCluesNote("ko"));
  });

  it("72시간 안에 아무것도 없으면 억지로 채우지 않고 「동시간대 확인된 공시·보도 없음」만 적는다", () => {
    // PAYLOAD의 공시·정책 문서는 모두 72시간 밖(10월~12월 1일) — 기준 시각은 clueNow 12월 20일 09:00Z
    const empty = renderClues({
      payload: PAYLOAD,
      clueNews: [
        {
          id: "https://www.reuters.com/business/aerospace-defense/lmt-stale/",
          title: "Stale Article From Last Week",
          source: "Reuters",
          tier: 1,
          publishedAt: "2026-12-10T12:00:00.000Z",
          link: "https://www.reuters.com/business/aerospace-defense/lmt-stale/",
        },
      ],
      clueOfficialRecords: [],
    });
    expect(empty).toContain('data-stock-window-clues-state="empty"');
    expect(empty).toContain("data-stock-window-clues-empty");
    expect(empty).toContain("동시간대 확인된 공시·보도 없음");
    expect(empty).not.toContain("data-stock-clue-item");
    expect(empty).not.toContain("data-stock-window-clues-truncated");
    expect(empty).not.toContain("Stale Article From Last Week");
    expect(empty).toContain(stockWindowCluesNote("ko"));
  });

  it("보도를 확인하는 중에는 없음으로 단정하지 않고, 조회 실패는 미확인으로 덧붙인다", () => {
    const loading = renderClues({
      payload: { ...PAYLOAD, filings: [], policyDocs: [] },
      clueNews: [],
      clueNewsStatus: "loading",
      clueOfficialRecords: [],
    });
    expect(loading).toContain('data-stock-window-clues-state="loading"');
    expect(loading).toContain("data-stock-window-clues-loading");
    expect(loading).toContain("동시간대 공시·보도 확인 중…");
    expect(loading).not.toContain("data-stock-window-clues-empty");

    // 공시 단서가 이미 있으면 항목을 보여 주고, 아래에 보도 확인 중 줄만 붙인다
    const partial = renderClues({
      payload: { ...PAYLOAD, filings: IN_WINDOW_PAYLOAD.filings, policyDocs: [] },
      clueNews: [],
      clueNewsStatus: "loading",
      clueOfficialRecords: [],
    });
    expect(partial).toContain("data-stock-clue-item");
    expect(partial).toContain("data-stock-window-clues-news-loading");
    expect(partial).not.toContain("data-stock-window-clues-empty");

    const failed = renderClues({
      payload: { ...PAYLOAD, filings: [], policyDocs: [] },
      clueNews: [],
      clueNewsStatus: "failed",
      clueOfficialRecords: [],
    });
    expect(failed).toContain("data-stock-window-clues-empty");
    expect(failed).toContain("data-stock-window-clues-news-failed");
    expect(failed).toContain("기업 보도 조회 실패 — 미확인");
  });

  it("라이트 모드(저사양)에서는 추가 조회분(보도·공식 피드)을 빼고 이미 받은 SEC 공시만 보여 준다", () => {
    const html = renderClues({ clueUltraLite: true });
    expect(html).toContain("data-stock-window-clues");
    expect(html).toContain("data-stock-window-clues-lite");
    expect(html).toContain("라이트 모드");
    expect(html).not.toContain("Ultra-Lite");
    // SEC 8-K·Form 4·연방관보 정책 문서는 남고, 보도·DoD 공식 원문은 빠진다
    expect(html).toMatch(/data-stock-clue-badge[^>]*>8-K</);
    expect(html).toContain("data-stock-clue-kind=\"insider\"");
    expect(html).toMatch(/data-stock-clue-badge[^>]*>BIS</);
    expect(html).not.toContain("Lockheed Martin wins Pentagon contract");
    expect(html).not.toContain("U.S. Army · Lockheed Martin Corp — $250.0M");

    // 경량 모드에서 창 안 공시가 없으면 없음 문구만 — 보도 확인 중으로 표시하지 않는다
    const empty = renderClues({
      clueUltraLite: true,
      payload: { ...PAYLOAD, filings: [], policyDocs: [] },
      clueNews: [],
      clueNewsStatus: "loading",
      clueOfficialRecords: [],
    });
    expect(empty).toContain("data-stock-window-clues-empty");
    expect(empty).not.toContain("data-stock-window-clues-loading");
    expect(empty).not.toContain("data-stock-window-clues-news-loading");
  });

  it("영어 화면 — 제목·빈 상태가 약속한 영문이고 한국어가 남지 않는다", () => {
    const html = renderClues({ lang: "en" });
    expect(html).toContain("Verified clues in same 24–72h window");
    expect(html).toContain("last 72h");
    expect(html).toContain("Open original ↗");
    expect(html).not.toMatch(/[가-힣]/);

    const empty = render({ lang: "en", payload: PAYLOAD, clueNews: [], clueNewsStatus: "ready", clueOfficialRecords: [], expanded: false });
    expect(empty).toContain("No verified filing or press item in this window");
    expect(empty).toContain(stockWindowCluesTitle("en"));
    expect(empty).toContain(stockWindowCluesEmpty("en"));
    expect(empty).not.toMatch(/[가-힣]/);
    expect(containsCausalClaimWording(stockWindowCluesNote("en"))).toBe(false);
  });

  it("http(s)가 아닌 주소에는 링크를 만들지 않는다", () => {
    const html = renderClues({
      clueNews: [
        {
          id: "bad-link",
          title: "Lockheed Martin statement without a safe link",
          source: "Reuters",
          tier: 1,
          publishedAt: "2026-12-19T10:00:00.000Z",
          link: "javascript:alert(1)",
        },
      ],
      clueOfficialRecords: [],
      payload: { ...PAYLOAD, filings: [], policyDocs: [] },
    });
    expect(html).toContain("Lockheed Martin statement without a safe link");
    expect(html).toContain("data-stock-clue-item");
    expect(html).not.toContain("data-stock-clue-link");
    expect(html).not.toContain("javascript:");
  });
});

describe("SecFinancialsPanelView — 핵심 기업 주식 「주목 변동」 배지", () => {
  it("일간 |1d| ≥ 4.0% 또는 장기 추세(|1m| ≥ 15% · |3m| ≥ 25%)면 배지와 1일·1개월·3개월 값을 보여 준다", () => {
    const html = render({ equityMove: { dayPercent: 4.3, monthPercent: 16.2, quarterPercent: null } });
    expect(html).toContain('data-sec-financials-equity-move="major"');
    expect(html).toContain("data-equity-move-banner");
    expect(html).toContain("data-equity-move-banner-badge");
    expect(html).toContain("주목 변동");
    expect(html).toContain('data-equity-move-banner-trigger="1d"');
    expect(html).toContain('data-equity-move-banner-trigger="1m"');
    expect(html).toContain("단기 급등락");
    expect(html).toContain("1개월 추세");
    expect(html).toContain("+4.3%");
    expect(html).toContain("+16.2%");
    // 3개월 이력은 없으므로 숫자를 지어내지 않고 「장기 이력 미확인」
    expect(html).toContain('data-equity-move-banner-unconfirmed="3m"');
    expect(html).toContain("장기 이력 미확인");
    expect(html).not.toContain('data-equity-move-banner-value="3m"');
  });

  it("임계치 미만(일간 3.9% · 1개월 14.9% · 3개월 24.9%)이면 등락 배지를 조용히 숨긴다", () => {
    const html = render({ equityMove: { dayPercent: 3.9, monthPercent: 14.9, quarterPercent: 24.9 } });
    expect(html).toContain('data-sec-financials-equity-move="minor"');
    expect(html).not.toContain("data-equity-move-banner");
    expect(html).not.toContain("주목 변동");
  });

  it("등락 읽기가 없으면(비핵심 종목) 배지도 없다", () => {
    const html = render({ equityMove: null });
    expect(html).not.toContain("data-equity-move-banner");
    expect(html).not.toContain("data-sec-financials-equity-move");
  });

  it("장기 추세만으로도 배지가 붙고, 넘은 임계치만 이름을 단다", () => {
    const html = render({ equityMove: { dayPercent: 0.8, monthPercent: 2.0, quarterPercent: 26.4 } });
    expect(html).toContain("data-equity-move-banner");
    expect(html).toContain("3개월 추세");
    expect(html).toContain("+26.4%");
    expect(html).not.toContain('data-equity-move-banner-trigger="1d"');
  });

  it("배지 문구에는 매매 의견·인과 단정 표현이 없다", () => {
    const html = render({ equityMove: { dayPercent: -4.5, monthPercent: -16.0, quarterPercent: -30.0 } });
    const text = html.replace(/<[^>]*>/g, " ");
    expect(text).toContain("주목 변동");
    expect(text).not.toContain("악재 때문에");
    expect(containsAdviceWording("주목 변동 · 단기 급등락 · 1개월 추세 · 3개월 추세")).toBe(false);
  });
});
