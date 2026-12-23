/**
 * 공식 원문 페이지의 본문(전문)을 그 자리에서 읽어 다듬는다.
 *
 * A4 원문 창은 지금까지 RSS 설명·연방관보 초록처럼 잘린 발췌(≤600자)만 보여 줬다.
 * 공식 HTML 원문 페이지를 합법적인 호스트 안에서만 다시 열어 본문을 최대 24,000자까지 뽑는다.
 *
 * 지키는 선
 *  - 호스트 화이트리스트: 정부·군·국제기구 도메인 판별(`officialSiteFromHost`) 또는 우리가 이미 수집하는
 *    공식 피드·목록의 호스트(officialFeeds·officialListPages)만 연다. 다른 주소로 리다이렉트되면 그 자리에서 끊는다.
 *  - IP 리터럴·localhost·사설 도메인·자격 증명이 붙은 주소·기본 포트가 아닌 주소는 거부한다(SSRF 방지).
 *  - 타임아웃 8초, HTML 최대 1.5MB, 리다이렉트 3회, 문자셋은 응답 헤더를 따른다.
 *  - PDF·Word·이미지·대용량·차단(403)·본문이 너무 짧은 페이지는 `ok:false`로 돌려보내고 화면은 기존 발췌와
 *    「원문 열기 ↗」를 그대로 보여 준다. 없는 본문을 지어내지 않는다.
 *  - 403·429는 `upstreamCooldown`에 기억해 같은 인스턴스가 막힌 사이트를 반복 호출하지 않는다.
 */

import officialFeeds from "@/data/officialFeeds.json";
import officialListPages from "@/data/officialListPages.json";
import { decodeHtmlEntities } from "@/lib/htmlEntities";
import { isKrBlockedDprkUrl } from "@/lib/dprkMedia";
import { officialSiteFromHost } from "@/lib/officialSites";
import {
  coolingDown,
  noteUpstreamFailure,
  noteUpstreamSuccess,
  upstreamKey,
} from "@/lib/upstreamCooldown";

/** 전문 상한 — 이 글자 수에서 자르고 truncated=true로 밝힌다 */
export const OFFICIAL_FULLTEXT_MAX_CHARS = 24_000;
/** HTML 원문 바이트 상한 — 넘으면 받지 않고 기존 발췌로 폴백한다 */
export const OFFICIAL_FULLTEXT_MAX_HTML_BYTES = 1_500_000;
export const OFFICIAL_FULLTEXT_TIMEOUT_MS = 8_000;
export const OFFICIAL_FULLTEXT_MAX_REDIRECTS = 3;
/** 이보다 짧은 본문은 메뉴·안내문만 걸러낸 것으로 보고 폐기한다 */
export const OFFICIAL_FULLTEXT_MIN_CHARS = 200;

const CACHE_TTL_MS = 30 * 60_000;
const FAILURE_TTL_MS = 2 * 60_000;
const CACHE_MAX_ENTRIES = 200;
/** 정부 사이트가 기본 UA를 403으로 막는 곳이 많아 `officialDocs/http.ts`와 같은 브라우저 모양 UA를 쓴다 */
const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36 VerdictGlobeBot/1.0";

type FeedRow = { url?: unknown };

function hostOf(url: unknown): string {
  try {
    return new URL(String(url ?? "")).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

/** 우리가 이미 공식 피드·목록으로 수집 중인 호스트 — `officialSiteFromHost`가 놓치는 곳(um.fi·dvidshub.net 등)을 채운다 */
function feedHostSet(): ReadonlySet<string> {
  const out = new Set<string>();
  for (const row of [...(officialFeeds as FeedRow[]), ...(officialListPages as FeedRow[])]) {
    const host = hostOf(row.url);
    if (host) out.add(host);
  }
  return out;
}

const OFFICIAL_FEED_HOSTS: ReadonlySet<string> = feedHostSet();

const IP_LITERAL = /^(?:\d{1,3}\.){3}\d{1,3}$|^\[[0-9a-f:]+\]$/i;

export type OfficialFulltextUrlReason =
  | "missing"
  | "bad-url"
  | "scheme"
  | "credentials"
  | "port"
  | "pdf"
  | "host-not-allowed"
  /** 국내 접속 차단 북한 매체 — 본문을 옮겨 싣지 않는다(`dprkMedia.ts`) */
  | "kr-blocked";

export type OfficialFulltextUrlCheck =
  | { ok: true; url: URL }
  | { ok: false; reason: OfficialFulltextUrlReason };

function hostAllowed(host: string): boolean {
  // 북한 매체는 공식 목록에 있어도 본문을 열지 않는다 — 리다이렉트로 들어와도 끊긴다(`dprkMedia.ts`)
  if (isKrBlockedDprkUrl(`https://${host}/`)) return false;
  if (officialSiteFromHost(host) !== null) return true;
  for (const allowed of OFFICIAL_FEED_HOSTS) {
    if (host === allowed || host.endsWith(`.${allowed}`)) return true;
  }
  return false;
}

/**
 * 전문을 읽어도 되는 주소인지 검사한다. 리다이렉트로 도착한 주소에도 같은 검사를 건다.
 * 돌려주는 `url`은 정규화된 URL 객체다.
 */
export function checkOfficialFulltextUrl(raw: string): OfficialFulltextUrlCheck {
  const value = (raw ?? "").trim();
  if (!value) return { ok: false, reason: "missing" };
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return { ok: false, reason: "bad-url" };
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return { ok: false, reason: "scheme" };
  if (url.username || url.password) return { ok: false, reason: "credentials" };
  if (url.port && url.port !== "80" && url.port !== "443") return { ok: false, reason: "port" };
  if (/\.pdf$/i.test(url.pathname)) return { ok: false, reason: "pdf" };
  if (isKrBlockedDprkUrl(url.toString())) return { ok: false, reason: "kr-blocked" };

  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  if (!host || !host.includes(".") || IP_LITERAL.test(host) || host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) {
    return { ok: false, reason: "host-not-allowed" };
  }
  if (!hostAllowed(host)) return { ok: false, reason: "host-not-allowed" };
  return { ok: true, url };
}

export type OfficialFulltextSuccess = {
  ok: true;
  url: string;
  finalUrl: string;
  text: string;
  chars: number;
  truncated: boolean;
};

export type OfficialFulltextFailure = {
  ok: false;
  url: string;
  reason: string;
};

export type OfficialFulltextResult = OfficialFulltextSuccess | OfficialFulltextFailure;

class FulltextError extends Error {
  readonly reason: string;
  constructor(reason: string) {
    super(reason);
    this.name = "FulltextError";
    this.reason = reason;
  }
}

function charsetOf(contentType: string): string {
  const m = contentType.match(/charset\s*=\s*["']?([a-z0-9._-]+)/i);
  return m?.[1] ?? "utf-8";
}

function decodeBytes(bytes: Uint8Array, contentType: string): string {
  const charset = charsetOf(contentType);
  try {
    return new TextDecoder(charset, { fatal: false }).decode(bytes);
  } catch {
    return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  }
}

async function readLimited(res: Response, maxBytes: number, contentType: string): Promise<string> {
  const declared = Number(res.headers.get("content-length") ?? "");
  if (Number.isFinite(declared) && declared > maxBytes) {
    await res.body?.cancel().catch(() => undefined);
    throw new FulltextError("too-large");
  }
  if (!res.body) {
    const buf = new Uint8Array(await res.arrayBuffer());
    if (buf.byteLength > maxBytes) throw new FulltextError("too-large");
    return decodeBytes(buf, contentType);
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value || value.byteLength === 0) continue;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined);
      throw new FulltextError("too-large");
    }
    chunks.push(value);
  }
  const joined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    joined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return decodeBytes(joined, contentType);
}

/** 한 줄짜리 페이지 틀 글자(메뉴·공유 단추)를 거른다 */
const CHROME_LINE =
  /^(home|menu|search|skip to (main )?content|share( on [a-z ]+)?|print|download( pdf)?|back to top|follow us( on [a-z ]+)?|contact us|en|ko)$/i;

/** 속성값 안의 따옴표·`>`까지 삼키는 태그 매처 — `data-action="a->b"` 같은 속성이 글자로 새지 않게 */
const HTML_TAG = /<("[^"]*"|'[^']*'|[^'">])*>/g;
/** 본문에서 통째로 버릴 블록(스크립트·양식·양피지 틀) */
const DROP_BLOCKS =
  /<(script|style|noscript|svg|template|iframe|nav|header|footer|aside|select|button|textarea|dialog)\b(?:"[^"]*"|'[^']*'|[^'">])*>[\s\S]*?<\/\1>/gi;
const BLOCK_TAGS = /^(p|div|li|h[1-6]|tr|section|blockquote|table|ul|ol|dt|dd|pre|article|main|hr)$/;

/** 태그를 빼고 글자만 남긴다. 문단·목록 경계는 줄바꿈으로 남긴다 */
function regionToText(html: string): string {
  const stripped = html.replace(DROP_BLOCKS, " ").replace(HTML_TAG, (tag) => {
    if (/^<\s*br\b/i.test(tag)) return "\n";
    const name = /^<\/?\s*([a-z0-9]+)/i.exec(tag)?.[1]?.toLowerCase();
    return name && BLOCK_TAGS.test(name) ? "\n" : " ";
  });
  return cleanOfficialFulltext(decodeHtmlEntities(stripped));
}

/**
 * 후보 영역을 차례로 본다. federalregister.gov의 `#fulltext_content_area`처럼 문서 본문 전용 상자가 있으면 그것을,
 * 없으면 `<article>`, `<main>`, `<body>` 순으로 고른다. 짧은 후보(200자 미만)는 메뉴 조각으로 보고 다음 후보로 넘긴다.
 */
function extractReadableRegion(html: string): string {
  const candidates: string[] = [];
  const cleaned = html.replace(/<!--[\s\S]*?-->/g, " ");

  const fulltextMarker = cleaned.match(/<div\b(?:"[^"]*"|'[^']*'|[^'">])*\bid=["']fulltext_content_area["'](?:"[^"]*"|'[^']*'|[^'">])*>/i);
  if (fulltextMarker && fulltextMarker.index != null) {
    const rest = cleaned.slice(fulltextMarker.index + fulltextMarker[0].length);
    const end = rest.search(/<\/main>/i);
    candidates.push(end >= 0 ? rest.slice(0, end) : rest);
  }
  for (const tag of ["article", "main"]) {
    const m = cleaned.match(new RegExp(`<${tag}\\b(?:"[^"]*"|'[^']*'|[^'">])*>([\\s\\S]*?)<\\/${tag}>`, "i"));
    if (m?.[1]) candidates.push(m[1]);
  }
  const body = cleaned.match(/<body\b(?:"[^"]*"|'[^']*'|[^'">])*>([\s\S]*?)<\/body>/i);
  candidates.push(body?.[1] ?? cleaned);

  for (const candidate of candidates) {
    const text = regionToText(candidate);
    if (text.length >= OFFICIAL_FULLTEXT_MIN_CHARS) return text;
  }
  return "";
}

/** 뽑은 글을 정리한다 — 줄마다 공백을 다듬고 빈 줄·틀 글자를 뺀다 */
export function cleanOfficialFulltext(text: string): string {
  return (text ?? "")
    .split("\n")
    .map((line) => line.replace(/[ \t\u00a0]+/g, " ").trim())
    .filter((line) => line.length > 0 && !CHROME_LINE.test(line))
    .join("\n");
}

/** 상한 글자 수에서 줄·문장 경계로 자른다. 잘렸으면 truncated=true */
export function clipOfficialFulltext(
  text: string,
  max = OFFICIAL_FULLTEXT_MAX_CHARS,
): { text: string; truncated: boolean } {
  const value = (text ?? "").trim();
  if (value.length <= max) return { text: value, truncated: false };
  const head = value.slice(0, max);
  let cut = head.lastIndexOf("\n");
  if (cut < max * 0.6) {
    const sentence = Math.max(head.lastIndexOf(". "), head.lastIndexOf("。"), head.lastIndexOf("? "), head.lastIndexOf("! "));
    cut = sentence >= max * 0.6 ? sentence + 1 : head.lastIndexOf(" ");
    if (cut < max * 0.6) cut = max;
  }
  return { text: head.slice(0, cut).trimEnd(), truncated: true };
}

export type OfficialFulltextExtract = { ok: true; text: string; chars: number; truncated: boolean } | { ok: false; reason: string };

/** HTML 페이지에서 본문 글만 뽑아 상한 안으로 자른다 */
export function extractOfficialFulltext(html: string): OfficialFulltextExtract {
  const source = (html ?? "").trim();
  if (!source) return { ok: false, reason: "empty-html" };
  if (/^%PDF-/i.test(source.slice(0, 5))) return { ok: false, reason: "pdf" };
  const cleaned = extractReadableRegion(source);
  if (cleaned.length < OFFICIAL_FULLTEXT_MIN_CHARS) return { ok: false, reason: "too-short" };
  const clipped = clipOfficialFulltext(cleaned);
  return { ok: true, text: clipped.text, chars: clipped.text.length, truncated: clipped.truncated };
}

export type OfficialFulltextFetchOptions = {
  fetchImpl?: typeof fetch;
};

/**
 * 공식 페이지를 열어 본문을 돌려준다. 실패는 모두 `{ ok:false, reason }`으로 돌려주고 던지지 않는다.
 * 호출측(라우트)이 결과를 캐시한다.
 */
export async function fetchOfficialFulltext(
  rawUrl: string,
  opts: OfficialFulltextFetchOptions = {},
): Promise<OfficialFulltextResult> {
  const check = checkOfficialFulltextUrl(rawUrl);
  if (!check.ok) return { ok: false, url: rawUrl, reason: check.reason };
  const startUrl = check.url.toString();
  const fetchImpl = opts.fetchImpl ?? fetch;

  const key = upstreamKey(startUrl);
  if (coolingDown(key)) return { ok: false, url: startUrl, reason: "cooldown" };

  let current = startUrl;
  try {
    for (let hop = 0; hop <= OFFICIAL_FULLTEXT_MAX_REDIRECTS; hop += 1) {
      const res = await fetchImpl(current, {
        redirect: "manual",
        cache: "no-store",
        signal: AbortSignal.timeout(OFFICIAL_FULLTEXT_TIMEOUT_MS),
        headers: {
          "User-Agent": BROWSER_UA,
          Accept: "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.1",
          "Accept-Language": "en-US,en;q=0.9",
        },
      });

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get("location");
        await res.body?.cancel().catch(() => undefined);
        if (!location) throw new FulltextError("http-redirect");
        if (hop === OFFICIAL_FULLTEXT_MAX_REDIRECTS) throw new FulltextError("too-many-redirects");
        let next: string;
        try {
          next = new URL(location, current).toString();
        } catch {
          throw new FulltextError("bad-redirect");
        }
        const nextCheck = checkOfficialFulltextUrl(next);
        if (!nextCheck.ok) throw new FulltextError("redirect-host-not-allowed");
        current = nextCheck.url.toString();
        continue;
      }

      if (!res.ok) {
        noteUpstreamFailure(key, { status: res.status });
        await res.body?.cancel().catch(() => undefined);
        throw new FulltextError(`http-${res.status}`);
      }

      const contentType = (res.headers.get("content-type") ?? "").toLowerCase();
      if (contentType && !/text\/html|application\/xhtml\+xml|text\/plain/.test(contentType)) {
        await res.body?.cancel().catch(() => undefined);
        throw new FulltextError("not-html");
      }

      const body = await readLimited(res, OFFICIAL_FULLTEXT_MAX_HTML_BYTES, contentType);
      const extracted = extractOfficialFulltext(body);
      noteUpstreamSuccess(key);
      if (!extracted.ok) return { ok: false, url: startUrl, reason: extracted.reason };
      return {
        ok: true,
        url: startUrl,
        finalUrl: current,
        text: extracted.text,
        chars: extracted.chars,
        truncated: extracted.truncated,
      };
    }
    throw new FulltextError("too-many-redirects");
  } catch (error) {
    if (error instanceof FulltextError) return { ok: false, url: startUrl, reason: error.reason };
    const name = (error as { name?: string } | null)?.name;
    if (name === "TimeoutError" || name === "AbortError") return { ok: false, url: startUrl, reason: "timeout" };
    return { ok: false, url: startUrl, reason: "fetch-failed" };
  }
}

type CacheEntry = { at: number; result: OfficialFulltextResult };
const cache = new Map<string, CacheEntry>();

function cacheGet(url: string): OfficialFulltextResult | null {
  const entry = cache.get(url);
  if (!entry) return null;
  const ttl = entry.result.ok ? CACHE_TTL_MS : FAILURE_TTL_MS;
  if (Date.now() - entry.at >= ttl) {
    cache.delete(url);
    return null;
  }
  return entry.result;
}

function cacheSet(url: string, result: OfficialFulltextResult): void {
  cache.delete(url);
  cache.set(url, { at: Date.now(), result });
  while (cache.size > CACHE_MAX_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

/** 프로세스 메모리 캐시를 거쳐 전문을 읽는다. 성공 30분·실패 2분 기억한다 */
export async function fetchOfficialFulltextCached(
  rawUrl: string,
  opts: OfficialFulltextFetchOptions = {},
): Promise<OfficialFulltextResult> {
  const check = checkOfficialFulltextUrl(rawUrl);
  if (!check.ok) return { ok: false, url: rawUrl, reason: check.reason };
  const key = check.url.toString();
  const hit = cacheGet(key);
  if (hit) return hit;
  const result = await fetchOfficialFulltext(key, opts);
  cacheSet(key, result);
  return result;
}

/** 테스트 전용 */
export function __resetOfficialFulltextCacheForTests(): void {
  cache.clear();
}
