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
 * 관계 없는 글이 근거로 붙지 않게 하는 장치(정밀도 우선 — 놓치는 쪽이 낫고 잘못 붙이는 쪽은 안 된다):
 *  1. 흔한 낱말은 겹침에 세지 않는다. 글 전체에서 드문 낱말(희귀어)이 2개 이상 겹쳐야 같은 사안이다.
 *  2. 단일 연결(A~B, B~C이면 A~C)을 쓰지 않는다. 씨앗 글 하나를 잡고, 새 글은 씨앗과 같은 사안이면서 이미 들어온 글의 과반과도 같은 사안일 때만 넣는다. 화제가 서서히 번지는 것을 막는다.
 *  3. 묶음마다 대부분의 글이 공유하는 핵심어(anchor)를 뽑고, 핵심어가 2개 미만이면 묶음을 버린다.
 *  4. 인용 문장 자체에 핵심어가 하나라도 있어야 근거로 붙는다. 같은 글이어도 사안과 상관없는 문장은 붙지 않는다.
 * 그래도 사람이 확인할 수 있게 묶음마다 anchor(왜 묶였나)를 돌려준다.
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

export type TermStats = { total: number; df: Map<string, number> };

/** 낱말이 몇 개 기관의 글에 나오는가. 한 기관이 같은 말을 되풀이해도 흔한 낱말이 되지 않도록 기관 수로 센다 */
export function termStats(items: Pick<FeedItem, "title" | "excerpt" | "sourceId">[]): TermStats {
  const orgsByTerm = new Map<string, Set<string>>();
  for (const item of items) {
    for (const t of significantTerms(item)) {
      const set = orgsByTerm.get(t) ?? new Set<string>();
      set.add(item.sourceId);
      orgsByTerm.set(t, set);
    }
  }
  const df = new Map<string, number>();
  for (const [t, set] of orgsByTerm) df.set(t, set.size);
  return { total: new Set(items.map((i) => i.sourceId)).size, df };
}

/** 글 전체에서 드문 낱말인가. 몇 편 안 되는 글에만 나온 낱말이 같은 사안의 표지다 */
export function isRare(term: string, stats: TermStats): boolean {
  return (stats.df.get(term) ?? 0) <= Math.max(3, Math.ceil(stats.total * 0.15));
}

const MIN_RARE_SHARED = 2;

export function sameStory(a: FeedItem, b: FeedItem, stats?: TermStats): boolean {
  if (a.sourceId === b.sourceId) return false;
  const ta = significantTerms(a);
  const tb = significantTerms(b);
  let shared = 0;
  let rare = 0;
  for (const t of ta) {
    if (!tb.has(t)) continue;
    shared += 1;
    if (!stats || isRare(t, stats)) rare += 1;
  }
  return shared >= MIN_SHARED && shared / Math.min(ta.size, tb.size) >= MIN_SHARED_RATIO && rare >= MIN_RARE_SHARED;
}

export type ClusterMember = { item: FeedItem; citations: Citation[] };

export type Cluster = {
  members: ClusterMember[];
  orgs: number;
  regions: DeepReportRegion[];
  /** 보고서 분야를 전문으로 다루는 기관의 글이 몇 편인가 */
  specialists: number;
  /** 묶음 대부분의 글이 공유하는 핵심어 — 왜 한 사안으로 묶였는지 사람이 확인하는 근거 */
  anchor: string[];
};

const MIN_ANCHOR = 2;
const MAX_ANCHOR = 6;

/** 묶음 글의 과반이 공유하는 핵심어. 더 많은 글이 공유하는 낱말부터, 같으면 드문 낱말부터 */
export function anchorTerms(items: FeedItem[], stats: TermStats): string[] {
  const need = Math.ceil(items.length * 0.6);
  const count = new Map<string, number>();
  for (const item of items) for (const t of significantTerms(item)) count.set(t, (count.get(t) ?? 0) + 1);
  return [...count.entries()]
    .filter(([t, n]) => n >= need && isRare(t, stats))
    .sort((a, b) => b[1] - a[1] || (stats.df.get(a[0]) ?? 0) - (stats.df.get(b[0]) ?? 0) || a[0].localeCompare(b[0]))
    .slice(0, MAX_ANCHOR)
    .map(([t]) => t);
}

/** 인용 문장 자체가 핵심어를 담고 있는가 */
function quoteOnTopic(quote: string, anchor: string[]): boolean {
  const terms = significantTerms({ title: "", excerpt: quote });
  return anchor.some((t) => terms.has(t));
}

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

  const stats = termStats(members.map((m) => m.item));
  const neighbours = members.map((m, i) => members.filter((o, j) => j !== i && sameStory(m.item, o.item, stats)).length);
  const order = members.map((_, i) => i).sort((x, y) => neighbours[y]! - neighbours[x]!);
  const taken = new Set<number>();
  const groups: ClusterMember[][] = [];
  for (const seed of order) {
    if (taken.has(seed)) continue;
    taken.add(seed);
    const group = [members[seed]!];
    const candidates = order
      .filter((i) => !taken.has(i) && sameStory(members[seed]!.item, members[i]!.item, stats))
      .sort((x, y) => Date.parse(members[y]!.item.at) - Date.parse(members[x]!.item.at));
    for (const i of candidates) {
      const matches = group.filter((g) => sameStory(g.item, members[i]!.item, stats)).length;
      // 씨앗과 같은 사안이면서 이미 든 글의 과반과도 같은 사안이어야 한다
      if (matches * 2 > group.length) {
        group.push(members[i]!);
        taken.add(i);
      }
    }
    groups.push(group);
  }

  const clusters: Cluster[] = [];
  for (const group of groups) {
    // 한 기관은 한 번만 센다 — 기관마다 가장 최근 글 하나를 대표로 둔다
    const byOrg = new Map<string, ClusterMember>();
    for (const m of group.sort((a, b) => Date.parse(b.item.at) - Date.parse(a.item.at))) {
      const org = feedOf(m.item.sourceId)?.org ?? m.item.sourceId;
      if (!byOrg.has(org)) byOrg.set(org, m);
    }
    if (byOrg.size < minOrgs) continue;
    const anchor = anchorTerms([...byOrg.values()].map((m) => m.item), stats);
    if (anchor.length < MIN_ANCHOR) continue;
    // 사안과 상관없는 문장은 같은 글이어도 붙이지 않고, 남은 인용이 없는 글은 뺀다
    const onTopic = [...byOrg.values()]
      .map((m) => ({ ...m, citations: m.citations.filter((c) => quoteOnTopic(c.quote, anchor)) }))
      .filter((m) => m.citations.length > 0);
    if (new Set(onTopic.map((m) => feedOf(m.item.sourceId)?.org ?? m.item.sourceId)).size < minOrgs) continue;
    const picked = onTopic;
    const regions = [...new Set(picked.map((m) => feedOf(m.item.sourceId)?.region ?? "global"))];
    const specialists = category ? picked.filter((m) => feedOf(m.item.sourceId)?.focus.includes(category)).length : 0;
    clusters.push({ members: picked, orgs: picked.length, regions, specialists, anchor });
  }
  return clusters.sort((a, b) => b.specialists - a.specialists || b.orgs - a.orgs || b.regions.length - a.regions.length);
}
