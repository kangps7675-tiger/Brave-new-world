/**
 * 기사 한 건의 HTML 을 받아 인용 링크를 추출한다 — AI·번역 API 호출 0건.
 * 순수 HTML 파싱 + 규칙 분류(extractArticleCitations)만 한다.
 *
 * ── SSRF / 보안 가드 ──────────────────────────────────────────────
 *  - http/https 만, 자격 증명·비기본 포트 거부
 *  - localhost·사설/루프백/링크로컬/메타데이터 IPv4·IPv6·IP 리터럴·내부 도메인(*.local, *.internal,
 *    *.home.arpa 등)·DNS 리바인딩 서비스(nip.io, sslip.io …) 거부
 *  - 리다이렉트는 직접 따라가며 매 홉 같은 검사를 건다(최대 3홉)
 *  - 전체 경로 합산 타임아웃 4.5초, HTML 최대 512KB, text/html(·application/xhtml+xml)만 파싱
 *  - robots.txt(canFetchArticle)를 확인한다 — 자동화 접근을 거부한 매체는 열지 않는다
 *  - 401·403·429 는 blocked(유료벽·봇 차단), 타임아웃·비HTML·대용량은 unavailable 로 정직하게 돌려준다
 *  - 403·429 는 upstreamCooldown 에 호스트별로 기억해 반복 호출하지 않는다(키에 네임스페이스)
 *
 * ── 캐시 ──────────────────────────────────────────────────────────
 *  - 프로세스 메모리: 성공 30분, 실패 2분, 최대 200건(LRU)
 *  - 같은 URL 동시 요청은 single-flight 로 한 번만 상류를 부른다
 *  - DB 마이그레이션 없음 — 캐시를 위해 새 테이블을 만들지 않는다
 */

import { isKrBlockedDprkUrl } from "@/lib/dprkMedia";
import { canFetchArticle } from "@/lib/news/robotsTxt";
import { SITE_URL } from "@/lib/siteUrl";
import {
  coolingDown,
  noteUpstreamFailure,
  noteUpstreamSuccess,
} from "@/lib/upstreamCooldown";
import { extractArticleCitations, type ArticleCitation } from "@/lib/citations/extractArticleCitations";

export const ARTICLE_CITATIONS_TIMEOUT_MS = 4_500;
export const ARTICLE_CITATIONS_MAX_HTML_BYTES = 512 * 1024;
export const ARTICLE_CITATIONS_MAX_REDIRECTS = 3;
export const ARTICLE_CITATIONS_CACHE_TTL_MS = 30 * 60_000;
export const ARTICLE_CITATIONS_FAILURE_TTL_MS = 2 * 60_000;
const CACHE_MAX_ENTRIES = 200;

/** 정직한 User-Agent — 우리가 누구인지 밝히고 연락처 URL 을 남긴다 */
export const ARTICLE_CITATIONS_USER_AGENT = `CrossCheckGlobeBot/1.0 (+${SITE_URL}; article citation reader)`;

export type ArticleCitationUrlReason =
  | "missing"
  | "bad-url"
  | "scheme"
  | "credentials"
  | "port"
  | "ip-literal"
  | "private-host"
  | "blocked-host";

export type ArticleCitationUrlCheck =
  | { ok: true; url: URL }
  | { ok: false; reason: ArticleCitationUrlReason };

const IPV4_LITERAL_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/;
const IPV6_LITERAL_RE = /^\[[0-9a-f:.]+\]$/i;
/** 내부·로컬 전용으로만 쓰이는 이름 */
const PRIVATE_HOST_SUFFIXES: readonly string[] = [
  "localhost",
  "local",
  "localdomain",
  "internal",
  "intranet",
  "corp",
  "home",
  "home.arpa",
  "lan",
  "private",
  "test",
  "example",
  "invalid",
];
/** 공인 DNS 처럼 보이지만 임의 IP(흔히 127.0.0.1)로 풀리게 해 주는 리바인딩 서비스 */
const REBINDING_SUFFIXES: readonly string[] = ["nip.io", "sslip.io", "xip.io", "localtest.me", "lvh.me", "local.gd"];

function hostMatches(host: string, suffixes: readonly string[]): boolean {
  for (const suffix of suffixes) {
    if (host === suffix || host.endsWith(`.${suffix}`)) return true;
  }
  return false;
}

/**
 * 기사 인용 추출기가 열어도 되는 주소인지 검사한다. 리다이렉트로 도착한 주소에도 같은 검사를 건다.
 */
export function checkArticleCitationUrl(raw: string): ArticleCitationUrlCheck {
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

  const host = url.hostname.toLowerCase();
  const bare = host.replace(/^www\./, "");

  // IP 리터럴은 공인·사설을 가리지 않고 거부한다(WHATWG URL 이 10진수·16진수 IPv4 도 점 표기로 바꿔 준다)
  if (IPV4_LITERAL_RE.test(bare) || IPV6_LITERAL_RE.test(host) || host.includes(":")) {
    return { ok: false, reason: "ip-literal" };
  }
  if (!bare || !bare.includes(".") || bare === "localhost" || hostMatches(bare, PRIVATE_HOST_SUFFIXES)) {
    return { ok: false, reason: "private-host" };
  }
  if (hostMatches(bare, REBINDING_SUFFIXES)) return { ok: false, reason: "private-host" };
  // 국내 접속 차단 북한 매체는 본문을 열지 않는다(`dprkMedia.ts`)
  if (isKrBlockedDprkUrl(`${url.protocol}//${host}/`)) return { ok: false, reason: "blocked-host" };

  return { ok: true, url };
}

export type ArticleCitationsStatus = "ok" | "blocked" | "unavailable";

export type ArticleCitationsResult = {
  status: ArticleCitationsStatus;
  url: string;
  finalUrl?: string;
  citations: ArticleCitation[];
  /** blocked/unavailable 인 이유(기계 판독용) */
  reason?: string;
};

export type FetchArticleCitationsOptions = {
  fetchImpl?: typeof fetch;
  /** robots.txt 확인 — 기본 true. 단위 테스트에서만 false 로 끈다 */
  respectRobots?: boolean;
  timeoutMs?: number;
};

class ArticleCitationsFetchError extends Error {
  readonly reason: string;
  constructor(reason: string) {
    super(reason);
    this.name = "ArticleCitationsFetchError";
    this.reason = reason;
  }
}

function isHtmlContentType(contentType: string): boolean {
  const ct = contentType.trim().toLowerCase();
  return /^text\/html(?:\s*;|$)/.test(ct) || /^application\/xhtml\+xml(?:\s*;|$)/.test(ct);
}

function charsetOf(contentType: string): string {
  const m = contentType.match(/charset\s*=\s*["']?([a-z0-9._-]+)/i);
  return m?.[1] ?? "utf-8";
}

function decodeBytes(bytes: Uint8Array, contentType: string): string {
  try {
    return new TextDecoder(charsetOf(contentType), { fatal: false }).decode(bytes);
  } catch {
    return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  }
}

async function readLimitedText(res: Response, maxBytes: number, contentType: string): Promise<string> {
  const declared = Number(res.headers.get("content-length") ?? "");
  if (Number.isFinite(declared) && declared > maxBytes) {
    await res.body?.cancel().catch(() => undefined);
    throw new ArticleCitationsFetchError("too-large");
  }
  if (!res.body) {
    const buf = new Uint8Array(await res.arrayBuffer());
    if (buf.byteLength > maxBytes) throw new ArticleCitationsFetchError("too-large");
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
      throw new ArticleCitationsFetchError("too-large");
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

/** upstreamCooldown 키 — 다른 기능의 호스트 쿨다운과 섞이지 않게 네임스페이스를 붙인다 */
function cooldownKey(startUrl: string): string {
  try {
    return `article-citations:${new URL(startUrl).host.toLowerCase()}`;
  } catch {
    return `article-citations:${startUrl.slice(0, 80)}`;
  }
}

/**
 * 기사 HTML 을 받아 인용 링크를 돌려준다. 실패는 모두 status 로 돌려주고 던지지 않는다.
 * 호출측(라우트)이 캐시·레이트리밋을 씌운다.
 */
export async function fetchArticleCitations(
  rawUrl: string,
  opts: FetchArticleCitationsOptions = {},
): Promise<ArticleCitationsResult> {
  const check = checkArticleCitationUrl(rawUrl);
  if (!check.ok) return { status: "blocked", url: rawUrl, citations: [], reason: check.reason };
  const startUrl = check.url.toString();
  const fetchImpl = opts.fetchImpl ?? fetch;
  const timeoutMs = opts.timeoutMs ?? ARTICLE_CITATIONS_TIMEOUT_MS;
  const respectRobots = opts.respectRobots !== false;

  const key = cooldownKey(startUrl);
  const cooling = coolingDown(key);
  if (cooling) {
    const blocked = cooling.status === 401 || cooling.status === 403 || cooling.status === 429;
    return {
      status: blocked ? "blocked" : "unavailable",
      url: startUrl,
      citations: [],
      reason: "cooldown",
    };
  }

  if (respectRobots) {
    let allowed = true;
    try {
      allowed = await canFetchArticle(startUrl, ARTICLE_CITATIONS_USER_AGENT);
    } catch {
      allowed = false;
    }
    if (!allowed) {
      return { status: "blocked", url: startUrl, citations: [], reason: "robots-disallowed" };
    }
  }

  let current = check.url;
  const deadline = Date.now() + timeoutMs;
  try {
    for (let hop = 0; hop <= ARTICLE_CITATIONS_MAX_REDIRECTS; hop += 1) {
      const remaining = deadline - Date.now();
      if (remaining <= 0) {
        return { status: "unavailable", url: startUrl, finalUrl: current.toString(), citations: [], reason: "timeout" };
      }
      const res = await fetchImpl(current.toString(), {
        redirect: "manual",
        cache: "no-store",
        signal: AbortSignal.timeout(remaining),
        headers: {
          "User-Agent": ARTICLE_CITATIONS_USER_AGENT,
          Accept: "text/html,application/xhtml+xml;q=0.9",
          "Accept-Language": "en-US,en;q=0.9,ko;q=0.8",
        },
      });

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get("location");
        await res.body?.cancel().catch(() => undefined);
        if (!location) {
          return { status: "unavailable", url: startUrl, finalUrl: current.toString(), citations: [], reason: "http-redirect" };
        }
        if (hop === ARTICLE_CITATIONS_MAX_REDIRECTS) {
          return { status: "unavailable", url: startUrl, citations: [], reason: "too-many-redirects" };
        }
        let nextUrl: URL;
        try {
          nextUrl = new URL(location, current.toString());
        } catch {
          return { status: "unavailable", url: startUrl, citations: [], reason: "bad-redirect" };
        }
        const nextCheck = checkArticleCitationUrl(nextUrl.toString());
        if (!nextCheck.ok) {
          return { status: "blocked", url: startUrl, citations: [], reason: "redirect-host-blocked" };
        }
        if (respectRobots && nextCheck.url.origin !== current.origin) {
          const allowed = await canFetchArticle(nextCheck.url.toString(), ARTICLE_CITATIONS_USER_AGENT).catch(() => false);
          if (!allowed) {
            return { status: "blocked", url: startUrl, citations: [], reason: "robots-disallowed" };
          }
        }
        current = nextCheck.url;
        continue;
      }

      if (!res.ok) {
        await res.body?.cancel().catch(() => undefined);
        noteUpstreamFailure(key, { status: res.status });
        const blocked = res.status === 401 || res.status === 403 || res.status === 429;
        return {
          status: blocked ? "blocked" : "unavailable",
          url: startUrl,
          finalUrl: current.toString(),
          citations: [],
          reason: `http-${res.status}`,
        };
      }

      const contentType = res.headers.get("content-type") ?? "";
      if (!isHtmlContentType(contentType)) {
        await res.body?.cancel().catch(() => undefined);
        return { status: "unavailable", url: startUrl, finalUrl: current.toString(), citations: [], reason: "not-html" };
      }

      const html = await readLimitedText(res, ARTICLE_CITATIONS_MAX_HTML_BYTES, contentType);
      noteUpstreamSuccess(key);
      const citations = extractArticleCitations(html, current.toString());
      return { status: "ok", url: startUrl, finalUrl: current.toString(), citations };
    }
    return { status: "unavailable", url: startUrl, citations: [], reason: "too-many-redirects" };
  } catch (error) {
    if (error instanceof ArticleCitationsFetchError) {
      return { status: "unavailable", url: startUrl, finalUrl: current.toString(), citations: [], reason: error.reason };
    }
    const name = (error as { name?: string } | null)?.name;
    if (name === "TimeoutError" || name === "AbortError") {
      return { status: "unavailable", url: startUrl, finalUrl: current.toString(), citations: [], reason: "timeout" };
    }
    noteUpstreamFailure(key, { kind: "network" });
    return { status: "unavailable", url: startUrl, finalUrl: current.toString(), citations: [], reason: "fetch-failed" };
  }
}

type CacheEntry = { at: number; result: ArticleCitationsResult };
const cache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<ArticleCitationsResult>>();

function cacheGet(url: string): ArticleCitationsResult | null {
  const entry = cache.get(url);
  if (!entry) return null;
  const ttl = entry.result.status === "ok" ? ARTICLE_CITATIONS_CACHE_TTL_MS : ARTICLE_CITATIONS_FAILURE_TTL_MS;
  if (Date.now() - entry.at >= ttl) {
    cache.delete(url);
    return null;
  }
  return entry.result;
}

function cacheSet(url: string, result: ArticleCitationsResult): void {
  cache.delete(url);
  cache.set(url, { at: Date.now(), result });
  while (cache.size > CACHE_MAX_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

/**
 * 프로세스 메모리 캐시 + single-flight 를 거쳐 인용 링크를 읽는다.
 * 같은 URL 이 동시에 들어오면 상류 요청 하나를 함께 쓴다.
 */
export async function fetchArticleCitationsCached(
  rawUrl: string,
  opts: FetchArticleCitationsOptions = {},
): Promise<ArticleCitationsResult> {
  const check = checkArticleCitationUrl(rawUrl);
  if (!check.ok) return { status: "blocked", url: rawUrl, citations: [], reason: check.reason };
  const key = check.url.toString();

  const hit = cacheGet(key);
  if (hit) return hit;

  const pending = inflight.get(key);
  if (pending) return pending;

  const task = fetchArticleCitations(key, opts)
    .then((result) => {
      cacheSet(key, result);
      return result;
    })
    .finally(() => {
      inflight.delete(key);
    });
  inflight.set(key, task);
  return task;
}

/** 테스트 전용 */
export function __resetArticleCitationsCacheForTests(): void {
  cache.clear();
  inflight.clear();
}
