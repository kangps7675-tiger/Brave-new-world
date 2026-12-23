/**
 * 기업 뉴스 — 자산 카드 모달 하단용 최신 기사 3~5건. 무료 RSS만 쓴다(추가 유료 API 0원).
 *
 * 1순위 Google News RSS 검색, 결과가 모자라면 Bing News RSS로 보충한다.
 * 두 소스 모두 매체 정보가 제한적이라 기사마다 다음을 통과해야 남긴다.
 *  - rumorTabloidNoise 하드 필터 — 타블로이드·가십·루머·미확인 카더라 차단
 *  - 매체 확인 — mediaRegistry(등록 매체) · classifyMediaTier 1 · isVettedOutlet · 보완 목록
 *    (국영·정부 공보 Tier 3, 소셜·블로그·모음 서비스는 뺀다)
 *  - 투자 권유 문구가 제목에 있는 기사 제외 — 매수·매도·추천·목표가 같은 문구는 화면에 올리지 않는다
 *  - 회사 이름 토큰이나 티커가 제목·요약에 실제로 있는지 확인
 *
 * 통과한 기사가 없으면 빈 배열이다 — 화면은 「확인된 최신 기업 뉴스 없음」으로 정직하게 둔다.
 */

import { decodeEntities, stripTags } from "@/lib/warRisk/rss";
import { classifyMediaTier, extractHostname, isNonDeskHost, isVettedOutlet } from "@/lib/news/mediaTiers";
import { mediaByHost, mediaByName } from "@/lib/news/mediaRegistry";
import { isRumorTabloidNoise } from "@/lib/news/rumorTabloidNoise";
import { companySearchName } from "@/lib/secFinancials";

export type CompanyNewsProvider = "google" | "bing";
export type CompanyNewsItem = {
  id: string;
  title: string;
  source: string;
  tier: 1 | 2 | 3;
  publishedAt: string | null;
  link: string;
};

export type CompanyNewsSourceStatus = {
  id: CompanyNewsProvider;
  ok: boolean;
  count: number;
};

export type CompanyNewsResult = {
  items: CompanyNewsItem[];
  provider: "google" | "bing" | "google+bing" | null;
  sources: CompanyNewsSourceStatus[];
};

export const COMPANY_NEWS_MAX_ITEMS = 5;
/** Google 결과가 이보다 적으면 Bing으로 채운다 */
export const COMPANY_NEWS_MIN_FILL = 3;
export const COMPANY_NEWS_TIMEOUT_MS = 8_000;
export const COMPANY_NEWS_USER_AGENT = "Mozilla/5.0 (compatible; CrossCheckGlobe/1.0; +https://crosscheckglobe.com)";
export const COMPANY_NEWS_GOOGLE_BASE_URL = "https://news.google.com/rss/search";
export const COMPANY_NEWS_BING_BASE_URL = "https://www.bing.com/news/search";

/** mediaRegistry·TIER 목록에는 없지만 기업 보도가 잦은 확인 매체(보완 Tier 2) */
const COMPANY_NEWS_EXTRA_OUTLETS_RE =
  /\b(?:defense news|defense one|defense daily|defense scoop|defensescoop|inside defense|aviation week|usni news|janes|nikkei asia|marketwatch|barron'?s|politico|axios|fortune|the information|techcrunch|the verge)\b/i;

/** 제목에 투자 권유·주가 권고 문구가 보이면 기업 뉴스로 올리지 않는다 */
const COMPANY_NEWS_ADVICE_TITLE_RE =
  /\b(?:buy|sell|recommend\w*|undervalued|overvalued|price target|target price|outperform|underperform|strong buy|hold rating|accumulate|better buy)\b|매수|매도|추천|유망|저평가|고평가|목표가|투자의견|수혜주/i;

const STOP_TOKENS = new Set([
  "the",
  "and",
  "for",
  "with",
  "holdings",
  "holding",
  "group",
  "company",
  "corporation",
  "corp",
  "inc",
  "incorporated",
  "limited",
  "ltd",
  "plc",
  "class",
]);

function cleanCompanyName(ticker: string, companyName: string): string {
  const cleaned = companySearchName(companyName).trim();
  return cleaned || companyName.trim() || ticker.trim().toUpperCase();
}

/** SEC 법인명과 기사에서 부르는 이름이 다른 대표 별칭 */
const COMPANY_NEWS_ALIASES: Record<string, readonly string[]> = {
  TSM: ["TSMC"],
  GOOGL: ["Google"],
  META: ["Facebook"],
  XOM: ["ExxonMobil", "Exxon Mobil"],
  RTX: ["Raytheon"],
};

function companyAliases(ticker: string): readonly string[] {
  return COMPANY_NEWS_ALIASES[ticker.trim().toUpperCase()] ?? [];
}

export function buildGoogleCompanyNewsUrl(ticker: string, companyName: string): string {
  const name = cleanCompanyName(ticker, companyName);
  const symbol = ticker.trim().toUpperCase();
  const terms = [`"${name}"`, ...companyAliases(symbol).map((alias) => `"${alias}"`)];
  if (symbol) terms.push(symbol);
  const subject = `(${terms.join(" OR ")})`;
  const query = `${subject} (stock OR shares OR earnings OR contract OR SEC OR quarterly) when:30d`;
  return `${COMPANY_NEWS_GOOGLE_BASE_URL}?q=${encodeURIComponent(query)}&hl=en-US&gl=US&ceid=US:en`;
}

export function buildBingCompanyNewsUrl(ticker: string, companyName: string): string {
  const name = cleanCompanyName(ticker, companyName);
  const symbol = ticker.trim().toUpperCase();
  const terms = [`"${name}"`, ...companyAliases(symbol).map((alias) => `"${alias}"`)];
  if (symbol) terms.push(symbol);
  const query = `${terms.join(" OR ")} stock`;
  return `${COMPANY_NEWS_BING_BASE_URL}?q=${encodeURIComponent(query)}&format=RSS`;
}

type RawFeedItem = {
  title: string;
  link: string;
  pubDate: string;
  description: string;
  source: string | null;
};

function unwrapCdata(s: string): string {
  return s.replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, "$1");
}

function readTag(block: string, name: string): string | null {
  const m = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i").exec(block);
  return m ? unwrapCdata(m[1]!) : null;
}

/** RSS 2.0 item — Google News(`<source>`)와 Bing News(`<News:Source>`)를 모두 읽는다 */
function extractFeedItems(xml: string): RawFeedItem[] {
  const out: RawFeedItem[] = [];
  const re = /<item[\s>][\s\S]*?<\/item>/gi;
  for (let m = re.exec(xml); m; m = re.exec(xml)) {
    const block = m[0];
    const title = decodeEntities(stripTags(decodeEntities(readTag(block, "title") ?? ""))).trim();
    const link = decodeEntities((readTag(block, "link") ?? "").trim());
    if (!title || !/^https?:\/\//i.test(link)) continue;
    const description = decodeEntities(
      stripTags(decodeEntities(readTag(block, "description") ?? "")),
    ).trim();
    const sourceRaw =
      readTag(block, "News:Source") ?? readTag(block, "source") ?? "";
    const source = sourceRaw ? decodeEntities(stripTags(sourceRaw)).trim() || null : null;
    out.push({
      title,
      link,
      pubDate: (readTag(block, "pubDate") ?? "").trim(),
      description,
      source,
    });
  }
  return out;
}

/** Bing News 링크(`bing.com/news/apiclick.aspx?url=…`)에서 발행처 원문 주소를 꺼낸다 */
export function unwrapBingNewsLink(link: string): string | null {
  try {
    const url = new URL(link);
    if (!/(?:^|\.)bing\.com$/i.test(url.hostname)) return /^https?:\/\//i.test(link) ? link : null;
    const original = url.searchParams.get("url");
    if (!original || !/^https?:\/\//i.test(original)) return null;
    return original;
  } catch {
    return null;
  }
}

/** Google News 제목은 `기사 제목 - 매체명` 꼴이다 — 매체명 접미사를 떼어낸다 */
function splitGoogleTitle(title: string, source: string | null): { headline: string; outlet: string } {
  const i = title.lastIndexOf(" - ");
  if (i > 0 && title.length - i <= 60) {
    const suffix = title.slice(i + 3).trim();
    return { headline: title.slice(0, i).trim(), outlet: source || suffix };
  }
  return { headline: title, outlet: source ?? "" };
}

function companyTokens(ticker: string, companyName: string): string[] {
  const name = cleanCompanyName(ticker, companyName).toLowerCase();
  return name
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 3 && !STOP_TOKENS.has(token));
}

function mentionsCompany(
  ticker: string,
  companyName: string,
  headline: string,
  description: string,
): boolean {
  const blob = `${headline} ${description}`;
  const lower = blob.toLowerCase();
  for (const token of companyTokens(ticker, companyName)) {
    if (lower.includes(token)) return true;
  }
  for (const alias of companyAliases(ticker)) {
    const needle = alias.toLowerCase();
    if (!needle) continue;
    if (lower.includes(needle)) return true;
  }
  const symbol = ticker.trim().toUpperCase();
  if (symbol && new RegExp(`(?:^|[^A-Za-z0-9])${symbol}(?:[^A-Za-z0-9]|$)`).test(blob)) return true;
  return false;
}

export function hasCompanyNewsAdviceWording(title: string): boolean {
  return COMPANY_NEWS_ADVICE_TITLE_RE.test(title);
}

/**
 * 발행처가 확인 매체인지 판정한다. 등록 매체(mediaRegistry)·Tier 1·확인 매체(isVettedOutlet)만 통과,
 * 국영·정부 공보(Tier 3)와 소셜·블로그·모음 서비스, 모르는 매체는 뺀다.
 */
export function classifyCompanyNewsOutlet(
  outlet: string,
  link: string,
): { ok: boolean; tier: 1 | 2 | 3 } {
  const source = outlet.trim();
  if (!source) return { ok: false, tier: 2 };
  const host = extractHostname(link);
  if (host && isNonDeskHost(host)) return { ok: false, tier: 2 };
  const registered = mediaByName(source) ?? (host ? mediaByHost(host) : null);
  if (registered) {
    if (registered.tier === 3 || registered.ownership === "state" || registered.ownership === "party") {
      return { ok: false, tier: 3 };
    }
    return { ok: true, tier: registered.tier };
  }
  const tier = classifyMediaTier(source, link);
  if (tier === 3) return { ok: false, tier: 3 };
  if (tier === 1) return { ok: true, tier: 1 };
  if (COMPANY_NEWS_EXTRA_OUTLETS_RE.test(source)) return { ok: true, tier: 2 };
  if (isVettedOutlet(source, link)) return { ok: true, tier };
  return { ok: false, tier };
}

function normalizeHeadlineKey(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9가-힣]+/g, " ").trim().slice(0, 80);
}

/**
 * RSS XML → 필터를 통과한 기업 뉴스. 최신순으로 정렬하고 같은 제목은 한 번만 싣는다.
 */
export function parseCompanyNewsRss(
  provider: CompanyNewsProvider,
  xml: string,
  ticker: string,
  companyName: string,
  limit: number = COMPANY_NEWS_MAX_ITEMS,
): CompanyNewsItem[] {
  const items: CompanyNewsItem[] = [];
  const seen = new Set<string>();
  for (const raw of extractFeedItems(xml)) {
    let title = raw.title;
    let link = raw.link;
    let outlet = raw.source ?? "";
    if (provider === "google") {
      if (!/^https:\/\/news\.google\.com\//i.test(link)) continue;
      const split = splitGoogleTitle(title, raw.source);
      title = split.headline;
      outlet = split.outlet;
    } else {
      const original = unwrapBingNewsLink(link);
      if (!original) continue;
      link = original;
      if (!outlet) {
        const host = extractHostname(link);
        outlet = host || "Bing News";
      }
    }
    if (!title || !outlet) continue;
    if (hasCompanyNewsAdviceWording(title)) continue;
    if (
      isRumorTabloidNoise({
        title,
        link,
        source: outlet,
        publisher: outlet,
      })
    ) {
      continue;
    }
    const outletCheck = classifyCompanyNewsOutlet(outlet, link);
    if (!outletCheck.ok) continue;
    if (!mentionsCompany(ticker, companyName, title, raw.description)) continue;
    const published = raw.pubDate ? new Date(raw.pubDate) : null;
    const publishedAt =
      published && Number.isFinite(published.getTime()) ? published.toISOString() : null;
    if (!publishedAt) continue;
    const key = normalizeHeadlineKey(title);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    items.push({
      id: link,
      title: title.length > 220 ? `${title.slice(0, 217)}…` : title,
      source: outlet,
      tier: outletCheck.tier,
      publishedAt,
      link,
    });
  }
  items.sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""));
  return items.slice(0, limit);
}

async function fetchRss(fetchImpl: typeof fetch, url: string): Promise<string> {
  const res = await fetchImpl(url, {
    headers: {
      "User-Agent": COMPANY_NEWS_USER_AGENT,
      Accept: "application/rss+xml, application/xml;q=0.9, text/xml;q=0.8, */*;q=0.5",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(COMPANY_NEWS_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`http_${res.status}`);
  return res.text();
}

/**
 * Google News RSS → (모자라면) Bing News RSS 순으로 읽어 기업 뉴스를 모은다.
 * 두 곳 다 실패하면 예외를 던진다 — 라우트가 ok:false로 감싼다.
 */
export async function loadCompanyNews(
  ticker: string,
  companyName: string,
  options: { fetchImpl?: typeof fetch } = {},
): Promise<CompanyNewsResult> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const symbol = ticker.trim().toUpperCase();
  const sources: CompanyNewsSourceStatus[] = [];
  const collected: CompanyNewsItem[] = [];
  const seen = new Set<string>();
  const addItems = (items: CompanyNewsItem[]) => {
    for (const item of items) {
      const key = normalizeHeadlineKey(item.title);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      collected.push(item);
    }
  };

  let googleOk = false;
  try {
    const xml = await fetchRss(fetchImpl, buildGoogleCompanyNewsUrl(symbol, companyName));
    const items = parseCompanyNewsRss("google", xml, symbol, companyName);
    googleOk = true;
    addItems(items);
    sources.push({ id: "google", ok: true, count: items.length });
  } catch {
    sources.push({ id: "google", ok: false, count: 0 });
  }

  let bingOk = false;
  if (collected.length < COMPANY_NEWS_MIN_FILL) {
    try {
      const xml = await fetchRss(fetchImpl, buildBingCompanyNewsUrl(symbol, companyName));
      const items = parseCompanyNewsRss("bing", xml, symbol, companyName);
      bingOk = true;
      addItems(items);
      sources.push({ id: "bing", ok: true, count: items.length });
    } catch {
      sources.push({ id: "bing", ok: false, count: 0 });
    }
  }

  if (!googleOk && !bingOk) throw new Error("company_news_fetch_failed");

  collected.sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""));
  const items = collected.slice(0, COMPANY_NEWS_MAX_ITEMS);
  const provider = googleOk && bingOk ? "google+bing" : googleOk ? "google" : bingOk ? "bing" : null;
  return { items, provider, sources };
}
