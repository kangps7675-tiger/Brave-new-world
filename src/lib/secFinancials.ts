/**
 * SEC EDGAR 공식 XBRL 재무 요약 — 미국 상장 개별주 전용.
 *
 * 무료 공식 API 세 개만 쓴다(추가 유료 API 0원):
 *  - https://www.sec.gov/files/company_tickers.json        티커 → CIK
 *  - https://data.sec.gov/api/xbrl/companyfacts/CIK*.json   XBRL 공식 태그 값
 *  - https://data.sec.gov/submissions/CIK*.json             최근 공시 목록
 *
 * SEC 공정사용 정책에 맞춰 `SEC_USER_AGENT`(앱 이름·연락처)를 붙인다.
 * 값은 US-GAAP(`us-gaap:*`)과 IFRS(`ifrs-full:*`, 20-F 외국 발행사) 공식 태그에서만 읽는다.
 * 없는 항목은 추정·보간하지 않고 null로 둔다. 원자재·국채·환율·ETF·비상장 티커는
 * 재무제표를 지어내지 않고 supported:false로 답한다.
 */

import { SEC_USER_AGENT, buildEdgarDocumentUrl, buildEdgarIndexUrl } from "@/lib/secFilings";
import { detectBisExportControl } from "@/lib/bisExportControl";

export type SecFinancialMetricId =
  | "revenue"
  | "grossProfit"
  | "operatingIncome"
  | "netIncome"
  | "cash"
  | "totalAssets"
  | "totalLiabilities"
  | "equity";

export const SEC_FINANCIAL_METRIC_IDS: readonly SecFinancialMetricId[] = [
  "revenue",
  "grossProfit",
  "operatingIncome",
  "netIncome",
  "cash",
  "totalAssets",
  "totalLiabilities",
  "equity",
];

/** 기본 요약(5초 스캔)에 놓는 5개 핵심 지표 */
export const SEC_FINANCIAL_SUMMARY_METRICS: readonly SecFinancialMetricId[] = [
  "revenue",
  "operatingIncome",
  "netIncome",
  "cash",
  "totalLiabilities",
];

export const SEC_FINANCIAL_INCOME_METRICS: readonly SecFinancialMetricId[] = [
  "revenue",
  "grossProfit",
  "operatingIncome",
  "netIncome",
];

export const SEC_FINANCIAL_BALANCE_METRICS: readonly SecFinancialMetricId[] = [
  "cash",
  "totalAssets",
  "totalLiabilities",
  "equity",
];

export const SEC_FINANCIAL_METRIC_LABELS: Record<SecFinancialMetricId, { ko: string; en: string }> = {
  revenue: { ko: "매출", en: "Revenue" },
  grossProfit: { ko: "매출총이익", en: "Gross profit" },
  operatingIncome: { ko: "영업이익", en: "Operating income" },
  netIncome: { ko: "순이익", en: "Net income" },
  cash: { ko: "현금성자산", en: "Cash & equivalents" },
  totalAssets: { ko: "총자산", en: "Total assets" },
  totalLiabilities: { ko: "총부채", en: "Total liabilities" },
  equity: { ko: "자기자본", en: "Shareholders' equity" },
};

/**
 * 지표별 XBRL 공식 태그 후보(우선순위 순, US-GAAP → IFRS).
 * 실제 선택은 「가장 최근 기간까지 값이 있는 태그」를 먼저 보고, 기간이 같으면 이 순서를 따른다.
 */
export const SEC_FINANCIAL_METRIC_CONCEPTS: Record<SecFinancialMetricId, readonly string[]> = {
  revenue: [
    "us-gaap:RevenueFromContractWithCustomerExcludingAssessedTax",
    "us-gaap:Revenues",
    "us-gaap:RevenuesNetOfInterestExpense",
    "us-gaap:RevenueFromContractWithCustomerIncludingAssessedTax",
    "us-gaap:SalesRevenueNet",
    "us-gaap:SalesRevenueGoodsNet",
    "ifrs-full:Revenue",
    "ifrs-full:RevenueFromContractsWithCustomers",
  ],
  grossProfit: ["us-gaap:GrossProfit", "ifrs-full:GrossProfit"],
  operatingIncome: ["us-gaap:OperatingIncomeLoss", "ifrs-full:ProfitLossFromOperatingActivities"],
  netIncome: [
    "us-gaap:NetIncomeLoss",
    "ifrs-full:ProfitLossAttributableToOwnersOfParent",
    "ifrs-full:ProfitLoss",
    "us-gaap:ProfitLoss",
  ],
  cash: [
    "us-gaap:CashAndCashEquivalentsAtCarryingValue",
    "us-gaap:CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents",
    "ifrs-full:CashAndCashEquivalents",
  ],
  totalAssets: ["us-gaap:Assets", "ifrs-full:Assets"],
  totalLiabilities: ["us-gaap:Liabilities", "ifrs-full:Liabilities"],
  equity: [
    "us-gaap:StockholdersEquity",
    "ifrs-full:EquityAttributableToOwnersOfParent",
    "us-gaap:StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest",
    "ifrs-full:Equity",
  ],
};

/** 손익 항목으로 쓰는 기간(일) — 분기(13주)와 연차(52/53주) */
const QUARTER_MIN_DAYS = 70;
const QUARTER_MAX_DAYS = 120;
const ANNUAL_MIN_DAYS = 340;
const ANNUAL_MAX_DAYS = 400;

/** 정기 보고서만 쓴다 — 8-K 실적발표·DEF 14A 같은 비정기 제출 값은 섞지 않는다 */
const ANNUAL_FORMS: ReadonlySet<string> = new Set(["10-K", "20-F", "40-F", "10-K/A", "20-F/A", "40-F/A"]);
const QUARTER_FORMS: ReadonlySet<string> = new Set(["10-Q", "6-K", "10-Q/A", "6-K/A"]);
const PERIODIC_FORMS: ReadonlySet<string> = new Set([...ANNUAL_FORMS, ...QUARTER_FORMS]);
const MAIN_PERIODIC_FORMS: ReadonlySet<string> = new Set([
  "10-K",
  "10-Q",
  "20-F",
  "40-F",
  "10-K/A",
  "10-Q/A",
  "20-F/A",
  "40-F/A",
]);

const CURRENCY_UNITS: ReadonlySet<string> = new Set([
  "USD",
  "EUR",
  "TWD",
  "GBP",
  "JPY",
  "CNY",
  "KRW",
  "CAD",
  "AUD",
  "CHF",
  "HKD",
  "SGD",
  "INR",
  "BRL",
  "NOK",
  "DKK",
  "SEK",
  "ILS",
  "MXN",
]);

/**
 * 화면 카드가 실제로 노출하는 미국 상장 개별주 — 2026-12-20 SEC company_tickers.json에서 확인한 CIK.
 * 이 표는 company_tickers.json을 못 받았을 때의 고정 CIK 폴백일 뿐, 지원 화이트리스트가 아니다.
 * 지원 대상은 company_tickers.json에 있는 모든 상장 개별주다(티커 동적 매칭).
 * 원자재 선물(=F)·지수(^)·환율(=X)·암호화폐(-USD)·ETF·한국 종목(.KS)은 여기에 없다.
 */
export const SEC_FINANCIAL_UNIVERSE: Record<string, { cik: string; name: string }> = {
  AAPL: { cik: "0000320193", name: "Apple Inc." },
  MSFT: { cik: "0000789019", name: "Microsoft Corp" },
  GOOGL: { cik: "0001652044", name: "Alphabet Inc." },
  AMZN: { cik: "0001018724", name: "Amazon.com Inc." },
  META: { cik: "0001326801", name: "Meta Platforms, Inc." },
  JPM: { cik: "0000019617", name: "JPMorgan Chase & Co." },
  XOM: { cik: "0002115436", name: "ExxonMobil Holdings Corp" },
  CVX: { cik: "0000093410", name: "Chevron Corp" },
  FRO: { cik: "0000913290", name: "Frontline plc" },
  ZIM: { cik: "0001654126", name: "ZIM Integrated Shipping Services Ltd." },
  STNG: { cik: "0001483934", name: "Scorpio Tankers Inc." },
  DAL: { cik: "0000027904", name: "Delta Air Lines, Inc." },
  UAL: { cik: "0000100517", name: "United Airlines Holdings, Inc." },
  LUV: { cik: "0000092380", name: "Southwest Airlines Co" },
  LMT: { cik: "0000936468", name: "Lockheed Martin Corp" },
  RTX: { cik: "0000101829", name: "RTX Corp" },
  NOC: { cik: "0001133421", name: "Northrop Grumman Corp" },
  GD: { cik: "0000040533", name: "General Dynamics Corp" },
  TSM: { cik: "0001046179", name: "Taiwan Semiconductor Manufacturing Co Ltd" },
  NVDA: { cik: "0001045810", name: "NVIDIA Corp" },
  ASML: { cik: "0000937966", name: "ASML Holding NV" },
  INTC: { cik: "0000050863", name: "Intel Corp" },
  // 2026-12-20 company_tickers.json에서 확인한 새로 노출되는 개별주
  AVAV: { cik: "0001368622", name: "AeroVironment Inc" },
  KTOS: { cik: "0001069258", name: "Kratos Defense & Security Solutions, Inc." },
  PLTR: { cik: "0001321655", name: "Palantir Technologies Inc." },
  CRWD: { cik: "0001535527", name: "CrowdStrike Holdings, Inc." },
  PANW: { cik: "0001327567", name: "Palo Alto Networks Inc" },
  CCJ: { cik: "0001009001", name: "Cameco Corp" },
  MP: { cik: "0001801368", name: "MP Materials Corp." },
  LHX: { cik: "0000202058", name: "L3Harris Technologies, Inc." },
  RKLB: { cik: "0001819994", name: "Rocket Lab Corp" },
  MOS: { cik: "0001285785", name: "Mosaic Co" },
  GS: { cik: "0000886982", name: "Goldman Sachs Group Inc" },
};

/**
 * ETF·신탁·펀드 — 개별 기업이 아니라서 재무제표 모달을 열지 않는다.
 * company_tickers.json에 남아 있는 것들(SPY·GLD·USO·BDRY 등)은 companyfacts에 NetIncomeLoss 같은
 * 태그가 있어서 표만 보고는 펀드인 줄 모르므로 티커로 막는다.
 */
export const SEC_FINANCIAL_ETF_TICKERS: ReadonlySet<string> = new Set([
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
  "VOO",
  "VTI",
  "IVV",
  "QQQ",
  "DIA",
  "IWM",
  "RSP",
  "VEA",
  "VWO",
  "EFA",
  "EEM",
  "AGG",
  "BND",
  "LQD",
  "EMB",
  "JNK",
  "SHY",
  "IEF",
  "XLF",
  "XLK",
  "XLV",
  "XLY",
  "XLP",
  "XLI",
  "XLB",
  "XLU",
  "XLRE",
  "XLC",
  "XOP",
  "OIH",
  "XME",
  "GDX",
  "GDXJ",
  "SLV",
  "GLD",
  "IAU",
  "USO",
  "UNG",
  "LIT",
  "REMX",
  "XBI",
  "IBB",
  "ARKK",
  "ARKG",
  "ARKW",
  "SOXX",
  "SOXL",
  "TQQQ",
  "SQQQ",
  "UVXY",
  "VXX",
  "PPA",
  "XAR",
  "BOTZ",
  "AIQ",
  "CIBR",
  "HACK",
  "ICLN",
  "TAN",
  "FDN",
  "FXI",
]);

/** 미국 거래소에 상장되지 않은 주식 티커(런던 .L · 프랑크푸르트 .DE 등) — SEC EDGAR 재무제표 대상이 아니다 */
export const SEC_FINANCIAL_FOREIGN_ONLY_TICKERS: ReadonlySet<string> = new Set(["BA.L", "RHM.DE"]);

/** 원자재 벤치마크·지수 꼴 티커 — 주식이 아니다 */
export const SEC_FINANCIAL_NON_EQUITY_TICKERS: ReadonlySet<string> = new Set(["TTF", "BDI", "OAT"]);

/**
 * 2026-07-01 엑슨모빌 지주회사 개편(8-K 항목 2.01·3.01·5.03)으로 XOM의 SEC CIK가 바뀌었다.
 * 새 CIK(0002115436, ExxonMobil Holdings Corp)의 companyfacts에는 개편 이후 분기만 있어
 * 이전 CIK(0000034088, Exxon Mobil Corp)의 연차·분기 기록을 합쳐야 최근 3개년이 이어진다.
 */
export const SEC_FINANCIAL_PREDECESSOR_CIKS: Record<string, readonly string[]> = {
  XOM: ["0000034088"],
};

/**
 * 카드에서 SEC 재무 요약을 불러볼 수 있는 심볼인가 — 화이트리스트가 아니라 동적 매칭 전 단계의 거르기다.
 * 선물(=F)·지수(^)·환율(=X)·암호화폐(-USD)·한국 종목(.KS) 같은 주식 아닌 기호와
 * ETF·신탁·원자재 벤치마크를 뺀 나머지 상장 개별주는 모두 통과한다. 실제 지원 여부는
 * API가 company_tickers.json → companyfacts로 확인해 supported:true/false를 돌려준다.
 */
export function isSecFinancialsEligibleTicker(symbol: string): boolean {
  const normalized = normalizeSecTicker(symbol);
  if (!normalized) return false;
  if (SEC_FINANCIAL_ETF_TICKERS.has(normalized)) return false;
  if (SEC_FINANCIAL_FOREIGN_ONLY_TICKERS.has(normalized)) return false;
  if (SEC_FINANCIAL_NON_EQUITY_TICKERS.has(normalized)) return false;
  return true;
}

/** @deprecated 이름만 남긴 별칭 — isSecFinancialsEligibleTicker를 쓴다 */
export function isSecFinancialsSupportedTicker(symbol: string): boolean {
  return isSecFinancialsEligibleTicker(symbol);
}

/** 티커 정리 — 영문 대문자. 형식이 주식 티커가 아니면 null */
export function normalizeSecTicker(raw: string): string | null {
  const value = raw.trim().toUpperCase();
  if (!/^[A-Z]{1,5}([.\-][A-Z]{1,2})?$/.test(value)) return null;
  return value;
}

function padCik(value: number | string): string {
  const digits = String(value).replace(/\D/g, "");
  if (!digits) return "";
  return digits.padStart(10, "0").slice(-10);
}

export const SEC_COMPANY_TICKERS_URL = "https://www.sec.gov/files/company_tickers.json";
export const SEC_COMPANY_FACTS_BASE_URL = "https://data.sec.gov/api/xbrl/companyfacts/";
export const SEC_SUBMISSIONS_BASE_URL = "https://data.sec.gov/submissions/";
export const SEC_FINANCIAL_FETCH_TIMEOUT_MS = 12_000;
export const SEC_FINANCIAL_BATCH_PAUSE_MS = 120;

export type SecFinancialPeriodKind = "annual" | "quarter";

export type SecFinancialPeriod = {
  /** 기준 기간 표기 — "Q3 2026", "Q3 FY2027"(회계연도가 달력연도와 다를 때), "FY2025" */
  label: string;
  kind: SecFinancialPeriodKind;
  /** 기간 종료일 YYYY-MM-DD (재무상태표는 이 날짜 기준) */
  endDate: string;
  /** 이 기간 값을 실은 공시 양식 (10-Q·10-K·20-F·6-K) */
  form: string | null;
  /** 공시 접수일 YYYY-MM-DD */
  filedDate: string | null;
  accession: string | null;
  /** SEC 공시 원문 URL */
  sourceUrl: string | null;
  values: Record<SecFinancialMetricId, number | null>;
};

export type SecFinancialSummaryMetric = {
  id: SecFinancialMetricId;
  value: number | null;
  priorValue: number | null;
  /** 전년 동기(분기) 또는 전년(연차) 대비 증감률 %. 기준 값이 0 이하라 뜻이 없으면 null */
  changePercent: number | null;
  priorPeriod: string | null;
};

export type SecFinancialSummary = {
  basis: "quarter" | "annual";
  period: SecFinancialPeriod;
  priorPeriod: string | null;
  metrics: SecFinancialSummaryMetric[];
};

export type SecFinancialFilingCategory = "periodic" | "material" | "insider";

export type SecFinancialFiling = {
  id: string;
  category: SecFinancialFilingCategory;
  form: string;
  filingDate: string;
  reportDate: string;
  items: string[];
  documentUrl: string;
  indexUrl: string;
};

/** 미 연방관보(Federal Register)에서 이 회사 이름으로 찾은 정책·규제 문서 */
export type SecPolicyDocument = {
  id: string;
  title: string;
  publishedDate: string;
  agency: string;
  type: string;
  url: string;
  summary: string;
  /** BIS 수출통제·Entity List 문서면 true */
  bisExportControl: boolean;
};

export type SecPolicyDocsStatus = "ok" | "none" | "unavailable";

export type SecFinancialStandard = "us-gaap" | "ifrs" | "mixed";

export type SecFinancialsResponse = {
  ok: boolean;
  supported: boolean;
  ticker: string;
  cik: string | null;
  companyName: string | null;
  currency: string | null;
  standard: SecFinancialStandard | null;
  summary: SecFinancialSummary | null;
  quarters: SecFinancialPeriod[];
  annuals: SecFinancialPeriod[];
  filings: SecFinancialFiling[];
  primaryFiling: SecFinancialFiling | null;
  policyDocs: SecPolicyDocument[];
  policyDocsStatus: SecPolicyDocsStatus;
  concepts: Partial<Record<SecFinancialMetricId, string>>;
  reason?: string;
  fetchedAt: string;
  cached?: boolean;
  error?: string;
};

/* ── 원시 fact 추출 ─────────────────────────────────────────── */

type RawFact = {
  start: string | null;
  end: string;
  val: number;
  accn: string | null;
  fy: number | null;
  fp: string | null;
  form: string | null;
  filed: string | null;
  cik: string;
};

type FactsIndex = Map<string, Map<string, RawFact[]>>;

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function isIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function dayDiff(from: string, to: string): number {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.round((b - a) / 86_400_000);
}

function extractFacts(docs: readonly unknown[]): FactsIndex {
  const index: FactsIndex = new Map();
  for (const doc of docs) {
    const root = asRecord(doc);
    if (!root) continue;
    const cik = padCik(typeof root.cik === "number" || typeof root.cik === "string" ? root.cik : "");
    const facts = asRecord(root.facts);
    if (!facts) continue;
    for (const taxonomy of ["us-gaap", "ifrs-full"] as const) {
      const block = asRecord(facts[taxonomy]);
      if (!block) continue;
      for (const [tag, body] of Object.entries(block)) {
        const units = asRecord(asRecord(body)?.units);
        if (!units) continue;
        const key = `${taxonomy}:${tag}`;
        for (const [unit, rows] of Object.entries(units)) {
          if (!CURRENCY_UNITS.has(unit) || !Array.isArray(rows)) continue;
          let byUnit = index.get(key);
          if (!byUnit) {
            byUnit = new Map();
            index.set(key, byUnit);
          }
          let bucket = byUnit.get(unit);
          if (!bucket) {
            bucket = [];
            byUnit.set(unit, bucket);
          }
          for (const row of rows) {
            const r = asRecord(row);
            if (!r) continue;
            const end = asString(r.end);
            const val = r.val;
            if (!isIsoDate(end) || typeof val !== "number" || !Number.isFinite(val)) continue;
            const startRaw = asString(r.start);
            const fyRaw = r.fy;
            const fy =
              typeof fyRaw === "number" && Number.isFinite(fyRaw)
                ? Math.trunc(fyRaw)
                : typeof fyRaw === "string" && /^\d{4}$/.test(fyRaw)
                  ? Number(fyRaw)
                  : null;
            bucket.push({
              start: isIsoDate(startRaw) ? startRaw : null,
              end,
              val,
              accn: asString(r.accn) || null,
              fy,
              fp: asString(r.fp) || null,
              form: asString(r.form) || null,
              filed: isIsoDate(asString(r.filed)) ? asString(r.filed) : null,
              cik,
            });
          }
        }
      }
    }
  }
  return index;
}

type ChosenConcepts = {
  concepts: Partial<Record<SecFinancialMetricId, string>>;
  currency: string | null;
};

/**
 * 통화(단위)와 지표별 공식 태그를 고른다.
 * 1) 통화는 지표 커버리지가 가장 넓은 단위 — 동률이면 USD 우선(TSM 20-F의 USD 환산값 등).
 * 2) 지표 태그는 그 통화로 정기 보고서 값이 가장 최근까지 있는 태그. 기간이 같으면 후보 순서.
 */
function chooseConcepts(facts: FactsIndex): ChosenConcepts {
  const coverage = new Map<string, number>();
  for (const metric of SEC_FINANCIAL_METRIC_IDS) {
    const units = new Set<string>();
    for (const concept of SEC_FINANCIAL_METRIC_CONCEPTS[metric]) {
      const byUnit = facts.get(concept);
      if (!byUnit) continue;
      for (const unit of byUnit.keys()) units.add(unit);
    }
    for (const unit of units) coverage.set(unit, (coverage.get(unit) ?? 0) + 1);
  }
  if (coverage.size === 0) return { concepts: {}, currency: null };

  const currency =
    [...coverage.entries()].sort((a, b) => {
      if (b[1] !== a[1]) return b[1] - a[1];
      if (a[0] === "USD" && b[0] !== "USD") return -1;
      if (b[0] === "USD" && a[0] !== "USD") return 1;
      return a[0].localeCompare(b[0]);
    })[0]?.[0] ?? null;
  if (!currency) return { concepts: {}, currency: null };

  const concepts: Partial<Record<SecFinancialMetricId, string>> = {};
  for (const metric of SEC_FINANCIAL_METRIC_IDS) {
    let best: { latest: string; index: number; concept: string } | null = null;
    const candidates = SEC_FINANCIAL_METRIC_CONCEPTS[metric];
    for (let index = 0; index < candidates.length; index += 1) {
      const concept = candidates[index]!;
      const rows = facts.get(concept)?.get(currency);
      if (!rows || rows.length === 0) continue;
      let latest = "";
      for (const row of rows) {
        if (!row.form || !PERIODIC_FORMS.has(row.form)) continue;
        if (row.end > latest) latest = row.end;
      }
      if (!latest) continue;
      if (
        best === null ||
        latest > best.latest ||
        (latest === best.latest && index < best.index)
      ) {
        best = { latest, index, concept };
      }
    }
    if (best) concepts[metric] = best.concept;
  }
  return { concepts, currency };
}

function canonicalFact(rows: readonly RawFact[]): RawFact {
  return [...rows].sort((a, b) => {
    const fa = a.filed ?? "";
    const fb = b.filed ?? "";
    if (fa !== fb) return fa < fb ? -1 : 1;
    return (a.accn ?? "").localeCompare(b.accn ?? "");
  })[0]!;
}

function calendarQuarterLabel(endDate: string): string {
  const month = Number(endDate.slice(5, 7));
  const quarter = Math.floor((month - 1) / 3) + 1;
  return `Q${quarter} ${endDate.slice(0, 4)}`;
}

function emptyValues(): Record<SecFinancialMetricId, number | null> {
  return {
    revenue: null,
    grossProfit: null,
    operatingIncome: null,
    netIncome: null,
    cash: null,
    totalAssets: null,
    totalLiabilities: null,
    equity: null,
  };
}

function emptyMetrics(): Record<SecFinancialMetricId, { form: string | null; filed: string | null; accn: string | null }> {
  return {
    revenue: { form: null, filed: null, accn: null },
    grossProfit: { form: null, filed: null, accn: null },
    operatingIncome: { form: null, filed: null, accn: null },
    netIncome: { form: null, filed: null, accn: null },
    cash: { form: null, filed: null, accn: null },
    totalAssets: { form: null, filed: null, accn: null },
    totalLiabilities: { form: null, filed: null, accn: null },
    equity: { form: null, filed: null, accn: null },
  };
}

type InternalPeriod = SecFinancialPeriod & {
  /** 공시 원문 주소를 찾지 못했을 때 쓰는 SEC Archives 인덱스 주소 */
  fallbackUrl: string | null;
};

export function buildSecFinancialsPayload(input: {
  ticker: string;
  cik: string;
  companyName?: string | null;
  factsDocs: readonly unknown[];
  submissionsDocs?: readonly unknown[];
  /** Federal Register documents API 응답 — 없으면 정책 문서는 「미확인」이다 */
  policyDocsJson?: unknown;
  now?: number;
}): SecFinancialsResponse {
  const fetchedAt = new Date(input.now ?? Date.now()).toISOString();
  const ticker = input.ticker.trim().toUpperCase();
  const facts = extractFacts(input.factsDocs);
  const { concepts, currency } = chooseConcepts(facts);

  const unsupported = (reason: string): SecFinancialsResponse => ({
    ok: true,
    supported: false,
    ticker,
    cik: input.cik || null,
    companyName: input.companyName ?? null,
    currency: null,
    standard: null,
    summary: null,
    quarters: [],
    annuals: [],
    filings: [],
    primaryFiling: null,
    policyDocs: [],
    policyDocsStatus: "none",
    concepts: {},
    reason,
    fetchedAt,
  });

  if (!currency) return unsupported("no_xbrl_financials");

  const submissions = parseSecSubmissions(input.submissionsDocs ?? []);
  const docUrlByAccession = new Map<string, string>();
  for (const filing of submissions) {
    if (filing.accessionNumber && filing.documentUrl) {
      docUrlByAccession.set(filing.accessionNumber, filing.documentUrl);
    }
  }

  type PeriodDraft = {
    end: string;
    flowFacts: Map<SecFinancialMetricId, RawFact[]>;
  };
  const quarterDrafts = new Map<string, PeriodDraft>();
  const annualDrafts = new Map<string, PeriodDraft>();

  for (const metric of SEC_FINANCIAL_INCOME_METRICS) {
    const concept = concepts[metric];
    if (!concept) continue;
    const rows = facts.get(concept)?.get(currency) ?? [];
    for (const row of rows) {
      if (!row.start || !row.form) continue;
      const days = dayDiff(row.start, row.end);
      if (QUARTER_FORMS.has(row.form) && days >= QUARTER_MIN_DAYS && days <= QUARTER_MAX_DAYS) {
        let draft = quarterDrafts.get(row.end);
        if (!draft) {
          draft = { end: row.end, flowFacts: new Map() };
          quarterDrafts.set(row.end, draft);
        }
        const list = draft.flowFacts.get(metric) ?? [];
        list.push(row);
        draft.flowFacts.set(metric, list);
      } else if (ANNUAL_FORMS.has(row.form) && days >= ANNUAL_MIN_DAYS && days <= ANNUAL_MAX_DAYS) {
        let draft = annualDrafts.get(row.end);
        if (!draft) {
          draft = { end: row.end, flowFacts: new Map() };
          annualDrafts.set(row.end, draft);
        }
        const list = draft.flowFacts.get(metric) ?? [];
        list.push(row);
        draft.flowFacts.set(metric, list);
      }
    }
  }

  // 최근 4개 분기의 원 공시(가장 먼저 제출된 fact)만 본다 — 오래된 과거 공시의 fy 표기는
  // 제출연도 기준으로 남는 경우가 있어(예: LMT 2018년 분기 fact) 최신 분기로만 판단한다.
  const recentQuarterDrafts = [...quarterDrafts.entries()]
    .sort((a, b) => (a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : 0))
    .slice(0, 4)
    .map(([, draft]) => draft);
  const nonCalendar = recentQuarterDrafts.some((draft) => {
    for (const rows of draft.flowFacts.values()) {
      const fact = canonicalFact(rows);
      if (fact.fp && /^Q[1-4]$/.test(fact.fp) && fact.fy != null) {
        return fact.fy !== Number(draft.end.slice(0, 4));
      }
    }
    return false;
  });

  const instantCredit = (metric: SecFinancialMetricId, endDate: string): RawFact | null => {
    const concept = concepts[metric];
    if (!concept) return null;
    const rows = (facts.get(concept)?.get(currency) ?? []).filter(
      (row) => row.start === null && row.end === endDate && row.form !== null && PERIODIC_FORMS.has(row.form),
    );
    if (rows.length === 0) return null;
    return canonicalFact(rows);
  };

  const buildPeriod = (end: string, draft: PeriodDraft, kind: SecFinancialPeriodKind): InternalPeriod => {
    const values = emptyValues();
    const meta = emptyMetrics();
    for (const [metric, rows] of draft.flowFacts) {
      const fact = canonicalFact(rows);
      values[metric] = fact.val;
      meta[metric] = { form: fact.form, filed: fact.filed, accn: fact.accn };
    }
    for (const metric of SEC_FINANCIAL_BALANCE_METRICS) {
      const fact = instantCredit(metric, end);
      if (!fact) continue;
      values[metric] = fact.val;
      meta[metric] = { form: fact.form, filed: fact.filed, accn: fact.accn };
    }
    const primaryMetric: SecFinancialMetricId =
      draft.flowFacts.has("revenue")
        ? "revenue"
        : draft.flowFacts.has("netIncome")
          ? "netIncome"
          : (draft.flowFacts.keys().next().value as SecFinancialMetricId | undefined) ?? "revenue";
    const primaryRows = draft.flowFacts.get(primaryMetric) ?? [];
    const lead = primaryRows.length > 0 ? canonicalFact(primaryRows) : null;

    let label: string;
    if (kind === "annual") {
      label = `FY${end.slice(0, 4)}`;
    } else if (lead && lead.fp && /^Q[1-4]$/.test(lead.fp) && lead.fy != null) {
      label = nonCalendar ? `${lead.fp} FY${lead.fy}` : `${lead.fp} ${end.slice(0, 4)}`;
    } else {
      label = calendarQuarterLabel(end);
    }

    let form: string | null = null;
    let filedDate: string | null = null;
    let accession: string | null = null;
    for (const metric of SEC_FINANCIAL_METRIC_IDS) {
      const m = meta[metric];
      if (m.accn) {
        form = m.form;
        filedDate = m.filed;
        accession = m.accn;
        break;
      }
    }
    const sourceUrl = accession
      ? docUrlByAccession.get(accession) ?? (lead?.cik ? buildEdgarIndexUrl(lead.cik, accession) : null)
      : null;

    return {
      label,
      kind,
      endDate: end,
      form,
      filedDate,
      accession,
      sourceUrl,
      values,
      fallbackUrl: accession && lead?.cik ? buildEdgarIndexUrl(lead.cik, accession) : null,
    };
  };

  const allQuarters = [...quarterDrafts.values()]
    .map((draft) => buildPeriod(draft.end, draft, "quarter"))
    .sort((a, b) => (a.endDate < b.endDate ? 1 : a.endDate > b.endDate ? -1 : 0));
  const allAnnuals = [...annualDrafts.values()]
    .map((draft) => buildPeriod(draft.end, draft, "annual"))
    .sort((a, b) => (a.endDate < b.endDate ? 1 : a.endDate > b.endDate ? -1 : 0));

  const quarters = allQuarters.slice(0, 4);
  const annuals = allAnnuals.slice(0, 3);

  if (quarters.length === 0 && annuals.length === 0) return unsupported("no_xbrl_financials");

  const taxonomies = new Set(
    Object.values(concepts)
      .filter((c): c is string => typeof c === "string")
      .map((c) => c.split(":")[0]),
  );
  const standard: SecFinancialStandard =
    taxonomies.has("us-gaap") && taxonomies.has("ifrs-full")
      ? "mixed"
      : taxonomies.has("ifrs-full")
        ? "ifrs"
        : "us-gaap";

  const findPrior = (list: readonly InternalPeriod[], latest: InternalPeriod): InternalPeriod | null => {
    for (const candidate of list) {
      if (candidate === latest) continue;
      const diff = dayDiff(candidate.endDate, latest.endDate);
      if (Math.abs(diff - 365) <= 30) return candidate;
    }
    return null;
  };

  const basis: "quarter" | "annual" = allQuarters.length > 0 ? "quarter" : "annual";
  const basisList = basis === "quarter" ? allQuarters : allAnnuals;
  const latest = basisList[0]!;
  const prior = findPrior(basisList, latest);

  const summary: SecFinancialSummary = {
    basis,
    period: stripInternal(latest),
    priorPeriod: prior?.label ?? null,
    metrics: SEC_FINANCIAL_SUMMARY_METRICS.map((id) => {
      const value = latest.values[id];
      const priorValue = prior ? prior.values[id] : null;
      let changePercent: number | null = null;
      if (
        value != null &&
        priorValue != null &&
        Number.isFinite(value) &&
        Number.isFinite(priorValue) &&
        priorValue > 0
      ) {
        changePercent = Math.round(((value - priorValue) / priorValue) * 1000) / 10;
      }
      return {
        id,
        value: value ?? null,
        priorValue: priorValue ?? null,
        changePercent,
        priorPeriod: prior?.label ?? null,
      };
    }),
  };

  const filings = selectRecentFilings(submissions);

  const primaryFiling =
    filings.find((filing) => filing.category === "periodic" && MAIN_PERIODIC_FORMS.has(filing.form)) ?? null;

  const policyDocs =
    input.policyDocsJson != null ? parseCompanyFederalRegisterDocs(input.policyDocsJson) : [];
  const policyDocsStatus: SecPolicyDocsStatus =
    input.policyDocsJson != null ? (policyDocs.length > 0 ? "ok" : "none") : "unavailable";

  return {
    ok: true,
    supported: true,
    ticker,
    cik: input.cik,
    companyName: input.companyName ?? submissions[0]?.companyName ?? null,
    currency,
    standard,
    summary,
    quarters: quarters.map(stripInternal),
    annuals: annuals.map(stripInternal),
    filings,
    primaryFiling,
    policyDocs,
    policyDocsStatus,
    concepts,
    fetchedAt,
  };
}

function stripInternal(period: InternalPeriod): SecFinancialPeriod {
  return {
    label: period.label,
    kind: period.kind,
    endDate: period.endDate,
    form: period.form,
    filedDate: period.filedDate,
    accession: period.accession,
    sourceUrl: period.sourceUrl,
    values: period.values,
  };
}

/* ── submissions: 최근 공시 — 정기 / 중대 사건(8-K) / 내부자(Form 4) ── */

export const SEC_FINANCIAL_FILING_LABELS: Record<SecFinancialFilingCategory, { ko: string; en: string }> = {
  periodic: { ko: "정기 보고서", en: "Periodic reports" },
  material: { ko: "중대 사건 공시 (8-K)", en: "Material events (8-K)" },
  insider: { ko: "내부자 지분 변동 (Form 4)", en: "Insider transactions (Form 4)" },
};

/** 카테고리별로 싣는 최근 공시 수 — 8-K와 Form 4가 정기 보고서를 밀어내지 않게 나눠 자른다 */
export const SEC_FINANCIAL_FILING_LIMITS: Record<SecFinancialFilingCategory, number> = {
  periodic: 8,
  material: 8,
  insider: 6,
};

type ParsedSubmission = {
  companyName: string | null;
  accessionNumber: string;
  category: SecFinancialFilingCategory;
  form: string;
  filingDate: string;
  reportDate: string;
  items: string[];
  documentUrl: string;
  indexUrl: string;
};

function asStringList(value: unknown, index: number): string {
  if (!Array.isArray(value)) return "";
  const item = value[index];
  if (typeof item === "string") return item.trim();
  if (typeof item === "number") return String(item);
  return "";
}

/**
 * 6-K는 외국 발행사가 수시로 내는 서류라 재무와 무관한 공시(월별 매출·배당·이사회)가 많다.
 * 재무제표·실적에 해당하는 문서 이름만 남긴다(예: TSM `tsm-fsx…x6k.htm`, `tsm-20261015x6k.htm`).
 */
export function isRelevantSec6KDocument(primaryDocument: string): boolean {
  const doc = primaryDocument.trim().toLowerCase();
  if (!doc) return false;
  if (/fsx.*6k|financial|results|earnings/.test(doc)) return true;
  if (/-\d{8}x6k/.test(doc)) return true;
  return false;
}

const PERIODIC_FILING_FORMS: ReadonlySet<string> = new Set([
  "10-K",
  "10-Q",
  "20-F",
  "40-F",
  "10-K/A",
  "10-Q/A",
  "20-F/A",
  "40-F/A",
]);
const MATERIAL_FILING_FORMS: ReadonlySet<string> = new Set(["8-K", "8-K/A"]);
const INSIDER_FILING_FORMS: ReadonlySet<string> = new Set(["4", "4/A"]);

/** 공시 양식을 어느 메뉴(카테고리)에 둘지 — 해당 없으면 null */
export function categorizeSecFiling(form: string, primaryDocument = ""): SecFinancialFilingCategory | null {
  const f = form.trim();
  if (PERIODIC_FILING_FORMS.has(f)) return "periodic";
  if (f === "6-K" || f === "6-K/A") return isRelevantSec6KDocument(primaryDocument) ? "periodic" : null;
  if (MATERIAL_FILING_FORMS.has(f)) return "material";
  if (INSIDER_FILING_FORMS.has(f)) return "insider";
  return null;
}

/** 카테고리별 최신 N건만 골라 합치고 최신순으로 돌려준다 */
function selectRecentFilings(submissions: readonly ParsedSubmission[]): SecFinancialFiling[] {
  const sorted = [...submissions].sort((a, b) => {
    if (a.filingDate !== b.filingDate) return a.filingDate < b.filingDate ? 1 : -1;
    return b.accessionNumber.localeCompare(a.accessionNumber);
  });
  const counts: Record<SecFinancialFilingCategory, number> = { periodic: 0, material: 0, insider: 0 };
  const out: SecFinancialFiling[] = [];
  for (const filing of sorted) {
    if (counts[filing.category] >= SEC_FINANCIAL_FILING_LIMITS[filing.category]) continue;
    counts[filing.category] += 1;
    out.push({
      id: filing.accessionNumber,
      category: filing.category,
      form: filing.form,
      filingDate: filing.filingDate,
      reportDate: filing.reportDate,
      items: filing.items,
      documentUrl: filing.documentUrl,
      indexUrl: filing.indexUrl,
    });
  }
  return out;
}

/** submissions JSON에서 최근 공시(정기 보고서·8-K·Form 4)를 뽑는다 */
function parseSecSubmissions(docs: readonly unknown[]): ParsedSubmission[] {
  const out: ParsedSubmission[] = [];
  const seen = new Set<string>();
  for (const doc of docs) {
    const root = asRecord(doc);
    if (!root) continue;
    const cik = padCik(typeof root.cik === "number" || typeof root.cik === "string" ? root.cik : "");
    const companyName = asString(root.name) || null;
    const recent = asRecord(asRecord(asRecord(root.filings)?.recent));
    if (!recent || !Array.isArray(recent.form)) continue;
    const total = recent.form.length;
    for (let i = 0; i < total; i += 1) {
      const form = asStringList(recent.form, i);
      const filingDate = asStringList(recent.filingDate, i);
      const accessionNumber = asStringList(recent.accessionNumber, i);
      const primaryDocument = asStringList(recent.primaryDocument, i);
      if (!form || !isIsoDate(filingDate)) continue;
      if (!/^\d{10}-\d{2}-\d{6}$/.test(accessionNumber)) continue;
      if (seen.has(accessionNumber)) continue;
      const category = categorizeSecFiling(form, primaryDocument);
      if (!category) continue;
      const reportDateRaw = asStringList(recent.reportDate, i);
      const itemCodes = asStringList(recent.items, i)
        .split(",")
        .map((s) => s.trim())
        .filter((s) => s.length > 0);
      const documentUrl = buildEdgarDocumentUrl(cik, accessionNumber, primaryDocument);
      const indexUrl = buildEdgarIndexUrl(cik, accessionNumber);
      if (!documentUrl && !indexUrl) continue;
      seen.add(accessionNumber);
      out.push({
        companyName,
        accessionNumber,
        category,
        form,
        filingDate,
        reportDate: isIsoDate(reportDateRaw) ? reportDateRaw : "",
        items: itemCodes,
        documentUrl: documentUrl || indexUrl,
        indexUrl,
      });
    }
  }
  return out;
}

/* ── 회사 찾기(company_tickers.json) · 네트워크 ────────────── */

type DirectoryEntry = { cik: string; name: string };
type DirectoryCache = { expiresAt: number; byTicker: Map<string, DirectoryEntry> };

export const SEC_FINANCIAL_DIRECTORY_TTL_MS = 12 * 60 * 60_000;

let directoryCache: DirectoryCache | null = null;
let directoryInflight: Promise<Map<string, DirectoryEntry>> | null = null;

/** vitest 전용 — 모듈 캐시를 비운다 */
export function __resetSecFinancialsCachesForTests(): void {
  directoryCache = null;
  directoryInflight = null;
}

export function parseSecCompanyTickers(json: unknown): Map<string, DirectoryEntry> {
  const out = new Map<string, DirectoryEntry>();
  const root = asRecord(json);
  if (!root) return out;
  for (const row of Object.values(root)) {
    const r = asRecord(row);
    if (!r) continue;
    const ticker = asString(r.ticker).toUpperCase();
    const cik = padCik(typeof r.cik_str === "number" || typeof r.cik_str === "string" ? r.cik_str : "");
    const title = asString(r.title);
    if (!ticker || !cik) continue;
    if (!out.has(ticker)) out.set(ticker, { cik, name: title || ticker });
  }
  return out;
}

async function fetchSecJson(fetchImpl: typeof fetch, url: string): Promise<unknown> {
  const res = await fetchImpl(url, {
    headers: {
      // SEC 공정사용 정책: 앱 이름과 연락처가 담긴 User-Agent를 요구한다
      "User-Agent": SEC_USER_AGENT,
      Accept: "application/json",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(SEC_FINANCIAL_FETCH_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`http_${res.status}`);
  return res.json();
}

async function loadDirectory(fetchImpl: typeof fetch): Promise<Map<string, DirectoryEntry>> {
  if (directoryCache && Date.now() < directoryCache.expiresAt) return directoryCache.byTicker;
  if (!directoryInflight) {
    directoryInflight = fetchSecJson(fetchImpl, SEC_COMPANY_TICKERS_URL)
      .then((json) => {
        const byTicker = parseSecCompanyTickers(json);
        if (byTicker.size === 0) throw new Error("empty_directory");
        directoryCache = { expiresAt: Date.now() + SEC_FINANCIAL_DIRECTORY_TTL_MS, byTicker };
        return byTicker;
      })
      .finally(() => {
        directoryInflight = null;
      });
  }
  return directoryInflight;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function unsupportedResponse(ticker: string, reason: string, now = Date.now()): SecFinancialsResponse {
  return {
    ok: true,
    supported: false,
    ticker,
    cik: null,
    companyName: null,
    currency: null,
    standard: null,
    summary: null,
    quarters: [],
    annuals: [],
    filings: [],
    primaryFiling: null,
    policyDocs: [],
    policyDocsStatus: "none",
    concepts: {},
    reason,
    fetchedAt: now ? new Date(now).toISOString() : new Date().toISOString(),
  };
}

/* ── Federal Register: 회사 이름으로 찾은 정책·규제 공시 ─────── */

export const SEC_POLICY_FEDERAL_REGISTER_API_URL = "https://www.federalregister.gov/api/v1/documents.json";
export const SEC_POLICY_MAX_DOCS = 5;
/** 미 연방관보에서 안보·규제 당국만 본다 — 증권거래소 자기규정·교통부 세관 공고 같은 잡음을 뺀다 */
export const SEC_POLICY_AGENCY_SLUGS: readonly string[] = [
  "defense-department",
  "state-department",
  "treasury-department",
  "commerce-department",
  "industry-and-security-bureau",
  "energy-department",
  "homeland-security-department",
];

const COMPANY_LEGAL_TOKEN_RE =
  /\b(?:corp(?:oration)?|inc(?:orporated)?|company|co|plc|ltd|limited|holdings?|group|nv|n\.v\.|sa|se|lp|llc|class [a-z]|adr|ads)\b\.?/gi;

/**
 * 연방관보 검색어 — 법인 접미사(Corp·Inc·Co Ltd·Holdings… )를 떼고 회사 고유 이름만 남긴다.
 * 예: "LOCKHEED MARTIN CORP" → "LOCKHEED MARTIN", "Taiwan Semiconductor Manufacturing Co Ltd" → "Taiwan Semiconductor Manufacturing".
 */
export function companySearchName(companyName: string): string {
  const raw = companyName.trim();
  if (!raw) return "";
  let name = raw
    .replace(/\/[A-Za-z]{2}\//g, " ")
    .replace(/\.com\b/gi, "")
    .replace(/&/g, " ")
    .replace(/[,;]+/g, " ")
    .replace(COMPANY_LEGAL_TOKEN_RE, " ")
    .replace(/\./g, " ")
    .replace(/\s+/g, " ")
    .trim();
  // 법인 접미사만 있던 이름이면 원문으로 돌아간다
  if (name.replace(/\bthe\b/gi, "").trim().length < 2) return raw;
  name = name.replace(/^\bthe\b\s*/i, "").trim();
  return name || raw;
}

export function buildCompanyFederalRegisterUrl(companyName: string): string {
  const search = companySearchName(companyName);
  const params = new URLSearchParams();
  params.set("conditions[term]", `"${search}"`);
  for (const slug of SEC_POLICY_AGENCY_SLUGS) params.append("conditions[agencies][]", slug);
  params.set("order", "newest");
  params.set("per_page", String(SEC_POLICY_MAX_DOCS));
  params.set("format", "json");
  for (const field of [
    "document_number",
    "title",
    "publication_date",
    "html_url",
    "type",
    "agencies",
    "abstract",
  ]) {
    params.append("fields[]", field);
  }
  return `${SEC_POLICY_FEDERAL_REGISTER_API_URL}?${params.toString()}`;
}

/** 연방관보 documents.json 응답 → 정책·규제 문서 목록. 형식이 틀린 행은 버린다 */
export function parseCompanyFederalRegisterDocs(json: unknown): SecPolicyDocument[] {
  const root = asRecord(json);
  const results = root && Array.isArray(root.results) ? root.results : [];
  const out: SecPolicyDocument[] = [];
  for (const entry of results) {
    const row = asRecord(entry);
    if (!row) continue;
    const id = asString(row.document_number);
    const title = asString(row.title).replace(/\s+/g, " ").trim();
    const publishedDate = asString(row.publication_date);
    const url = asString(row.html_url);
    if (!id || !title || !isIsoDate(publishedDate)) continue;
    if (!/^https:\/\/www\.federalregister\.gov\//.test(url)) continue;
    const agencies = Array.isArray(row.agencies) ? row.agencies : [];
    const agency = agencies
      .map((a) => asString(asRecord(a)?.name) || asString(asRecord(a)?.raw_name))
      .filter((name) => name.length > 0)
      .join(" · ") || "Federal Register";
    const summary = asString(row.abstract)
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    const bisExportControl = detectBisExportControl({ title, summary, agency }).matched;
    out.push({
      id,
      title,
      publishedDate,
      agency,
      type: asString(row.type),
      url,
      summary: summary.length > 240 ? `${summary.slice(0, 237)}…` : summary,
      bisExportControl,
    });
    if (out.length >= SEC_POLICY_MAX_DOCS) break;
  }
  return out;
}

/**
 * 티커 하나의 SEC EDGAR 공식 재무 요약을 읽는다.
 * 네트워크 실패(디렉터리·companyfacts)는 예외를 던진다 — 라우트가 ok:false로 감싼다.
 */
export async function loadSecFinancials(
  rawTicker: string,
  options: { fetchImpl?: typeof fetch; pauseMs?: number; now?: number } = {},
): Promise<SecFinancialsResponse> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const pauseMs = options.pauseMs ?? SEC_FINANCIAL_BATCH_PAUSE_MS;
  const now = options.now ?? Date.now();
  const ticker = rawTicker.trim().toUpperCase();
  if (!ticker) return unsupportedResponse(ticker, "missing_ticker", now);

  const normalized = normalizeSecTicker(ticker);
  if (!normalized) return unsupportedResponse(ticker, "non_equity_symbol", now);
  if (SEC_FINANCIAL_ETF_TICKERS.has(normalized)) return unsupportedResponse(ticker, "etf_or_fund", now);
  if (SEC_FINANCIAL_FOREIGN_ONLY_TICKERS.has(normalized)) {
    return unsupportedResponse(ticker, "not_listed_equity", now);
  }
  if (SEC_FINANCIAL_NON_EQUITY_TICKERS.has(normalized)) return unsupportedResponse(ticker, "non_equity_symbol", now);

  let directory: Map<string, DirectoryEntry> | null = null;
  try {
    directory = await loadDirectory(fetchImpl);
  } catch {
    directory = null;
  }

  let company: DirectoryEntry | null = directory?.get(normalized) ?? null;
  if (!company && directory === null) {
    // 디렉터리를 못 받았을 때만, 화면에 노출되는 검증된 종목의 고정 CIK로 이어 간다
    const fallback = SEC_FINANCIAL_UNIVERSE[normalized];
    if (fallback) company = fallback;
  }
  if (!company && directory !== null && SEC_FINANCIAL_UNIVERSE[normalized]) {
    company = SEC_FINANCIAL_UNIVERSE[normalized]!;
  }
  if (!company) {
    if (directory === null) throw new Error("sec_directory_unavailable");
    return unsupportedResponse(ticker, "not_listed_equity", now);
  }

  const ciks = [company.cik, ...(SEC_FINANCIAL_PREDECESSOR_CIKS[normalized] ?? [])];
  const factsDocs: unknown[] = [];
  const submissionsDocs: unknown[] = [];
  let policyDocsJson: unknown = undefined;
  let primaryError: string | null = null;

  for (let i = 0; i < ciks.length; i += 1) {
    const cik = ciks[i]!;
    // 연방관보 조회는 대표 CIK 한 번만 — 실패해도 재무 요약은 그대로 낸다
    const policyPromise =
      i === 0
        ? fetchSecJson(fetchImpl, buildCompanyFederalRegisterUrl(company.name))
        : Promise.reject(new Error("skip"));
    const [factsResult, subsResult, policyResult] = await Promise.allSettled([
      fetchSecJson(fetchImpl, `${SEC_COMPANY_FACTS_BASE_URL}CIK${cik}.json`),
      fetchSecJson(fetchImpl, `${SEC_SUBMISSIONS_BASE_URL}CIK${cik}.json`),
      policyPromise,
    ]);
    if (factsResult.status === "fulfilled") {
      factsDocs.push(factsResult.value);
    } else if (i === 0) {
      primaryError = factsResult.reason instanceof Error ? factsResult.reason.message : "fetch_failed";
    }
    if (subsResult.status === "fulfilled") submissionsDocs.push(subsResult.value);
    if (i === 0 && policyResult.status === "fulfilled") policyDocsJson = policyResult.value;
    if (i < ciks.length - 1 && pauseMs > 0) await sleep(pauseMs);
  }

  if (primaryError) throw new Error(primaryError);

  return buildSecFinancialsPayload({
    ticker: normalized,
    cik: company.cik,
    companyName: company.name,
    factsDocs,
    submissionsDocs,
    policyDocsJson,
    now,
  });
}
