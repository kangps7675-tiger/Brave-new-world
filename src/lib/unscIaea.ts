/**
 * UN 안보리·IAEA 공식 발표 피드.
 *
 *  - UN: press.un.org 「UN Meetings Coverage and Press Releases」 RSS. 항목 10건 중 안보리 회의록·결의 보도자료
 *    (`/scNNNNN.doc.htm`)와 안보리에서 한 사무총장 발언만 고른다.
 *  - IAEA: iaea.org 「News」·「Top News」 RSS. 핵시설·사찰·우크라이나(자포리자)·이란·북한 억제 관련 항목만 고른다.
 *    (2026-12-19 라이브 확인: 세 피드 모두 200. IAEA 개별 기사 HTML은 Cloudflare 403이라 피드가 준 글만 쓴다.)
 *
 * 피드가 준 제목·설명(리드 문단)만 싣고, 없는 본문을 지어내지 않는다. 한 피드가 죽으면 나머지로 답한다.
 */

import { decodeHtmlEntities } from "@/lib/htmlEntities";

export const UN_PRESS_RSS_URL = "https://press.un.org/en/rss.xml";
export const IAEA_NEWS_RSS_URL = "https://www.iaea.org/feeds/news";
export const IAEA_TOP_NEWS_RSS_URL = "https://www.iaea.org/feeds/topnews";
export const UNSC_IAEA_USER_AGENT = "CrossCheckGlobe/1.0 (+https://www.crosscheckglobe.com)";
export const UNSC_IAEA_TIMEOUT_MS = 9_000;
export const UNSC_IAEA_MAX_UNSC = 6;
export const UNSC_IAEA_MAX_IAEA = 8;

export type UnscIaeaKind = "unsc" | "iaea";

export type UnscIaeaItem = {
  id: string;
  kind: UnscIaeaKind;
  docNumber: string;
  title: string;
  /** 피드 설명(리드 문단). 없으면 빈 문자열 */
  summary: string;
  /** A4 원문 발췌로 쓸 글. 지금은 summary와 같다 */
  excerpt: string;
  url: string;
  publishedAt: string;
  /** IAEA RSS의 category (Press Release·News Story 등). UN은 빈 문자열 */
  category: string;
  tags: string[];
  urgent: boolean;
};

export type UnscIaeaSourceStatus = {
  id: string;
  name: string;
  ok: boolean;
  count: number;
  url: string;
  httpStatus?: number | null;
  note?: string;
};

export type UnscIaeaFeedPayload = {
  ok: boolean;
  fetchedAt: string;
  items: UnscIaeaItem[];
  sources: UnscIaeaSourceStatus[];
};

const MONTHS: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};

function cleanText(value: string): string {
  return decodeHtmlEntities(
    (value ?? "")
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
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

function rawXmlTag(block: string, tag: string): string {
  const m = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i").exec(block);
  return m ? (m[1] ?? "").trim() : "";
}

/** UN·IAEA RSS의 여러 날짜 표기를 UTC ISO로 옮긴다 */
export function parseFeedDate(raw: string): string {
  const s = (raw ?? "").replace(/\s+/g, " ").trim();
  if (!s) return "";
  // IAEA Top News: "26-12-18 10:57" (비엔나 현지 시각으로 본다)
  const short = /^(\d{2})-(\d{2})-(\d{2})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(s);
  if (short) {
    const [, yy, mm, dd, hh, mi, ss] = short;
    const ms = Date.parse(`20${yy}-${mm}-${dd}T${hh!.padStart(2, "0")}:${mi}:${ss ?? "00"}+01:00`);
    return Number.isFinite(ms) ? new Date(ms).toISOString() : "";
  }
  // IAEA News: "Fri, 18 Dec 26 10:57:15 +0100"
  const rfc2 = /(\d{1,2})\s+([A-Za-z]{3})\s+(\d{2})\s+(\d{2}):(\d{2})(?::(\d{2}))?\s+([+-]\d{4})/.exec(s);
  if (rfc2) {
    const [, dd, mon, yy, hh, mi, ss, tz] = rfc2;
    const month = MONTHS[mon!.toLowerCase()];
    if (month != null) {
      const iso = `20${yy}-${String(month + 1).padStart(2, "0")}-${dd!.padStart(2, "0")}T${hh}:${mi}:${ss ?? "00"}${tz!.slice(0, 3)}:${tz!.slice(3)}`;
      const ms = Date.parse(iso);
      if (Number.isFinite(ms)) return new Date(ms).toISOString();
    }
  }
  const ms = Date.parse(s);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : "";
}

type TagRule = { tag: string; re: RegExp };

const UNSC_TAG_RULES: readonly TagRule[] = [
  { tag: "ceasefire", re: /cease[- ]?fire|\btruce\b/i },
  { tag: "sanctions", re: /\bsanctions?\b|arms embargo|\bembargo\b/i },
  { tag: "nuclear", re: /\bnuclear\b|\biaea\b|\batomic\b|weapons? of mass destruction|non-?proliferation/i },
  { tag: "emergency", re: /\bemergency\b|\burgent\b/i },
  { tag: "resolution", re: /\bresolution\s+\d{3,4}\b|adopting resolution/i },
  { tag: "peacekeeping", re: /peacekeep|peacekeeper|\bunifil\b|\bmonusco\b|stabilization mission|mandate/i },
  { tag: "attack", re: /\battack\b|\bstrikes?\b|\bkilled\b|\bdeadly\b|shelling|bombard/i },
  { tag: "iran", re: /\biran(?:ian)?\b/i },
  { tag: "dprk", re: /\bdprk\b|north korea/i },
  { tag: "ukraine", re: /\bukrain/i },
];

const UNSC_URGENT_TAGS = new Set(["ceasefire", "sanctions", "nuclear", "emergency", "attack"]);

export function unscTags(text: string): string[] {
  const out: string[] = [];
  for (const rule of UNSC_TAG_RULES) {
    if (rule.re.test(text) && !out.includes(rule.tag)) out.push(rule.tag);
  }
  return out;
}

/** press.un.org RSS → 안보리 보도자료·안보리 발언만 */
export function parseUnPressRss(xml: string): UnscIaeaItem[] {
  const out: UnscIaeaItem[] = [];
  for (const m of (xml ?? "").matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)) {
    const block = m[1] ?? "";
    const title = xmlTag(block, "title");
    const link = xmlTag(block, "link");
    const summary = xmlTag(block, "description");
    const pubDate = xmlTag(block, "pubDate");
    if (!title || !link) continue;
    if (!/^https:\/\/press\.un\.org\/en\//i.test(link)) continue;
    const scLink = /\/sc(\d+)\.doc\.htm/i.exec(link);
    const isSecurityCouncil = Boolean(scLink) || /\bsecurity council\b/i.test(title);
    if (!isSecurityCouncil) continue;
    const fileBase = /\/([a-z]{2,6}\d{4,8})\.doc\.htm/i.exec(link)?.[1];
    const docNumber = scLink ? `SC${scLink[1]}` : (fileBase ?? title.slice(0, 24)).toUpperCase();
    const publishedAt = parseFeedDate(pubDate) || `${link.match(/\/(\d{4})\//)?.[1] ?? "1970"}-01-01T00:00:00.000Z`;
    const tags = unscTags(`${title} ${summary}`);
    out.push({
      id: `unsc:${docNumber}`,
      kind: "unsc",
      docNumber,
      title,
      summary,
      excerpt: summary,
      url: link,
      publishedAt,
      category: "",
      tags,
      urgent: tags.some((t) => UNSC_URGENT_TAGS.has(t)),
    });
  }
  return out;
}

// 일상적인 안전 점검 보도(「IAEA Safety Mission Sees Progress…」)는 넣지 않고, 핵시설 피격·사찰·확산 우려만 고른다.
const IAEA_RELEVANCE_RE =
  /\b(?:zaporizh\w*|ukrain(?:e|ian)|iran(?:ian)?|dprk|north korea|non-?proliferation|enrichment|director general statement|\bupdate\s+\d+|attack(?:s|ed)?|strikes?|shelling|drones?|off-site power|radioactive release|nuclear accident|nuclear emergency|safeguards?\s+(?:verification|implementation|report)|verification activities)\b/i;

const IAEA_TAG_RULES: readonly TagRule[] = [
  { tag: "zaporizhzhia", re: /zaporizh/i },
  { tag: "ukraine", re: /ukrain/i },
  { tag: "safeguards", re: /safeguard|verification|non-?proliferation|enrichment/i },
  { tag: "iran", re: /\biran(?:ian)?\b/i },
  { tag: "dprk", re: /\bdprk\b|north korea/i },
  { tag: "nuclear facility", re: /nuclear (?:power ?plant|facilit(?:y|ies)|reactor)|off-site power|radioactive release/i },
  { tag: "attack", re: /\battack(?:s|ed)?\b|\bstrikes?\b|shelling|\bdrones?\b|\bdamage\b|emergency|accident/i },
  { tag: "director-general statement", re: /director general statement|\bupdate\s+\d+/i },
];

const IAEA_URGENT_TAGS = new Set(["zaporizhzhia", "safeguards", "iran", "dprk", "attack"]);

export function iaeaTags(text: string): { tags: string[]; urgent: boolean } {
  const tags: string[] = [];
  for (const rule of IAEA_TAG_RULES) {
    if (rule.re.test(text) && !tags.includes(rule.tag)) tags.push(rule.tag);
  }
  return { tags, urgent: tags.some((t) => IAEA_URGENT_TAGS.has(t)) };
}

function normalizeIaeaUrl(url: string): string {
  return url
    .replace(/^http:\/\//i, "https://")
    .replace(/^https:\/\/www\.iaea\.org/i, "https://www.iaea.org")
    .replace(/[?#].*$/, "")
    .replace(/\/+$/, "");
}

/** IAEA News / Top News RSS → 핵시설·사찰·확산 관련 항목만 */
export function parseIaeaRss(xml: string, feed: "news" | "topnews" = "news"): UnscIaeaItem[] {
  const out: UnscIaeaItem[] = [];
  for (const m of (xml ?? "").matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)) {
    const block = m[1] ?? "";
    const title = xmlTag(block, "title");
    const linkRaw = xmlTag(block, "link");
    const description = xmlTag(block, "description");
    const category = xmlTag(block, "category");
    const rawDate = rawXmlTag(block, "pubDate");
    const guid = xmlTag(block, "guid");
    if (!title || !linkRaw) continue;
    if (!/^https?:\/\/(?:www\.)?iaea\.org\//i.test(linkRaw)) continue;
    const url = normalizeIaeaUrl(linkRaw);
    const text = `${title} ${description}`;
    if (!IAEA_RELEVANCE_RE.test(text)) continue;
    const slug = /\/(?:news|pressreleases)\/([a-z0-9-]+)/i.exec(url)?.[1] ?? "";
    const guidDigits = /\/(\d+)$/.exec(guid)?.[1] ?? "";
    const docNumber = (guidDigits || slug || title.slice(0, 24)).toUpperCase().slice(0, 48);
    if (!docNumber) continue;
    const publishedAt = parseFeedDate(rawDate);
    const { tags, urgent } = iaeaTags(text);
    out.push({
      id: `iaea:${docNumber}`,
      kind: "iaea",
      docNumber,
      title,
      summary: description,
      excerpt: description,
      url,
      publishedAt,
      category: category || (feed === "topnews" ? "Top News" : ""),
      tags,
      urgent,
    });
  }
  return out;
}

function dedupeItems(items: readonly UnscIaeaItem[]): UnscIaeaItem[] {
  const byUrl = new Map<string, UnscIaeaItem>();
  for (const item of items) {
    const key = item.kind === "iaea" ? normalizeIaeaUrl(item.url) : item.url;
    const prev = byUrl.get(key);
    if (!prev) {
      byUrl.set(key, item);
      continue;
    }
    // 설명이 더 실린 쪽을 남긴다
    if (!prev.summary && item.summary) byUrl.set(key, { ...item, category: prev.category || item.category });
  }
  return [...byUrl.values()];
}

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : String(err ?? "unknown");
}

async function fetchFeed(url: string): Promise<{ ok: boolean; status: number | null; text: string; error?: string }> {
  try {
    const res = await fetch(url, {
      headers: { Accept: "application/rss+xml, application/xml, text/xml", "User-Agent": UNSC_IAEA_USER_AGENT },
      cache: "no-store",
      signal: AbortSignal.timeout(UNSC_IAEA_TIMEOUT_MS),
    });
    const text = await res.text();
    if (!res.ok) return { ok: false, status: res.status, text: "", error: `HTTP ${res.status}` };
    return { ok: true, status: res.status, text };
  } catch (err) {
    return { ok: false, status: null, text: "", error: errorText(err) };
  }
}

/** UN 보도자료 RSS와 IAEA News·Top News RSS를 함께 읽는다. 피드 하나가 죽으면 나머지로 답한다. */
export async function loadUnscIaeaFeed(now: Date = new Date()): Promise<UnscIaeaFeedPayload> {
  const fetchedAt = now.toISOString();
  const specs: ReadonlyArray<{
    id: string;
    name: string;
    url: string;
    parse: (xml: string) => UnscIaeaItem[];
  }> = [
    { id: "un-press", name: "UN Meetings Coverage · Press Releases RSS", url: UN_PRESS_RSS_URL, parse: parseUnPressRss },
    { id: "iaea-news", name: "IAEA News RSS", url: IAEA_NEWS_RSS_URL, parse: (xml) => parseIaeaRss(xml, "news") },
    { id: "iaea-topnews", name: "IAEA Top News RSS", url: IAEA_TOP_NEWS_RSS_URL, parse: (xml) => parseIaeaRss(xml, "topnews") },
  ];
  const results = await Promise.all(specs.map((spec) => fetchFeed(spec.url)));
  const sources: UnscIaeaSourceStatus[] = [];
  const collected: UnscIaeaItem[] = [];
  let anyOk = false;
  results.forEach((res, i) => {
    const spec = specs[i]!;
    if (!res.ok) {
      sources.push({
        id: spec.id,
        name: spec.name,
        ok: false,
        count: 0,
        url: spec.url,
        httpStatus: res.status,
        note: res.error,
      });
      return;
    }
    anyOk = true;
    const parsed = spec.parse(res.text);
    collected.push(...parsed);
    sources.push({ id: spec.id, name: spec.name, ok: true, count: parsed.length, url: spec.url, httpStatus: res.status });
  });

  const unique = dedupeItems(collected).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  const unsc = unique.filter((i) => i.kind === "unsc").slice(0, UNSC_IAEA_MAX_UNSC);
  // 우크라이나 상황 「Update NNN」은 최신 2건만 남기고 사찰·이란·북한 항목에 자리를 내준다
  const iaeaAll = unique.filter((i) => i.kind === "iaea");
  const iaeaTrimmed: UnscIaeaItem[] = [];
  let updates = 0;
  for (const item of iaeaAll) {
    if (/^\s*update\s+\d+/i.test(item.title)) {
      updates += 1;
      if (updates > 2) continue;
    }
    iaeaTrimmed.push(item);
  }
  const iaea = iaeaTrimmed.slice(0, UNSC_IAEA_MAX_IAEA);
  const items = [...unsc, ...iaea].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  return { ok: anyOk, fetchedAt, items, sources };
}
