import { eventTokens, isSameEventTitles } from "@/lib/news/clusterKey";
import { THINKTANK_VIDEO_FEEDS, thinkTankKeyForOrg } from "@/lib/news/videoFeedCatalog";
import type { VideoNewsItem } from "@/lib/news/videoTypes";

/**
 * 싱크탱크 글·연례 보고서 옆에 붙일 «같은 기관 채널의 영상» 고르기.
 * 기관이 확인된 글에만 붙이고(`thinkTankKeyForOrg`), 그 기관 채널의 영상만 고른다.
 * 글 제목과 낱말이 겹치는 영상이 있으면 그것을 먼저 «글과 비슷한 영상»으로, 없으면 «최신 영상»으로 밝혀 붙인다.
 * 어느 쪽이든 그 영상이 이 글·보고서를 해설하는지는 알 수 없다. 화면 문구도 그렇게 적는다.
 */

/** 글과 영상 게시 시각이 이보다 멀면 «글과 비슷한 영상»으로 보지 않는다 — 시작값 */
export const THINKTANK_VIDEO_MATCH_WINDOW_MS = 120 * 86_400_000;
/** «최신 영상»으로 붙일 때 이보다 오래된 영상은 붙이지 않는다 — 시작값 */
export const THINKTANK_VIDEO_LATEST_MAX_AGE_MS = 90 * 86_400_000;
export const THINKTANK_VIDEO_MAX = 2;

export type ThinkTankVideoPick = {
  videos: VideoNewsItem[];
  /** similar = 제목이 글과 비슷한 영상, latest = 같은 기관 채널의 최신 영상 */
  kind: "similar" | "latest";
};

export function pickThinkTankVideos(
  query: { org: string | null | undefined; title?: string | null; at?: number | null },
  pool: readonly VideoNewsItem[],
  nowMs: number = Date.now(),
): ThinkTankVideoPick | null {
  const key = thinkTankKeyForOrg(query.org);
  if (!key || !pool.length) return null;
  const channelName = THINKTANK_VIDEO_FEEDS.find((f) => f.key === key)?.name;
  if (!channelName) return null;
  const own = pool.filter((v) => v.source === channelName);
  if (!own.length) return null;

  const title = (query.title ?? "").trim();
  const tokens = title ? eventTokens(title) : null;
  const at = typeof query.at === "number" && Number.isFinite(query.at) ? query.at : null;
  if (tokens && tokens.size >= 2 && at !== null) {
    const similar = own
      .filter((v) => {
        const t = Date.parse(v.publishedAt);
        return (
          Number.isFinite(t) &&
          Math.abs(t - at) <= THINKTANK_VIDEO_MATCH_WINDOW_MS &&
          isSameEventTitles(tokens, eventTokens(v.title))
        );
      })
      .sort((a, b) => Math.abs(Date.parse(a.publishedAt) - at) - Math.abs(Date.parse(b.publishedAt) - at))
      .slice(0, THINKTANK_VIDEO_MAX);
    if (similar.length) return { videos: similar, kind: "similar" };
  }

  const latest = own
    .filter((v) => {
      const t = Date.parse(v.publishedAt);
      return Number.isFinite(t) && nowMs - t <= THINKTANK_VIDEO_LATEST_MAX_AGE_MS && nowMs - t >= -86_400_000;
    })
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
    .slice(0, THINKTANK_VIDEO_MAX);
  return latest.length ? { videos: latest, kind: "latest" } : null;
}
