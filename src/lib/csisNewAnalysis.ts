import { ANNUAL_REPORTS } from "@/data/annualReports";
import { parseRssXml } from "@/lib/news/rssParser";
import { safeHttpUrl } from "@/lib/safeHttpUrl";

/**
 * CSIS 새 분석 글 탐지 — 구글 뉴스 RSS가 주는 제목·링크·시각만 쓴다.
 *
 * CSIS 사이트는 자동 접근을 막아(기사 페이지 403) 글의 유형(보고서·논평·브리프)을 서버가 읽지 못한다.
 * 그래서 여기서 잡은 글은 모두 「유형 미확인」이다. 보고서인지는 예약 작업이 PDF 표지로 확인하고,
 * 노트를 쓰면 `ANNUAL_REPORTS`로 올라가 이 목록에서 빠진다. 본문·표지·요약은 싣지 않는다.
 */

export const CSIS_ANALYSIS_QUERY = "site:csis.org/analysis when:21d";
export const CSIS_ANALYSIS_FEED_URL = `https://news.google.com/rss/search?q=${encodeURIComponent(CSIS_ANALYSIS_QUERY)}&hl=en-US&gl=US&ceid=US:en`;

/** 화면에 싣는 최대 건수(시작값) */
export const CSIS_NEW_ANALYSIS_MAX = 20;
/** 이 기간 안에 게시된 글만 싣는다(시작값) */
export const CSIS_NEW_ANALYSIS_MAX_AGE_DAYS = 21;

export type CsisNewAnalysisItem = {
  title: string;
  /** 구글 뉴스 중계 주소. CSIS 원문 주소가 아니다 */
  link: string;
  /** 게시 시각(ISO) */
  publishedAt: string;
};

/** 제목 끝의 「 - CSIS | Center for Strategic and International Studies」 꼬리를 뗀다 */
export function stripCsisTitleTail(title: string): string {
  return title.replace(/\s+[-–|]\s+CSIS\b.*$/i, "").trim();
}

/** 제목 비교용 — 소문자, 글자·숫자만 */
export function normalizeTitle(title: string): string {
  return title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}

/** 이미 노트가 있는 보고서의 제목(정규화) */
export function knownReportTitleKeys(): string[] {
  return ANNUAL_REPORTS.map((r) => normalizeTitle(r.titleEn)).filter((k) => k.length >= 12);
}

function isKnownReport(titleKey: string, knownKeys: readonly string[]): boolean {
  return knownKeys.some((k) => titleKey === k || titleKey.includes(k) || k.includes(titleKey));
}

export function parseCsisNewAnalysis(
  xml: string,
  options: { nowMs?: number; knownTitleKeys?: readonly string[] } = {},
): CsisNewAnalysisItem[] {
  const nowMs = options.nowMs ?? Date.now();
  const known = options.knownTitleKeys ?? knownReportTitleKeys();
  const maxAgeMs = CSIS_NEW_ANALYSIS_MAX_AGE_DAYS * 86_400_000;
  const seen = new Set<string>();
  const out: CsisNewAnalysisItem[] = [];
  for (const raw of parseRssXml(xml)) {
    // 발행처가 CSIS가 아닌 글(다른 매체가 site: 검색에 걸린 경우)은 버린다
    const publisher = `${raw.publisher ?? ""} ${raw.publisherUrl ?? ""}`;
    if (!/csis/i.test(publisher)) continue;
    const title = stripCsisTitleTail(raw.title);
    const link = safeHttpUrl(raw.link);
    const at = Date.parse(raw.pubDate);
    if (!title || !link || !Number.isFinite(at)) continue;
    if (at > nowMs + 3_600_000 || at < nowMs - maxAgeMs) continue;
    const key = normalizeTitle(title);
    if (!key || seen.has(key) || isKnownReport(key, known)) continue;
    seen.add(key);
    out.push({ title, link, publishedAt: new Date(at).toISOString() });
  }
  return out
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
    .slice(0, CSIS_NEW_ANALYSIS_MAX);
}
