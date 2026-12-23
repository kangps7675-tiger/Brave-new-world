import type { FeedItem } from "@/lib/deepReport/feed";
import { LEADER_INDEX } from "./leaderIndex";
import { countriesInTitle, isLeadershipReport } from "./reportRelevance";
import type { ReportRow } from "./reportParse";
import { leadersInText } from "./trends";

/**
 * 연구기관(싱크탱크) 글 가운데 나라의 인사·지휘부·정부 조직을 다룬 것만 동향 보고서로 올린다.
 * CRS와 같은 판별 틀이되, 연구기관은 요약(RSS)이 이미 있어 상세 호출이 필요 없다.
 *
 *  1) 제목에 추적하는 나라 이름이나 조직도의 인물 이름이 있어야 후보다.
 *  2) 제목+요약에서 인사·지휘부 낱말이 서로 다른 것으로 둘 이상 나와야 남긴다.
 *
 * 연구기관 글은 분석·논평이 섞여 있어 CRS와 같은 무게로 보이지 않게 `origin: "think-tank"`로 표시한다.
 * 요약은 판별에만 쓰고 응답에 싣지 않는다. 화면에는 제목·날짜·원문 링크만 간다.
 */
export function isLeadershipCandidate(title: string): boolean {
  return countriesInTitle(title).length > 0 || leadersInText(title, LEADER_INDEX, 1).some((hit) => hit.via === "name");
}

/** 행사 안내 페이지는 연구 글이 아니다(본문이 없고 날짜는 행사일) */
const EVENT_PAGE = /\/(events?|webinars?|podcasts?|videos?)\//i;
/** 수집 단계에서 이만큼 오래된 글은 동향이 아니다. 화면의 30일 필터와 별개로, 오래된 글이 후보에 끼지 않게 한다 */
const MAX_AGE_DAYS = 180;

export function thinkTankRows(items: readonly FeedItem[], now: number = Date.now()): ReportRow[] {
  const seen = new Set<string>();
  const rows: ReportRow[] = [];
  for (const item of items) {
    if (seen.has(item.url)) continue;
    if (EVENT_PAGE.test(item.url)) continue;
    if (now - Date.parse(item.at) > MAX_AGE_DAYS * 86_400_000) continue;
    if (!isLeadershipCandidate(item.title)) continue;
    if (!isLeadershipReport(item.title, item.excerpt)) continue;
    seen.add(item.url);
    rows.push({ id: `tt-${item.id}`, sourceId: item.sourceId, source: item.source, title: item.title, url: item.url, at: item.at, origin: "think-tank" });
  }
  return rows.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}
