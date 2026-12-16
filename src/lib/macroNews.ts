import type { AnnouncementEvent, AnnouncementKind } from "@/lib/announcementCalendar";
import type { NewsStreamItem } from "@/lib/news/types";

/**
 * 매크로 리포트의 «관련 소식» — 지금 소식 창(live pool)에서 그 일정 종류에 맞는 기사만 고른다.
 *
 * 제목·요약·본문을 보고 종류마다 정해 둔 말이 있어야 고른다. 맞는 기사가 없으면 빈 배열이고,
 * 화면은 «0건»이라고 적는다 — 기사를 지어내지 않는다.
 */

const KIND_NEWS_PATTERNS: Record<AnnouncementKind, RegExp[]> = {
  fomc: [
    /\bfed\b/i,
    /\bfomc\b/i,
    /\bfederal reserve\b/i,
    /\bpowell\b/i,
    /\brate (?:cut|hike|increase|decrease|decision)\b/i,
    /연준|파월|연방준비|기준금리|금리 인상|금리 인하/,
  ],
  cpi: [/\bcpi\b/i, /\binflation\b/i, /\bconsumer prices?\b/i, /인플레이션|소비자물가|물가/],
  nfp: [
    /\bnonfarm\b/i,
    /\bnon-farm\b/i,
    /\bpayrolls?\b/i,
    /\bunemployment rate\b/i,
    /\bjobs report\b/i,
    /\bemployment situation\b/i,
    /고용보고서|비농업|실업률|고용지표/,
  ],
  pce: [/\bpce\b/i, /\bpersonal consumption expenditures?\b/i, /개인소비지출|PCE/],
  ecb: [/\becb\b/i, /\beuropean central bank\b/i, /\blagarde\b/i, /유럽중앙은행|라가르드/],
  boj: [/\bboj\b/i, /\bbank of japan\b/i, /\bueda\b/i, /일본은행|우에다/],
  opec: [/\bopec\+?\b/i, /\bcrude oil\b/i, /\boil production\b/i, /OPEC|원유|석유/],
};

function newsText(item: NewsStreamItem): string {
  return [item.title, item.titleKo ?? "", item.summary ?? "", item.bodyKo ?? ""].join(" ");
}

/** 일정 종류와 맞는 소식을 최신순으로 최대 limit건 */
export function selectMacroNews(
  event: Pick<AnnouncementEvent, "kind">,
  news: readonly NewsStreamItem[],
  limit = 3,
): NewsStreamItem[] {
  const patterns = KIND_NEWS_PATTERNS[event.kind];
  const seen = new Set<string>();
  const matched: NewsStreamItem[] = [];
  for (const item of news) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    if (!patterns.some((re) => re.test(newsText(item)))) continue;
    matched.push(item);
  }
  matched.sort((a, b) => (Date.parse(b.pubDate) || 0) - (Date.parse(a.pubDate) || 0));
  return matched.slice(0, limit);
}

/** `/api/news-stream` 응답 중 리포트가 쓰는 네 묶음 — hero·flashHeroes는 더 넓은 HeroBreakingItem이지만 이 모양으로도 충분하다 */
export type NewsStreamPoolPayload = {
  hero?: NewsStreamItem | null;
  flashHeroes?: readonly NewsStreamItem[];
  verified?: readonly NewsStreamItem[];
  stateMedia?: readonly NewsStreamItem[];
};

/** `/api/news-stream` 응답 → 소식 창과 같은 순서의 한 줄 목록 */
export function flattenNewsStreamPayload(
  payload: NewsStreamPoolPayload | null | undefined,
): NewsStreamItem[] {
  if (!payload) return [];
  return [
    ...(payload.hero ? [payload.hero] : []),
    ...(payload.flashHeroes ?? []),
    ...(payload.verified ?? []),
    ...(payload.stateMedia ?? []),
  ];
}

/** ISO 시각 → 「12.17 09:30」 같은 짧은 표시. 시각이 없으면 빈 문자열 */
export function formatNewsTimestamp(iso: string | null | undefined, lang: "ko" | "en"): string {
  if (!iso) return "";
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "";
  const d = new Date(ts);
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mi = String(d.getUTCMinutes()).padStart(2, "0");
  return lang === "en" ? `${mm}.${dd} ${hh}:${mi} UTC` : `${mm}.${dd} ${hh}:${mi} UTC`;
}
