import type { VideoNewsTopic } from "@/lib/news/videoTypes";
import type { ViewPackageId } from "@/lib/viewPackages";
import { isEconomyNewsMode } from "@/lib/news/feedCatalog";

export type VideoFeedDef = {
  channelId: string;
  name: string;
  topic: VideoNewsTopic;
};

/**
 * 동영상 뉴스 폴링 — 공신력 있는 방송·와이어만.
 * (Atom RSS, API 키 불필요. 채널 ID는 실제 feeds.videos.xml 200 응답으로 검증.)
 *
 * 반서방 충돌사 다큐/스토리는 여기 넣지 않음 — 에피소드 큐레이션(스토리)이며 폴링 대상 아님.
 */

/** 지정학 — 국제·안보 현실 뉴스 */
export const DEFENSE_VIDEO_FEEDS: VideoFeedDef[] = [
  { channelId: "UC16niRr50-MSBwiO3YDb3RA", name: "BBC News", topic: "defense" },
  { channelId: "UChqUTb7kYRX8-EiaN3XFrSQ", name: "Reuters", topic: "defense" },
  { channelId: "UC52X5wxOL_s5yw0dQk7NtgA", name: "Associated Press", topic: "defense" },
  { channelId: "UCNye-wNBqNL5ZzHSJj3l8Bg", name: "Al Jazeera English", topic: "defense" },
  { channelId: "UCknLrEdhRCp1aegoMqRaCZg", name: "DW News", topic: "defense" },
];

/** 지경학 — 시장·매크로 현실 뉴스 */
export const ECONOMY_VIDEO_FEEDS: VideoFeedDef[] = [
  { channelId: "UCIALMKvObZNtJ6AmdCLP7Lg", name: "Bloomberg Television", topic: "economy" },
  { channelId: "UCo7a6riBFJ3tkeHjvkXPn1g", name: "CNBC International", topic: "economy" },
  { channelId: "UCoUxsWakJucWg46KW5RsvPw", name: "Financial Times", topic: "economy" },
  { channelId: "UChqUTb7kYRX8-EiaN3XFrSQ", name: "Reuters", topic: "economy" },
];

/**
 * 상황실 영상 칸에 최신 업로드를 붙이는 공식 채널(2026-12-31). 채널 ID는 `intelVideos.ts`에 이미 든 공식
 * 영상의 oEmbed 작성자(`author_name`) 핸들 페이지의 RSS 링크에서 뽑았고, 피드 `<name>`이 그 기관 이름과 같은 것까지 읽어 확인했다(페이지 본문의 첫 채널 ID는 다른 채널이 잡혀 틀렸다).
 * `crinkOnly`가 true인 채널은 업로드가 넓어서 상황실 주제 낱말이 걸린 영상만 싣는다.
 * Council of the EU·European Parliament는 채널 ID를 확인하지 못해 넣지 않았다.
 */
export type OfficialVideoFeedDef = VideoFeedDef & { crinkOnly: boolean };

export const OFFICIAL_VIDEO_FEEDS: OfficialVideoFeedDef[] = [
  { channelId: "UCpuofAxlrUAgnu7QEwKQwxw", name: "Department of War", topic: "defense", crinkOnly: false },
  { channelId: "UCHlEaKbepQ_S9iIoZPKVQew", name: "NATO", topic: "defense", crinkOnly: false },
  { channelId: "UC3z9S2WXr6BRZm5bAU3DS6Q", name: "NATO News", topic: "defense", crinkOnly: false },
  { channelId: "UCJjzF7cdxa0jZv_fDE_wm4A", name: "IAEA", topic: "defense", crinkOnly: false },
  { channelId: "UC5O114-PQNYkurlTg6hekZw", name: "United Nations", topic: "defense", crinkOnly: true },
  { channelId: "UCMPaviJxybo1RTdzvYcU91A", name: "European Commission", topic: "defense", crinkOnly: true },
];

/** 상황실(중국·러시아·이란·북한과 그 주변 외교·핵·제재) 주제 낱말 — 시작값 */
export const CRINK_VIDEO_TOPIC_RE =
  /\b(china|chinese|taiwan|russia|russian|ukrain\w*|iran\w*|north korea|dprk|korean peninsula|pyongyang|nuclear|missile|sanction\w*|nato|security council|ceasefire|gaza|israel|hormuz|red sea|drone|military|defen[cs]e|cyber|enrichment|non-?proliferation|belarus|kremlin|putin|xi jinping)\b/i;

export function youtubeAtomUrl(channelId: string): string {
  return `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`;
}

export function videoTopicForPackages(packages?: ViewPackageId[]): VideoNewsTopic {
  return isEconomyNewsMode(packages ?? []) ? "economy" : "defense";
}

export function feedsForVideoTopic(topic: VideoNewsTopic): VideoFeedDef[] {
  return topic === "economy" ? ECONOMY_VIDEO_FEEDS : DEFENSE_VIDEO_FEEDS;
}
