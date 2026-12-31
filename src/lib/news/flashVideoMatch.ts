import { eventTokens, isSameEventTitles } from "@/lib/news/clusterKey";
import type { VideoNewsItem } from "@/lib/news/videoTypes";

/**
 * 속보 카드에 붙일 «관련 영상 후보» 고르기.
 *
 * 이미 받아 둔 방송 영상 메타(`/api/video-news`)의 제목을 속보 제목과 견줘서 같은 사건 같은 것만 남긴다.
 * 새 수집·번역·LLM 호출은 없다. 영상 제목과 속보 제목이 낱말로 겹친다는 뜻일 뿐이라,
 * 그 영상이 사건 현장을 찍은 것인지는 알 수 없다(화면 문구도 «후보»로 적는다).
 */

/** 속보와 영상 게시 시각이 이보다 멀면 같은 사건으로 보지 않는다 — 시작값 */
export const FLASH_VIDEO_MAX_GAP_MS = 36 * 3_600_000;
/** 한 카드에 붙이는 영상 수 상한 */
export const FLASH_VIDEO_MAX_PER_CARD = 2;

export type FlashVideoQuery = {
  /** 원문(영어) 제목이 있으면 그것, 없으면 화면 제목 */
  title: string;
  /** epoch ms */
  at: number;
};

export function pickVideosForFlash(
  query: FlashVideoQuery,
  videos: readonly VideoNewsItem[],
  max: number = FLASH_VIDEO_MAX_PER_CARD,
): VideoNewsItem[] {
  if (!videos.length || !query.title.trim()) return [];
  const flashTokens = eventTokens(query.title);
  if (flashTokens.size < 2) return [];
  const hits: Array<{ video: VideoNewsItem; gap: number }> = [];
  const seenVideo = new Set<string>();
  for (const v of videos) {
    if (seenVideo.has(v.videoId)) continue;
    const at = Date.parse(v.publishedAt);
    if (!Number.isFinite(at) || !Number.isFinite(query.at)) continue;
    const gap = Math.abs(at - query.at);
    if (gap > FLASH_VIDEO_MAX_GAP_MS) continue;
    if (!isSameEventTitles(flashTokens, eventTokens(v.title))) continue;
    seenVideo.add(v.videoId);
    hits.push({ video: v, gap });
  }
  hits.sort((a, b) => a.gap - b.gap);
  return hits.slice(0, max).map((h) => h.video);
}

/** 영상 목록 한 번 훑어서 카드 id → 후보 영상 표를 만든다. 후보가 없는 카드는 넣지 않는다. */
export function mapVideosToFlashes(
  items: ReadonlyArray<{ id: string; queryTitle: string; at: number }>,
  videos: readonly VideoNewsItem[],
): Map<string, VideoNewsItem[]> {
  const out = new Map<string, VideoNewsItem[]>();
  if (!videos.length) return out;
  for (const it of items) {
    const picked = pickVideosForFlash({ title: it.queryTitle, at: it.at }, videos);
    if (picked.length) out.set(it.id, picked);
  }
  return out;
}
