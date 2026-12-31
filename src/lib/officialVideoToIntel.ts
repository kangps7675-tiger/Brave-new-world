import type { IntelVideo } from "@/data/intelVideos";
import type { VideoNewsItem } from "@/lib/news/videoTypes";

/** 상황실 영상 칸에 붙이는 최신 공식 영상 상한 — 시작값 */
export const LIVE_OFFICIAL_VIDEO_MAX = 12;
/** 이보다 오래된 업로드는 «최신»으로 보이지 않게 뺀다(일) — 시작값 */
export const LIVE_OFFICIAL_VIDEO_MAX_AGE_DAYS = 45;

/**
 * 공식 채널 최신 업로드(`/api/official-videos`)를 상황실 영상 카드 모양(`IntelVideo`)으로 바꾼다.
 * 상황실 카드에는 자동으로 잇지 않으므로 `situationCards`는 비어 있다. 영상 칸에만 모여 보인다.
 */
export function officialVideoToIntel(v: VideoNewsItem): IntelVideo {
  const date = v.publishedAt.slice(0, 10);
  return {
    id: `live:${v.videoId}`,
    kind: "youtube",
    title: { ko: v.title, en: v.title },
    org: v.source,
    date,
    license: "공식 채널 YouTube · 클릭하면 youtube-nocookie 임베드로 재생, 우리 서버에 저장하지 않음",
    credit: `${v.source} · YouTube`,
    sourceUrl: v.link,
    youtubeId: v.videoId,
    posterUrl: v.thumbnailUrl,
    situationCards: [],
    espionageCards: [],
    note: {
      ko: `${v.source} 공식 채널의 최신 업로드입니다. 상황실 카드에는 자동으로 연결하지 않았고, 제목은 원문 그대로입니다.`,
      en: `Latest upload from the ${v.source} official channel. Not auto-linked to any situation-room card; title as published.`,
    },
    verifiedAt: date,
  };
}

/** 정적 영상에 이미 있는 유튜브 영상과 너무 오래된 업로드는 빼고 최신순으로 상한까지 */
export function pickLiveOfficialVideos(
  items: readonly VideoNewsItem[],
  staticVideos: readonly IntelVideo[],
  nowMs: number = Date.now(),
): IntelVideo[] {
  const have = new Set(staticVideos.map((v) => v.youtubeId).filter((x): x is string => Boolean(x)));
  const maxAgeMs = LIVE_OFFICIAL_VIDEO_MAX_AGE_DAYS * 86_400_000;
  const seen = new Set<string>();
  const fresh: VideoNewsItem[] = [];
  for (const it of items) {
    if (have.has(it.videoId) || seen.has(it.videoId)) continue;
    const at = Date.parse(it.publishedAt);
    if (!Number.isFinite(at) || nowMs - at > maxAgeMs) continue;
    seen.add(it.videoId);
    fresh.push(it);
  }
  fresh.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  return fresh.slice(0, LIVE_OFFICIAL_VIDEO_MAX).map(officialVideoToIntel);
}
