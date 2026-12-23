import { describe, expect, it } from "vitest";
import {
  SEC_COMPANY_FACTS_BASE_URL,
  SEC_COMPANY_TICKERS_URL,
  SEC_FINANCIAL_FILING_LABELS,
  SEC_FINANCIAL_UNIVERSE,
  SEC_POLICY_FEDERAL_REGISTER_API_URL,
  buildCompanyFederalRegisterUrl,
  buildSecFinancialsPayload,
  categorizeSecFiling,
  companySearchName,
  isRelevantSec6KDocument,
  isSecFinancialsEligibleTicker,
  normalizeSecTicker,
  parseCompanyFederalRegisterDocs,
  parseSecCompanyTickers,
  type SecFinancialsResponse,
} from "@/lib/secFinancials";
import { SEC_USER_AGENT } from "@/lib/secFilings";

type FactInput = {
  start?: string;
  end: string;
  val: number;
  accn: string;
  fy?: number | null;
  fp?: string | null;
  form: string;
  filed: string;
};

function factsDoc(
  cik: number,
  entityName: string,
  usGaap: Record<string, Record<string, FactInput[]>>,
  ifrs: Record<string, Record<string, FactInput[]>> = {},
): unknown {
  const build = (block: Record<string, Record<string, FactInput[]>>) => {
    const out: Record<string, unknown> = {};
    for (const [tag, units] of Object.entries(block)) {
      out[tag] = {
        label: tag,
        units: Object.fromEntries(
          Object.entries(units).map(([unit, rows]) => [
            unit,
            rows.map((row) => ({
              ...(row.start ? { start: row.start } : {}),
              end: row.end,
              val: row.val,
              accn: row.accn,
              ...(row.fy != null ? { fy: row.fy } : {}),
              ...(row.fp != null ? { fp: row.fp } : {}),
              form: row.form,
              filed: row.filed,
            })),
          ]),
        ),
      };
    }
    return out;
  };
  const facts: Record<string, unknown> = {};
  if (Object.keys(usGaap).length > 0) facts["us-gaap"] = build(usGaap);
  if (Object.keys(ifrs).length > 0) facts["ifrs-full"] = build(ifrs);
  return { cik, entityName, facts };
}

type SubmissionRow = {
  form: string;
  filingDate: string;
  reportDate?: string;
  accn: string;
  doc: string;
  items?: string;
};

function submissionsDoc(cik: number, name: string, rows: SubmissionRow[]): unknown {
  return {
    cik,
    name,
    filings: {
      recent: {
        accessionNumber: rows.map((row) => row.accn),
        filingDate: rows.map((row) => row.filingDate),
        reportDate: rows.map((row) => row.reportDate ?? ""),
        acceptanceDateTime: rows.map((row) => `${row.filingDate}T12:00:00.000Z`),
        form: rows.map((row) => row.form),
        items: rows.map((row) => row.items ?? ""),
        primaryDocument: rows.map((row) => row.doc),
      },
    },
  };
}

/** 달력연도 결산 회사(LMT형) — 최근 4개 분기(10-Q 분기 태그)와 3개년, 손익·재무상태 8개 지표 */
function lmtFacts(): unknown {
  const annual = (metric: string, values: Record<string, number>) =>
    Object.fromEntries(
      Object.entries(values).map(([end, val]) => [
        end,
        {
          start: `${end.slice(0, 4)}-01-01`,
          end,
          val,
          accn: `0000936468-26-0000${end.slice(2, 4)}`,
          fy: Number(end.slice(0, 4)),
          fp: "FY",
          form: "10-K",
          filed: `${Number(end.slice(0, 4)) + 1}-01-29`,
        },
      ]),
    );
  const quarter = (rows: Array<[string, string, number, string, number, string, string, string]>) =>
    rows.map(([start, end, val, accn, fy, fp, form, filed]) => ({ start, end, val, accn, fy, fp, form, filed }));

  const q3_2025: [string, string, number, string, number, string, string, string] = [
    "2025-06-30",
    "2025-09-28",
    320,
    "0001628280-25-045693",
    2025,
    "Q3",
    "10-Q",
    "2025-10-21",
  ];
  const q3_2025_comparative: [string, string, number, string, number, string, string, string] = [
    "2025-06-29",
    "2025-09-27",
    320,
    "0001628280-26-066928",
    2026,
    "Q3",
    "10-Q",
    "2026-10-22",
  ];

  return factsDoc(936468, "LOCKHEED MARTIN CORPORATION", {
    Revenues: {
      USD: [
        ...Object.values(annual("Revenues", { "2023-12-31": 1000, "2024-12-31": 1100, "2025-12-31": 1200 })),
        // 비교기간으로 다시 실린 FY2024 — 원 공시(filed 2025-01-28)가 먼저라야 한다
        { start: "2024-01-01", end: "2024-12-31", val: 1100, accn: "0001628280-26-004195", fy: 2025, fp: "FY", form: "10-K", filed: "2026-01-29" },
        // YTD 9개월 — 분기로 세면 안 된다
        { start: "2026-01-01", end: "2026-09-27", val: 990, accn: "0001628280-26-066928", fy: 2026, fp: "Q3", form: "10-Q", filed: "2026-10-22" },
        ...quarter([
          ["2026-03-30", "2026-06-28", 330, "0001628280-26-049411", 2026, "Q2", "10-Q", "2026-07-23"],
          ["2026-06-29", "2026-09-27", 360, "0001628280-26-066928", 2026, "Q3", "10-Q", "2026-10-22"],
          ["2026-01-01", "2026-03-29", 300, "0001628280-26-026836", 2026, "Q1", "10-Q", "2026-04-23"],
          q3_2025,
          q3_2025_comparative,
        ]),
        // 오래된 다른 태그(2019년까지만) — 최신 값이 있는 Revenues를 골라야 한다
        { start: "2019-01-01", end: "2019-12-31", val: 59812, accn: "0000936468-20-000016", fy: 2019, fp: "FY", form: "10-K", filed: "2020-02-07" },
      ],
    },
    RevenueFromContractWithCustomerExcludingAssessedTax: {
      USD: [
        { start: "2019-01-01", end: "2019-12-31", val: 59812, accn: "0000936468-20-000016", fy: 2019, fp: "FY", form: "10-K", filed: "2020-02-07" },
      ],
    },
    GrossProfit: {
      USD: [
        ...Object.values(annual("GrossProfit", { "2023-12-31": 850, "2024-12-31": 690, "2025-12-31": 760 })),
        ...quarter([
          ["2026-06-29", "2026-09-27", 240, "0001628280-26-066928", 2026, "Q3", "10-Q", "2026-10-22"],
          q3_2025,
        ]),
      ],
    },
    OperatingIncomeLoss: {
      USD: [
        ...Object.values(annual("OperatingIncomeLoss", { "2023-12-31": 840, "2024-12-31": 700, "2025-12-31": 770 })),
        ...quarter([
          ["2026-06-29", "2026-09-27", 244, "0001628280-26-066928", 2026, "Q3", "10-Q", "2026-10-22"],
          q3_2025,
        ]),
      ],
    },
    NetIncomeLoss: {
      USD: [
        ...Object.values(annual("NetIncomeLoss", { "2023-12-31": 690, "2024-12-31": 530, "2025-12-31": 500 })),
        ...quarter([
          ["2026-06-29", "2026-09-27", 185, "0001628280-26-066928", 2026, "Q3", "10-Q", "2026-10-22"],
          q3_2025,
        ]),
      ],
    },
    CashAndCashEquivalentsAtCarryingValue: {
      USD: [
        { end: "2025-12-31", val: 410, accn: "0001628280-26-004195", fy: 2025, fp: "FY", form: "10-K", filed: "2026-01-29" },
        { end: "2026-09-27", val: 596, accn: "0001628280-26-066928", fy: 2026, fp: "Q3", form: "10-Q", filed: "2026-10-22" },
        { end: "2025-09-28", val: 347, accn: "0001628280-25-045693", fy: 2025, fp: "Q3", form: "10-Q", filed: "2025-10-21" },
      ],
    },
    Assets: {
      USD: [
        { end: "2025-12-31", val: 5980, accn: "0001628280-26-004195", fy: 2025, fp: "FY", form: "10-K", filed: "2026-01-29" },
        { end: "2026-09-27", val: 6451, accn: "0001628280-26-066928", fy: 2026, fp: "Q3", form: "10-Q", filed: "2026-10-22" },
        { end: "2025-09-28", val: 6030, accn: "0001628280-25-045693", fy: 2025, fp: "Q3", form: "10-Q", filed: "2025-10-21" },
      ],
    },
    Liabilities: {
      USD: [
        { end: "2025-12-31", val: 5310, accn: "0001628280-26-004195", fy: 2025, fp: "FY", form: "10-K", filed: "2026-01-29" },
        { end: "2026-09-27", val: 5445, accn: "0001628280-26-066928", fy: 2026, fp: "Q3", form: "10-Q", filed: "2026-10-22" },
        { end: "2025-09-28", val: 5410, accn: "0001628280-25-045693", fy: 2025, fp: "Q3", form: "10-Q", filed: "2025-10-21" },
      ],
    },
    StockholdersEquity: {
      USD: [
        { end: "2025-12-31", val: 670, accn: "0001628280-26-004195", fy: 2025, fp: "FY", form: "10-K", filed: "2026-01-29" },
        { end: "2026-09-27", val: 1006, accn: "0001628280-26-066928", fy: 2026, fp: "Q3", form: "10-Q", filed: "2026-10-22" },
      ],
    },
  });
}

const LMT_SUBMISSIONS = submissionsDoc(936468, "LOCKHEED MARTIN CORP", [
  { form: "10-Q", filingDate: "2026-10-22", reportDate: "2026-09-27", accn: "0001628280-26-066928", doc: "lmt-20260927.htm" },
  { form: "8-K", filingDate: "2026-10-22", reportDate: "2026-10-22", accn: "0001628280-26-066780", doc: "lmt-20261022.htm", items: "2.02,9.01" },
  { form: "4", filingDate: "2026-10-27", reportDate: "2026-10-23", accn: "0001225208-26-008538", doc: "xslF345X06/doc4.xml" },
  { form: "10-Q", filingDate: "2026-07-23", reportDate: "2026-06-28", accn: "0001628280-26-049411", doc: "lmt-20260628.htm" },
  { form: "10-K", filingDate: "2026-01-29", reportDate: "2025-12-31", accn: "0001628280-26-004195", doc: "lmt-20251231.htm" },
]);

function payload(factsDocs: readonly unknown[], submissionsDocs: readonly unknown[] = [], ticker = "LMT"): SecFinancialsResponse {
  return buildSecFinancialsPayload({
    ticker,
    cik: "0000936468",
    companyName: "Lockheed Martin",
    factsDocs,
    submissionsDocs,
    now: Date.parse("2026-12-20T09:00:00Z"),
  });
}

describe("secFinancials — XBRL 공식 태그 파싱", () => {
  it("US-GAAP 달력연도 회사: 최근 4분기와 3개년을 최신순으로 뽑고 YTD·비교기간 중복을 가른다", () => {
    const out = payload([lmtFacts()], [LMT_SUBMISSIONS]);
    expect(out.ok).toBe(true);
    expect(out.supported).toBe(true);
    expect(out.currency).toBe("USD");
    expect(out.standard).toBe("us-gaap");

    expect(out.quarters.map((p) => p.label)).toEqual(["Q3 2026", "Q2 2026", "Q1 2026", "Q3 2025"]);
    expect(out.quarters[0].endDate).toBe("2026-09-27");
    expect(out.quarters[0].form).toBe("10-Q");
    // Q3 2026은 3개월(90일) 값이지 9개월 누계 990이 아니다
    expect(out.quarters[0].values.revenue).toBe(360);
    expect(out.quarters[0].values.grossProfit).toBe(240);
    expect(out.quarters[0].values.operatingIncome).toBe(244);
    expect(out.quarters[0].values.netIncome).toBe(185);
    // 재무상태표는 그 분기 말일과 같은 날짜의 instant fact
    expect(out.quarters[0].values.cash).toBe(596);
    expect(out.quarters[0].values.totalAssets).toBe(6451);
    expect(out.quarters[0].values.totalLiabilities).toBe(5445);
    expect(out.quarters[0].values.equity).toBe(1006);
    // 비교기간으로 다시 실린 Q3 2025가 아니라 원 공시(fy 2025)의 라벨을 쓴다
    expect(out.quarters[3]).toMatchObject({ label: "Q3 2025", endDate: "2025-09-28" });
    expect(out.quarters[3].values.revenue).toBe(320);

    expect(out.annuals.map((p) => p.label)).toEqual(["FY2025", "FY2024", "FY2023"]);
    expect(out.annuals[0].values.revenue).toBe(1200);
    expect(out.annuals[0].values.grossProfit).toBe(760);
    expect(out.annuals[0].values.operatingIncome).toBe(770);
    expect(out.annuals[0].values.netIncome).toBe(500);
    expect(out.annuals[0].values.cash).toBe(410);
    expect(out.annuals[1].values.revenue).toBe(1100);
    expect(out.annuals[2].values.revenue).toBe(1000);
    // 가장 최신까지 값이 있는 태그를 고른다(2019년까지만 있는 태그가 아니라 Revenues)
    expect(out.concepts.revenue).toBe("us-gaap:Revenues");
  });

  it("요약(5초 스캔)은 최신 분기의 5개 지표와 전년 동기 대비 증감률을 준다", () => {
    const out = payload([lmtFacts()], [LMT_SUBMISSIONS]);
    const summary = out.summary!;
    expect(summary.basis).toBe("quarter");
    expect(summary.period.label).toBe("Q3 2026");
    expect(summary.priorPeriod).toBe("Q3 2025");
    expect(summary.metrics.map((m) => m.id)).toEqual([
      "revenue",
      "operatingIncome",
      "netIncome",
      "cash",
      "totalLiabilities",
    ]);
    const revenue = summary.metrics.find((m) => m.id === "revenue")!;
    expect(revenue.value).toBe(360);
    expect(revenue.priorValue).toBe(320);
    // (360 − 320) / 320 = +12.5%
    expect(revenue.changePercent).toBe(12.5);
    expect(revenue.priorPeriod).toBe("Q3 2025");
    const cash = summary.metrics.find((m) => m.id === "cash")!;
    expect(cash.value).toBe(596);
    expect(cash.priorValue).toBe(347);
    expect(cash.changePercent).toBe(71.8);
  });

  it("공시 원문 URL — 접수번호가 최근 제출 목록에 있으면 문서 직링크, 없으면 SEC Archives 인덱스", () => {
    const out = payload([lmtFacts()], [LMT_SUBMISSIONS]);
    expect(out.quarters[0].sourceUrl).toBe(
      "https://www.sec.gov/Archives/edgar/data/936468/000162828026066928/lmt-20260927.htm",
    );
    // Q3 2025 접수번호는 최근 제출 목록(submissions)에 없다 → 인덱스 주소로 대신한다
    expect(out.quarters[3].sourceUrl).toBe(
      "https://www.sec.gov/Archives/edgar/data/936468/000162828025045693/0001628280-25-045693-index.htm",
    );
    expect(out.annuals[0].filedDate).toBe("2026-01-29");
  });

  it("공시 목록은 정기(10-K·10-Q) · 중대 사건(8-K) · 내부자(Form 4)로 나와 최신순이고 primaryFiling은 최신 정기보고서다", () => {
    const out = payload([lmtFacts()], [LMT_SUBMISSIONS]);
    expect(out.filings.map((f) => f.form)).toEqual(["4", "10-Q", "8-K", "10-Q", "10-K"]);
    expect(out.filings.map((f) => f.category)).toEqual([
      "insider",
      "periodic",
      "material",
      "periodic",
      "periodic",
    ]);
    expect(out.filings[2].items).toEqual(["2.02", "9.01"]);
    expect(out.primaryFiling?.form).toBe("10-Q");
    expect(out.primaryFiling?.documentUrl).toBe(
      "https://www.sec.gov/Archives/edgar/data/936468/000162828026066928/lmt-20260927.htm",
    );
  });

  it("없는 항목은 지어내지 않고 null로 둔다 — 총부채 태그가 없으면 총부채 5개 지표 중 하나만 빈다", () => {
    const doc = lmtFacts() as { facts: Record<string, Record<string, unknown>> };
    delete doc.facts["us-gaap"]!.Liabilities;
    const out = payload([doc], [LMT_SUBMISSIONS]);
    expect(out.quarters[0].values.totalLiabilities).toBeNull();
    expect(out.quarters[0].values.totalAssets).toBe(6451);
    const liability = out.summary!.metrics.find((m) => m.id === "totalLiabilities")!;
    expect(liability.value).toBeNull();
    expect(liability.changePercent).toBeNull();
    // 매출총이익이 없는 회사는 매출총이익 셀만 비고 다른 값은 그대로다
    expect(out.quarters[0].values.revenue).toBe(360);
  });

  it("전년 동기 값이 0 이하이면 증감률을 계산하지 않는다(부호 혼동 방지)", () => {
    const doc = factsDoc(1045810, "NVIDIA CORP", {
      Revenues: {
        USD: [
          { start: "2026-07-27", end: "2026-10-25", val: 115.8, accn: "a", fy: 2027, fp: "Q3", form: "10-Q", filed: "2026-12-09" },
          { start: "2025-07-28", end: "2025-10-26", val: -10, accn: "b", fy: 2026, fp: "Q3", form: "10-Q", filed: "2025-11-19" },
        ],
      },
      NetIncomeLoss: {
        USD: [
          { start: "2026-07-27", end: "2026-10-25", val: 20, accn: "a", fy: 2027, fp: "Q3", form: "10-Q", filed: "2026-12-09" },
          { start: "2025-07-28", end: "2025-10-26", val: 0, accn: "b", fy: 2026, fp: "Q3", form: "10-Q", filed: "2025-11-19" },
        ],
      },
    });
    const out = payload([doc], [], "NVDA");
    const revenue = out.summary!.metrics.find((m) => m.id === "revenue")!;
    expect(revenue.value).toBe(115.8);
    expect(revenue.priorValue).toBe(-10);
    expect(revenue.changePercent).toBeNull();
    const net = out.summary!.metrics.find((m) => m.id === "netIncome")!;
    expect(net.changePercent).toBeNull();
  });

  it("회계연도가 달력연도와 다른 회사(NVDA형)는 Q3 FY2027 꼴로 라벨을 단다", () => {
    const q = (start: string, end: string, fy: number, fp: string, filed: string, accn: string) => ({
      start,
      end,
      val: 100,
      accn,
      fy,
      fp,
      form: "10-Q",
      filed,
    });
    const doc = factsDoc(1045810, "NVIDIA CORP", {
      Revenues: {
        USD: [
          q("2026-07-27", "2026-10-25", 2027, "Q3", "2026-12-09", "0001045810-26-000101"),
          q("2026-04-27", "2026-07-26", 2027, "Q2", "2026-08-26", "0001045810-26-000075"),
          q("2026-01-26", "2026-04-26", 2027, "Q1", "2026-05-20", "0001045810-26-000052"),
          q("2025-07-28", "2025-10-26", 2026, "Q3", "2025-11-19", "0001045810-25-000230"),
          // 비교기간으로 다시 실린 Q3 FY2026 — fy가 제출연도(2027)로 오지만 원 공시가 먼저라 라벨은 Q3 FY2026
          q("2025-07-28", "2025-10-26", 2027, "Q3", "2026-12-09", "0001045810-26-000101"),
          { start: "2025-01-27", end: "2026-01-25", val: 215.9, accn: "0001045810-26-000021", fy: 2026, fp: "FY", form: "10-K", filed: "2026-02-25" },
          { start: "2024-01-29", end: "2025-01-26", val: 130.5, accn: "0001045810-25-000023", fy: 2025, fp: "FY", form: "10-K", filed: "2025-02-26" },
        ],
      },
      NetIncomeLoss: {
        USD: [
          q("2026-07-27", "2026-10-25", 2027, "Q3", "2026-12-09", "0001045810-26-000101"),
          q("2025-07-28", "2025-10-26", 2026, "Q3", "2025-11-19", "0001045810-25-000230"),
        ],
      },
    });
    void 0;
    const out = payload([doc], [], "NVDA");
    expect(out.quarters.map((p) => p.label)).toEqual(["Q3 FY2027", "Q2 FY2027", "Q1 FY2027", "Q3 FY2026"]);
    expect(out.annuals.map((p) => p.label)).toEqual(["FY2026", "FY2025"]);
    expect(out.summary!.priorPeriod).toBe("Q3 FY2026");
  });

  it("IFRS(20-F) 회사: us-gaap 태그가 없어도 ifrs-full 태그로 읽고 TWD·USD가 함께 있으면 USD를 고른다", () => {
    const annualRow = (tag: string, years: Array<[string, number]>) =>
      years.map(([end, val]) => ({
        start: `${end.slice(0, 4)}-01-01`,
        end,
        val,
        accn: `0001046179-25-083423`,
        fy: Number(end.slice(0, 4)),
        fp: "FY",
        form: "20-F",
        filed: `${Number(end.slice(0, 4)) + 1}-04-17`,
      }));
    const both = (tag: string, twdYears: Array<[string, number]>, usdYears: Array<[string, number]>) => ({
      TWD: annualRow(tag, twdYears),
      USD: annualRow(tag, usdYears),
    });
    // 재무상태표 항목은 기간 시작이 없는 instant fact다
    const instantRow = (years: Array<[string, number]>) =>
      years.map(([end, val]) => ({
        end,
        val,
        accn: `0001046179-25-083423`,
        fy: Number(end.slice(0, 4)),
        fp: "FY",
        form: "20-F",
        filed: `${Number(end.slice(0, 4)) + 1}-04-17`,
      }));
    const instant = (years: Array<[string, number]>) => ({
      TWD: instantRow(years),
      USD: instantRow(years),
    });
    const years: Array<[string, number]> = [
      ["2022-12-31", 2263.89],
      ["2023-12-31", 2161.74],
      ["2024-12-31", 2894.31],
    ];
    const usdRevenue: Array<[string, number]> = [
      ["2022-12-31", 73.67],
      ["2023-12-31", 70.6],
      ["2024-12-31", 88.27],
    ];
    const doc = factsDoc(
      1046179,
      "Taiwan Semiconductor Manufacturing Company Limited",
      {},
      {
        Revenue: both("Revenue", years, usdRevenue),
        // TWD만 있는 태그 — USD를 고른 뒤에는 쓰이면 안 된다
        RevenueFromContractsWithCustomers: { TWD: annualRow("RevenueFromContractsWithCustomers", years) },
        GrossProfit: both("GrossProfit", years, [
          ["2022-12-31", 43.9],
          ["2023-12-31", 38.4],
          ["2024-12-31", 49.5],
        ]),
        ProfitLossFromOperatingActivities: both("ProfitLossFromOperatingActivities", years, [
          ["2022-12-31", 36.5],
          ["2023-12-31", 30.1],
          ["2024-12-31", 40.3],
        ]),
        ProfitLossAttributableToOwnersOfParent: both("ProfitLossAttributableToOwnersOfParent", years, [
          ["2022-12-31", 32.3],
          ["2023-12-31", 27.8],
          ["2024-12-31", 35.3],
        ]),
        ProfitLoss: both("ProfitLoss", years, [
          ["2022-12-31", 32.3],
          ["2023-12-31", 27.9],
          ["2024-12-31", 35.3],
        ]),
        CashAndCashEquivalents: instant([
          ["2022-12-31", 43.7],
          ["2023-12-31", 47.9],
          ["2024-12-31", 64.9],
        ]),
        Assets: instant([
          ["2022-12-31", 161.6],
          ["2023-12-31", 180.7],
          ["2024-12-31", 204.1],
        ]),
        Liabilities: instant([
          ["2022-12-31", 66.6],
          ["2023-12-31", 67.9],
          ["2024-12-31", 73.6],
        ]),
        EquityAttributableToOwnersOfParent: instant([
          ["2022-12-31", 94.5],
          ["2023-12-31", 112.0],
          ["2024-12-31", 129.4],
        ]),
      },
    );
    const out = payload([doc], [], "TSM");
    expect(out.supported).toBe(true);
    expect(out.standard).toBe("ifrs");
    expect(out.currency).toBe("USD");
    expect(out.concepts.revenue).toBe("ifrs-full:Revenue");
    expect(out.concepts.netIncome).toBe("ifrs-full:ProfitLossAttributableToOwnersOfParent");
    expect(out.quarters).toEqual([]);
    expect(out.annuals.map((p) => p.label)).toEqual(["FY2024", "FY2023", "FY2022"]);
    expect(out.annuals[0].values.revenue).toBe(88.27);
    expect(out.annuals[0].values.grossProfit).toBe(49.5);
    expect(out.annuals[0].values.operatingIncome).toBe(40.3);
    expect(out.annuals[0].values.netIncome).toBe(35.3);
    expect(out.annuals[0].values.cash).toBe(64.9);
    expect(out.annuals[0].values.totalLiabilities).toBe(73.6);
    expect(out.annuals[0].values.equity).toBe(129.4);
    // 분기 태그가 없으면 요약은 연차로 내려간다
    expect(out.summary!.basis).toBe("annual");
    expect(out.summary!.period.label).toBe("FY2024");
    expect(out.summary!.priorPeriod).toBe("FY2023");
    expect(out.summary!.metrics.find((m) => m.id === "revenue")!.changePercent).toBe(25);
  });

  it("은행(JPM형)처럼 매출을 RevenuesNetOfInterestExpense로만 분기 태깅한 회사는 그 태그를 고른다", () => {
    const doc = factsDoc(19617, "JPMORGAN CHASE & CO", {
      Revenues: {
        USD: [
          { start: "2024-01-01", end: "2024-12-31", val: 177.6, accn: "j1", fy: 2024, fp: "FY", form: "10-K", filed: "2025-02-14" },
          { start: "2025-01-01", end: "2025-12-31", val: 182.4, accn: "j2", fy: 2025, fp: "FY", form: "10-K", filed: "2026-02-13" },
        ],
      },
      RevenuesNetOfInterestExpense: {
        USD: [
          { start: "2026-07-01", end: "2026-09-30", val: 50.2, accn: "j3", fy: 2026, fp: "Q3", form: "10-Q", filed: "2026-11-03" },
          { start: "2025-07-01", end: "2025-09-30", val: 46.4, accn: "j4", fy: 2025, fp: "Q3", form: "10-Q", filed: "2025-11-04" },
        ],
      },
      NetIncomeLoss: {
        USD: [
          { start: "2026-07-01", end: "2026-09-30", val: 15.3, accn: "j3", fy: 2026, fp: "Q3", form: "10-Q", filed: "2026-11-03" },
          { start: "2025-07-01", end: "2025-09-30", val: 14.4, accn: "j4", fy: 2025, fp: "Q3", form: "10-Q", filed: "2025-11-04" },
        ],
      },
    });
    const out = payload([doc], [], "JPM");
    expect(out.concepts.revenue).toBe("us-gaap:RevenuesNetOfInterestExpense");
    expect(out.quarters[0].values.revenue).toBe(50.2);
    expect(out.quarters[0].values.netIncome).toBe(15.3);
    // 영업이익·매출총이익 태그가 없는 은행은 비워 둔다
    expect(out.quarters[0].values.operatingIncome).toBeNull();
    expect(out.quarters[0].values.grossProfit).toBeNull();
  });

  it("CIK 두 개를 합친다(XOM 2026 지주회사 개편) — 연차는 옛 CIK, 최근 분기는 새 CIK에서 이어진다", () => {
    const oldDoc = factsDoc(34088, "Exxon Mobil Corporation", {
      Revenues: {
        USD: [
          { start: "2025-07-01", end: "2025-09-30", val: 85.3, accn: "old3", fy: 2025, fp: "Q3", form: "10-Q", filed: "2025-11-03" },
          { start: "2026-01-01", end: "2026-03-31", val: 85.1, accn: "old1", fy: 2026, fp: "Q1", form: "10-Q", filed: "2026-05-04" },
          { start: "2024-01-01", end: "2024-12-31", val: 349.6, accn: "oldA24", fy: 2024, fp: "FY", form: "10-K", filed: "2025-02-19" },
          { start: "2025-01-01", end: "2025-12-31", val: 332.2, accn: "oldA25", fy: 2025, fp: "FY", form: "10-K", filed: "2026-02-18" },
        ],
      },
      NetIncomeLoss: {
        USD: [
          { start: "2026-01-01", end: "2026-03-31", val: 4.2, accn: "old1", fy: 2026, fp: "Q1", form: "10-Q", filed: "2026-05-04" },
        ],
      },
    });
    const newDoc = factsDoc(2115436, "ExxonMobil Holdings Corporation", {
      Revenues: {
        USD: [
          { start: "2025-07-01", end: "2025-09-30", val: 85.3, accn: "old3", fy: 2026, fp: "Q3", form: "10-Q", filed: "2026-11-02" },
          { start: "2026-04-01", end: "2026-06-30", val: 116.0, accn: "old2", fy: 2026, fp: "Q2", form: "10-Q", filed: "2026-08-03" },
          { start: "2026-07-01", end: "2026-09-30", val: 113.2, accn: "new3", fy: 2026, fp: "Q3", form: "10-Q", filed: "2026-11-02" },
        ],
      },
    });
    const out = buildSecFinancialsPayload({
      ticker: "XOM",
      cik: "0002115436",
      companyName: "ExxonMobil Holdings Corp",
      factsDocs: [oldDoc, newDoc],
      submissionsDocs: [],
    });
    expect(out.quarters.map((p) => p.label)).toEqual(["Q3 2026", "Q2 2026", "Q1 2026", "Q3 2025"]);
    expect(out.quarters.map((p) => p.values.revenue)).toEqual([113.2, 116.0, 85.1, 85.3]);
    expect(out.annuals.map((p) => p.label)).toEqual(["FY2025", "FY2024"]);
    expect(out.annuals[0].values.revenue).toBe(332.2);
    expect(out.summary!.metrics.find((m) => m.id === "revenue")!.changePercent).toBe(32.7);
  });

  it("XBRL 재무 fact가 하나도 없으면 supported:false — 억지로 만들지 않는다", () => {
    const empty = factsDoc(104169, "Walmart Inc.", {});
    const out = buildSecFinancialsPayload({ ticker: "WMT", cik: "0000104169", factsDocs: [empty] });
    expect(out.ok).toBe(true);
    expect(out.supported).toBe(false);
    expect(out.reason).toBe("no_xbrl_financials");
    expect(out.quarters).toEqual([]);
    expect(out.annuals).toEqual([]);
    expect(out.summary).toBeNull();
  });
});

describe("secFinancials — 지원 대상 판별과 제출 목록 규칙", () => {
  it("티커 정리: 소문자·공백을 정리하고, 주식 형식이 아니면 null", () => {
    expect(normalizeSecTicker(" lmt ")).toBe("LMT");
    expect(normalizeSecTicker("BRK.B")).toBe("BRK.B");
    expect(normalizeSecTicker("TTF")).toBe("TTF");
    expect(normalizeSecTicker("CL=F")).toBeNull();
    expect(normalizeSecTicker("^VIX")).toBeNull();
    expect(normalizeSecTicker("KRW=X")).toBeNull();
    expect(normalizeSecTicker("012450.KS")).toBeNull();
    expect(normalizeSecTicker("BTC-USD")).toBeNull();
    expect(normalizeSecTicker("DX-Y.NYB")).toBeNull();
  });

  it("상장 개별주는 화이트리스트가 아니라 동적 매칭 — 기존 종목과 새 종목 모두 통과한다", () => {
    for (const ticker of [
      "LMT",
      "RTX",
      "NOC",
      "GD",
      "LHX",
      "XOM",
      "CVX",
      "TSM",
      "NVDA",
      "ASML",
      "AAPL",
      "MSFT",
      "GOOGL",
      "AMZN",
      "META",
      "JPM",
      "DAL",
      "UAL",
      "LUV",
      "FRO",
      "ZIM",
      "STNG",
      "AVAV",
      "KTOS",
      "PLTR",
      "CRWD",
      "PANW",
      "CCJ",
      "MP",
      "RKLB",
      "MOS",
      "GS",
      // 정적 폴백 표에 없어도 company_tickers.json에 있으면 동적으로 열린다
      "COIN",
      "MSTR",
      "HOOD",
      "WMT",
      "KO",
      // 2026-12-20 PR #1035에서 새로 노출된 미국 상장 개별주·ADR
      "BABA",
      "BIDU",
      "CEG",
      "VST",
      "SMR",
      "BWXT",
      "HII",
      "GEV",
      "ETN",
      "PWR",
      "VRT",
      "LRCX",
      "LNG",
      "ALB",
      "FCX",
      "IRDM",
      "CIEN",
    ]) {
      expect(isSecFinancialsEligibleTicker(ticker), ticker).toBe(true);
    }
    // 고정 CIK 폴백 표 — 노출 종목 CIK는 모두 10자리다
    for (const [ticker, entry] of Object.entries(SEC_FINANCIAL_UNIVERSE)) {
      expect(entry.cik, ticker).toMatch(/^\d{10}$/);
    }
  });

  it("선물·지수·환율·크립토·ETF·신탁·원자재 벤치마크·한국 종목은 거른다", () => {
    for (const ticker of [
      "CL=F",
      "BZ=F",
      "GC=F",
      "NG=F",
      "ZB=F",
      "^VIX",
      "^TNX",
      "KRW=X",
      "EURUSD=X",
      "DX-Y.NYB",
      "BTC-USD",
      "ETH-USD",
      "012450.KS",
      "047810.KS",
      "ITA",
      "XLE",
      "SMH",
      "JETS",
      "URA",
      "TLT",
      "HYG",
      "TIP",
      "BDRY",
      "KRE",
      "NIKL",
      "SPY",
      "GLD",
      "USO",
      "FXI",
      "TTF",
      "BDI",
      // 미국 거래소 상장이 아닌 주식 티커
      "BA.L",
      "RHM.DE",
      // 홍콩·한국 거래소 티커는 형식부터 맞지 않는다
      "0700.HK",
      "0981.HK",
      "1211.HK",
      "0883.HK",
      "329180.KS",
      "042660.KS",
    ]) {
      expect(isSecFinancialsEligibleTicker(ticker), ticker).toBe(false);
    }
  });

  it("company_tickers.json을 티커 → CIK·회사명 사전으로 읽는다", () => {
    const map = parseSecCompanyTickers({
      "0": { cik_str: 320193, ticker: "AAPL", title: "Apple Inc." },
      "1": { cik_str: 1045810, ticker: "NVDA", title: "NVIDIA CORP" },
      bad: { ticker: "", cik_str: 1 },
    });
    expect(map.get("AAPL")).toEqual({ cik: "0000320193", name: "Apple Inc." });
    expect(map.get("NVDA")?.cik).toBe("0001045810");
    expect(map.size).toBe(2);
  });

  it("6-K는 재무·실적 문서 이름만 남긴다 — TSM 월별 매출·배당·이사회 6-K는 뺀다", () => {
    expect(isRelevantSec6KDocument("tsm-fsx20261113x6k.htm")).toBe(true);
    expect(isRelevantSec6KDocument("tsm-20261015x6k.htm")).toBe(true);
    expect(isRelevantSec6KDocument("tsm-revenue20261210.htm")).toBe(false);
    expect(isRelevantSec6KDocument("tsm-monthend6kx20261125.htm")).toBe(false);
    expect(isRelevantSec6KDocument("tsm-dividendadjustmentx202.htm")).toBe(false);
    expect(isRelevantSec6KDocument("tsm-boardx202611xx.htm")).toBe(false);
    expect(isRelevantSec6KDocument("p15180599_6-k.htm")).toBe(false);
  });

  it("TSM 제출 목록: 20-F와 재무 6-K만 남고, primaryFiling은 20-F다", () => {
    const annual = (end: string, val: number, accn: string, filed: string) => ({
      start: `${end.slice(0, 4)}-01-01`,
      end,
      val,
      accn,
      fy: Number(end.slice(0, 4)),
      fp: "FY",
      form: "20-F",
      filed,
    });
    const doc = factsDoc(
      1046179,
      "TSM",
      {},
      {
        Revenue: {
          USD: [
            annual("2024-12-31", 88.27, "0001193125-25-083423", "2025-04-17"),
            annual("2023-12-31", 70.6, "0001193125-24-099840", "2024-04-18"),
          ],
        },
      },
    );
    const subs = submissionsDoc(1046179, "TAIWAN SEMICONDUCTOR MANUFACTURING CO LTD", [
      { form: "6-K", filingDate: "2026-12-10", reportDate: "2026-11-30", accn: "0001046179-26-000870", doc: "tsm-revenue20261210.htm" },
      { form: "6-K", filingDate: "2026-11-13", reportDate: "2026-09-30", accn: "0001046179-26-000801", doc: "tsm-fsx20261113x6k.htm" },
      { form: "6-K", filingDate: "2026-10-15", reportDate: "2026-09-30", accn: "0001046179-26-000726", doc: "tsm-20261015x6k.htm" },
      { form: "20-F", filingDate: "2026-04-16", reportDate: "2025-12-31", accn: "0001628280-26-025362", doc: "tsm-20251231.htm" },
      { form: "20-F", filingDate: "2025-04-17", reportDate: "2024-12-31", accn: "0001193125-25-083423", doc: "d896993d20f.htm" },
    ]);
    const out = payload([doc], [subs], "TSM");
    expect(out.filings.map((f) => f.form)).toEqual(["6-K", "6-K", "20-F", "20-F"]);
    expect(out.filings.map((f) => f.filingDate)).toEqual(["2026-11-13", "2026-10-15", "2026-04-16", "2025-04-17"]);
    expect(out.primaryFiling?.form).toBe("20-F");
    expect(out.primaryFiling?.documentUrl).toBe(
      "https://www.sec.gov/Archives/edgar/data/1046179/000162828026025362/tsm-20251231.htm",
    );
  });

  it("공시 분류: 10-K·10-Q·6-K(재무)·20-F는 정기, 8-K는 중대 사건, 4·4/A는 내부자, 나머지 양식과 비재무 6-K는 뺀다", () => {
    expect(categorizeSecFiling("10-K")).toBe("periodic");
    expect(categorizeSecFiling("10-Q")).toBe("periodic");
    expect(categorizeSecFiling("20-F")).toBe("periodic");
    expect(categorizeSecFiling("6-K", "tsm-fsx20261113x6k.htm")).toBe("periodic");
    expect(categorizeSecFiling("6-K", "tsm-revenue20261210.htm")).toBeNull();
    expect(categorizeSecFiling("8-K")).toBe("material");
    expect(categorizeSecFiling("8-K/A")).toBe("material");
    expect(categorizeSecFiling("4")).toBe("insider");
    expect(categorizeSecFiling("4/A")).toBe("insider");
    expect(categorizeSecFiling("144")).toBeNull();
    expect(categorizeSecFiling("SC 13G")).toBeNull();
    expect(SEC_FINANCIAL_FILING_LABELS.material.ko).toContain("8-K");
    expect(SEC_FINANCIAL_FILING_LABELS.insider.en).toContain("Form 4");
  });

  it("카테고리별 상한 — 8-K 8건 · Form 4 6건까지만 싣는다", () => {
    const rows: SubmissionRow[] = Array.from({ length: 20 }, (_, i) => {
      const day = String(28 - i).padStart(2, "0");
      return {
        form: "8-K",
        filingDate: `2026-11-${day}`,
        reportDate: `2026-11-${day}`,
        accn: `0000936468-26-00${String(i).padStart(4, "0")}`,
        doc: `lmt-${i}.htm`,
        items: i % 2 === 0 ? "1.01,2.01" : "8.01",
      };
    });
    const out = payload([lmtFacts()], [submissionsDoc(936468, "LMT", rows)]);
    expect(out.filings).toHaveLength(8);
    expect(out.filings[0].filingDate).toBe("2026-11-28");
    expect(out.filings[7].filingDate).toBe("2026-11-21");
    expect(out.filings.every((f) => f.category === "material")).toBe(true);
  });

  it("8-K와 Form 4가 쏟아져도 정기 보고서를 밀어내지 않는다 — 카테고리별로 따로 자른다", () => {
    const rows: SubmissionRow[] = [
      { form: "10-Q", filingDate: "2026-10-22", reportDate: "2026-09-27", accn: "0001628280-26-066928", doc: "lmt-20260927.htm" },
      { form: "10-K", filingDate: "2026-01-29", reportDate: "2025-12-31", accn: "0001628280-26-004195", doc: "lmt-20251231.htm" },
      ...Array.from({ length: 10 }, (_, i) => ({
        form: "8-K",
        filingDate: `2026-09-${String(28 - i).padStart(2, "0")}`,
        reportDate: "",
        accn: `0001628280-26-05${String(i).padStart(4, "0")}`,
        doc: `lmt-8k-${i}.htm`,
        items: "1.05",
      })),
      ...Array.from({ length: 8 }, (_, i) => ({
        form: "4",
        filingDate: `2026-10-${String(28 - i).padStart(2, "0")}`,
        reportDate: `2026-10-${String(26 - i).padStart(2, "0")}`,
        accn: `0001225208-26-00${String(8000 + i)}`,
        doc: "xslF345X06/doc4.xml",
      })),
      { form: "144", filingDate: "2026-10-25", accn: "0001225208-26-009999", doc: "144.htm" },
      { form: "6-K", filingDate: "2026-10-24", accn: "0001628280-26-079999", doc: "lmt-monthly-revenue.htm" },
    ];
    const out = payload([lmtFacts()], [submissionsDoc(936468, "LMT", rows)]);
    const count = (category: string) => out.filings.filter((f) => f.category === category).length;
    expect(count("periodic")).toBe(2);
    expect(count("material")).toBe(8);
    expect(count("insider")).toBe(6);
    expect(out.filings.some((f) => f.form === "144")).toBe(false);
    // Form 4 원문 직링크는 XSL 문서 경로 그대로 만든다
    expect(out.filings.find((f) => f.form === "4")?.documentUrl).toContain("xslF345X06/doc4.xml");
    expect(out.primaryFiling?.form).toBe("10-Q");
  });
});

describe("secFinancials — 연방관보 정책·규제 문서", () => {
  it("회사 검색어 — 법인 접미사를 떼고 고유 이름만 남긴다", () => {
    expect(companySearchName("LOCKHEED MARTIN CORP")).toBe("LOCKHEED MARTIN");
    expect(companySearchName("Taiwan Semiconductor Manufacturing Co Ltd")).toBe(
      "Taiwan Semiconductor Manufacturing",
    );
    expect(companySearchName("ExxonMobil Holdings Corp")).toBe("ExxonMobil");
    expect(companySearchName("Amazon.com Inc.")).toBe("Amazon");
    expect(companySearchName("Alphabet Inc.")).toBe("Alphabet");
    expect(companySearchName("L3Harris Technologies, Inc. /DE/")).toBe("L3Harris Technologies");
    expect(companySearchName("Palantir Technologies Inc.")).toBe("Palantir Technologies");
    expect(companySearchName("MP Materials Corp.")).toBe("MP Materials");
    expect(companySearchName("Frontline plc")).toBe("Frontline");
  });

  it("연방관보 조회 주소 — 안보·규제 당국만 보고, 회사 이름을 인용해 최신 5건", () => {
    const url = buildCompanyFederalRegisterUrl("LOCKHEED MARTIN CORP");
    expect(url.startsWith(`${SEC_POLICY_FEDERAL_REGISTER_API_URL}?`)).toBe(true);
    const parsed = new URL(url);
    expect(parsed.searchParams.get("conditions[term]")).toBe('"LOCKHEED MARTIN"');
    expect(parsed.searchParams.getAll("conditions[agencies][]")).toContain("defense-department");
    expect(parsed.searchParams.getAll("conditions[agencies][]")).toContain("industry-and-security-bureau");
    expect(parsed.searchParams.get("order")).toBe("newest");
    expect(parsed.searchParams.get("per_page")).toBe("5");
    expect(url).toContain("conditions%5Bterm%5D=%22LOCKHEED+MARTIN%22");
  });

  it("연방관보 응답 → 정책 문서: federalregister.gov 원문만 남기고 BIS 수출통제 문서를 표시한다", () => {
    const json = {
      results: [
        {
          document_number: "2026-25632",
          title: "Arms Sales Notification",
          publication_date: "2026-11-20",
          html_url: "https://www.federalregister.gov/documents/2026/11/20/2026-25632/arms-sales-notification",
          type: "Notice",
          agencies: [{ name: "Defense Department" }, { raw_name: "Office of the Secretary" }],
          abstract: "The DoD is publishing the unclassified text of an arms sales notification.",
        },
        {
          document_number: "2026-99999",
          title: "Export Administration Regulations: Entity List additions (semiconductors)",
          publication_date: "2026-12-01",
          html_url: "https://www.federalregister.gov/documents/2026/12/01/2026-99999/export-administration-regulations",
          type: "Rule",
          agencies: [{ name: "Industry and Security Bureau" }],
          abstract: "BIS adds entities to the Entity List and revises export controls on advanced computing chips.",
        },
        // 잘못된 주소·날짜·제목 — 버린다
        {
          document_number: "2026-00001",
          title: "Fake page",
          publication_date: "2026-12-01",
          html_url: "https://example.com/fake",
          agencies: [],
        },
        { document_number: "2026-00002", title: "", publication_date: "2026-12-01", html_url: "https://www.federalregister.gov/x" },
        { document_number: "2026-00003", title: "No date", publication_date: "", html_url: "https://www.federalregister.gov/y" },
      ],
    };
    const docs = parseCompanyFederalRegisterDocs(json);
    expect(docs).toHaveLength(2);
    expect(docs[0].id).toBe("2026-25632");
    expect(docs[0].agency).toBe("Defense Department · Office of the Secretary");
    expect(docs[0].bisExportControl).toBe(false);
    expect(docs[1].bisExportControl).toBe(true);
    expect(docs[1].agency).toBe("Industry and Security Bureau");
    expect(docs[1].title).toContain("Entity List");
    expect(parseCompanyFederalRegisterDocs(null)).toEqual([]);
    expect(parseCompanyFederalRegisterDocs({ results: "oops" })).toEqual([]);
  });

  it("payload에 연방관보 응답을 넘기면 policyDocsStatus가 ok/none/unavailable로 정직하게 갈린다", () => {
    const withDocs = buildSecFinancialsPayload({
      ticker: "LMT",
      cik: "0000936468",
      companyName: "Lockheed Martin",
      factsDocs: [lmtFacts()],
      submissionsDocs: [LMT_SUBMISSIONS],
      policyDocsJson: {
        results: [
          {
            document_number: "2026-25632",
            title: "Arms Sales Notification",
            publication_date: "2026-11-20",
            html_url: "https://www.federalregister.gov/documents/2026/11/20/2026-25632/arms-sales-notification",
            type: "Notice",
            agencies: [{ name: "Defense Department" }],
            abstract: "Arms sales notification text.",
          },
        ],
      },
      now: Date.parse("2026-12-20T09:00:00Z"),
    });
    expect(withDocs.policyDocsStatus).toBe("ok");
    expect(withDocs.policyDocs.map((d) => d.id)).toEqual(["2026-25632"]);

    const none = buildSecFinancialsPayload({
      ticker: "LMT",
      cik: "0000936468",
      factsDocs: [lmtFacts()],
      submissionsDocs: [LMT_SUBMISSIONS],
      policyDocsJson: { results: [] },
    });
    expect(none.policyDocsStatus).toBe("none");
    expect(none.policyDocs).toEqual([]);

    const unavailable = payload([lmtFacts()], [LMT_SUBMISSIONS]);
    expect(unavailable.policyDocsStatus).toBe("unavailable");
    expect(unavailable.policyDocs).toEqual([]);
  });

  it("미지원 티커 응답에도 policyDocs 필드가 빈 값으로 있다", () => {
    const out = payload([], [], "CL=F");
    expect(out.supported).toBe(false);
    expect(out.policyDocs).toEqual([]);
    expect(out.policyDocsStatus).toBe("none");
  });
});

describe("secFinancials — 공식 API 주소와 SEC User-Agent", () => {
  it("무료 공식 SEC EDGAR 주소와 기존 User-Agent 상수를 그대로 쓴다", () => {
    expect(SEC_COMPANY_TICKERS_URL).toBe("https://www.sec.gov/files/company_tickers.json");
    expect(SEC_COMPANY_FACTS_BASE_URL).toBe("https://data.sec.gov/api/xbrl/companyfacts/");
    expect(SEC_USER_AGENT).toContain("CrossCheckGlobe/1.0");
    expect(SEC_USER_AGENT).toContain("@");
  });
});
