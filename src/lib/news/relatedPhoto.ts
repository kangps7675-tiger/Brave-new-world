/**
 * 속보 하나에 붙일 "연관 사진" 찾기 — 이미 받아 둔 RSS 뉴스(news-stream)에서
 * 같은 사건을 다룬 기사를 골라 그 기사의 대표 사진을 쓴다.
 * 레퍼런스(매체·기사 제목·링크)가 없는 사진은 돌려주지 않는다.
 *
 * 붙는 기준은 사건 파일이 근거를 고르는 기준(`@/lib/officialDocs/strictMatch`)과 같다.
 * 사진은 글보다 먼저 눈에 들어오므로, 문턱을 낮추면 사진 한 장이 사건을 잘못 설명한다.
 *  - 범용 낱말(military·attack·report…)만 겹치는 기사는 같은 사건이 아니다.
 *  - 지명·인물·기관·구체적 사안 낱말이 3개 이상(짧은 속보는 2개) 겹쳐야 한다.
 *  - 예멘·이란·호르무즈 기사는 우크라이나 속보에 붙지 않는다(전선 불일치).
 *  - 사건 시각 앞뒤 48시간 밖의 기사는 붙지 않는다.
 *  - 로고·배너·워터마크 스톡 미리보기 주소는 사진으로 쓰지 않는다(`@/lib/news/imageUrl`).
 * 어느 하나라도 못 넘으면 `null` — 빈 사진 칸이 엉뚱한 사진보다 낫다.
 */

import { coreOverlapNeeded, coreTerms, regionMismatch, withinMatchWindow } from "@/lib/officialDocs/strictMatch";
import { isPlausibleArticleImageUrl } from "@/lib/news/imageUrl";
import type { NewsStreamItem } from "@/lib/news/types";

export type RelatedPhoto = {
  imageUrl: string;
  articleUrl: string;
  outlet: string;
  articleTitle: string;
  /** 기사 발행 시각(ms). 모르면 null — 사건 시각을 대신 쓰지 않는다 */
  articleAt: number | null;
};

/** RSS 항목의 대표 사진. 피드마다 필드 이름이 달라 imageUrl·mediaUrl·thumbnailUrl을 모두 본다. */
export function articleImageOf(item: NewsStreamItem): string | null {
  const loose = item as NewsStreamItem & { mediaUrl?: string | null; thumbnailUrl?: string | null };
  for (const raw of [item.imageUrl, loose.mediaUrl, loose.thumbnailUrl]) {
    if (!raw) continue;
    const url = raw.trim();
    if (!/^https?:\/\//i.test(url)) continue;
    if (!isPlausibleArticleImageUrl(url)) continue;
    return url;
  }
  return null;
}

/** 어느 사건 기사에나 나오는 한국어 낱말. 겹침으로 세지 않는다 */
const KOREAN_GENERIC: ReadonlySet<string> = new Set([
  "속보", "뉴스", "기자", "보도", "보도됐다", "발표", "발표했다", "관련", "대한", "에서", "으로", "에게",
  "있다", "했다", "밝혔다", "전했다", "오늘", "현지", "지난", "이번", "사건", "공격", "상황", "당국",
  "정부", "군사", "군대", "전쟁", "분석", "소식",
]);

function photoTokens(text: string): Set<string> {
  const out = new Set<string>();
  for (const raw of text.toLowerCase().split(/[^\p{L}\p{N}]+/u)) {
    if (!raw) continue;
    const isHangul = /[ㄱ-힝]/.test(raw);
    if (isHangul) {
      if (raw.length >= 2 && !KOREAN_GENERIC.has(raw)) out.add(raw);
      continue;
    }
    if (raw.length < 4) continue;
    // 영어 낱말은 공통 기준과 같은 꼴로 맞춘다(복수형 s 하나를 걷는다)
    const word = coreTerms(raw);
    for (const term of word) out.add(term);
  }
  return out;
}

/**
 * 매칭에 쓰는 핵심어 — 영어 원문 낱말(범용 불용어 제외)과 한국어 번역문 낱말을 함께 담는다.
 * 화면 언어와 무관하게 원문 영어가 들어오면(`flashMatchText`) 그쪽이 기준을 세운다.
 */
export function subjectTerms(text: string): Set<string> {
  const out = new Set<string>(coreTerms(text));
  for (const token of photoTokens(text)) out.add(token);
  return out;
}

/** 사건 시각 앞뒤 이만큼 안의 기사 사진만 같은 시기로 본다 */
export const PHOTO_WINDOW_DAYS = 2;

function articleTextOf(item: NewsStreamItem): string {
  return `${item.title} ${item.titleKo ?? ""} ${item.summary ?? ""}`;
}

function sharedTermCount(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  let shared = 0;
  for (const term of a) if (b.has(term)) shared += 1;
  return shared;
}

/**
 * 이 기사가 그 사안을 다룬 기사인가 — 전선·핵심어 기준만 본다(날짜는 부르는 쪽이 정한다).
 * 사진을 붙이기 전 마지막 관문이라 심층 보고서도 이 함수를 그대로 쓴다.
 */
export function photoSubjectMatches(subjectText: string, articleText: string): boolean {
  if (regionMismatch(subjectText, articleText)) return false;
  const subject = subjectTerms(subjectText);
  const needed = coreOverlapNeeded(subject);
  if (needed === 0) return false;
  return sharedTermCount(subject, subjectTerms(articleText)) >= needed;
}

export function findRelatedPhoto(
  event: { text: string; at: number },
  pool: readonly NewsStreamItem[],
): RelatedPhoto | null {
  if (!event.text.trim()) return null;
  const want = subjectTerms(event.text);
  const needed = coreOverlapNeeded(want);
  if (needed === 0) return null;

  let best: { shared: number; gap: number; item: NewsStreamItem } | null = null;
  for (const item of pool) {
    const image = articleImageOf(item);
    if (!image) continue;
    if (!item.link || !/^https?:\/\//i.test(item.link)) continue;
    // 사진은 사건과 같은 시기의 기사에서만 — 날짜를 모르는 기사는 같은 시기라고 말할 수 없다
    if (!withinMatchWindow(item.pubDate, event.at, PHOTO_WINDOW_DAYS)) continue;
    const text = articleTextOf(item);
    if (regionMismatch(event.text, text)) continue;
    const shared = sharedTermCount(want, subjectTerms(text));
    if (shared < needed) continue;
    const published = Date.parse(item.pubDate);
    const gap = Number.isFinite(published) ? Math.abs(published - event.at) : Number.POSITIVE_INFINITY;
    if (!best || shared > best.shared || (shared === best.shared && gap < best.gap)) {
      best = { shared, gap, item };
    }
  }
  if (!best) return null;

  const { item } = best;
  const publishedAt = Date.parse(item.pubDate);
  return {
    imageUrl: articleImageOf(item)!,
    articleUrl: item.link,
    outlet: item.publisher || item.source,
    articleTitle: item.title,
    articleAt: Number.isFinite(publishedAt) ? publishedAt : null,
  };
}
