/**
 * 기사 본문에서 인용된 외부 자료만 뽑는다 — 공식 1차 원문·기관지/싱크탱크·타 매체 보도.
 *
 * 순수 함수다. 네트워크·AI·번역 호출이 없다. HTML 문자열과 기사 주소만 본다.
 * 없는 링크를 지어내지 않는다 — 앵커에 실제로 적힌 href 와 글자만 쓴다.
 *
 * 분류 3가지 (정렬도 이 순서)
 *  - primary   [1차 원문]         정부·군·국제기구 공식 호스트(.gov·.mil·.int·.eu 등), .pdf 문서, 공식 기관 규칙
 *  - analysis  [기관지·싱크탱크]   Foreign Affairs·Foreign Policy·CSIS·CFR·RUSI·ISW·Chatham House·IISS·SIPRI 등
 *  - reporting [인용 보도]         Reuters·AP·BBC 등 언론사(화이트리스트 + 기사형 경로 휴리스틱)
 *
 * 걷어 내는 것
 *  - nav·header·footer·aside·script·style 등 페이지 틀, 같은 사이트 안 링크, 소셜 공유 단추,
 *    광고·트래킹 호스트, 홈·섹션 허브·비콘텐츠 경로
 *  - utm_* 등 추적 파라미터는 지우고, 같은 주소는 한 번만 센다. 상한 12건.
 */

import { decodeHtmlEntities } from "@/lib/htmlEntities";
import { isArticleUrl } from "@/lib/news/articleLink";
import { classifyPrimaryRecordUrl } from "@/lib/primaryRecordSource";

export type CitationKind = "primary" | "analysis" | "reporting";

export type ArticleCitation = {
  /** 정규화한 인용 주소(추적 파라미터·해시 제거) */
  url: string;
  /** www. 뗀 소문자 호스트 */
  host: string;
  kind: CitationKind;
  /** 앵커 글자(없으면 title/aria-label/alt, 그래도 없으면 호스트) */
  title: string;
  /** 링크 주변 문장 일부 — 원문 HTML 에 있던 글자만 */
  snippet?: string;
  isPdf: boolean;
};

/** 화면에 찍는 꼬리표 — UI 와 테스트가 같은 문자열을 쓴다 */
export const ARTICLE_CITATION_KIND_LABEL: Record<CitationKind, string> = {
  primary: "[1차 원문]",
  analysis: "[기관지·싱크탱크]",
  reporting: "[인용 보도]",
};

/** 표시·정렬 순서: 1차 원문 → 기관지·싱크탱크 → 인용 보도 */
export const ARTICLE_CITATION_KIND_ORDER: readonly CitationKind[] = ["primary", "analysis", "reporting"];

export const MAX_ARTICLE_CITATIONS = 12;
export const MAX_CITATION_TITLE_CHARS = 160;
export const MAX_CITATION_SNIPPET_CHARS = 180;

/** 기관지·싱크탱크 — steering update(2026-12-26): "막 포린어페어스 같은 기관지도 ㄱㅊ" */
const ANALYSIS_HOSTS: readonly string[] = [
  "foreignaffairs.com",
  "foreignpolicy.com",
  "csis.org",
  "cfr.org",
  "rusi.org",
  "understandingwar.org",
  "chathamhouse.org",
  "iiss.org",
  "brookings.edu",
  "rand.org",
  "carnegieendowment.org",
  "atlanticcouncil.org",
  "warontherocks.com",
  "thediplomat.com",
  "sipri.org",
  "ecfr.eu",
  "lowyinstitute.org",
  "jstor.org",
  "arxiv.org",
  // primaryRecordSource 가 싱크탱크로 보는 나머지 주요 기관도 같은 칸으로
  "38north.org",
  "stimson.org",
  "crisisgroup.org",
  "piie.com",
  "cnas.org",
  "nbr.org",
  "smallwarsjournal.com",
  "acleddata.com",
];

/** 언론·보도 화이트리스트 — 기사형 경로(isArticleUrl)일 때만 인용 보도로 센다 */
const REPORTING_HOSTS: readonly string[] = [
  // 국제 통신·주요 외신
  "reuters.com",
  "apnews.com",
  "afp.com",
  "bloomberg.com",
  "ft.com",
  "wsj.com",
  "bbc.com",
  "bbc.co.uk",
  "theguardian.com",
  "nytimes.com",
  "washingtonpost.com",
  "cnn.com",
  "cnbc.com",
  "nbcnews.com",
  "cbsnews.com",
  "abcnews.go.com",
  "foxnews.com",
  "npr.org",
  "politico.com",
  "politico.eu",
  "axios.com",
  "thehill.com",
  "latimes.com",
  "usatoday.com",
  "aljazeera.com",
  "news.sky.com",
  "dw.com",
  "france24.com",
  "rfi.fr",
  "euronews.com",
  "nhk.or.jp",
  "kyodonews.net",
  "scmp.com",
  "economist.com",
  "time.com",
  "newsweek.com",
  "thetimes.com",
  "telegraph.co.uk",
  "independent.co.uk",
  "newyorker.com",
  "pbs.org",
  "semafor.com",
  "thedailybeast.com",
  "vox.com",
  "propublica.org",
  "bellingcat.com",
  "occrp.org",
  "icij.org",
  "theconversation.com",
  // 국방·해사·항공 전문지
  "defensenews.com",
  "defenseone.com",
  "breakingdefense.com",
  "twz.com",
  "thedrive.com",
  "navalnews.com",
  "usni.org",
  "janes.com",
  "militarytimes.com",
  "armytimes.com",
  "stripes.com",
  "airandspaceforces.com",
  "flightglobal.com",
  "aviationweek.com",
  "maritime-executive.com",
  "gcaptain.com",
  "lloydslist.com",
  "tradewindsnews.com",
  "military.com",
  // 중동·이스라엘·이란
  "timesofisrael.com",
  "haaretz.com",
  "jpost.com",
  "arabnews.com",
  "middleeasteye.net",
  "thenationalnews.com",
  "gulfnews.com",
  "al-monitor.com",
  "iranintl.com",
  // 우크라이나·러시아
  "kyivindependent.com",
  "kyivpost.com",
  "pravda.com.ua",
  "euromaidanpress.com",
  "mil.in.ua",
  "meduza.io",
  "themoscowtimes.com",
  "tass.com",
  // 아시아·태평양
  "news.cn",
  "xinhuanet.com",
  "globaltimes.cn",
  "chinadaily.com.cn",
  "cgtn.com",
  "cna.com.tw",
  "focustaiwan.tw",
  "taipeitimes.com",
  "japantimes.co.jp",
  "asahi.com",
  "mainichi.jp",
  "yomiuri.co.jp",
  "nikkei.com",
  "hindustantimes.com",
  "thehindu.com",
  "indianexpress.com",
  "ndtv.com",
  "abc.net.au",
  "smh.com.au",
  "theage.com.au",
  // 한국
  "yonhapnews.co.kr",
  "yna.co.kr",
  "koreaherald.com",
  "koreatimes.co.kr",
  "koreajoongangdaily.joins.com",
  "hani.co.kr",
  "chosun.com",
  "donga.com",
  "joongang.co.kr",
  "mk.co.kr",
  "khan.co.kr",
  "kbs.co.kr",
  "imbc.com",
  "sbs.co.kr",
  "jtbc.co.kr",
  "ytn.co.kr",
  "news1.kr",
  "newsis.com",
  "ohmynews.com",
  // 유럽·미주·기타
  "lemonde.fr",
  "lefigaro.fr",
  "spiegel.de",
  "zeit.de",
  "faz.net",
  "welt.de",
  "nzz.ch",
  "svt.se",
  "yle.fi",
  "nrk.no",
  "dr.dk",
  "elpais.com",
  "elmundo.es",
  "corriere.it",
  "repubblica.it",
  "ansa.it",
  "irishtimes.com",
  "hurriyetdailynews.com",
  "dailysabah.com",
  "trtworld.com",
  "cbc.ca",
  "globalnews.ca",
  "ctvnews.ca",
];

/** 공식 호스트 규칙이 놓치는 국제기구·정부 간 기관 */
const EXTRA_OFFICIAL_HOSTS: readonly string[] = [
  "iea.org",
  "opec.org",
  "osce.org",
  "icrc.org",
  "unocha.org",
  "eib.org",
  "worldbank.org",
  "imf.org",
  "un.org",
  "nato.int",
  "iaea.org",
  "ukmto.org",
  "dvidshub.net",
];

/** 정부·군·국제기구 TLD — .gov·.mil·.int 는 등록이 제한되고, .eu 는 brief 가 공식 권역으로 지정 */
const OFFICIAL_TLD_SUFFIX_RE = /(?:^|\.)(?:gov|mil|int|eu)$/i;

/** 소셜 공유·동영상 플랫폼 — 인용 문서가 아니므로 통째로 뺀다 */
const SOCIAL_HOSTS: readonly string[] = [
  "x.com",
  "twitter.com",
  "t.co",
  "facebook.com",
  "fb.com",
  "linkedin.com",
  "t.me",
  "telegram.me",
  "telegram.org",
  "whatsapp.com",
  "wa.me",
  "reddit.com",
  "redd.it",
  "pinterest.com",
  "threads.net",
  "instagram.com",
  "tiktok.com",
  "youtube.com",
  "youtu.be",
  "mastodon.social",
  "bsky.app",
  "weibo.com",
  "vk.com",
  "line.me",
  "getpocket.com",
  "flipboard.com",
];

/** 광고·트래킹·공유 위젯 호스트 */
const TRACKING_HOSTS: readonly string[] = [
  "doubleclick.net",
  "googlesyndication.com",
  "googleadservices.com",
  "googletagmanager.com",
  "google-analytics.com",
  "amazon-adsystem.com",
  "taboola.com",
  "outbrain.com",
  "scorecardresearch.com",
  "criteo.com",
  "pubmatic.com",
  "adnxs.com",
  "quantserve.com",
  "chartbeat.com",
  "hotjar.com",
  "mixpanel.com",
  "segment.io",
  "sharethrough.com",
  "zergnet.com",
  "addtoany.com",
  "addthis.com",
  "sharethis.com",
  "news.google.com",
  "apple.news",
];

/** 추적 파라미터 — 지워도 문서를 가리키는 데 지장이 없는 것만 */
const TRACKING_PARAM_RE =
  /^(?:utm_[a-z0-9_-]*|fbclid|gclid|gbraid|wbraid|dclid|msclkid|yclid|mc_cid|mc_eid|igshid|mkt_tok|_hsenc|_hsmi|hsctatracking|ref|ref_src|ref_url|referrer|spm|scm|smid|s_cid|ncid|cmpid|guccounter|__twitter_impression)$/i;

/** 홈·섹션 허브·안내 페이지 — 인용 자료가 아닌 사이트 틀 경로 */
const NON_CONTENT_SEGMENTS = new Set([
  "about",
  "about-us",
  "contact",
  "contact-us",
  "privacy",
  "privacy-policy",
  "terms",
  "terms-of-service",
  "tos",
  "login",
  "signin",
  "sign-in",
  "signup",
  "sign-up",
  "subscribe",
  "newsletter",
  "careers",
  "jobs",
  "sitemap",
  "search",
  "help",
  "faq",
  "cookie-policy",
  "cookies",
  "accessibility",
  "advertise",
  "advertising",
  "legal",
  "imprint",
  "masthead",
  "staff",
  "category",
  "categories",
  "topics",
  "topic",
  "tags",
  "tag",
  "feed",
  "rss",
  "amp",
  "home",
]);
const NON_CONTENT_LEAD_SEGMENTS = new Set(["author", "authors", "profile", "profiles", "search"]);
const NON_CONTENT_LAST_SEGMENTS = new Set(["index.html", "index.htm", "index.php"]);

const NEWS_HOST_HINT_RE =
  /(?:^|\.)[a-z0-9-]*(?:news|times|post|press|daily|journal|herald|tribune|gazette|wire|report|observer|chronicle|standard|record|today|week|magazine|review|media|broadcast|telegraph|guardian|independent|examiner|dispatch|bulletin|courier|mirror|globe|mail)[a-z0-9-]*(?:\.|$)/i;

/** 속성값 안의 따옴표·`>`까지 삼키지 않는 태그 매처 */
const HTML_ATTRS = `(?:"[^"]*"|'[^']*'|[^'">])*`;
const HTML_TAG_RE = new RegExp(`<(?:"[^"]*"|'[^']*'|[^'">])*>`, "g");

/** 페이지 틀 블록 — 통째로 버린다 */
const DROP_BLOCK_TAGS = "script|style|noscript|svg|template|iframe|nav|header|footer|aside|form|button|select|textarea|dialog";
const DROP_BLOCK_RE = new RegExp(`<(${DROP_BLOCK_TAGS})\\b${HTML_ATTRS}>[\\s\\S]*?<\\/\\1>`, "gi");

const ANCHOR_RE = new RegExp(`<a\\b(${HTML_ATTRS})>([\\s\\S]*?)<\\/a>`, "gi");
const HREF_RE = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i;
const TITLE_ATTR_RE = /\btitle\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i;
const ARIA_LABEL_RE = /\baria-label\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i;
const IMG_ALT_RE = /<img\b[^>]*?\balt\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i;

const GENERIC_ANCHOR_RE =
  /^(?:here|link|this|this link|read more|read|click here|more|source|website|full report|report|paper|document|원문|여기|이곳|링크|자료|자세히|더 보기|더보기|보기)$/i;

function attrValue(attrs: string, re: RegExp): string {
  const m = re.exec(attrs);
  if (!m) return "";
  return decodeHtmlEntities(m[1] ?? m[2] ?? m[3] ?? "").trim();
}

function collapse(text: string): string {
  return (text ?? "").replace(/[\s\u00a0\u200b]+/g, " ").trim();
}

function htmlToText(fragment: string): string {
  const stripped = (fragment ?? "").replace(HTML_TAG_RE, " ");
  return collapse(decodeHtmlEntities(stripped));
}

function clipText(text: string, max: number): string {
  const value = collapse(text);
  if (value.length <= max) return value;
  return `${value.slice(0, Math.max(1, max - 1)).trimEnd()}…`;
}

function hostOf(url: URL): string {
  return url.hostname.toLowerCase().replace(/^www\./, "");
}

function hostMatches(host: string, suffixes: readonly string[]): boolean {
  for (const suffix of suffixes) {
    if (host === suffix || host.endsWith(`.${suffix}`)) return true;
  }
  return false;
}

function safeUrl(raw: string): URL | null {
  try {
    return new URL(raw);
  } catch {
    return null;
  }
}

/** 같은 사이트인지 — www 뗀 호스트 기준, co.uk·go.kr 같은 2단계 접미사는 한 단계 더 본다 */
export function siteKeyOfHost(host: string): string {
  const labels = host.toLowerCase().replace(/^www\./, "").split(".").filter(Boolean);
  if (labels.length <= 2) return labels.join(".");
  const last2 = labels.slice(-2).join(".");
  if (/^(?:co|com|org|net|gov|go|or|ac|edu|ne|mil|gob|gouv|gv)\.(?:uk|kr|jp|au|nz|cn|tw|hk|sg|in|za|br|il|tr|id|my|th|vn|ph|pk|bd|lk|ng|ke|eg|ar|mx|cl)$/.test(last2)) {
    return labels.slice(-3).join(".");
  }
  return last2;
}

function isSameSite(baseUrl: URL, target: URL): boolean {
  return siteKeyOfHost(hostOf(baseUrl)) === siteKeyOfHost(hostOf(target));
}

function isNonContentPath(url: URL): boolean {
  const segs = url.pathname
    .split("/")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (segs.length === 0) return true;
  if (segs.length === 1 && NON_CONTENT_SEGMENTS.has(segs[0]!)) return true;
  if (NON_CONTENT_LEAD_SEGMENTS.has(segs[0]!)) return true;
  if (NON_CONTENT_LAST_SEGMENTS.has(segs[segs.length - 1]!)) return true;
  return false;
}

function pathDepth(url: URL): number {
  return url.pathname.split("/").filter(Boolean).length;
}

/** 정규화한 인용 주소 — 해시·추적 파라미터를 지우고 끝 슬래시를 정리한다 */
export function normalizeCitationUrl(url: URL): { url: string; canonicalKey: string; host: string } {
  const copy = new URL(url.toString());
  const host = hostOf(copy);
  copy.hash = "";
  for (const key of [...copy.searchParams.keys()]) {
    if (TRACKING_PARAM_RE.test(key)) copy.searchParams.delete(key);
  }
  if (copy.pathname.length > 1) copy.pathname = copy.pathname.replace(/\/+$/, "") || "/";
  const sorted = [...copy.searchParams.entries()].sort(([a], [b]) => a.localeCompare(b));
  const search = sorted.length > 0 ? `?${new URLSearchParams(sorted).toString()}` : "";
  const canonicalKey = `${host}${copy.port ? `:${copy.port}` : ""}${copy.pathname}${search}`;
  copy.search = search;
  return { url: copy.toString(), canonicalKey, host };
}

/** `.pdf` 직접 문서 링크인가 */
export function isPdfUrl(url: URL): boolean {
  if (/\.pdf$/i.test(url.pathname)) return true;
  try {
    return /\.pdf$/i.test(decodeURIComponent(url.pathname));
  } catch {
    return false;
  }
}

function isOfficialHost(host: string): boolean {
  if (OFFICIAL_TLD_SUFFIX_RE.test(host)) return true;
  if (hostMatches(host, EXTRA_OFFICIAL_HOSTS)) return true;
  return classifyPrimaryRecordUrl(`https://${host}/`) != null;
}

function isAnalysisHost(host: string): boolean {
  return hostMatches(host, ANALYSIS_HOSTS);
}

function isReportingUrl(url: URL, host: string): boolean {
  const raw = url.toString();
  if (hostMatches(host, REPORTING_HOSTS)) return isArticleUrl(raw);
  return isArticleUrl(raw) && NEWS_HOST_HINT_RE.test(host);
}

/**
 * 인용 주소 하나를 분류한다. 인용 자료가 아닌 링크(홈·섹션·비콘텐츠·소셜·트래킹)는 null.
 * 우선순위: 기관지·싱크탱크 → .pdf → 공식 1차 원문 → 인용 보도.
 */
export function classifyCitationUrl(rawUrl: string | URL): { kind: CitationKind; isPdf: boolean } | null {
  const url = typeof rawUrl === "string" ? safeUrl(rawUrl) : rawUrl;
  if (!url) return null;
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = hostOf(url);
  if (!host || !host.includes(".")) return null;
  if (hostMatches(host, SOCIAL_HOSTS) || hostMatches(host, TRACKING_HOSTS)) return null;
  if (isNonContentPath(url)) return null;

  const isPdf = isPdfUrl(url);

  // Foreign Affairs·CSIS 처럼 분석 기관 호스트는 (PDF 라도) 기관지·싱크탱크 칸으로
  if (isAnalysisHost(host)) {
    if (isPdf || isArticleUrl(url.toString()) || pathDepth(url) >= 2) return { kind: "analysis", isPdf };
    return null;
  }
  // 직접 PDF 문서는 1차 원문
  if (isPdf) return { kind: "primary", isPdf: true };
  if (isOfficialHost(host)) return { kind: "primary", isPdf: false };
  if (isReportingUrl(url, host)) return { kind: "reporting", isPdf: false };
  return null;
}

/** kind 순서(primary → analysis → reporting)로 안정 정렬 */
export function sortArticleCitations(citations: readonly ArticleCitation[]): ArticleCitation[] {
  return citations
    .map((citation, index) => ({ citation, index }))
    .sort(
      (a, b) =>
        ARTICLE_CITATION_KIND_ORDER.indexOf(a.citation.kind) - ARTICLE_CITATION_KIND_ORDER.indexOf(b.citation.kind) ||
        a.index - b.index,
    )
    .map(({ citation }) => citation);
}

function longestBlock(html: string, tag: string): string | null {
  const re = new RegExp(`<${tag}\\b${HTML_ATTRS}>([\\s\\S]*?)<\\/${tag}>`, "gi");
  let best: string | null = null;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    const inner = m[1] ?? "";
    if (best === null || inner.length > best.length) best = inner;
  }
  return best;
}

/** 본문 영역 고르기 — 가장 긴 <article>, 없으면 가장 긴 <main>, 없으면 <body> 전체 */
function pickArticleRegion(cleaned: string): string {
  for (const tag of ["article", "main"]) {
    const block = longestBlock(cleaned, tag);
    // 너무 짧은 덩어리는 기사 본문이 아니라 카드 조각으로 본다
    if (block && block.length >= 120) return block;
  }
  const body = new RegExp(`<body\\b${HTML_ATTRS}>([\\s\\S]*)<\\/body>`, "i").exec(cleaned);
  return body?.[1] ?? cleaned;
}

function clipTail(text: string, max: number): string {
  if (text.length <= max) return text;
  const slice = text.slice(-max);
  const space = slice.indexOf(" ");
  return space >= 0 && space < slice.length - 1 ? slice.slice(space + 1) : slice;
}

function clipHead(text: string, max: number): string {
  if (text.length <= max) return text;
  const slice = text.slice(0, max);
  const space = slice.lastIndexOf(" ");
  return space > 0 ? slice.slice(0, space) : slice;
}

function snippetAround(region: string, matchIndex: number, matchLength: number, title: string): string | undefined {
  const before = clipTail(htmlToText(region.slice(Math.max(0, matchIndex - 320), matchIndex)), 70);
  const after = clipHead(htmlToText(region.slice(matchIndex + matchLength, matchIndex + matchLength + 320)), 70);
  const context = collapse(`${before} ${after}`);
  if (!context) return undefined;
  const combined = collapse(`${before} ${title} ${after}`);
  return clipText(combined, MAX_CITATION_SNIPPET_CHARS);
}

/**
 * 기사 HTML 에서 인용된 외부 자료를 뽑는다.
 * `baseUrl` 은 기사 자신의 주소(상대 링크 해석과 같은 사이트 제외에 쓴다).
 */
export function extractArticleCitations(
  html: string,
  baseUrl: string,
  options: { max?: number } = {},
): ArticleCitation[] {
  const source = (html ?? "").trim();
  const base = safeUrl((baseUrl ?? "").trim());
  if (!source || !base) return [];
  if (base.protocol !== "https:" && base.protocol !== "http:") return [];

  const max =
    typeof options.max === "number" && Number.isFinite(options.max)
      ? Math.max(0, Math.min(MAX_ARTICLE_CITATIONS, Math.floor(options.max)))
      : MAX_ARTICLE_CITATIONS;
  if (max === 0) return [];

  const cleaned = source.replace(/<!--[\s\S]*?-->/g, " ").replace(DROP_BLOCK_RE, " ");
  const region = pickArticleRegion(cleaned);

  const found: ArticleCitation[] = [];
  const seen = new Set<string>();
  ANCHOR_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = ANCHOR_RE.exec(region)) !== null) {
    const attrs = match[1] ?? "";
    const inner = match[2] ?? "";
    const href = attrValue(attrs, HREF_RE);
    if (!href) continue;
    if (href.startsWith("#") || /^(?:mailto|tel|javascript|data|blob):/i.test(href)) continue;

    let resolved: URL;
    try {
      resolved = new URL(href, base);
    } catch {
      continue;
    }
    if (resolved.protocol !== "https:" && resolved.protocol !== "http:") continue;
    if (resolved.username || resolved.password) continue;
    if (resolved.port && resolved.port !== "80" && resolved.port !== "443") continue;
    if (isSameSite(base, resolved)) continue;

    const classified = classifyCitationUrl(resolved);
    if (!classified) continue;

    const normalized = normalizeCitationUrl(resolved);
    if (seen.has(normalized.canonicalKey)) continue;
    seen.add(normalized.canonicalKey);

    const anchorText = htmlToText(inner);
    const labelAttr =
      attrValue(attrs, TITLE_ATTR_RE) || attrValue(attrs, ARIA_LABEL_RE) || attrValue(inner, IMG_ALT_RE);
    let title: string;
    if (anchorText && !GENERIC_ANCHOR_RE.test(anchorText)) {
      title = anchorText;
    } else {
      title = collapse(labelAttr) || anchorText || normalized.host;
    }
    title = clipText(title || normalized.host, MAX_CITATION_TITLE_CHARS);

    const snippet = snippetAround(region, match.index, match[0].length, title);
    const citation: ArticleCitation = {
      url: normalized.url,
      host: normalized.host,
      kind: classified.kind,
      title,
      isPdf: classified.isPdf,
    };
    if (snippet) citation.snippet = snippet;
    found.push(citation);
  }

  return sortArticleCitations(found).slice(0, max);
}
