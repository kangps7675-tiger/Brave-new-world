import type { DeepReportCategoryId } from "@/lib/deepReportCategories";
import type { FeedItem } from "./feed";
import { extractQuotes, toCitation, verifyQuote, type Citation } from "./quotes";
import { DEEP_REPORT_FEEDS, type DeepReportRegion } from "./sources";

/**
 * 한 보고서에 여러 싱크탱크를 함께 인용하기 위한 묶음(다각도 검증).
 *
 * 같은 사안을 서로 다른 기관이 다룬 글을 찾아 묶는다. 기준은 정확도다.
 *  - 기관이 다른 글끼리만 같은 사안으로 본다(같은 기관의 글을 여러 개 세어 「여러 곳」으로 부풀리지 않는다).
 *  - 제목·요약에서 겹치는 의미 있는 낱말이 충분하고 비율도 충분할 때만 같은 사안이다.
 *  - 보고서에 쓰려면 서로 다른 기관이 MIN_ORGS곳 이상이고, 그 기관마다 검증된 인용 문장이 하나 이상 있어야 한다.
 *
 * 주의: 여러 기관이 같은 사안을 「다뤘다」는 것이지 「같은 결론을 냈다」는 뜻이 아니다. 어디서 의견이 모이고 갈리는지는
 * 보고서를 쓰는 쪽이 인용 문장만 보고 밝힌다. 이 묶음이 일치를 보증하지 않는다.
 */
export const MIN_ORGS = 3;
const MIN_SHARED = 4;
const MIN_SHARED_RATIO = 0.25;

const STOP = new Set(
  "about above after again against also among because been before being between both could did does doing down during each from further have having here into itself just more most must much only other over same should since some such than that their them then there these they this those through under until very were what when where which while will with within without would your said says say new year years week weeks today first last next one two three four five".split(" "),
);

/** 의미 있는 낱말만 — 4자 이상, 불용어 제외, 복수형 s 하나는 걷는다 */
export function significantTerms(item: Pick<FeedItem, "title" | "excerpt">): Set<string> {
  const text = `${item.title} ${item.title} ${item.excerpt}`.toLowerCase();
  const out = new Set<string>();
  for (const raw of text.match(/[a-z][a-z-]{3,}/g) ?? []) {
    const word = raw.length > 5 && raw.endsWith("s") && !raw.endsWith("ss") ? raw.slice(0, -1) : raw;
    if (!STOP.has(word)) out.add(word);
  }
  return out;
}

export function sameStory(a: FeedItem, b: FeedItem): boolean {
  if (a.sourceId === b.sourceId) return false;
  const ta = significantTerms(a);
  const tb = significantTerms(b);
  let shared = 0;
  for (const t of ta) if (tb.has(t)) shared += 1;
  return shared >= MIN_SHARED && shared / Math.min(ta.size, tb.size) >= MIN_SHARED_RATIO;
}

export type ClusterMember = { item: FeedItem; citations: Citation[] };

export type Cluster = {
  members: ClusterMember[];
  orgs: number;
  regions: DeepReportRegion[];
  /** 보고서 분야를 전문으로 다루는 기관의 글이 몇 편인가 */
  specialists: number;
};

const feedOf = (sourceId: string) => DEEP_REPORT_FEEDS.find((f) => f.id === sourceId);

/**
 * 글들을 같은 사안끼리 묶는다(단일 연결). 인용 문장이 하나도 없는 글은 묶음에서 뺀다 — 인용할 수 없는 글은 근거가 아니다.
 * 묶음은 서로 다른 기관이 minOrgs곳 이상일 때만 돌려주고, 전문 기관이 많고 기관 수가 많은 묶음부터 정렬한다.
 */
export function clusterItems(items: FeedItem[], category?: DeepReportCategoryId, minOrgs = MIN_ORGS): Cluster[] {
  const members: ClusterMember[] = items
    .map((item) => ({
      item,
      citations: extractQuotes(item)
        .filter((q) => verifyQuote(q, item))
        .map((q) => toCitation(item, q)),
    }))
    .filter((m) => m.citations.length > 0);

  const parent = members.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i]!)));
  for (let i = 0; i < members.length; i += 1) {
    for (let j = i + 1; j < members.length; j += 1) {
      if (sameStory(members[i]!.item, members[j]!.item)) parent[find(j)] = find(i);
    }
  }
  const groups = new Map<number, ClusterMember[]>();
  members.forEach((m, i) => {
    const root = find(i);
    groups.set(root, [...(groups.get(root) ?? []), m]);
  });

  const clusters: Cluster[] = [];
  for (const group of groups.values()) {
    // 한 기관은 한 번만 센다 — 기관마다 가장 최근 글 하나를 대표로 둔다
    const byOrg = new Map<string, ClusterMember>();
    for (const m of group.sort((a, b) => Date.parse(b.item.at) - Date.parse(a.item.at))) {
      const org = feedOf(m.item.sourceId)?.org ?? m.item.sourceId;
      if (!byOrg.has(org)) byOrg.set(org, m);
    }
    if (byOrg.size < minOrgs) continue;
    const picked = [...byOrg.values()];
    const regions = [...new Set(picked.map((m) => feedOf(m.item.sourceId)?.region ?? "global"))];
    const specialists = category ? picked.filter((m) => feedOf(m.item.sourceId)?.focus.includes(category)).length : 0;
    clusters.push({ members: picked, orgs: picked.length, regions, specialists });
  }
  return clusters.sort((a, b) => b.specialists - a.specialists || b.orgs - a.orgs || b.regions.length - a.regions.length);
}
