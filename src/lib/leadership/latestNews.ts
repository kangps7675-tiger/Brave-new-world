import type { Leader } from "./types";
import { classifyHeadline, type PersonRecord } from "./attribution";

/**
 * 인물 한 명의 가장 최근 발언·동향을 이름으로 직접 찾는다.
 *
 * 지구본 속보 스트림은 분쟁 사건 중심이라 인물 칸을 채우기엔 풀이 좁다(2026-12-10 운영 확인: 제목 344건 중
 * 이름이 나온 인물은 139명 중 9명). 그래서 이름으로 뉴스를 따로 찾는다. 기간은 두지 않고 찾은 것 가운데 가장 최근 것을 쓴다.
 * 판별은 속보와 같은 classifyHeadline을 쓴다 — 제목에서 그 사람이 주어로 나온 것만 발언·동향으로 인정한다.
 */
export type SearchPlan = { q: string; hl: string; gl: string; ceid: string };

function searchUrl(plan: SearchPlan): string {
  const url = new URL("https://news.google.com/rss/search");
  url.searchParams.set("q", plan.q);
  url.searchParams.set("hl", plan.hl);
  url.searchParams.set("gl", plan.gl);
  url.searchParams.set("ceid", plan.ceid);
  return url.toString();
}

export function latestSearchUrl(leader: Leader): string {
  return searchUrl({ q: `"${leader.nameEn}"`, hl: "en-US", gl: "US", ceid: "US:en" });
}

const SAY = "says OR said OR warns OR vows OR told OR urges OR insists OR declares";
const DO = "visits OR meets OR signs OR attends OR appoints OR talks OR arrives OR hosts";

/**
 * 이름으로 찾는 검색 계획. 1차는 이름만·말했다·했다 세 갈래와 한국어 검색이다.
 * 이름만 검색하면 이 사람이 목적어인 기사가 많아 발언이 비기 쉬워서, 동사를 붙인 검색을 같이 한다.
 * 2차는 1차에서 발언이나 동향이 비었을 때만 쓴다. 기간을 1년으로 넓혀 더 오래된 것까지 찾는다.
 */
/** 한국어 검색어. 한글 이름이 흔한 나라(한국·중국·일본)는 직책·나라를 함께 넣는다 */
export function koreanQuery(leader: Leader): string {
  const name = `"${leader.nameKo}"`;
  if (leader.country === "cn") return `${name} 중국`;
  if (leader.country === "jp") return `${name} 일본`;
  if (leader.titleKo && leader.country !== "cn") return `${name} ${leader.titleKo}`;
  return name;
}

export function searchPlans(leader: Leader, tier: 1 | 2): SearchPlan[] {
  const en = (q: string): SearchPlan => ({ q, hl: "en-US", gl: "US", ceid: "US:en" });
  const name = `"${leader.nameEn}"`;
  if (tier === 1) {
    const plans = [en(name), en(`${name} (${SAY})`), en(`${name} (${DO})`)];
    // 한국어 검색은 한국 사람과 겹치는 이름이 많다(장성민, 왕이…). 중국 인사는 나라를 붙여 찾는다
    // 이름만 검색하면 같은 이름의 연예인·일반인 기사가 섞인다. 모든 나라 인사는 직책이나 나라를 붙여 찾는다
    if (leader.nameKo) plans.push({ q: koreanQuery(leader), hl: "ko", gl: "KR", ceid: "KR:ko" });
    return plans;
  }
  return [en(`${name} (${SAY}) when:365d`), en(`${name} (${DO}) when:365d`)];
}

export { searchUrl };

function decode(value: string): string {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tag(block: string, name: string): string {
  const m = new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)</${name}>`, "i").exec(block);
  return m ? decode(m[1]!) : "";
}

export type NewsHit = { title: string; url: string; source: string; at: string };

/** 구글 뉴스 RSS의 항목. 제목 끝의 「 - 매체명」은 떼어 낸다 */
export function parseNewsSearch(xml: string): NewsHit[] {
  const out: NewsHit[] = [];
  for (const m of xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)) {
    const block = m[1]!;
    const rawTitle = tag(block, "title");
    const url = tag(block, "link");
    const time = Date.parse(tag(block, "pubDate"));
    if (!rawTitle || !/^https?:\/\//.test(url) || !Number.isFinite(time)) continue;
    const source = tag(block, "source");
    const suffix = source ? ` - ${source}` : "";
    const title = suffix && rawTitle.endsWith(suffix) ? rawTitle.slice(0, -suffix.length) : rawTitle;
    out.push({ title, url, source: source || "Google News", at: new Date(time).toISOString() });
  }
  return out;
}

export type LatestRecords = { statement: PersonRecord[]; activity: PersonRecord[] };

/** 찾은 기사 중 이 사람이 주어인 발언·동향을 갈래별 최신순으로 */
export function latestRecords(hits: readonly NewsHit[], leader: Leader, perKind = 3): LatestRecords {
  const out: LatestRecords = { statement: [], activity: [] };
  const seen = new Set<string>();
  for (const hit of [...hits].sort((a, b) => Date.parse(b.at) - Date.parse(a.at))) {
    const kind = classifyHeadline(hit.title, leader);
    if (!kind || out[kind].length >= perKind || seen.has(hit.url)) continue;
    seen.add(hit.url);
    out[kind].push({ id: `search-${hit.url}`, kind, at: hit.at, source: hit.source, title: hit.title, url: hit.url });
  }
  return out;
}

/** 여러 검색에서 같은 기사가 겹쳐 들어오므로 주소로 한 번만 센다 */
export function mergeHits(lists: readonly NewsHit[][]): NewsHit[] {
  const seen = new Set<string>();
  const out: NewsHit[] = [];
  for (const hit of lists.flat()) {
    if (seen.has(hit.url)) continue;
    seen.add(hit.url);
    out.push(hit);
  }
  return out;
}

/** 화면이 인물 한 명마다 들고 있는 이름 검색 결과 */
export type LatestState = {
  state: "loading" | "ok" | "failed";
  statement: PersonRecord | null;
  activity: PersonRecord | null;
};
