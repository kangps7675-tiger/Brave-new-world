/**
 * SEC EDGAR Form 4 — 내부자 지분 변동 공시 원문 파싱과 최근 90일 요약.
 *
 * 미국 상장 개별주의 Form 4(4/A 포함)는 내부자(임원·이사·10% 주주)가 지분을 취득·처분한 날로부터
 * 2영업일 안에 내는 1차 공시다. 이 모듈은 submissions JSON에서 최근 90일 Form 4 제출 건을 고른 뒤
 * 각 제출 건의 ownership XML 원문에서 `<nonDerivativeTransaction>`·`<derivativeTransaction>`의
 * 거래 코드(P 장내 취득, S 장내 처분, 그 밖의 A·M·F·G 등)와 주식 수·단가를 직접 읽어 합계를 낸다.
 *
 * 지키는 것
 *  - 값은 공시 원문의 숫자만 더한다. 단가가 비어 있으면 금액에서 빼고 `unpricedCount`로 따로 센다.
 *  - 90일 창 안의 Form 4를 `SEC_FORM4_MAX_FILINGS`건까지만 내려받는다. 더 있으면 `filingsTruncated`에
 *    남겨 화면이 「일부만 집계」임을 밝히게 한다. 0건·실패는 지어내지 않는다.
 *  - 4/A(정정)는 같은 거래가 4에서 이미 잡혔으면 두 번 세지 않는다.
 *  - 매수·매도 같은 투자 의견 문구는 만들지 않는다. 코드 P는 「장내 취득」, 코드 S는 「장내 처분」이다.
 *  - SEC 공정사용 정책(초당 10건) 안에서 한 파일씩 천천히 받는다. `SEC_USER_AGENT`의 앱 이름·연락처를 붙인다.
 */

import { SEC_ARCHIVES_BASE_URL, SEC_USER_AGENT } from "@/lib/secFilings";
import {
  SEC_COMPANY_TICKERS_URL,
  SEC_FINANCIAL_ETF_TICKERS,
  SEC_FINANCIAL_FOREIGN_ONLY_TICKERS,
  SEC_FINANCIAL_NON_EQUITY_TICKERS,
  SEC_FINANCIAL_UNIVERSE,
  SEC_SUBMISSIONS_BASE_URL,
  normalizeSecTicker,
  parseSecCompanyTickers,
} from "@/lib/secFinancials";

/** 요약을 세는 최근 기간(일) */
export const SEC_FORM4_WINDOW_DAYS = 90;
/** 한 요청에서 내려받는 Form 4 제출 건 상한 — 넘으면 `filingsTruncated`로 남긴다 */
export const SEC_FORM4_MAX_FILINGS = 16;
/** Form 4 XML 사이 쉬는 시간(ms) — 초당 10건 상한 아래로 둔다 */
export const SEC_FORM4_PAUSE_MS = 120;
export const SEC_FORM4_FETCH_TIMEOUT_MS = 12_000;
export const SEC_FORM4_DIRECTORY_TTL_MS = 12 * 60 * 60_000;
/** 최근 거래 목록에 남기는 최대 건수 */
export const SEC_FORM4_RECENT_LIMIT = 8;

export type SecForm4FilingRef = {
  accessionNumber: string;
  form: string;
  filingDate: string;
  reportDate: string;
  acceptanceDateTime: string;
  primaryDocument: string;
};

export type SecForm4Transaction = {
  accessionNumber: string;
  form: string;
  filingDate: string;
  ownerCik: string;
  ownerName: string;
  securityTitle: string;
  transactionDate: string;
  /** Form 4 거래 코드(예: P, S, A, M, F, G). 원문 대문자 그대로 */
  code: string;
  acquiredDisposed: "A" | "D" | "";
  shares: number | null;
  pricePerShare: number | null;
  /** 주식 수 × 단가. 둘 중 하나라도 없거나 단가가 0 이하면 null */
  amountUsd: number | null;
  derivative: boolean;
};

export type SecForm4Bucket = {
  /** 거래 건수 — 한 제출 건에 같은 코드 거래가 여럿이면 각각 센다 */
  count: number;
  shares: number;
  amountUsd: number;
  /** 단가가 없어 금액 합계에서 뺀 거래 건수 */
  unpricedCount: number;
};

export type SecForm4InsiderSummary = {
  windowDays: number;
  fromDate: string;
  toDate: string;
  /** 90일 창의 Form 4(4/A 포함) 제출 건 수 */
  filingsInWindow: number;
  /** 그중 실제로 원문을 내려받은 건 수 */
  filingsProcessed: number;
  /** 상한(`SEC_FORM4_MAX_FILINGS`)을 넘어 내려받지 못한 건 수 */
  filingsTruncated: number;
  /** 내려받기·파싱에 실패한 건 수 */
  filingsFailed: number;
  /** 창 안 거래가 하나 이상 잡힌 제출 건 수 */
  filingsWithTransactions: number;
  /** 서로 다른 내부자(보고자 CIK) 수 */
  insiderCount: number;
  transactionCount: number;
  /** 코드 P — 장내 취득 */
  acquisitions: SecForm4Bucket;
  /** 코드 S — 장내 처분 */
  dispositions: SecForm4Bucket;
  /** P·S가 아닌 거래 건수(부여·행사·원천징수·증여 등) */
  otherCount: number;
  otherCodes: { code: string; count: number }[];
  /** 10b5-1 사전 거래 계획 표시가 붙은 제출 건 수 */
  tenB5OneFilings: number;
  /** 최근 거래(거래일 내림차순, 최대 `SEC_FORM4_RECENT_LIMIT`건) */
  recentTransactions: SecForm4Transaction[];
};

export type SecForm4SourceStatus = {
  id: "sec-submissions" | "sec-form4-xml";
  ok: boolean;
  count: number;
  error?: string;
};

export type SecForm4Payload = {
  /** 원천(submissions·XML)을 읽었으면 true. 실패 시 false */
  ok: boolean;
  /** 미국 상장 개별주로서 Form 4를 조회했는지 */
  supported: boolean;
  ticker: string;
  cik: string | null;
  companyName: string | null;
  fetchedAt: string;
  summary: SecForm4InsiderSummary | null;
  sources: SecForm4SourceStatus[];
  reason?: string;
  error?: string;
};

export type ParsedForm4Transaction = {
  securityTitle: string;
  transactionDate: string;
  code: string;
  shares: number | null;
  pricePerShare: number | null;
  acquiredDisposed: "A" | "D" | "";
  derivative: boolean;
};

export type ParsedForm4Document = {
  documentType: string;
  periodOfReport: string;
  issuerSymbol: string;
  aff10b5One: boolean;
  owners: { cik: string; name: string }[];
  transactions: ParsedForm4Transaction[];
};

type DirectoryEntry = { cik: string; name: string };

let directoryCache: { expiresAt: number; byTicker: Map<string, DirectoryEntry> } | null = null;
let directoryInflight: Promise<Map<string, DirectoryEntry>> | null = null;

/** vitest 전용 — 모듈 캐시를 비운다 */
export function __resetSecForm4CachesForTests(): void {
  directoryCache = null;
  directoryInflight = null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function strAt(list: unknown, index: number): string {
  if (!Array.isArray(list)) return "";
  const value = list[index];
  if (typeof value === "string") return value.trim();
  if (typeof value === "number") return String(value);
  return "";
}

function isIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function isoDay(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function errorText(reason: unknown): string {
  return reason instanceof Error ? reason.message : String(reason);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number(dec)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function cleanXmlText(raw: string): string {
  return decodeXmlEntities(raw.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
}

/** 블록 안의 단순 태그 글자 (예: `<transactionCode>S</transactionCode>`) */
function tagText(block: string, tag: string): string {
  const match = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "i").exec(block);
  return match ? cleanXmlText(match[1]!) : "";
}

/** `<container><value>…</value>…</container>` 꼴에서 `<value>`만 읽는다 */
function nestedValue(block: string, container: string): string {
  const match = new RegExp(`<${container}(?:\\s[^>]*)?>([\\s\\S]*?)</${container}>`, "i").exec(block);
  if (!match) return "";
  const value = /<value(?:\s[^>]*)?>([\s\S]*?)<\/value>/i.exec(match[1]!);
  return value ? cleanXmlText(value[1]!) : "";
}

function parseNumber(text: string): number | null {
  const cleaned = text.replace(/,/g, "").trim();
  if (!cleaned) return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}

function parseTransactionBlock(block: string, derivative: boolean): ParsedForm4Transaction {
  const acquiredDisposedRaw = nestedValue(block, "transactionAcquiredDisposedCode").toUpperCase();
  const acquiredDisposed: "A" | "D" | "" =
    acquiredDisposedRaw === "A" ? "A" : acquiredDisposedRaw === "D" ? "D" : "";
  return {
    securityTitle: nestedValue(block, "securityTitle"),
    transactionDate: nestedValue(block, "transactionDate"),
    code: tagText(block, "transactionCode").toUpperCase(),
    shares: parseNumber(nestedValue(block, "transactionShares")),
    pricePerShare: parseNumber(nestedValue(block, "transactionPricePerShare")),
    acquiredDisposed,
    derivative,
  };
}

/**
 * Form 4 ownership XML 원문을 읽는다.
 * `<ownershipDocument>`가 없으면 Form 4 문서가 아니므로 null이다.
 */
export function parseSecForm4Xml(xml: string): ParsedForm4Document | null {
  if (typeof xml !== "string" || !/<ownershipDocument[\s>]/i.test(xml)) return null;

  const issuerBlock = (() => {
    const match = /<issuer(?:\s[^>]*)?>([\s\S]*?)<\/issuer>/i.exec(xml);
    return match ? match[1]! : xml;
  })();

  const owners: { cik: string; name: string }[] = [];
  for (const match of xml.matchAll(/<reportingOwner(?:\s[^>]*)?>([\s\S]*?)<\/reportingOwner>/gi)) {
    const block = match[1]!;
    const cik = tagText(block, "rptOwnerCik");
    const name = tagText(block, "rptOwnerName");
    if (cik || name) owners.push({ cik, name });
  }

  const transactions: ParsedForm4Transaction[] = [];
  for (const match of xml.matchAll(
    /<nonDerivativeTransaction(?:\s[^>]*)?>([\s\S]*?)<\/nonDerivativeTransaction>/gi,
  )) {
    const txn = parseTransactionBlock(match[1]!, false);
    if (txn.code || txn.transactionDate || txn.shares != null) transactions.push(txn);
  }
  for (const match of xml.matchAll(
    /<derivativeTransaction(?:\s[^>]*)?>([\s\S]*?)<\/derivativeTransaction>/gi,
  )) {
    const txn = parseTransactionBlock(match[1]!, true);
    if (txn.code || txn.transactionDate || txn.shares != null) transactions.push(txn);
  }

  const aff10b5OneRaw = tagText(xml, "aff10b5One").toLowerCase();
  return {
    documentType: tagText(xml, "documentType"),
    periodOfReport: tagText(xml, "periodOfReport"),
    issuerSymbol: tagText(issuerBlock, "issuerTradingSymbol").toUpperCase(),
    aff10b5One: aff10b5OneRaw === "1" || aff10b5OneRaw === "true",
    owners,
    transactions,
  };
}

/**
 * submissions JSON의 `filings.recent`에서 창 안의 Form 4(4/A 포함)를 고른다.
 * `filingsInWindow`는 상한을 적용하기 전 전체 건수다.
 */
export function selectRecentForm4Filings(
  submissions: unknown,
  options: { fromDate: string; toDate: string; max: number },
): { companyName: string | null; filingsInWindow: number; filings: SecForm4FilingRef[] } {
  const root = asRecord(submissions);
  if (!root) return { companyName: null, filingsInWindow: 0, filings: [] };
  const companyName = asString(root.name) || null;
  const recent = asRecord(asRecord(asRecord(root.filings)?.recent));
  if (!recent || !Array.isArray(recent.form)) {
    return { companyName, filingsInWindow: 0, filings: [] };
  }

  const total = recent.form.length;
  const seen = new Set<string>();
  const out: SecForm4FilingRef[] = [];
  for (let i = 0; i < total; i += 1) {
    const form = strAt(recent.form, i).toUpperCase();
    if (form !== "4" && form !== "4/A") continue;
    const filingDate = strAt(recent.filingDate, i);
    if (!isIsoDate(filingDate)) continue;
    if (filingDate < options.fromDate || filingDate > options.toDate) continue;
    const accessionNumber = strAt(recent.accessionNumber, i);
    if (!/^\d{10}-\d{2}-\d{6}$/.test(accessionNumber)) continue;
    if (seen.has(accessionNumber)) continue;
    seen.add(accessionNumber);
    out.push({
      accessionNumber,
      form,
      filingDate,
      reportDate: strAt(recent.reportDate, i),
      acceptanceDateTime: strAt(recent.acceptanceDateTime, i),
      primaryDocument: strAt(recent.primaryDocument, i),
    });
  }

  out.sort((a, b) => {
    if (a.filingDate !== b.filingDate) return a.filingDate < b.filingDate ? 1 : -1;
    if (a.acceptanceDateTime !== b.acceptanceDateTime) {
      return a.acceptanceDateTime < b.acceptanceDateTime ? 1 : -1;
    }
    return b.accessionNumber.localeCompare(a.accessionNumber);
  });

  const max = Math.max(1, Math.floor(options.max));
  return { companyName, filingsInWindow: out.length, filings: out.slice(0, max) };
}

/** Form 4 ownership XML 주소 — primaryDocument가 XML일 때만 바로 만든다 */
export function form4XmlDocumentUrl(cik: string, filing: SecForm4FilingRef): string | null {
  if (!/^\d{10}-\d{2}-\d{6}$/.test(filing.accessionNumber)) return null;
  const primary = filing.primaryDocument.trim();
  if (!primary) return null;
  const base = primary.split("/").pop() ?? "";
  if (!/\.xml$/i.test(base) || base.includes("..")) return null;
  const digits = cik.replace(/\D/g, "");
  if (!digits) return null;
  const accession = filing.accessionNumber.replace(/-/g, "");
  return `${SEC_ARCHIVES_BASE_URL}${Number(digits)}/${accession}/${encodeURIComponent(base)}`;
}

/** 제출 목록(index.json)에서 ownership XML 파일 이름을 고른다 — 분할·첨부 XML은 뺀다 */
export function pickForm4XmlFromIndex(indexJson: unknown): string | null {
  const root = asRecord(indexJson);
  const directory = asRecord(root?.directory);
  const items = directory && Array.isArray(directory.item) ? directory.item : [];
  const names: string[] = [];
  for (const item of items) {
    const row = asRecord(item);
    const name = asString(row?.name);
    if (!name) continue;
    if (!/\.xml$/i.test(name)) continue;
    if (/(^|\/)(filingsummary|financial_report|r\d+|.*_cal|.*_def|.*_lab|.*_pre)\.xml$/i.test(name)) continue;
    names.push(name);
  }
  if (names.length === 0) return null;
  const preferred = names.find((name) => /form4|ownership|primary_doc|doc4/i.test(name));
  return preferred ?? names[0]!;
}

function emptyBucket(): SecForm4Bucket {
  return { count: 0, shares: 0, amountUsd: 0, unpricedCount: 0 };
}

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function dedupeKey(txn: SecForm4Transaction): string {
  return [
    txn.ownerCik || txn.ownerName,
    txn.transactionDate,
    txn.code,
    txn.acquiredDisposed,
    txn.shares ?? "",
    txn.pricePerShare ?? "",
    txn.securityTitle,
    txn.derivative ? "deriv" : "nonderiv",
  ].join("|");
}

/**
 * 파싱한 문서 묶음(제출 건 + 원문)에서 90일 거래를 모아 요약한다.
 * 4/A(정정)의 거래가 같은 4 제출 건에 이미 있으면 한 번만 센다.
 */
export function summarizeForm4Documents(
  entries: readonly {
    filing: SecForm4FilingRef;
    doc: ParsedForm4Document;
  }[],
  options: {
    fromDate: string;
    toDate: string;
    windowDays: number;
    filingsInWindow: number;
    filingsTruncated: number;
    filingsFailed: number;
  },
): SecForm4InsiderSummary {
  const baseKeys = new Set<string>();
  for (const entry of entries) {
    if (entry.filing.form !== "4") continue;
    const ownerKey = entry.doc.owners[0]?.cik || entry.doc.owners[0]?.name || "";
    for (const txn of entry.doc.transactions) {
      const acquired = txn.acquiredDisposed;
      baseKeys.add(
        dedupeKey({
          accessionNumber: entry.filing.accessionNumber,
          form: entry.filing.form,
          filingDate: entry.filing.filingDate,
          ownerCik: entry.doc.owners[0]?.cik ?? "",
          ownerName: entry.doc.owners[0]?.name ?? ownerKey,
          securityTitle: txn.securityTitle,
          transactionDate: txn.transactionDate || entry.filing.reportDate,
          code: txn.code,
          acquiredDisposed: acquired,
          shares: txn.shares,
          pricePerShare: txn.pricePerShare,
          amountUsd: null,
          derivative: txn.derivative,
        }),
      );
    }
  }

  const acquisitions = emptyBucket();
  const dispositions = emptyBucket();
  const otherCodeCounts = new Map<string, number>();
  const insiderKeys = new Set<string>();
  const filingWithTxns = new Set<string>();
  const transactions: SecForm4Transaction[] = [];
  let otherCount = 0;

  for (const entry of entries) {
    const owner = entry.doc.owners[0] ?? { cik: "", name: "" };
    for (const raw of entry.doc.transactions) {
      const transactionDate = raw.transactionDate || entry.filing.reportDate || entry.filing.filingDate;
      if (!isIsoDate(transactionDate)) continue;
      if (transactionDate < options.fromDate || transactionDate > options.toDate) continue;

      const shares = raw.shares != null && raw.shares > 0 ? raw.shares : null;
      const price =
        raw.pricePerShare != null && raw.pricePerShare > 0 ? raw.pricePerShare : null;
      const amountUsd = shares != null && price != null ? round2(shares * price) : null;

      const txn: SecForm4Transaction = {
        accessionNumber: entry.filing.accessionNumber,
        form: entry.filing.form,
        filingDate: entry.filing.filingDate,
        ownerCik: owner.cik,
        ownerName: owner.name,
        securityTitle: raw.securityTitle,
        transactionDate,
        code: raw.code,
        acquiredDisposed: raw.acquiredDisposed,
        shares,
        pricePerShare: price,
        amountUsd,
        derivative: raw.derivative,
      };

      if (entry.filing.form === "4/A" && baseKeys.has(dedupeKey(txn))) continue;

      transactions.push(txn);
      filingWithTxns.add(entry.filing.accessionNumber);
      const ownerKey = owner.cik || owner.name || entry.filing.accessionNumber;
      insiderKeys.add(ownerKey);

      if (raw.code === "P") {
        acquisitions.count += 1;
        acquisitions.shares += shares ?? 0;
        if (amountUsd != null) acquisitions.amountUsd += amountUsd;
        else acquisitions.unpricedCount += 1;
      } else if (raw.code === "S") {
        dispositions.count += 1;
        dispositions.shares += shares ?? 0;
        if (amountUsd != null) dispositions.amountUsd += amountUsd;
        else dispositions.unpricedCount += 1;
      } else {
        otherCount += 1;
        const code = raw.code || "?";
        otherCodeCounts.set(code, (otherCodeCounts.get(code) ?? 0) + 1);
      }
    }
  }

  acquisitions.shares = round2(acquisitions.shares);
  acquisitions.amountUsd = round2(acquisitions.amountUsd);
  dispositions.shares = round2(dispositions.shares);
  dispositions.amountUsd = round2(dispositions.amountUsd);

  const recentTransactions = [...transactions]
    .sort((a, b) => {
      if (a.transactionDate !== b.transactionDate) return a.transactionDate < b.transactionDate ? 1 : -1;
      if (a.filingDate !== b.filingDate) return a.filingDate < b.filingDate ? 1 : -1;
      return b.accessionNumber.localeCompare(a.accessionNumber);
    })
    .slice(0, SEC_FORM4_RECENT_LIMIT);

  const otherCodes = [...otherCodeCounts.entries()]
    .map(([code, count]) => ({ code, count }))
    .sort((a, b) => b.count - a.count || a.code.localeCompare(b.code));

  return {
    windowDays: options.windowDays,
    fromDate: options.fromDate,
    toDate: options.toDate,
    filingsInWindow: options.filingsInWindow,
    filingsProcessed: entries.length,
    filingsTruncated: options.filingsTruncated,
    filingsFailed: options.filingsFailed,
    filingsWithTransactions: filingWithTxns.size,
    insiderCount: insiderKeys.size,
    transactionCount: transactions.length,
    acquisitions,
    dispositions,
    otherCount,
    otherCodes,
    tenB5OneFilings: entries.filter((entry) => entry.doc.aff10b5One).length,
    recentTransactions,
  };
}

async function fetchSecJson(fetchImpl: typeof fetch, url: string): Promise<unknown> {
  const res = await fetchImpl(url, {
    headers: {
      "User-Agent": SEC_USER_AGENT,
      Accept: "application/json",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(SEC_FORM4_FETCH_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`http_${res.status}`);
  return res.json();
}

async function fetchSecText(fetchImpl: typeof fetch, url: string): Promise<string> {
  const res = await fetchImpl(url, {
    headers: {
      "User-Agent": SEC_USER_AGENT,
      Accept: "application/xml, text/xml, */*",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(SEC_FORM4_FETCH_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`http_${res.status}`);
  return res.text();
}

async function loadDirectory(fetchImpl: typeof fetch): Promise<Map<string, DirectoryEntry>> {
  if (directoryCache && Date.now() < directoryCache.expiresAt) return directoryCache.byTicker;
  if (!directoryInflight) {
    directoryInflight = fetchSecJson(fetchImpl, SEC_COMPANY_TICKERS_URL)
      .then((json) => {
        const byTicker = parseSecCompanyTickers(json);
        if (byTicker.size === 0) throw new Error("empty_directory");
        directoryCache = { expiresAt: Date.now() + SEC_FORM4_DIRECTORY_TTL_MS, byTicker };
        return byTicker;
      })
      .finally(() => {
        directoryInflight = null;
      });
  }
  return directoryInflight;
}

function unsupportedPayload(ticker: string, fetchedAt: string, reason: string): SecForm4Payload {
  return {
    ok: true,
    supported: false,
    ticker,
    cik: null,
    companyName: null,
    fetchedAt,
    summary: null,
    sources: [],
    reason,
  };
}

async function resolveForm4XmlUrl(
  fetchImpl: typeof fetch,
  cik: string,
  filing: SecForm4FilingRef,
): Promise<string | null> {
  const direct = form4XmlDocumentUrl(cik, filing);
  if (direct) return direct;
  const digits = cik.replace(/\D/g, "");
  const accession = filing.accessionNumber.replace(/-/g, "");
  if (!digits) return null;
  const indexUrl = `${SEC_ARCHIVES_BASE_URL}${Number(digits)}/${accession}/index.json`;
  try {
    const index = await fetchSecJson(fetchImpl, indexUrl);
    const name = pickForm4XmlFromIndex(index);
    if (!name) return null;
    return `${SEC_ARCHIVES_BASE_URL}${Number(digits)}/${accession}/${encodeURIComponent(name)}`;
  } catch {
    return null;
  }
}

/**
 * 티커 하나의 최근 90일 Form 4 내부자 거래 요약을 읽는다.
 * 디렉터리·submissions를 못 읽으면 `ok:false`를 돌려주고 값을 채우지 않는다.
 */
export async function loadSecForm4(
  rawTicker: string,
  options: { fetchImpl?: typeof fetch; now?: number; pauseMs?: number; maxFilings?: number } = {},
): Promise<SecForm4Payload> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const now = options.now ?? Date.now();
  const pauseMs = options.pauseMs ?? SEC_FORM4_PAUSE_MS;
  const maxFilings = Math.max(1, Math.floor(options.maxFilings ?? SEC_FORM4_MAX_FILINGS));
  const ticker = rawTicker.trim().toUpperCase();
  const fetchedAt = new Date(now).toISOString();

  if (!ticker) return unsupportedPayload(ticker, fetchedAt, "missing_ticker");

  const normalized = normalizeSecTicker(ticker);
  if (
    !normalized ||
    SEC_FINANCIAL_ETF_TICKERS.has(normalized) ||
    SEC_FINANCIAL_FOREIGN_ONLY_TICKERS.has(normalized) ||
    SEC_FINANCIAL_NON_EQUITY_TICKERS.has(normalized)
  ) {
    return unsupportedPayload(ticker, fetchedAt, "not_listed_equity");
  }

  let directory: Map<string, DirectoryEntry> | null = null;
  try {
    directory = await loadDirectory(fetchImpl);
  } catch {
    directory = null;
  }

  let company: DirectoryEntry | null = directory?.get(normalized) ?? null;
  if (!company && SEC_FINANCIAL_UNIVERSE[normalized]) {
    company = SEC_FINANCIAL_UNIVERSE[normalized]!;
  }
  if (!company) {
    if (directory === null) {
      return {
        ...unsupportedPayload(ticker, fetchedAt, "directory_unavailable"),
        ok: false,
        error: "sec_directory_unavailable",
        sources: [{ id: "sec-submissions", ok: false, count: 0, error: "sec_directory_unavailable" }],
      };
    }
    return unsupportedPayload(ticker, fetchedAt, "not_listed_equity");
  }

  const toDate = isoDay(now);
  const fromDate = isoDay(now - SEC_FORM4_WINDOW_DAYS * 86_400_000);

  let submissions: unknown;
  try {
    submissions = await fetchSecJson(fetchImpl, `${SEC_SUBMISSIONS_BASE_URL}CIK${company.cik}.json`);
  } catch (error) {
    const message = errorText(error);
    return {
      ok: false,
      supported: true,
      ticker,
      cik: company.cik,
      companyName: company.name,
      fetchedAt,
      summary: null,
      sources: [
        { id: "sec-submissions", ok: false, count: 0, error: message },
        { id: "sec-form4-xml", ok: false, count: 0 },
      ],
      error: message,
    };
  }

  const selection = selectRecentForm4Filings(submissions, { fromDate, toDate, max: maxFilings });
  const entries: { filing: SecForm4FilingRef; doc: ParsedForm4Document }[] = [];
  let failed = 0;

  for (let i = 0; i < selection.filings.length; i += 1) {
    const filing = selection.filings[i]!;
    try {
      const xmlUrl = await resolveForm4XmlUrl(fetchImpl, company.cik, filing);
      if (!xmlUrl) {
        failed += 1;
      } else {
        const xml = await fetchSecText(fetchImpl, xmlUrl);
        const doc = parseSecForm4Xml(xml);
        if (doc) entries.push({ filing, doc });
        else failed += 1;
      }
    } catch {
      failed += 1;
    }
    if (i < selection.filings.length - 1 && pauseMs > 0) await sleep(pauseMs);
  }

  const filingsTruncated = Math.max(0, selection.filingsInWindow - selection.filings.length);
  const summary = summarizeForm4Documents(entries, {
    fromDate,
    toDate,
    windowDays: SEC_FORM4_WINDOW_DAYS,
    filingsInWindow: selection.filingsInWindow,
    filingsTruncated,
    filingsFailed: failed,
  });

  const xmlCount = entries.reduce((sum, entry) => sum + entry.doc.transactions.length, 0);
  const sources: SecForm4SourceStatus[] = [
    { id: "sec-submissions", ok: true, count: selection.filingsInWindow },
    {
      id: "sec-form4-xml",
      ok: failed === 0 || entries.length > 0,
      count: entries.length,
      ...(failed > 0 ? { error: `${failed}_filings_unreadable` } : {}),
    },
  ];

  return {
    ok: true,
    supported: true,
    ticker: normalized,
    cik: company.cik,
    companyName: selection.companyName ?? company.name,
    fetchedAt,
    summary,
    sources,
    ...(xmlCount === 0 && selection.filingsInWindow > 0 && entries.length === 0
      ? { error: "form4_xml_unreadable" }
      : {}),
  };
}

