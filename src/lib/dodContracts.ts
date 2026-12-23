/**
 * 미 국방부 일일 계약 공고 피드.
 *
 * 출처는 war.gov(옛 defense.gov) 「Contracts」 RSS다. `defense.gov` 주소는 301로 war.gov에 넘어가고,
 * 본문 페이지(`/News/Contracts/Contract/Article/...`)와 목록 HTML은 이 서버에서 Akamai 403을 돌려준다
 * (2026-12-19 라이브 확인). 그래서:
 *   - RSS(`DesktopModules/ArticleCS/RSS.ashx?ContentType=400&Site=945`)로 일자별 공고(「Contracts for Dec. 18, 2026」)를 받는다.
 *   - 최신 1~2일 공고 본문 페이지를 각각 시도해, 열리면 소단위(Army·Navy·Air Force·DLA·MDA…) 계약 문단을
 *     업체·금액·무기 체계 낱말로 나눠 뽑는다.
 *   - 본문이 막히면(403 등) 일자별 제목만 일자 레코드로 남긴다. 없는 업체·금액을 지어내지 않는다.
 */

import { decodeHtmlEntities } from "@/lib/htmlEntities";
import { defenseTickersOf } from "@/lib/officialDocs/commandFeeds";

export const DOD_CONTRACTS_RSS_URL =
  "https://www.war.gov/DesktopModules/ArticleCS/RSS.ashx?ContentType=400&Site=945&max=25";
export const DOD_CONTRACTS_PAGE_URL = "https://www.war.gov/News/Contracts/";
export const DOD_CONTRACTS_USER_AGENT = "CrossCheckGlobe/1.0 (+https://www.crosscheckglobe.com)";
export const DOD_CONTRACTS_TIMEOUT_MS = 9_000;
export const DOD_CONTRACTS_ARTICLE_LIMIT = 2;
export const DOD_CONTRACTS_TOP_LIMIT = 8;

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

/** RSS와 최신 1~2일 본문을 읽어 계약 항목을 만든다. 본문이 막히면 items는 비고 days만 남는다. */
export async function loadDodContractsFeed(now: Date = new Date()): Promise<DodContractsFeedPayload> {
  const fetchedAt = now.toISOString();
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
    return { ok: false, fetchedAt, items: [], days: [], articleStatus: "none", sources };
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

  const items = selectTopDodAwards(awards, DOD_CONTRACTS_TOP_LIMIT);
  const anyOk = articles.some((a) => a.ok);
  sources.push({
    id: "war-contracts-article",
    name: "U.S. Department of War — Contract article",
    ok: anyOk && items.length > 0,
    count: awards.length,
    url: targets[0]?.url ?? DOD_CONTRACTS_PAGE_URL,
    httpStatus: lastStatus,
    ...(anyOk
      ? {}
      : { note: "본문 기사가 자동 요청을 막아(HTTP 403 등) 일자별 계약 공고 제목만 싣습니다." }),
  });

  return {
    ok: true,
    fetchedAt,
    items,
    days,
    articleStatus: items.length > 0 ? "ok" : anyOk ? "none" : "blocked",
    sources,
  };
}
