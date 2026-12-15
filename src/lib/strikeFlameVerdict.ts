/**
 * 공습 불꽃 한 점의 확인 상태. 속보 데스크·양피지·지도 콜아웃이 쓰는 판정과 같은 함수
 * (`computeFlashVerdict`, 같은 사건을 다룬 독립 매체 수)를 쓰고, 판정 기준은 바꾸지 않는다.
 * 불꽃은 사건 파일과 id가 다르므로 제목·본문으로 같은 사건 기사를 찾는다.
 */
import { flashMatchText } from "@/lib/news/matchText";
import { computeFlashVerdict, type FlashVerdict } from "@/lib/news/flashVerdict";
import type { NewsStreamItem } from "@/lib/news/types";
import { articlesForFlash } from "@/lib/officialDocs/match";
import type { StrikeFlame } from "@/lib/strikeFlames";

export function strikeFlameVerdict(flame: StrikeFlame, newsPool: readonly NewsStreamItem[]): FlashVerdict {
  const at = Date.parse(flame.publishedAt);
  if (!Number.isFinite(at)) return "nodata";
  const text = flashMatchText({ title: flame.title, detail: flame.body });
  const articles = articlesForFlash(text, at, newsPool, flame.url);
  return computeFlashVerdict(
    articles.map((row) => ({
      publisher: row.source,
      source: row.source,
      trustTier: row.tier,
      title: row.title,
      summary: row.summary,
    })),
  ).verdict;
}

/** 지도에서 불꽃을 그리는 투명도 — 확인이 가장 또렷하고 자료 없음이 가장 옅다. 대부분이 자료 없음이어도 지도가 흐려 보이지 않도록 하한을 0.55로 둔다 */
export const FLAME_OPACITY_BY_VERDICT: Record<FlashVerdict, number> = {
  confirmed: 1,
  likely: 0.88,
  solo: 0.72,
  nodata: 0.55,
};
