/**
 * 「최근 24~72h 동시간대 확인된 단서」 — 종목 하나의 등락 옆에 같은 시간대에 나온
 * 공시·공식 원문·보도를 나란히 붙이는 순수 데이터 정리.
 *
 * 지키는 것:
 *  - 주가가 왜 움직였는지 단정하지 않는다. 「상승 이유 · 하락 이유」 같은 인과 문구를
 *    만들지 않고, 같은 창(72시간) 안에 확인된 항목만 받은 그대로 나열한다.
 *  - 창 밖(72시간보다 오래된) 항목은 「오래됐지만 참고」로 채우지 않고 버린다.
 *    남는 것이 없으면 빈 목록 — 화면은 「동시간대 확인된 공시·보도 없음」을 적는다.
 *  - 값은 지어내지 않는다. 원문이 준 날짜·시각·출처·링크만 옮긴다.
 *
 * 쓰는 곳: `components/globe/markets/SecFinancialsPanel.tsx`(데스크톱 자산 상세 카드,
 * 모바일 종목 상세, 테마 기업 모달, 시장 표 펼침 행이 모두 이 판을 공유한다).
 */

import type { CompanyNewsItem } from "@/lib/companyNews";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { OfficialRecord } from "@/lib/officialRecords";
import { secItemLabel } from "@/lib/secFilings";
import {
  companySearchName,
  type SecFinancialFiling,
  type SecPolicyDocument,
} from "@/lib/secFinancials";
import { tickerDisplayName } from "@/lib/stockTickers";

export const STOCK_CLUE_WINDOW_HOURS = 72;
export const STOCK_CLUE_WINDOW_MS = STOCK_CLUE_WINDOW_HOURS * 60 * 60 * 1000;
/** 한 종목 카드에 붙는 최대 줄 수 — 넘치면 최신순으로 자르고 잘렸다고 적는다 */
export const STOCK_CLUE_MAX_ITEMS = 6;
/** 보도 RSS는 최신 2~3건만 붙인다 */
export const STOCK_CLUE_MAX_NEWS = 3;

export type StockClueKind = "filing" | "insider" | "official" | "news";

export type StockCluePrecision = "date" | "datetime";

export type StockClue = {
  id: string;
  kind: StockClueKind;
  /** 짧은 분류 배지 — "8-K", "4", "BIS", "DoD 계약" 등 */
  badge: string;
  /** 출처 이름 — "SEC EDGAR", "Federal Register", "U.S. DoD Contracts", "Reuters" */
  source: string;
  title: string;
  /** 원문이 준 날짜/시각 (날짜만이면 YYYY-MM-DD, 시각까지 있으면 ISO 그대로) */
  publishedAt: string;
  /** date = 원문에 날짜만 있음(시각을 지어내지 않는다), datetime = 시각까지 확인됨 */
  precision: StockCluePrecision;
  /** 정렬용 epoch ms */
  ts: number;
  url: string;
  detail?: string;
};

export type StockWindowClues = {
  windowHours: number;
  /** 창의 시작 — now - 72h (ISO) */
  windowStart: string;
  /** 최신순, 상한(STOCK_CLUE_MAX_ITEMS) 적용 후 */
  items: StockClue[];
  /** 상한을 적용하기 전, 72시간 창 안에 확인된 전체 건수 */
  totalInWindow: number;
  /** 상한 때문에 잘렸는지 */
  truncated: boolean;
  counts: Record<StockClueKind, number>;
};

export type BuildStockWindowCluesInput = {
  ticker: string;
  lang?: LabelLanguage;
  companyName?: string | null;
  /** `/api/sec-financials` 응답의 filings (8-K·6-K·Form 4 재사용) */
  filings?: readonly SecFinancialFiling[];
  /** `/api/sec-financials` 응답의 policyDocs (Federal Register, 회사 이름 검색분) */
  policyDocs?: readonly SecPolicyDocument[];
  /** `useOfficialRecords`의 1등급 공식 원문 (DoD 계약·OFAC·DSCA 등) */
  officialRecords?: readonly OfficialRecord[];
  /** `/api/company-news`의 확인 매체 기사 */
  news?: readonly CompanyNewsItem[];
  /** 기준 시각 (epoch ms | ISO | Date). 없으면 창을 만들 수 없어 빈 목록이다 */
  now: number | string | Date;
  windowMs?: number;
  maxItems?: number;
  maxNews?: number;
};

const KIND_ORDER: Record<StockClueKind, number> = {
  filing: 0,
  insider: 1,
  official: 2,
  news: 3,
};

const KIND_LABEL: Record<StockClueKind, { ko: string; en: string }> = {
  filing: { ko: "SEC 공시", en: "SEC filing" },
  insider: { ko: "내부자 Form 4", en: "Insider Form 4" },
  official: { ko: "공식 원문", en: "Official release" },
  news: { ko: "보도", en: "Press" },
};

export function stockClueKindLabel(kind: StockClueKind, lang: LabelLanguage): string {
  return KIND_LABEL[kind][lang === "en" ? "en" : "ko"];
}

/* ── 문구 — 인과 단정·매매 의견 문구가 섞이지 않았는지 테스트가 그대로 검사한다 ── */

export function stockWindowCluesTitle(lang: LabelLanguage): string {
  return lang === "en" ? "Verified clues in same 24–72h window" : "최근 24~72h 동시간대 확인된 단서";
}

export function stockWindowCluesEmpty(lang: LabelLanguage): string {
  return lang === "en"
    ? "No verified filing or press item in this window"
    : "동시간대 확인된 공시·보도 없음";
}

export function stockWindowCluesNote(lang: LabelLanguage): string {
  return lang === "en"
    ? "Filings, official releases and press items from the same window, listed as received. No causal link to the price move is asserted. Not investment advice."
    : "같은 시간대에 나온 공시·공식 원문·보도를 받은 그대로 나열했습니다. 주가 등락과의 인과를 단정하지 않으며 투자 권유·매매 의견이 아닙니다.";
}

export function stockWindowCluesLoading(lang: LabelLanguage): string {
  return lang === "en" ? "Checking same-window filings and press…" : "동시간대 공시·보도 확인 중…";
}

export function stockWindowCluesNewsFailed(lang: LabelLanguage): string {
  return lang === "en" ? "Company news lookup failed — unconfirmed" : "기업 보도 조회 실패 — 미확인";
}

export function stockWindowCluesLiteNote(lang: LabelLanguage): string {
  return lang === "en"
    ? "Ultra-Lite mode — only SEC filings already loaded are shown; press and official feeds are not fetched."
    : "경량(Ultra-Lite) 모드 — 이미 받은 SEC 공시만 표시하며 기업 보도·공식 피드는 조회하지 않습니다.";
}

export function stockWindowCluesTruncatedCopy(shown: number, total: number, lang: LabelLanguage): string {
  return lang === "en"
    ? `Showing newest ${shown} of ${total} in the 72h window`
    : `최신 ${shown}건만 표시 · 72시간 안 ${total}건`;
}

export function stockWindowCluesWindowLabel(lang: LabelLanguage): string {
  return lang === "en" ? "last 72h" : "최근 72시간";
}

/**
 * 인과 단정·투자 권유 문구 가드 — 이 판이 만드는 문구에는 하나도 없어야 한다.
 * 밖에서 받아온 기사 제목·공시 제목은 원문 그대로 두므로 이 검사 대상이 아니다.
 */
const CAUSAL_CLAIM_WORDING =
  /상승\s*이유|하락\s*이유|급등\s*이유|급락\s*이유|오른\s*이유|내린\s*이유|때문|덕분|탓으로|매수|매도|목표가|투자의견|\bbecause\b|\bdue to\b|\bcaused by\b|\breason for\b|\bwhy (?:the )?(?:stock|shares?) (?:rose|fell|jumped|dropped)\b/i;

export function containsCausalClaimWording(text: string): boolean {
  return CAUSAL_CLAIM_WORDING.test(text);
}

/* ── 시각 파싱 ─────────────────────────────────────────────── */

const ISO_DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * 원문 시각 → epoch ms.
 * 날짜만 있는 값(YYYY-MM-DD)은 그날 UTC 0시로 본다 — 하루의 늦은 시각까지 72시간 안으로
 * 끌어들이지 않는 보수적인 해석이다. 시각을 지어내지 않는다.
 */
export function clueTimestamp(value: string | null | undefined): number {
  if (!value) return NaN;
  const raw = value.trim();
  if (!raw) return NaN;
  const iso = ISO_DATE_ONLY.test(raw) ? `${raw}T00:00:00.000Z` : raw;
  return Date.parse(iso);
}

export function cluePrecision(value: string | null | undefined): StockCluePrecision {
  return value && /T\d{2}:\d{2}/.test(value) ? "datetime" : "date";
}

/** 표시용 시각 — 날짜만이면 날짜만, 시각까지 있으면 UTC 시:분까지 적는다 */
export function formatStockClueTime(publishedAt: string, precision: StockCluePrecision): string {
  if (precision === "date") return publishedAt.slice(0, 10);
  const ms = Date.parse(publishedAt);
  if (!Number.isFinite(ms)) return publishedAt;
  const iso = new Date(ms).toISOString();
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`;
}

/* ── 공식 원문 회사 매칭 ───────────────────────────────────── */

const DSCA_SALES_RE = /arms sales?|foreign military sale|defense security cooperation|dsca|무기\s?수출|해외\s?무기/i;

/** 회사 이름과 다르게 불리는 대표 별칭 — 문서 제목·요약에서만 찾는다 */
const CLUE_COMPANY_ALIASES: Record<string, readonly string[]> = {
  TSM: ["TSMC"],
  GOOGL: ["Google", "Alphabet"],
  META: ["Facebook", "Meta Platforms"],
  XOM: ["ExxonMobil", "Exxon Mobil", "Exxon"],
  RTX: ["Raytheon", "Pratt & Whitney", "Collins Aerospace"],
  BAESY: ["BAE Systems"],
  LHX: ["L3Harris", "L3 Harris"],
  HII: ["Huntington Ingalls"],
  LDOS: ["Leidos"],
  BAH: ["Booz Allen"],
  KTOS: ["Kratos", "Kratos Defense"],
  AVAV: ["AeroVironment"],
  RKLB: ["Rocket Lab"],
};

function normalizeForMatch(value: string): string {
  return value
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9가-힣]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** 회사 매칭 후보 이름 — 법인 접미사를 뗀 이름·표시명·대표 별칭 */
export function clueCompanyMatchNames(ticker: string, companyName?: string | null): string[] {
  const symbol = ticker.trim().toUpperCase();
  const out = new Set<string>();
  const add = (raw: string | null | undefined) => {
    if (!raw) return;
    const cleaned = normalizeForMatch(companySearchName(raw));
    // 짧은 이름(2~3글자)은 우연히 다른 문장에 걸리기 쉬워 회사 이름 매칭에 쓰지 않는다
    if (cleaned.length >= 4) out.add(cleaned);
  };
  add(companyName);
  add(tickerDisplayName(symbol, "en"));
  for (const alias of CLUE_COMPANY_ALIASES[symbol] ?? []) add(alias);
  return [...out];
}

function recordMatchesTicker(record: OfficialRecord, symbol: string, names: readonly string[]): boolean {
  if (symbol && Array.isArray(record.tickers) && record.tickers.some((t) => t.toUpperCase() === symbol)) {
    return true;
  }
  if (names.length === 0) return false;
  const haystack = ` ${normalizeForMatch(`${record.title} ${record.summary} ${record.excerpt}`)} `;
  return names.some((name) => haystack.includes(` ${name} `));
}

function officialRecordBadge(record: OfficialRecord, lang: LabelLanguage): string {
  const en = lang === "en";
  if (record.sourceId === "dod-contracts") return en ? "DoD contract" : "국방부 계약";
  if (record.sourceId === "dsca") return "DSCA";
  if (record.sourceId === "ofac") return en ? "OFAC sanctions" : "OFAC 제재";
  if (record.sourceId === "dod") return "DoD";
  if (record.sourceId === "unsc") return "UNSC";
  if (record.sourceId === "iaea") return "IAEA";
  return record.source || "Official";
}

function policyDocBadge(doc: SecPolicyDocument): string {
  if (doc.bisExportControl) return "BIS";
  if (DSCA_SALES_RE.test(`${doc.title} ${doc.summary ?? ""}`)) return "DSCA";
  if (/defense department/i.test(doc.agency ?? "")) return "DoD";
  return "Fed. Reg.";
}

function filingTitle(filing: SecFinancialFiling, lang: LabelLanguage): string {
  const en = lang === "en";
  const labels = (filing.items ?? []).slice(0, 3).map((code) => secItemLabel(code, en));
  if (filing.category === "insider") {
    return en ? "Officer / insider beneficial ownership report" : "임원·내부자 지분 변동 보고서";
  }
  if (labels.length > 0) return labels.join(" · ");
  if (/^6-K/i.test(filing.form)) {
    return en ? "Foreign issuer 6-K report" : "외국 발행사 6-K 공시";
  }
  return en ? "Material event current report" : "중대 사건 공시";
}

function isClueFiling(filing: SecFinancialFiling): boolean {
  if (filing.category === "material" || filing.category === "insider") return true;
  // 6-K가 정기 보고서로 분류돼 들어오는 경우(외국 발행사)도 같은 단서로 본다
  return /^6-K/i.test(filing.form);
}

/* ── 메인 ─────────────────────────────────────────────────── */

export function buildStockWindowClues(input: BuildStockWindowCluesInput): StockWindowClues {
  const lang: LabelLanguage = input.lang === "en" ? "en" : "ko";
  const en = lang === "en";
  const windowMs = input.windowMs ?? STOCK_CLUE_WINDOW_MS;
  const maxItems = Math.max(0, input.maxItems ?? STOCK_CLUE_MAX_ITEMS);
  const maxNews = Math.max(0, input.maxNews ?? STOCK_CLUE_MAX_NEWS);
  const nowMs =
    typeof input.now === "number" ? input.now : input.now instanceof Date ? input.now.getTime() : Date.parse(input.now);

  const empty: StockWindowClues = {
    windowHours: Math.round(windowMs / 3_600_000),
    windowStart: Number.isFinite(nowMs) ? new Date(nowMs - windowMs).toISOString() : "",
    items: [],
    totalInWindow: 0,
    truncated: false,
    counts: { filing: 0, insider: 0, official: 0, news: 0 },
  };
  if (!Number.isFinite(nowMs)) return empty;

  const cutoff = nowMs - windowMs;
  const inWindow = (ts: number) => Number.isFinite(ts) && ts >= cutoff && ts <= nowMs;
  const symbol = input.ticker.trim().toUpperCase();

  const items: StockClue[] = [];

  // 1) SEC EDGAR 8-K(6-K)·Form 4 — /api/sec-financials 응답 재사용 (추가 호출 없음)
  for (const filing of input.filings ?? []) {
    if (!isClueFiling(filing)) continue;
    const publishedAt = (filing.filingDate || filing.reportDate || "").slice(0, 10);
    const ts = clueTimestamp(publishedAt);
    if (!inWindow(ts)) continue;
    const url = filing.documentUrl || filing.indexUrl || "";
    if (!url) continue;
    const insider = filing.category === "insider";
    items.push({
      id: `filing:${filing.id}`,
      kind: insider ? "insider" : "filing",
      badge: filing.form,
      source: "SEC EDGAR",
      title: filingTitle(filing, lang),
      publishedAt,
      precision: "date",
      ts,
      url,
    });
  }

  // 2) Federal Register 정책·규제 문서(BIS 수출통제·DSCA 무기수출·국방부 등) — 회사 이름으로 이미 검색된 것
  for (const doc of input.policyDocs ?? []) {
    const publishedAt = (doc.publishedDate || "").slice(0, 10);
    const ts = clueTimestamp(publishedAt);
    if (!inWindow(ts)) continue;
    if (!doc.url || !doc.title) continue;
    items.push({
      id: `policy:${doc.id}`,
      kind: "official",
      badge: policyDocBadge(doc),
      source: "Federal Register",
      title: doc.title,
      publishedAt,
      precision: "date",
      ts,
      url: doc.url,
      ...(doc.agency ? { detail: doc.agency } : {}),
    });
  }

  // 3) 1등급 공식 원문(DoD 계약 공고·OFAC 제재·DSCA 등) — 티커 태그 또는 회사 이름이 실제로 있는 것만
  const matchNames = clueCompanyMatchNames(symbol, input.companyName);
  const seenOfficial = new Set<string>();
  for (const record of input.officialRecords ?? []) {
    // Federal Register·SEC는 위의 policyDocs·filings와 겹치므로 건너뛴다
    if (record.sourceId === "federal-register" || record.sourceId === "sec") continue;
    if (!record.sourceUrl || !record.title) continue;
    if (!recordMatchesTicker(record, symbol, matchNames)) continue;
    const ts = clueTimestamp(record.publishedAt);
    if (!inWindow(ts)) continue;
    const dedupeKey = `${record.sourceId}:${record.id || record.sourceUrl}`;
    if (seenOfficial.has(dedupeKey)) continue;
    seenOfficial.add(dedupeKey);
    items.push({
      id: `official:${record.id}`,
      kind: "official",
      badge: officialRecordBadge(record, lang),
      source: record.source || "Official",
      title: record.title,
      publishedAt: record.publishedAt,
      precision: cluePrecision(record.publishedAt),
      ts,
      url: record.sourceUrl,
    });
  }

  // 4) 기업 뉴스 RSS — 최근 72시간 안의 최신 2~3건만. 시각 없는 기사는 넣지 않는다
  const newsInWindow: StockClue[] = [];
  const seenNews = new Set<string>();
  for (const item of input.news ?? []) {
    const publishedAt = item.publishedAt ?? "";
    const ts = clueTimestamp(publishedAt);
    if (!inWindow(ts)) continue;
    if (!item.title) continue;
    const key = (item.link || item.id || item.title).trim().toLowerCase();
    if (!key || seenNews.has(key)) continue;
    seenNews.add(key);
    newsInWindow.push({
      id: `news:${item.id || key}`,
      kind: "news",
      badge: en ? "Press" : "보도",
      source: item.source || (en ? "Public RSS" : "공개 RSS"),
      title: item.title,
      publishedAt,
      precision: "datetime",
      ts,
      url: item.link || "",
    });
  }
  newsInWindow.sort((a, b) => b.ts - a.ts || a.id.localeCompare(b.id));
  const newsTotalInWindow = newsInWindow.length;
  items.push(...newsInWindow.slice(0, maxNews));

  items.sort(
    (a, b) =>
      b.ts - a.ts ||
      KIND_ORDER[a.kind] - KIND_ORDER[b.kind] ||
      a.id.localeCompare(b.id),
  );

  // 상한 밖으로 밀린 보도까지 포함한, 72시간 창 안에 확인된 전체 건수
  const totalInWindow = items.length + Math.max(0, newsTotalInWindow - maxNews);
  const capped = items.slice(0, maxItems);
  const counts: Record<StockClueKind, number> = { filing: 0, insider: 0, official: 0, news: 0 };
  for (const item of capped) counts[item.kind] += 1;

  return {
    windowHours: Math.round(windowMs / 3_600_000),
    windowStart: new Date(cutoff).toISOString(),
    items: capped,
    totalInWindow,
    truncated: totalInWindow > capped.length,
    counts,
  };
}
