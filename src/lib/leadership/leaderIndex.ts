import { LEADERS } from "@/data/leadership";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { Leader } from "./types";
import { buildLeaderIndex, leadersInText, type LeaderHit } from "./trends";

/**
 * 화면 여러 곳이 같은 전체 인물을 다시 훑지 않도록 색인을 한 번만 만든다.
 * 하단 뉴스 창과 우측 속보 데스크가 카드마다 이 색인을 쓴다.
 */
export const LEADER_INDEX = buildLeaderIndex(LEADERS);

/** 속보 제목·출처 한 줄에서 이름이 잡힌 인물. 카드 뱃지용이라 최대 두 명만 돌려준다 */
export function leadersInNewsText(text: string, limit = 2): LeaderHit[] {
  return leadersInText(text, LEADER_INDEX, limit);
}

/** 인물 칸이 바로 열리는 주소 */
export function leaderPanelHref(leaderId: string): string {
  return `/leadership?leader=${encodeURIComponent(leaderId)}`;
}

/** 속보 한 건에서 이름을 찾는 데 필요한 것만 받는다 */
type NewsLike = {
  id: string;
  title: string;
  titleKo?: string | null;
  source: string;
  link: string;
  pubDate: string;
};

export type LeaderNewsRow<T extends NewsLike> = { item: T; leaders: Leader[] };

/**
 * 속보 목록에서 조직도 인물의 이름이 제목에 나온 것만 추린다.
 *
 * 전문가 페이지의 규칙과 같게 제목과 출처만 본다. 본문까지 보면 제목에 없는 이름이 걸려
 * 그 사람과 무관해 보이는 속보가 붙는다. 순서는 최신순이고, 같은 링크는 한 번만 센다.
 */
export function peopleNewsFrom<T extends NewsLike>(
  items: readonly T[],
  lang: LabelLanguage,
  max = Number.POSITIVE_INFINITY,
): LeaderNewsRow<T>[] {
  const seen = new Set<string>();
  const rows: LeaderNewsRow<T>[] = [];
  for (const item of items) {
    if (!item.link || seen.has(item.link)) continue;
    const title = (lang === "en" ? item.title : item.titleKo || item.title) ?? item.title;
    const leaders = leadersInNewsText(`${title} ${item.source}`).map((hit) => hit.leader);
    if (leaders.length === 0) continue;
    seen.add(item.link);
    rows.push({ item, leaders });
  }
  rows.sort((a, b) => (Date.parse(b.item.pubDate) || 0) - (Date.parse(a.item.pubDate) || 0));
  return Number.isFinite(max) ? rows.slice(0, max) : rows;
}
