/**
 * U.S. SEC EDGAR 8-K / 6-K 실시간 공시 피드.
 *
 * 방산·반도체·에너지 대형주 8곳의 제출 이력(data.sec.gov/submissions/CIK{cik}.json)에서
 * 최근 8-K(TSM은 6-K)를 읽는다. 회사당 최근 3건, 합쳐서 공시일 내림차순이다.
 * SEC는 User-Agent에 연락처가 있는 앱 이름을 요구하므로(공정사용 정책) 모든 요청에
 * `SEC_USER_AGENT`를 붙이고, 한 번에 2곳씩만 요청해 초당 요청 수(10건 상한) 아래로 둔다.
 * 라우트가 10분 캐시를 두므로 바깥에서 보이는 요청은 10분에 8건 안팎이다.
 *
 * 수집에 실패한 회사는 `sources[].ok=false`로 남기고 항목을 채우지 않는다 — 없는 공시를
 * 지어내지 않는다. 한 회사가 비어도 나머지는 그대로 싣는다.
 */

export const SEC_USER_AGENT = "CrossCheckGlobe/1.0 (contact@crosscheckglobe.com)";

export const SEC_SECTOR_LABELS: Record<SecSector, { ko: string; en: string }> = {
  defense: { ko: "방산", en: "Defense" },
  semis: { ko: "반도체", en: "Semiconductors" },
  energy: { ko: "에너지", en: "Energy" },
};

export type SecSector = "defense" | "semis" | "energy";

export type SecCompany = {
  ticker: string;
  /** 10자리 CIK (앞자리 0 포함) — data.sec.gov 주소에 그대로 쓴다 */
  cik: string;
  /** 화면에 쓰는 짧은 회사 이름 */
  name: string;
  sector: SecSector;
  /** 이 회사에서 공시로 볼 form. TSM(외국 사설 발행사)은 6-K다 */
  forms: readonly string[];
};

/** 방산 3 · 반도체 3 · 에너지 2 — CIK는 SEC company_tickers.json에서 확인한 값이다(2026-12-19) */
export const SEC_COMPANIES: readonly SecCompany[] = [
  { ticker: "LMT", cik: "0000936468", name: "Lockheed Martin", sector: "defense", forms: ["8-K"] },
  { ticker: "RTX", cik: "0000101829", name: "RTX", sector: "defense", forms: ["8-K"] },
  { ticker: "NOC", cik: "0001133421", name: "Northrop Grumman", sector: "defense", forms: ["8-K"] },
  { ticker: "NVDA", cik: "0001045810", name: "NVIDIA", sector: "semis", forms: ["8-K"] },
  { ticker: "INTC", cik: "0000050863", name: "Intel", sector: "semis", forms: ["8-K"] },
  { ticker: "TSM", cik: "0001046179", name: "TSMC", sector: "semis", forms: ["6-K"] },
  { ticker: "XOM", cik: "0002115436", name: "ExxonMobil", sector: "energy", forms: ["8-K"] },
  { ticker: "CVX", cik: "0000093410", name: "Chevron", sector: "energy", forms: ["8-K"] },
];

/** 회사당 싣는 최근 공시 수 */
export const SEC_MAX_PER_TICKER = 3;
/** 한 묶음에 동시에 요청하는 회사 수 — SEC 초당 10건 상한을 넘지 않게 작게 둔다 */
export const SEC_FETCH_BATCH = 2;
/** 묶음 사이 쉬는 시간(ms) */
export const SEC_BATCH_PAUSE_MS = 150;
export const SEC_FETCH_TIMEOUT_MS = 9_000;
export const SEC_SUBMISSIONS_BASE_URL = "https://data.sec.gov/submissions/";
export const SEC_ARCHIVES_BASE_URL = "https://www.sec.gov/Archives/edgar/data/";

export type SecFilingItem = {
  /** accessionNumber — 제출 건 고유번호 */
  id: string;
  ticker: string;
  company: string;
  sector: SecSector;
  /** "8-K" 또는 "6-K" */
  form: string;
  /** 접수일(YYYY-MM-DD, SEC 원문 값) */
  filingDate: string;
  /** 사건일(YYYY-MM-DD). 원문에 없으면 빈 문자열 */
  reportDate: string;
  acceptanceDateTime: string;
  accessionNumber: string;
  /** 8-K 항목 코드(예: ["2.02", "9.01"]). 6-K는 빈 배열 */
  items: string[];
  primaryDocument: string;
  /** EDGAR 원문 문서 주소 */
  documentUrl: string;
  /** EDGAR 제출 목록(index) 주소 */
  filingIndexUrl: string;
};

export type SecSourceStatus = {
  ticker: string;
  ok: boolean;
  count: number;
  error?: string;
};

export type SecFilingsFeedPayload = {
  ok: boolean;
  fetchedAt: string;
  items: SecFilingItem[];
  sources: SecSourceStatus[];
};

/** 8-K 항목 코드 → 짧은 이름. 전체 목록은 SEC Form 8-K Item 목록을 따른다 */
export const SEC_ITEM_LABELS: Record<string, { ko: string; en: string }> = {
  "1.01": { ko: "중대 계약", en: "Material agreement" },
  "1.02": { ko: "계약 종료", en: "Agreement termination" },
  "1.03": { ko: "파산·관리", en: "Bankruptcy" },
  "1.04": { ko: "광산 안전", en: "Mine safety" },
  "1.05": { ko: "사이버 사고", en: "Cyber incident" },
  "2.01": { ko: "인수·매각 완료", en: "Deal completed" },
  "2.02": { ko: "실적", en: "Results" },
  "2.03": { ko: "직접 금융의무", en: "New debt" },
  "2.04": { ko: "가속 상환 사유", en: "Acceleration event" },
  "2.05": { ko: "구조조정 비용", en: "Exit costs" },
  "2.06": { ko: "자산 손상", en: "Impairment" },
  "3.01": { ko: "상장폐지 통지", en: "Delisting notice" },
  "3.02": { ko: "사모 증자", en: "Unregistered sale" },
  "3.03": { ko: "주주권 변경", en: "Rights modification" },
  "4.01": { ko: "회계법인 변경", en: "Auditor change" },
  "4.02": { ko: "재무제표 재작성", en: "Restatement" },
  "5.01": { ko: "지배권 변동", en: "Control change" },
  "5.02": { ko: "임원 변동", en: "Officer change" },
  "5.03": { ko: "정관 변경", en: "Bylaw change" },
  "5.07": { ko: "주총 표결", en: "Shareholder vote" },
  "6.01": { ko: "ABS 자료", en: "ABS material" },
  "6.02": { ko: "서비스사 변경", en: "Servicer change" },
  "6.03": { ko: "신용보강 변경", en: "Credit enhancement" },
  "6.04": { ko: "분배 불이행", en: "Distribution failure" },
  "6.05": { ko: "증권법 공시", en: "Securities Act update" },
  "7.01": { ko: "공정공시", en: "Reg FD" },
  "8.01": { ko: "기타 사건", en: "Other events" },
  "9.01": { ko: "재무·첨부", en: "Statements/exhibits" },
};

export function secItemLabel(code: string, en: boolean): string {
  const entry = SEC_ITEM_LABELS[code];
  if (!entry) return en ? "Other item" : "기타 항목";
  return en ? entry.en : entry.ko;
}

type RecentArrays = {
  accessionNumber?: unknown;
  filingDate?: unknown;
  reportDate?: unknown;
  acceptanceDateTime?: unknown;
  form?: unknown;
  items?: unknown;
  primaryDocument?: unknown;
};

function strAt(list: unknown, index: number): string {
  if (!Array.isArray(list)) return "";
  const value = list[index];
  return typeof value === "string" ? value.trim() : typeof value === "number" ? String(value) : "";
}

function isIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

/** SEC EDGAR 원문 문서 주소. primaryDocument가 비었거나 수상하면 제출 목록(index) 주소를 준다 */
export function buildEdgarDocumentUrl(cik: string, accessionNumber: string, primaryDocument: string): string {
  const digits = cik.replace(/\D/g, "");
  const accession = accessionNumber.replace(/-/g, "");
  if (!digits || !/^\d{10}-\d{2}-\d{6}$/.test(accessionNumber)) {
    return "";
  }
  const base = `${SEC_ARCHIVES_BASE_URL}${Number(digits)}/${accession}/`;
  const doc = primaryDocument.trim();
  const safeDoc =
    doc && !doc.includes("..") && !doc.includes("://") && !doc.startsWith("/")
      ? doc
      : `${accessionNumber}-index.htm`;
  return `${base}${safeDoc}`;
}

export function buildEdgarIndexUrl(cik: string, accessionNumber: string): string {
  const digits = cik.replace(/\D/g, "");
  const accession = accessionNumber.replace(/-/g, "");
  if (!digits || !/^\d{10}-\d{2}-\d{6}$/.test(accessionNumber)) return "";
  return `${SEC_ARCHIVES_BASE_URL}${Number(digits)}/${accession}/${accessionNumber}-index.htm`;
}

/**
 * data.sec.gov submissions JSON에서 이 회사의 최근 공시를 읽는다.
 * filings.recent의 배열들은 같은 인덱스가 한 제출 건이다. 형태가 어긋나면 빈 배열이다.
 */
export function parseSecSubmissions(company: SecCompany, json: unknown): SecFilingItem[] {
  if (!json || typeof json !== "object") return [];
  const filings = (json as { filings?: unknown }).filings;
  if (!filings || typeof filings !== "object") return [];
  const recent = (filings as { recent?: unknown }).recent;
  if (!recent || typeof recent !== "object") return [];
  const arrays = recent as RecentArrays;
  if (!Array.isArray(arrays.form)) return [];
  const total = arrays.form.length;

  const out: SecFilingItem[] = [];
  for (let i = 0; i < total && out.length < SEC_MAX_PER_TICKER; i += 1) {
    const form = strAt(arrays.form, i);
    if (!company.forms.includes(form)) continue;
    const accessionNumber = strAt(arrays.accessionNumber, i);
    const filingDate = strAt(arrays.filingDate, i);
    if (!/^\d{10}-\d{2}-\d{6}$/.test(accessionNumber) || !isIsoDate(filingDate)) continue;
    const reportDateRaw = strAt(arrays.reportDate, i);
    const reportDate = isIsoDate(reportDateRaw) ? reportDateRaw : "";
    const itemCodes = strAt(arrays.items, i)
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    const primaryDocument = strAt(arrays.primaryDocument, i);
    const documentUrl = buildEdgarDocumentUrl(company.cik, accessionNumber, primaryDocument);
    const filingIndexUrl = buildEdgarIndexUrl(company.cik, accessionNumber);
    out.push({
      id: accessionNumber,
      ticker: company.ticker,
      company: company.name,
      sector: company.sector,
      form,
      filingDate,
      reportDate,
      acceptanceDateTime: strAt(arrays.acceptanceDateTime, i),
      accessionNumber,
      items: itemCodes,
      primaryDocument,
      documentUrl: documentUrl || filingIndexUrl,
      filingIndexUrl,
    });
  }
  return out;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchCompanyFilings(
  company: SecCompany,
  fetchImpl: typeof fetch,
): Promise<SecFilingItem[]> {
  const url = `${SEC_SUBMISSIONS_BASE_URL}CIK${company.cik}.json`;
  const res = await fetchImpl(url, {
    headers: {
      // SEC 공정사용 정책: 앱 이름과 연락처가 담긴 User-Agent를 요구한다
      "User-Agent": SEC_USER_AGENT,
      Accept: "application/json",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(SEC_FETCH_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`http_${res.status}`);
  const json: unknown = await res.json();
  return parseSecSubmissions(company, json);
}

/**
 * 8개 회사의 제출 이력을 한 번에 읽는다.
 * 한 묶음(SEC_FETCH_BATCH곳)씩만 요청하고 묶음 사이에 쉬어 SEC의 초당 요청 상한을 지킨다.
 * 전부 실패하면 ok:false와 빈 배열이다. 일부 실패는 sources에 이유를 남기고 나머지를 싣는다.
 */
export async function loadSecFilingsFeed(
  options: { fetchImpl?: typeof fetch; pauseMs?: number } = {},
): Promise<SecFilingsFeedPayload> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const pauseMs = options.pauseMs ?? SEC_BATCH_PAUSE_MS;
  const items: SecFilingItem[] = [];
  const sources: SecSourceStatus[] = [];

  for (let start = 0; start < SEC_COMPANIES.length; start += SEC_FETCH_BATCH) {
    const batch = SEC_COMPANIES.slice(start, start + SEC_FETCH_BATCH);
    const settled = await Promise.allSettled(
      batch.map(async (company) => ({ company, rows: await fetchCompanyFilings(company, fetchImpl) })),
    );
    settled.forEach((result, index) => {
      const company = batch[index]!;
      if (result.status === "fulfilled") {
        items.push(...result.value.rows);
        sources.push({ ticker: company.ticker, ok: true, count: result.value.rows.length });
      } else {
        const reason = result.reason instanceof Error ? result.reason.message : "fetch_failed";
        sources.push({ ticker: company.ticker, ok: false, count: 0, error: reason });
      }
    });
    const more = start + SEC_FETCH_BATCH < SEC_COMPANIES.length;
    if (more && pauseMs > 0) await sleep(pauseMs);
  }

  const ok = sources.some((s) => s.ok);
  items.sort((a, b) => {
    if (a.filingDate !== b.filingDate) return a.filingDate < b.filingDate ? 1 : -1;
    if (a.acceptanceDateTime !== b.acceptanceDateTime) {
      return a.acceptanceDateTime < b.acceptanceDateTime ? 1 : -1;
    }
    return a.ticker.localeCompare(b.ticker);
  });

  return {
    ok,
    fetchedAt: new Date().toISOString(),
    items: ok ? items : [],
    sources,
  };
}
