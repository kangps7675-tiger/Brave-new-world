import { isRare, significantTerms, termStats } from "./cluster";
import type { FeedItem } from "./feed";

/**
 * 속보 한 건에 연결되는 연구기관 글 찾기 — 사건 파일 아래의 「더 읽을거리」용.
 *
 * 관계 없는 글이 붙지 않게 심층 보고서 묶음과 같은 정밀도 우선 규칙을 쓴다.
 *  - 사건 글(제목·본문 요약·장소)과 연구기관 글(제목·요약)이 낱말을 3개 이상 공유하고,
 *    그 중 글 전체에서 드문 낱말(희귀어)이 2개 이상이어야 한다.
 *  - 같은 기관 글은 가장 잘 맞는 한 편만 올린다(한 기관이 목록을 채우지 않게).
 *  - 왜 연결됐는지 공유한 낱말을 함께 돌려준다. 사람이 보고 틀렸다고 판단할 수 있게.
 *
 * 주의: 「같은 사안을 다뤘다」일 뿐 「이 속보를 뒷받침한다」는 뜻이 아니다. 화면도 그렇게 적는다.
 */
export const MIN_SHARED_TERMS = 3;
export const MIN_SHARED_RARE = 2;

export type RelatedReading = {
  source: string;
  sourceId: string;
  title: string;
  url: string;
  at: string;
  /** 연결의 근거가 된 공유 낱말(희귀한 것 먼저) */
  shared: string[];
};

export function relatedReading(query: string, items: readonly FeedItem[], max = 4): RelatedReading[] {
  if (items.length === 0) return [];
  const stats = termStats([...items]);
  const q = significantTerms({ title: query, excerpt: "" });
  if (q.size < MIN_SHARED_TERMS) return [];
  const scored: { row: RelatedReading; rare: number; total: number }[] = [];
  for (const item of items) {
    const terms = significantTerms(item);
    const shared = [...q].filter((t) => terms.has(t));
    if (shared.length < MIN_SHARED_TERMS) continue;
    const rare = shared.filter((t) => isRare(t, stats));
    if (rare.length < MIN_SHARED_RARE) continue;
    const ordered = [...rare, ...shared.filter((t) => !rare.includes(t))];
    scored.push({
      row: { source: item.source, sourceId: item.sourceId, title: item.title, url: item.url, at: item.at, shared: ordered.slice(0, 6) },
      rare: rare.length,
      total: shared.length,
    });
  }
  scored.sort((a, b) => b.rare - a.rare || b.total - a.total || Date.parse(b.row.at) - Date.parse(a.row.at));
  const seenOrg = new Set<string>();
  const seenUrl = new Set<string>();
  const out: RelatedReading[] = [];
  for (const s of scored) {
    if (seenOrg.has(s.row.sourceId) || seenUrl.has(s.row.url)) continue;
    seenOrg.add(s.row.sourceId);
    seenUrl.add(s.row.url);
    out.push(s.row);
    if (out.length >= max) break;
  }
  return out;
}
