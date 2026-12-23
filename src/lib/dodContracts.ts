/**
 * 미 국방부 계약·조달 공고 피드 — 두 공식 원문을 한 모양으로 모은다.
 *
 * 1) war.gov(옛 defense.gov) 「Contracts」 RSS — 일자별 계약 공고(「Contracts for Dec. 18, 2026」).
 *    `defense.gov` 주소는 301로 war.gov에 넘어가고, 본문 페이지(`/News/Contracts/Contract/Article/...`)와
 *    목록 HTML은 이 서버에서 Akamai 403을 돌려준다(2026-12-19 라이브 확인). 그래서:
 *      - RSS(`DesktopModules/ArticleCS/RSS.ashx?ContentType=400&Site=945`)로 일자별 공고를 받는다.
 *      - 최신 1~2일 공고 본문 페이지를 각각 시도해, 열리면 소단위(Army·Navy·Air Force·DLA·MDA…) 계약 문단을
 *        업체·금액·무기 체계 낱말로 나눠 뽑는다.
 *      - 본문이 막히면(403 등) 일자별 제목만 일자 레코드로 남긴다. 없는 업체·금액을 지어내지 않는다.
 * 2) USAspending.gov 공식 API(키 불필요) — `spending_by_award`에 미 국방부(기관 코드 097)가 최근 새로 맺은
 *    5천만 달러 이상 계약(탄약·미사일·화력통제·레이더·항공·우주·함정·추진 PSC 품목)을 묻는다. 응답의 금액·수주사·
 *    기준일·설명을 있는 그대로 싣고, 원문 주소는 `usaspending.gov/award/<generated_internal_id>`다.
 *    최근 30일 창에 결과가 없으면 90 → 180 → 365일로 넓히고, 실제로 읽은 창을 응답에 남긴다.
 * 3) SAM.gov 입찰 공고(선택) — 무료 공개 API 키(`SAM_GOV_API_KEY`)가 있어야 응답한다. 키가 없으면
 *    `{ available: false, reason: "api_key_missing" }`으로 비활성만 적고 공고를 지어내지 않는다.
 *
 * 공통: 없는 데이터는 비워 두고, 주가 등락의 원인이라고 단정하지 않는다(`DOD_CONTRACTS_GUARD_NOTE`).
 */

import { decodeHtmlEntities } from "@/lib/htmlEntities";
import { defenseTickersOf } from "@/lib/officialDocs/commandFeeds";

export const DOD_CONTRACTS_RSS_URL =
  "https://www.war.gov/DesktopModules/ArticleCS/RSS.ashx?ContentType=400&Site=945&max=25";
export const DOD_CONTRACTS_PAGE_URL = "https://www.war.gov/News/Contracts/";
export const DOD_CONTRACTS_USER_AGENT = "CrossCheckGlobe/1.0 (+https://www.crosscheckglobe.com)";
export const DOD_CONTRACTS_TIMEOUT_MS = 9_000;
export const DOD_CONTRACTS_ARTICLE_LIMIT = 2;
export const DOD_CONTRACTS_TOP_LIMIT = 12;

/** 계약 공시를 주가 등락의 원인으로 단정하지 않는다는 화면 문구 */
export const DOD_CONTRACTS_GUARD_NOTE = {
  ko: "동시간대 확인된 계약 공시 · 원인 단정 아님",
  en: "Contract award disclosures verified in the same window — not an asserted cause",
} as const;

export type DodContractDay = {
  articleId: string;
  title: string;
  url: string;
  /** RSS pubDate에서 읽은 ISO 시각 */
  publishedAt: string;
  /** 공고 제목의 날짜(YYYY-MM-DD) */
  awardDate: string;
  description: string;
};

export type DodContractAward = {
  id: string;
  articleId: string;
  articleTitle: string;
  articleUrl: string;
  publishedAt: string;
  awardDate: string;
  /** 소단위 이름 (원문 표기 그대로, 예: ARMY · NAVY · DEFENSE LOGISTICS AGENCY) */
  component: string;
  contractor: string;
  contractorCount: number;
  amountUsd: number | null;
  amountText: string;
  /** 계약 문단 전문 */
  text: string;
  systemKeywords: string[];
  /** 계약 문단에 나온 상장 방산주 티커(LMT·RTX·NOC·GD·BA·HII 등). 없으면 빈 배열 */
  tickers?: string[];
  urgent: boolean;
  /** 원본 피드 — 없으면 war.gov 일일 공고. "usaspending"은 USAspending.gov 조달 계약 레코드 */
  sourceKind?: "war.gov" | "usaspending";
  /** USAspending Award ID(PIID, 예: W31P4Q26C0013). war.gov 항목엔 없다 */
  awardId?: string;
  /** USAspending PSC 분류 코드(예: 1410). war.gov 항목엔 없다 */
  pscCode?: string;
};

export type DodContractsSourceStatus = {
  id: string;
  name: string;
  ok: boolean;
  count: number;
  url: string;
  httpStatus?: number | null;
  note?: string;
};

export type DodContractsFeedPayload = {
  ok: boolean;
  fetchedAt: string;
  items: DodContractAward[];
  days: DodContractDay[];
  /** ok — 본문에서 계약 문단을 읽음 / blocked — 본문이 막혀 일자 공고만 있음 / none — 해당 없음 */
  articleStatus: "ok" | "blocked" | "none";
  sources: DodContractsSourceStatus[];
  /** USAspending.gov 조달 계약 조회 상태 — 키 없이 늘 동작한다 */
  usaspending: UsaspendingFeedStatus;
  /** SAM.gov 입찰 공고 상태 — API 키가 없으면 { available: false, reason: "api_key_missing" } */
  samGov: SamGovFeedState;
  /** 「동시간대 확인된 계약 공시 · 원인 단정 아님」 */
  guardNote: typeof DOD_CONTRACTS_GUARD_NOTE;
};

/* ── USAspending.gov — 미 국방부 조달 계약(공식 API, 키 불필요) ───────────── */

export const USASPENDING_SEARCH_URL = "https://api.usaspending.gov/api/v2/search/spending_by_award/";
export const USASPENDING_AWARD_PAGE_BASE = "https://www.usaspending.gov/award/";
export const USASPENDING_AGENCY_NAME = "Department of Defense";
/** USAspending toptier 기관 코드 — 미 국방부 */
export const USASPENDING_AGENCY_CODE = "097";
export const USASPENDING_TIMEOUT_MS = 10_000;
/** 「대형 계약」 하한 — 5천만 달러 */
export const USASPENDING_MIN_AWARD_USD = 50_000_000;
/** 최근 30일부터 시작해 결과가 없으면 차례로 넓힌다 */
export const USASPENDING_WINDOW_DAYS = [30, 90, 180, 365] as const;
export const USASPENDING_LIMIT = 25;
export const USASPENDING_TOP_LIMIT = 8;
/** 탄약·핵탄·화력통제·유도탄·항공기·우주체·함정·선박·추진·탐지(레이더) — PSC 앞자리 */
export const USASPENDING_DEFENSE_PSC_CODES = [
  "10", "11", "12", "13", "14", "15", "16", "18", "19", "20", "28", "58",
] as const;
export const USASPENDING_FIELDS = [
  "Award ID",
  "Recipient Name",
  "Award Amount",
  "Awarding Agency",
  "Awarding Sub Agency",
  "Contract Award Type",
  "Start Date",
  "End Date",
  "Base Obligation Date",
  "Description",
  "generated_internal_id",
  "NAICS",
  "PSC",
] as const;

export type UsaspendingAward = {
  id: string;
  /** Award ID(PIID) */
  awardId: string;
  generatedInternalId: string;
  recipientName: string;
  amountUsd: number | null;
  awardingSubAgency: string;
  contractAwardType: string;
  startDate: string;
  endDate: string;
  /** 기준 의무일(Base Obligation Date). 없으면 Start Date */
  baseObligationDate: string;
  description: string;
  pscCode: string;
  pscDescription: string;
  naicsCode: string;
  /** usaspending.gov/award/<generated_internal_id> */
  url: string;
  tickers: string[];
  systemKeywords: string[];
  urgent: boolean;
};

export type UsaspendingFeedStatus = {
  available: true;
  ok: boolean;
  count: number;
  httpStatus?: number | null;
  /** 실제로 읽은 날짜 창(일) — 30일 창이 비면 90·180·365일로 넓힌다 */
  windowDays: number;
  windowStart: string;
  windowEnd: string;
  widened: boolean;
  error?: string;
  note?: string;
};

/* ── SAM.gov — 미 국방부 입찰 공고(선택 API 키) ─────────────────────────── */

export const SAM_GOV_SEARCH_URL = "https://api.sam.gov/opportunities/v2/search";
export const SAM_GOV_API_KEY_ENV = "SAM_GOV_API_KEY";
export const SAM_GOV_TIMEOUT_MS = 9_000;
export const SAM_GOV_WINDOW_DAYS = 14;
export const SAM_GOV_LIMIT = 25;
export const SAM_GOV_TOP_LIMIT = 8;

export type SamGovOpportunity = {
  id: string;
  noticeId: string;
  title: string;
  solicitationNumber: string;
  agency: string;
  postedDate: string;
  responseDeadline: string;
  type: string;
  classificationCode: string;
  naicsCode: string;
  url: string;
  tickers: string[];
  systemKeywords: string[];
};

export type SamGovFeedState = {
  available: boolean;
  ok: boolean;
  reason?: "api_key_missing" | "http_error" | "fetch_failed" | "bad_payload";
  httpStatus?: number | null;
  count: number;
  items: SamGovOpportunity[];
  windowStart?: string;
  windowEnd?: string;
  note?: string;
};

function cleanText(value: string): string {
  return decodeHtmlEntities(
    (value ?? "")
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<br\s*\/?>/gi, " ")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function xmlTag(block: string, tag: string): string {
  const m = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i").exec(block);
  return m ? cleanText(m[1] ?? "") : "";
}

function isoOrEmpty(value: string): string {
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : "";
}

const MONTHS: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};

/** 「Contracts for Dec. 18, 2026」 → 2026-12-18 */
export function contractAwardDateFromTitle(title: string, fallbackIso = ""): string {
  const m = /Contracts\s+for\s+([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})/i.exec(title ?? "");
  if (m) {
    const month = MONTHS[m[1]!.slice(0, 3).toLowerCase()];
    const day = Number(m[2]);
    const year = Number(m[3]);
    if (month != null && day >= 1 && day <= 31 && year >= 2000) {
      return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }
  return fallbackIso.slice(0, 10);
}

/** war.gov Contracts RSS → 일자별 공고 목록 (최신순) */
export function parseDodContractsRss(xml: string): DodContractDay[] {
  const out: DodContractDay[] = [];
  const seen = new Set<string>();
  for (const m of (xml ?? "").matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)) {
    const block = m[1] ?? "";
    const title = xmlTag(block, "title");
    const link = xmlTag(block, "link");
    const description = xmlTag(block, "description");
    const pubDate = xmlTag(block, "pubDate");
    if (!title || !link) continue;
    if (!/^https?:\/\/(?:www\.)?(?:war|defense)\.gov\/News\/Contracts\//i.test(link)) continue;
    const articleId = /\/Article\/(\d+)\//i.exec(link)?.[1] ?? "";
    if (!articleId || seen.has(articleId)) continue;
    seen.add(articleId);
    const publishedAt = isoOrEmpty(pubDate) || `${contractAwardDateFromTitle(title)}T00:00:00.000Z`;
    const awardDate = contractAwardDateFromTitle(title, publishedAt);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(awardDate)) continue;
    out.push({
      articleId,
      title,
      url: link.replace(/^http:\/\//i, "https://"),
      publishedAt,
      awardDate,
      description,
    });
  }
  return out.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

export type DodContractParagraph = {
  component: string;
  text: string;
};

/**
 * 계약 공고 본문 HTML에서 계약 문단만 뽑는다.
 * 본문은 `<div class="body">` 안의 `<p>`들이고, 소단위는 `<p><strong>ARMY</strong></p>`처럼 굵은 글씨 한 줄로 선다.
 * 끝의 `*Small business` 각주부터는 싣지 않는다.
 */
export function parseDodContractArticleHtml(html: string): DodContractParagraph[] {
  if (!html) return [];
  const open =
    /<div[^>]*class="body"[^>]*>/i.exec(html) ??
    /<div[^>]*class="[^"]*\bbody\b[^"]*"[^>]*>/i.exec(html);
  if (!open) return [];
  const from = open.index + open[0].length;
  const closeAt = html.indexOf("</div>", from);
  const body = html.slice(from, closeAt === -1 ? undefined : closeAt);
  const out: DodContractParagraph[] = [];
  let component = "";
  for (const m of body.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)) {
    const inner = m[1] ?? "";
    const text = cleanText(inner);
    if (!text) continue;
    if (/^\*Small business/i.test(text)) break;
    const strongOnly = /^\s*<strong\b[^>]*>[\s\S]*<\/strong>\s*$/i.test(inner.replace(/<br\s*\/?>/gi, "").trim());
    if (strongOnly) {
      component = text.replace(/[:：]\s*$/, "").trim();
      continue;
    }
    if (text.length < 30) continue;
    out.push({ component, text });
  }
  return out;
}

const AWARD_VERB_RE =
  /\b(?:was awarded|is awarded|are awarded|are each being awarded|is being awarded|was being awarded|are being awarded|has been awarded|have been awarded|were awarded|will compete|to compete)\b/i;

const CORPORATE_SUFFIX_RE =
  /^(?:Inc|Inc\.|LLC|L\.L\.C\.?|Corp|Corp\.|Co|Co\.|Company|Corporation|Incorporated|Ltd|Ltd\.|PLC|LP|LLP|K\.K\.|K\.K)$/i;

const CONTRACT_CODE_RE = /\([A-Z0-9][A-Z0-9-]{4,}\)/g;

function cleanCompanyName(name: string): string {
  return name
    .replace(/\*+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s,;:]+/, "")
    .replace(/[\s,;:]+$/, "")
    .trim();
}

function companyNameFromSegment(segment: string): string {
  const parts = segment
    .replace(/^and\s+/i, "")
    .split(",")
    .map((p) => p.replace(/\*+/g, " ").replace(/\s+/g, " ").trim())
    .filter(Boolean);
  if (parts.length === 0) return "";
  let name = parts[0]!;
  for (let i = 1; i < parts.length; i += 1) {
    const part = parts[i]!;
    if (CORPORATE_SUFFIX_RE.test(part)) name += `, ${part}`;
    else break;
  }
  return cleanCompanyName(name);
}

/**
 * 문단 앞머리(수여 동사 앞)에서 업체 이름을 읽는다.
 * 세미콜론으로 여러 업체가 이어지면(예: BrainGu LLC; Nutanix; RedHat) 각각의 첫 이름을 모은다.
 * 이름 뒤에 붙는 도시·주·계약번호는 자른다.
 */
export function extractContractor(prefix: string): { contractor: string; count: number } {
  const trimmed = (prefix ?? "").replace(/\s+/g, " ").replace(/[\s,;:]+$/, "").trim();
  if (!trimmed) return { contractor: "", count: 0 };
  const semi = trimmed
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean);
  const segments = semi.length > 1 ? semi : [trimmed];
  const names = segments.map(companyNameFromSegment).filter(Boolean);
  // 품목마다 계약번호가 괄호로 붙는 여러 업체 나열(HRL…, Cactus…, Intel…)은 괄호 번호 수로 업체 수를 어림한다
  const codeCount = (trimmed.match(CONTRACT_CODE_RE) ?? []).length;
  const count = Math.max(names.length, codeCount, names.length > 0 ? 1 : 0);
  if (names.length === 0) return { contractor: "", count };
  if (count <= 1) return { contractor: names[0]!, count: 1 };
  if (names.length > 1) {
    const head = names.slice(0, 3).join(", ");
    return { contractor: count > 3 ? `${head} +${count - 3}` : head, count };
  }
  return { contractor: `${names[0]!} +${count - 1}`, count };
}

const MONEY_RE = /\$\s*(\d[\d,]*(?:\.\d+)?)\s*(trillion|billion|million|thousand)?/i;
const MONEY_MULTIPLIERS: Record<string, number> = {
  trillion: 1e12,
  billion: 1e9,
  million: 1e6,
  thousand: 1e3,
};

export function parseAwardAmount(text: string): { usd: number | null; text: string } {
  const m = MONEY_RE.exec(text ?? "");
  if (!m) return { usd: null, text: "" };
  const n = Number(m[1]!.replace(/,/g, ""));
  const mult = m[2] ? MONEY_MULTIPLIERS[m[2].toLowerCase()] ?? 1 : 1;
  return {
    usd: Number.isFinite(n) ? n * mult : null,
    text: m[0].replace(/\s+/g, " ").trim(),
  };
}

type SystemRule = { label: string; re: RegExp; high: boolean };

/** 무기·탄약·방공 체계 낱말 사전. high는 급한 조달로 보는 항목(미사일·방공·탄약·항공기·잠수함 등)이다. */
const SYSTEM_RULES: readonly SystemRule[] = [
  { label: "missile", re: /\b(?:missiles?|missile defense|interceptors?)\b/i, high: true },
  { label: "air defense", re: /\b(?:air[ -]?defen[cs]e|patriot|thaad|avenger|nasams|iron dome|counter-[ -]?uas)\b/i, high: true },
  { label: "munitions", re: /\b(?:munitions?|ammunition|artillery|shells?|projectiles?|bombs?|warheads?|explosives?|rockets?|torpedoes?|torpedo|grenades?)\b/i, high: true },
  { label: "F-35", re: /\bF-35\b/i, high: true },
  { label: "fighter aircraft", re: /\b(?:fighter|F-15|F-16|F-18|F-22|F-47|NGAD|sixth-generation|attack aircraft)\b/i, high: true },
  { label: "bomber", re: /\b(?:bomber|B-21|B-52)\b/i, high: true },
  { label: "helicopter", re: /\b(?:helicopters?|apache|AH-64|black hawk|UH-60|CH-47|chinook|V-22|osprey)\b/i, high: true },
  { label: "drones", re: /\b(?:drones?|UAS|UAV|unmanned (?:aircraft|systems?|surface|underwater)|loitering munition)\b/i, high: true },
  { label: "hypersonic", re: /\bhypersonic\b/i, high: true },
  { label: "submarine", re: /\b(?:submarines?|submarine-launched|SSN|SSBN|Virginia-class|Columbia-class)\b/i, high: true },
  { label: "nuclear propulsion", re: /\bnuclear propulsion\b/i, high: true },
  { label: "aircraft carrier", re: /\baircraft carrier\b/i, high: true },
  { label: "warship", re: /\b(?:destroyer|frigate|warship|combat ship|DDG|LPD|amphibious transport dock)\b/i, high: true },
  { label: "satellite", re: /\b(?:satellites?|spacecraft|GPS III|OPIR|space vehicle)\b/i, high: true },
  { label: "radar", re: /\b(?:radar|sensors?|sensing|targeting)\b/i, high: false },
  { label: "microelectronics", re: /\b(?:semiconductors?|microelectronics?|foundry|chips?)\b/i, high: false },
  { label: "propulsion", re: /\b(?:engines?|propulsion|turbines?|F110|F135)\b/i, high: false },
  { label: "electronic warfare", re: /\b(?:electronic warfare|cyber|jamming)\b/i, high: false },
];

export function detectSystemKeywords(text: string): { keywords: string[]; high: boolean } {
  const keywords: string[] = [];
  let high = false;
  for (const rule of SYSTEM_RULES) {
    if (!rule.re.test(text)) continue;
    if (!keywords.includes(rule.label)) keywords.push(rule.label);
    if (rule.high) high = true;
  }
  return { keywords, high };
}

/** 계약 문단 하나 → 업체·금액·무기 낱말. 앞에 붙이던 소단위가 비면 문단만으로 읽는다. */
export function parseDodAwardParagraph(component: string, text: string): Omit<DodContractAward, "id" | "articleId" | "articleTitle" | "articleUrl" | "publishedAt" | "awardDate"> {
  const clean = (text ?? "").replace(/\s+/g, " ").trim();
  const verb = AWARD_VERB_RE.exec(clean);
  const prefix = verb ? clean.slice(0, verb.index) : clean.slice(0, 120);
  const { contractor, count } = extractContractor(prefix);
  const amount = parseAwardAmount(clean);
  const { keywords, high } = detectSystemKeywords(clean);
  return {
    component,
    contractor,
    contractorCount: count,
    amountUsd: amount.usd,
    amountText: amount.text,
    text: clean,
    systemKeywords: keywords,
    tickers: defenseTickersOf(clean),
    urgent: high || (amount.usd ?? 0) >= 250_000_000,
  };
}

export function selectTopDodAwards(awards: readonly DodContractAward[], limit: number = DOD_CONTRACTS_TOP_LIMIT): DodContractAward[] {
  return [...awards]
    .sort(
      (a, b) =>
        Number(b.urgent) - Number(a.urgent) ||
        (b.amountUsd ?? -1) - (a.amountUsd ?? -1) ||
        b.awardDate.localeCompare(a.awardDate),
    )
    .slice(0, limit);
}

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : String(err ?? "unknown");
}

async function fetchText(url: string, accept: string): Promise<{ ok: boolean; status: number | null; text: string; error?: string }> {
  try {
    const res = await fetch(url, {
      headers: { Accept: accept, "User-Agent": DOD_CONTRACTS_USER_AGENT },
      cache: "no-store",
      signal: AbortSignal.timeout(DOD_CONTRACTS_TIMEOUT_MS),
    });
    const text = await res.text();
    if (!res.ok) return { ok: false, status: res.status, text: "", error: `HTTP ${res.status}` };
    return { ok: true, status: res.status, text };
  } catch (err) {
    return { ok: false, status: null, text: "", error: errorText(err) };
  }
}

/* ── 응답 JSON 읽기 도우미 ───────────────────────────────────────────── */

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function fieldText(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}

function fieldNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") {
    const n = Number(value.replace(/[,$\s]/g, ""));
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/** PSC·NAICS는 `{ code, description }` 객체로 온다. 문자열로 오는 경우도 함께 받는다 */
function fieldCode(value: unknown): { code: string; description: string } {
  const rec = asRecord(value);
  if (rec) {
    return {
      code: fieldText(rec.code).trim(),
      description: fieldText(rec.description).replace(/\s+/g, " ").trim(),
    };
  }
  return { code: fieldText(value).trim(), description: "" };
}

/** `2026-09-23` 또는 `2026-09-23 10:00:00` → `2026-09-23` */
function isoDatePart(value: unknown): string {
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(fieldText(value).trim());
  return m ? m[1]! : "";
}

function isoDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/* ── war.gov 일일 계약 공고 ───────────────────────────────────────────── */

type WarGovContractsResult = {
  rssOk: boolean;
  days: DodContractDay[];
  awards: DodContractAward[];
  articleStatus: "ok" | "blocked" | "none";
  sources: DodContractsSourceStatus[];
};

/** war.gov Contracts RSS와 최신 1~2일 본문을 읽어 계약 항목을 만든다. 본문이 막히면 days만 남는다. */
async function loadWarGovContracts(): Promise<WarGovContractsResult> {
  const sources: DodContractsSourceStatus[] = [];
  const rss = await fetchText(DOD_CONTRACTS_RSS_URL, "application/rss+xml, application/xml, text/xml");
  if (!rss.ok) {
    sources.push({
      id: "war-contracts-rss",
      name: "U.S. Department of War — Contracts RSS",
      ok: false,
      count: 0,
      url: DOD_CONTRACTS_RSS_URL,
      httpStatus: rss.status,
      note: rss.error,
    });
    return { rssOk: false, days: [], awards: [], articleStatus: "none", sources };
  }

  const days = parseDodContractsRss(rss.text);
  sources.push({
    id: "war-contracts-rss",
    name: "U.S. Department of War — Contracts RSS",
    ok: true,
    count: days.length,
    url: DOD_CONTRACTS_RSS_URL,
    httpStatus: rss.status,
  });

  const targets = days.slice(0, DOD_CONTRACTS_ARTICLE_LIMIT);
  const articles = await Promise.all(
    targets.map(async (day) => {
      const page = await fetchText(day.url, "text/html, application/xhtml+xml");
      return { day, ...page };
    }),
  );

  let awards: DodContractAward[] = [];
  let lastStatus: number | null = null;
  for (const article of articles) {
    if (article.status != null) lastStatus = article.status;
    if (!article.ok) continue;
    const paragraphs = parseDodContractArticleHtml(article.text);
    const parsed = paragraphs
      .map((p, i) => ({
        ...parseDodAwardParagraph(p.component, p.text),
        id: `${article.day.articleId}:${i + 1}`,
        articleId: article.day.articleId,
        articleTitle: article.day.title,
        articleUrl: article.day.url,
        publishedAt: article.day.publishedAt,
        awardDate: article.day.awardDate,
      }))
      .filter((a) => a.text.length > 0);
    if (parsed.length > 0) {
      awards = parsed;
      break;
    }
  }

  const top = selectTopDodAwards(awards, DOD_CONTRACTS_TOP_LIMIT);
  const anyOk = articles.some((a) => a.ok);
  sources.push({
    id: "war-contracts-article",
    name: "U.S. Department of War — Contract article",
    ok: anyOk && top.length > 0,
    count: awards.length,
    url: targets[0]?.url ?? DOD_CONTRACTS_PAGE_URL,
    httpStatus: lastStatus,
    ...(anyOk
      ? {}
      : { note: "본문 기사가 자동 요청을 막아(HTTP 403 등) 일자별 계약 공고 제목만 싣습니다." }),
  });

  return {
    rssOk: true,
    days,
    awards,
    articleStatus: top.length > 0 ? "ok" : anyOk ? "none" : "blocked",
    sources,
  };
}

/* ── USAspending.gov 조달 계약 ───────────────────────────────────────── */

export function usaspendingAwardUrl(generatedInternalId: string): string {
  return `${USASPENDING_AWARD_PAGE_BASE}${encodeURIComponent(generatedInternalId.trim())}`;
}

/** now 기준으로 windowDays 전부터 그날(UTC)까지의 날짜 창 */
export function usaspendingWindow(now: Date, windowDays: number): { startDate: string; endDate: string } {
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const start = new Date(end.getTime() - windowDays * 86_400_000);
  return { startDate: isoDay(start), endDate: isoDay(end) };
}

/**
 * `spending_by_award` 요청 본문.
 * - 미 국방부(Department of Defense)가 수여(awarding)한 계약(A~D)
 * - 기준 의무일이 창 안에 있는 신규 계약(new_awards_only)
 * - 5천만 달러 이상 + 탄약·미사일·레이더·항공·함정 등 국방 PSC 품목
 * - 최신 기준 의무일 순
 */
export function buildUsaspendingRequest(now: Date, windowDays: number, limit: number = USASPENDING_LIMIT) {
  const { startDate, endDate } = usaspendingWindow(now, windowDays);
  return {
    filters: {
      award_type_codes: ["A", "B", "C", "D"],
      agencies: [{ type: "awarding", tier: "toptier", name: USASPENDING_AGENCY_NAME }],
      time_period: [{ start_date: startDate, end_date: endDate, date_type: "new_awards_only" }],
      award_amounts: [{ lower_bound: USASPENDING_MIN_AWARD_USD }],
      psc_codes: { require: USASPENDING_DEFENSE_PSC_CODES.map((code) => ["Product", code]) },
    },
    fields: [...USASPENDING_FIELDS],
    page: 1,
    limit,
    sort: "Base Obligation Date",
    order: "desc",
    subawards: false,
  };
}

/** USAspending 응답 → 계약 레코드. Award ID·generated_internal_id가 없는 행은 버린다 */
export function parseUsaspendingAwards(payload: unknown): UsaspendingAward[] {
  const root = asRecord(payload);
  const rows = Array.isArray(root?.results) ? (root!.results as unknown[]) : [];
  const out: UsaspendingAward[] = [];
  const seen = new Set<string>();
  for (const raw of rows) {
    const row = asRecord(raw);
    if (!row) continue;
    const awardId = fieldText(row["Award ID"]).trim();
    const generatedInternalId = fieldText(row["generated_internal_id"]).trim();
    if (!awardId || !generatedInternalId) continue;
    const internalId = fieldText(row["internal_id"]).trim() || generatedInternalId;
    if (seen.has(internalId)) continue;
    seen.add(internalId);

    const recipientName = fieldText(row["Recipient Name"]).replace(/\s+/g, " ").trim();
    const description = fieldText(row["Description"]).replace(/\s+/g, " ").trim();
    const psc = fieldCode(row["PSC"]);
    const naics = fieldCode(row["NAICS"]);
    const startDate = isoDatePart(row["Start Date"]);
    const endDate = isoDatePart(row["End Date"]);
    const baseObligationDate = isoDatePart(row["Base Obligation Date"]) || startDate;
    const amountUsd = fieldNumber(row["Award Amount"]);
    // PSC 설명은 발행처가 붙인 공식 분류다(예: GUIDED MISSILES). 설명이 「SEE THE STATEMENT OF WORK」여도
    // 체계 낱말은 분류에서 읽는다 — 없는 값을 지어내는 것이 아니라 원문 필드를 읽는 것.
    const { keywords, high } = detectSystemKeywords(`${description} ${psc.description}`);
    out.push({
      id: internalId,
      awardId,
      generatedInternalId,
      recipientName,
      amountUsd,
      awardingSubAgency:
        fieldText(row["Awarding Sub Agency"]).trim() || fieldText(row["Awarding Agency"]).trim(),
      contractAwardType: fieldText(row["Contract Award Type"]).trim(),
      startDate,
      endDate,
      baseObligationDate,
      description,
      pscCode: psc.code,
      pscDescription: psc.description,
      naicsCode: naics.code,
      url: usaspendingAwardUrl(generatedInternalId),
      tickers: defenseTickersOf(`${recipientName} ${description}`),
      systemKeywords: keywords,
      urgent: high || (amountUsd ?? 0) >= 250_000_000,
    });
  }
  return out;
}

/** 달러 금액을 원문 그대로의 숫자 표기로 — $276,300,000 (소수점은 있을 때만) */
export function formatUsdExact(usd: number | null): string {
  if (usd == null || !Number.isFinite(usd)) return "";
  const negative = usd < 0;
  const centsTotal = Math.round(Math.abs(usd) * 100);
  const whole = Math.floor(centsTotal / 100);
  const cents = centsTotal % 100;
  const grouped = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const text = cents > 0 ? `${grouped}.${String(cents).padStart(2, "0")}` : grouped;
  return `${negative ? "-" : ""}$${text}`;
}

function usaspendingArticleId(award: UsaspendingAward): string {
  const slug = `${award.awardId}-${award.id}`.replace(/[^A-Za-z0-9_-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
  return `usaspending-${slug}`;
}

/** USAspending 계약 한 건 → 기존 war.gov 계약 항목과 같은 모양(DodContractAward) */
export function usaspendingAwardToDodContractAward(award: UsaspendingAward): DodContractAward {
  const articleId = usaspendingArticleId(award);
  const awardDate = award.baseObligationDate || award.startDate;
  return {
    id: `${articleId}:1`,
    articleId,
    articleTitle: `USAspending.gov — ${award.awardId}`,
    articleUrl: award.url,
    publishedAt: awardDate ? `${awardDate}T00:00:00.000Z` : "",
    awardDate,
    component: award.awardingSubAgency,
    contractor: award.recipientName,
    contractorCount: award.recipientName ? 1 : 0,
    amountUsd: award.amountUsd,
    amountText: formatUsdExact(award.amountUsd),
    text: award.description,
    systemKeywords: award.systemKeywords,
    tickers: award.tickers,
    urgent: award.urgent,
    sourceKind: "usaspending",
    awardId: award.awardId,
    pscCode: award.pscCode,
  };
}

/**
 * USAspending에서 최근 새 대형 국방 계약을 읽는다.
 * 최근 30일 창이 비면 90 → 180 → 365일로 넓히고, 실제로 읽은 창을 status에 남긴다.
 * HTTP 오류·타임아웃은 다음 창으로 넘기지 않고 그 창의 실패를 그대로 돌려준다.
 */
export async function loadUsaspendingDodContracts(
  now: Date = new Date(),
): Promise<{ status: UsaspendingFeedStatus; awards: UsaspendingAward[] }> {
  const firstDays = USASPENDING_WINDOW_DAYS[0];
  let lastStatus: number | null = null;
  for (const windowDays of USASPENDING_WINDOW_DAYS) {
    const { startDate, endDate } = usaspendingWindow(now, windowDays);
    const widened = windowDays !== firstDays;
    let res: Response;
    try {
      res = await fetch(USASPENDING_SEARCH_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          "User-Agent": DOD_CONTRACTS_USER_AGENT,
        },
        body: JSON.stringify(buildUsaspendingRequest(now, windowDays)),
        cache: "no-store",
        signal: AbortSignal.timeout(USASPENDING_TIMEOUT_MS),
      });
    } catch (err) {
      return {
        status: {
          available: true,
          ok: false,
          count: 0,
          httpStatus: null,
          windowDays,
          windowStart: startDate,
          windowEnd: endDate,
          widened,
          error: errorText(err),
        },
        awards: [],
      };
    }
    lastStatus = res.status;
    if (!res.ok) {
      return {
        status: {
          available: true,
          ok: false,
          count: 0,
          httpStatus: res.status,
          windowDays,
          windowStart: startDate,
          windowEnd: endDate,
          widened,
          error: `HTTP ${res.status}`,
        },
        awards: [],
      };
    }
    let json: unknown = null;
    try {
      json = await res.json();
    } catch {
      json = null;
    }
    const awards = parseUsaspendingAwards(json);
    if (awards.length > 0) {
      return {
        status: {
          available: true,
          ok: true,
          count: awards.length,
          httpStatus: res.status,
          windowDays,
          windowStart: startDate,
          windowEnd: endDate,
          widened,
          ...(widened
            ? {
                note: `최근 ${firstDays}일 안에 조건에 맞는 신규 대형 계약이 없어 최근 ${windowDays}일 창으로 넓혀 읽었습니다.`,
              }
            : {}),
        },
        awards,
      };
    }
  }
  const widest = USASPENDING_WINDOW_DAYS[USASPENDING_WINDOW_DAYS.length - 1]!;
  const { startDate, endDate } = usaspendingWindow(now, widest);
  return {
    status: {
      available: true,
      ok: true,
      count: 0,
      httpStatus: lastStatus,
      windowDays: widest,
      windowStart: startDate,
      windowEnd: endDate,
      widened: widest !== firstDays,
      note: `최근 ${widest}일 안에 조건에 맞는 신규 대형 계약이 없습니다.`,
    },
    awards: [],
  };
}

/* ── SAM.gov 입찰 공고(선택 API 키) ───────────────────────────────────── */

export function samGovWindow(now: Date): { startDate: string; endDate: string } {
  return usaspendingWindow(now, SAM_GOV_WINDOW_DAYS);
}

/** SAM.gov는 MM/dd/yyyy 형식을 쓴다 */
function samGovDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${m[2]}/${m[3]}/${m[1]}` : iso;
}

function isDefensePscCode(code: string): boolean {
  const clean = (code ?? "").trim();
  if (!clean) return false;
  return USASPENDING_DEFENSE_PSC_CODES.some((prefix) => clean.startsWith(prefix));
}

/** SAM.gov 공고가 국방 무기·탄약·항공·함정 등 이 피드에 맞는가 — PSC 분류나 제목의 체계 낱말 */
export function isDefenseRelevantSamGovOpportunity(args: { title: string; classificationCode: string }): boolean {
  if (isDefensePscCode(args.classificationCode ?? "")) return true;
  return detectSystemKeywords(args.title ?? "").keywords.length > 0;
}

/** SAM.gov Get Opportunities 응답 → 관련 공고. 없는 값을 채우지 않고 API가 준 필드만 옮긴다 */
export function parseSamGovOpportunities(payload: unknown): SamGovOpportunity[] {
  const root = asRecord(payload);
  const rows = Array.isArray(root?.opportunitiesData) ? (root!.opportunitiesData as unknown[]) : [];
  const out: SamGovOpportunity[] = [];
  const seen = new Set<string>();
  for (const raw of rows) {
    const row = asRecord(raw);
    if (!row) continue;
    const noticeId = fieldText(row.noticeId).trim();
    const title = fieldText(row.title).replace(/\s+/g, " ").trim();
    if (!noticeId || !title) continue;
    if (seen.has(noticeId)) continue;
    const classificationCode = fieldText(row.classificationCode).trim();
    if (!isDefenseRelevantSamGovOpportunity({ title, classificationCode })) continue;
    seen.add(noticeId);
    const uiLink = fieldText(row.uiLink).trim();
    const url = /^https?:\/\//i.test(uiLink)
      ? uiLink
      : `https://sam.gov/opp/${encodeURIComponent(noticeId)}/view`;
    out.push({
      id: noticeId,
      noticeId,
      title,
      solicitationNumber: fieldText(row.solicitationNumber).trim(),
      agency: fieldText(row.fullParentPathName).trim(),
      postedDate: isoDatePart(row.postedDate),
      responseDeadline: isoDatePart(row.reponseDeadLine ?? row.responseDeadLine),
      type: fieldText(row.type).trim(),
      classificationCode,
      naicsCode: fieldText(row.naicsCode).trim(),
      url,
      tickers: defenseTickersOf(title),
      systemKeywords: detectSystemKeywords(title).keywords,
    });
  }
  return out.sort((a, b) => b.postedDate.localeCompare(a.postedDate)).slice(0, SAM_GOV_TOP_LIMIT);
}

/**
 * SAM.gov 입찰 공고(최근 14일, 미 국방부). 무료 공개 API 키가 없으면 요청조차 하지 않고
 * `{ available: false, reason: "api_key_missing", items: [] }`으로 비활성만 적는다.
 */
export async function loadSamGovOpportunities(
  now: Date = new Date(),
  apiKey: string | undefined = process.env[SAM_GOV_API_KEY_ENV],
): Promise<SamGovFeedState> {
  const key = (apiKey ?? "").trim();
  if (!key) return { available: false, ok: false, reason: "api_key_missing", count: 0, items: [] };

  const { startDate, endDate } = samGovWindow(now);
  const query = new URLSearchParams({
    api_key: key,
    limit: String(SAM_GOV_LIMIT),
    offset: "0",
    postedFrom: samGovDate(startDate),
    postedTo: samGovDate(endDate),
    organizationName: USASPENDING_AGENCY_NAME,
  });
  try {
    const res = await fetch(`${SAM_GOV_SEARCH_URL}?${query.toString()}`, {
      headers: { Accept: "application/json", "User-Agent": DOD_CONTRACTS_USER_AGENT },
      cache: "no-store",
      signal: AbortSignal.timeout(SAM_GOV_TIMEOUT_MS),
    });
    if (!res.ok) {
      return {
        available: true,
        ok: false,
        reason: "http_error",
        httpStatus: res.status,
        count: 0,
        items: [],
        windowStart: startDate,
        windowEnd: endDate,
      };
    }
    let json: unknown = null;
    try {
      json = await res.json();
    } catch {
      json = null;
    }
    if (!asRecord(json) || !Array.isArray(asRecord(json)!.opportunitiesData)) {
      return {
        available: true,
        ok: false,
        reason: "bad_payload",
        httpStatus: res.status,
        count: 0,
        items: [],
        windowStart: startDate,
        windowEnd: endDate,
      };
    }
    const items = parseSamGovOpportunities(json);
    return {
      available: true,
      ok: true,
      count: items.length,
      items,
      windowStart: startDate,
      windowEnd: endDate,
      httpStatus: res.status,
    };
  } catch (err) {
    return {
      available: true,
      ok: false,
      reason: "fetch_failed",
      count: 0,
      items: [],
      windowStart: startDate,
      windowEnd: endDate,
      note: errorText(err),
    };
  }
}

/* ── 세 출처를 한 응답으로 ────────────────────────────────────────────── */

/**
 * war.gov 일일 공고 + USAspending 조달 계약 + SAM.gov 입찰 공고를 동시에 읽는다.
 * 한 출처가 죽어도 나머지로 계속하고, 받은 것이 없으면 ok:false·빈 목록이다.
 * `items`는 두 계약 출처(war.gov·USAspending)를 합쳐 급한 것 → 금액 큰 것 순으로 세운다.
 */
export async function loadDodContractsFeed(now: Date = new Date()): Promise<DodContractsFeedPayload> {
  const fetchedAt = now.toISOString();
  const [warSettled, usaSettled, samSettled] = await Promise.allSettled([
    loadWarGovContracts(),
    loadUsaspendingDodContracts(now),
    loadSamGovOpportunities(now),
  ]);

  const war: WarGovContractsResult =
    warSettled.status === "fulfilled"
      ? warSettled.value
      : {
          rssOk: false,
          days: [],
          awards: [],
          articleStatus: "none",
          sources: [
            {
              id: "war-contracts-rss",
              name: "U.S. Department of War — Contracts RSS",
              ok: false,
              count: 0,
              url: DOD_CONTRACTS_RSS_URL,
              httpStatus: null,
              note: errorText(warSettled.reason),
            },
          ],
        };

  const usa =
    usaSettled.status === "fulfilled"
      ? usaSettled.value
      : {
          status: {
            available: true as const,
            ok: false,
            count: 0,
            httpStatus: null,
            windowDays: 0,
            windowStart: "",
            windowEnd: "",
            widened: false,
            error: errorText(usaSettled.reason),
          },
          awards: [] as UsaspendingAward[],
        };

  const samGov: SamGovFeedState =
    samSettled.status === "fulfilled"
      ? samSettled.value
      : { available: true, ok: false, reason: "fetch_failed", count: 0, items: [], note: errorText(samSettled.reason) };

  const usaspendingAwards = usa.awards.slice(0, USASPENDING_TOP_LIMIT).map(usaspendingAwardToDodContractAward);
  const sources: DodContractsSourceStatus[] = [
    ...war.sources,
    {
      id: "usaspending-awards",
      name: "USAspending.gov — DoD contract awards",
      ok: usa.status.ok,
      count: usa.status.count,
      url: USASPENDING_SEARCH_URL,
      httpStatus: usa.status.httpStatus ?? null,
      ...(usa.status.ok ? {} : { note: usa.status.error ?? "USAspending 응답 없음" }),
    },
  ];
  const items = selectTopDodAwards([...war.awards, ...usaspendingAwards], DOD_CONTRACTS_TOP_LIMIT);

  return {
    ok: war.rssOk || usa.status.ok,
    fetchedAt,
    items,
    days: war.days,
    articleStatus: war.articleStatus,
    sources,
    usaspending: usa.status,
    samGov,
    guardNote: DOD_CONTRACTS_GUARD_NOTE,
  };
}
