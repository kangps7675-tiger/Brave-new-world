import type { Leader } from "./types";
import { classifyHeadline, type PersonRecord } from "./attribution";

/**
 * 인물 한 명의 최근 발언·동향을 이름으로 직접 찾는다.
 *
 * 지구본 속보 스트림은 분쟁 사건 중심이라 인물 칸을 채우기엔 풀이 좁다(2026-12-10 운영 확인: 제목 344건 중
 * 이름이 나온 인물은 139명 중 9명). 그래서 이름으로 뉴스를 따로 찾는다. 기간은 두지 않고 찾은 것 가운데 최근 것부터 쓴다.
 * 판별은 속보와 같은 classifyHeadline을 쓴다 — 제목에서 그 사람이 주어로 나온 것만 발언·동향으로 인정한다.
 *
 * 2026-12-11: 한 건씩만 보여 주면 화면이 비어 보여서, 갈래마다 여러 건을 최신순으로 모은다.
 * 검색도 이름 하나만 던지지 않고 말한 동사·행동 동사·외교·안보 낱말과 한국어 검색을 함께 돌린다.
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

/** 갈래마다 화면에 싣는 최대 건수. 서버 응답과 패널이 같은 값을 쓴다 */
export const MAX_RECORDS_PER_KIND = 6;

const SAY =
  "says OR said OR told OR warns OR warned OR vows OR declares OR announces OR urges OR insists OR \"in a statement\"";
const DO = "visits OR visited OR meets OR met OR signs OR signed OR appoints OR attends OR arrives OR hosts OR summit OR talks";
/** 발언·행동 어느 쪽으로도 갈릴 수 있는 낱말. 말한 자리(연설·기자회견)와 안보 의제를 함께 넓힌다 */
const TALK = "speech OR remarks OR statement OR \"news conference\" OR interview OR address OR sanctions OR ceasefire OR military";

/**
 * 이름으로 찾는 검색 계획. 1차는 이름만·말했다·했다·연설과 안보 의제, 그리고 한국어 두 갈래다.
 * 이름만 검색하면 이 사람이 목적어인 기사가 많아 발언이 비기 쉬워서, 동사를 붙인 검색을 같이 한다.
 * 2차는 1차에서 발언이나 동향이 모자랄 때만 쓴다. 기간을 1년으로 넓혀 더 오래된 것까지 찾는다.
 */
/** 한국어 검색어. 한글 이름이 흔한 나라(한국·중국·일본)는 직책·나라를 함께 넣는다 */
export function koreanQuery(leader: Leader): string {
  const name = `"${leader.nameKo}"`;
  if (leader.country === "cn") return `${name} 중국`;
  if (leader.country === "jp") return `${name} 일본`;
  if (leader.titleKo) return `${name} ${leader.titleKo}`;
  return name;
}

export function searchPlans(leader: Leader, tier: 1 | 2): SearchPlan[] {
  const en = (q: string): SearchPlan => ({ q, hl: "en-US", gl: "US", ceid: "US:en" });
  const ko = (q: string): SearchPlan => ({ q, hl: "ko", gl: "KR", ceid: "KR:ko" });
  const name = `"${leader.nameEn}"`;
  const since = tier === 2 ? " when:365d" : "";
  if (tier === 1) {
    const plans = [en(name), en(`${name} (${SAY})`), en(`${name} (${DO})`), en(`${name} (${TALK})`)];
    // 한국어 검색은 한국 사람과 겹치는 이름이 많다(장성민, 왕이…). 모든 나라 인사는 직책이나 나라를 붙여 찾는다
    if (leader.nameKo) {
      plans.push(ko(koreanQuery(leader)));
      plans.push(ko(`${koreanQuery(leader)} (발언 OR 회담 OR 방문 OR 성명 OR 기자회견)`));
    }
    return plans;
  }
  return [
    en(`${name} (${SAY})${since}`),
    en(`${name} (${DO})${since}`),
    ...(leader.nameKo ? [ko(`${koreanQuery(leader)} (발언 OR 회담 OR 방문 OR 성명)${since}`)] : []),
  ];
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
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tag(block: string, name: string): string {
  const m = new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)</${name}>`, "i").exec(block);
  return m ? decode(m[1]!) : "";
}

export type NewsHit = { title: string; url: string; source: string; at: string; summary?: string };

/**
 * 구글 뉴스 RSS의 설명 칸은 보통 제목 링크 목록이라 기사 요약이 없다.
 * 다른 피드처럼 실제 발췌가 들어오면 제목·매체명을 걷어 내고 남는 문장만 요약으로 쓴다.
 * 남는 것이 없으면 비워 둔다 — 제목을 요약으로 다시 쓰지 않는다.
 */
function summaryOf(raw: string, title: string, source: string): string {
  if (!raw) return "";
  // 여러 기사를 묶은 목록 설명은 첫 기사만 남아 오해를 부른다. 이스케이프된 태그도 같은 뜻이다
  if (/(<ol|<li|&lt;ol|&lt;li)/i.test(raw)) return "";
  let text = decode(raw);
  for (const part of [title, source]) {
    if (part) text = text.split(part).join(" ");
  }
  text = text.replace(/\s+/g, " ").trim();
  return text.length >= 40 ? text : "";
}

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
    const summary = summaryOf(tag(block, "description"), title, source);
    out.push({ title, url, source: source || "Google News", at: new Date(time).toISOString(), ...(summary ? { summary } : {}) });
  }
  return out;
}

export type LatestRecords = { statement: PersonRecord[]; activity: PersonRecord[] };

/** 찾은 기사 중 이 사람이 주어인 발언·동향을 갈래별 최신순으로 */
export function latestRecords(hits: readonly NewsHit[], leader: Leader, perKind = MAX_RECORDS_PER_KIND): LatestRecords {
  const out: LatestRecords = { statement: [], activity: [] };
  const seen = new Set<string>();
  // 같은 사건을 여러 매체가 같은 제목으로 쓴 경우가 있어 제목으로도 한 번만 센다
  for (const hit of [...hits].sort((a, b) => Date.parse(b.at) - Date.parse(a.at))) {
    const kind = classifyHeadline(hit.title, leader);
    const key = titleKey(hit.title) || hit.url;
    if (!kind || out[kind].length >= perKind || seen.has(key)) continue;
    seen.add(key);
    out[kind].push({
      id: `search-${hit.url}`,
      kind,
      at: hit.at,
      source: hit.source,
      title: hit.title,
      url: hit.url,
      ...(hit.summary ? { summary: hit.summary } : {}),
    });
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

/** 같은 기사인지 가리는 열쇠. 매체마다 붙는 머리표([속보], 【단신】)와 문장부호를 걷어 낸다 */
export function titleKey(title: string): string {
  return title
    .normalize("NFKC")
    .toLowerCase()
    .replace(/^\s*[\[【(（][^\]】)）]{0,12}[\]】)）]\s*/, "")
    .replace(/[^0-9a-z가-힣]+/g, "")
    .slice(0, 44);
}

/**
 * 이름 검색 결과와 속보·공식문서에서 잡힌 기록을 한 줄기로 합친다.
 * 같은 기사가 양쪽에 있으면 요약이 붙은 쪽을 남긴다. 날짜 최신순, 갈래마다 `limit`건까지.
 */
export function mergeRecords(primary: readonly PersonRecord[], secondary: readonly PersonRecord[], limit = MAX_RECORDS_PER_KIND): PersonRecord[] {
  const byKey = new Map<string, PersonRecord>();
  for (const row of [...primary, ...secondary]) {
    const key = titleKey(row.title) || row.url;
    const before = byKey.get(key);
    if (!before) {
      byKey.set(key, row);
      continue;
    }
    if (!before.summary && row.summary) byKey.set(key, { ...row });
  }
  return [...byKey.values()]
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, Math.max(0, limit));
}

/** 화면이 인물 한 명마다 들고 있는 이름 검색 결과 */
export type LatestState = {
  state: "loading" | "ok" | "failed";
  /** 하위 호환: 목록의 첫 건 */
  statement: PersonRecord | null;
  activity: PersonRecord | null;
  /** 최근 발언·동향 목록(최신순). 예전 응답에는 없을 수 있다 */
  statements?: PersonRecord[];
  activities?: PersonRecord[];
  /** 어디까지 찾았는가 — 1차(이름·동사·한국어) / 2차(1년 범위로 확대) */
  searched?: 1 | 2;
};

/** 예전 응답(목록 없이 한 건만)도 같은 모양으로 읽는다 */
export function statementsOf(latest: LatestState | null | undefined): PersonRecord[] {
  if (!latest) return [];
  if (latest.statements?.length) return latest.statements;
  return latest.statement ? [latest.statement] : [];
}

export function activitiesOf(latest: LatestState | null | undefined): PersonRecord[] {
  if (!latest) return [];
  if (latest.activities?.length) return latest.activities;
  return latest.activity ? [latest.activity] : [];
}
