import { parseFeedDate, plainText, type FeedItem } from "./feed";

/**
 * RSS가 없는 사이트용 — 최신 글 목록 페이지에서 글 주소와 제목을 읽고, 글마다 머리말(og:description 등)에서 요약을 읽는다.
 * 원문 본문은 가져오지 않는다. RSS가 주는 요약과 같은 종류의 글(공개된 요약 메타)만 쓴다.
 * 요약이 없거나 사이트 공통 군더더기이면 요약 없는 헤드라인 항목으로 남기고, 그런 글은 인용 근거로 세지 않는다.
 */
export type HtmlSource = {
  /** 최신 글 목록이 있는 페이지 */
  listUrl: string;
  /** 글 주소(href)가 맞아야 하는 정규식 소스. 경로만 쓰거나 전체 주소 어느 쪽이든 된다 */
  linkPattern: string;
  /** 한 번에 읽을 글 수(기본 6) */
  max?: number;
};

export type Listing = { url: string; title: string };

/** 「December 7, 2026」, 「7 December 2026」, 「2026-12-07」 형태의 날짜를 글에서 찾는다 */
const MONTH_NAMES = ["january","february","march","april","may","june","july","august","september","october","november","december"];

function utcDate(year: number, month: number, day: number): string {
  const t = Date.UTC(year, month, day);
  return Number.isFinite(t) ? new Date(t).toISOString() : "";
}

export function findTextDate(text: string): string {
  const us = /\b(January|February|March|April|May|June|July|August|September|October|November|December)[\s-]+0?(\d{1,2}),?[\s-]+(20\d{2})\b/i.exec(text);
  if (us) return utcDate(Number(us[3]), MONTH_NAMES.indexOf(us[1]!.toLowerCase()), Number(us[2]));
  const eu = /\b(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(20\d{2})\b/i.exec(text);
  if (eu) return utcDate(Number(eu[3]), MONTH_NAMES.indexOf(eu[2]!.toLowerCase()), Number(eu[1]));
  const iso = /\b(20\d{2})-(\d{2})-(\d{2})\b/.exec(text);
  if (iso) {
    return utcDate(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
  }
  return "";
}

/** 목록 페이지에서 패턴에 맞는 <a>를 모은다. 같은 주소는 첫 제목만 쓴다 */
export function parseListing(html: string, baseUrl: string, pattern: string): Listing[] {
  const re = new RegExp(pattern);
  const out: Listing[] = [];
  const seen = new Set<string>();
  for (const m of html.matchAll(/<a\s[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    let absolute: string;
    try {
      absolute = new URL(m[1]!, baseUrl).toString();
    } catch {
      continue;
    }
    const path = new URL(absolute).pathname;
    if (!re.test(path) && !re.test(absolute)) continue;
    const title = plainText(m[2]!);
    if (!title || title.length < 8) continue;
    if (seen.has(absolute)) continue;
    seen.add(absolute);
    out.push({ url: absolute, title });
  }
  return out;
}

function meta(html: string, key: string): string {
  const a = new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]*content=["']([^"']*)["']`, "i").exec(html);
  if (a) return plainText(a[1]!);
  const b = new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${key}["']`, "i").exec(html);
  return b ? plainText(b[1]!) : "";
}

export type ArticleMeta = { title: string; description: string; publishedAt: string };

/** 글 페이지 머리말에서 제목·요약·날짜를 읽는다 */
export function parseArticleMeta(html: string): ArticleMeta {
  const title = meta(html, "og:title") || plainText(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? "");
  const description = meta(html, "og:description") || meta(html, "description");
  const published = meta(html, "article:published_time") || meta(html, "date") || (/<time[^>]+datetime=["']([^"']+)["']/i.exec(html)?.[1] ?? "");
  return { title, description, publishedAt: parseFeedDate(published) };
}

/** 목록 항목과 글 머리말을 합쳐 FeedItem으로. 날짜는 머리말 → 제목 → 주소 순으로 찾고, 없으면 버린다(날짜 없는 글은 근거가 아니다) */
export function toFeedItem(
  source: { id: string; label: string },
  listing: Listing,
  meta: ArticleMeta | null,
): FeedItem | null {
  const at = meta?.publishedAt || findTextDate(listing.title) || findTextDate(decodeURIComponent(listing.url));
  if (!at) return null;
  const title = listing.title;
  return { id: `${source.id}-${listing.url}`, sourceId: source.id, source: source.label, title, url: listing.url, at, excerpt: meta?.description ?? "" };
}
