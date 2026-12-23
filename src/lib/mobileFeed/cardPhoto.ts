/**
 * 폰 카드에 붙일 사진 한 장 찾기.
 *
 * 순서는 사건 파일(LiveFlashDesk의 `photoFor`)과 같다.
 *  1. 원 게시물이 붙인 사진 — 사건 그 자체의 사진
 *  2. RSS 속보 id가 사건 id와 같은 기사 — 그 기사의 대표 사진
 *  3. 같은 사건을 다룬 다른 기사 — 제목 낱말이 겹치는 가장 가까운 기사
 *
 * 3번은 기사 풀을 훑으므로 화면에 실제로 놓는 앞쪽 카드 몇 장에만 쓴다(`limit`).
 * 사진이 없으면 null을 돌려주고, 카드는 사진 칸을 아예 그리지 않는다 — 빈 상자를 만들지 않는다.
 *
 * 기사 사진은 서버에 저장하지 않는다. 원 주소를 그대로 참조하고, 화면에서 막히면
 * 그 카드의 사진 칸만 접는다(`MobileCardPhoto`).
 */

import type { StackItem } from "@/lib/incidentStack/build";
import type { NewsStreamItem } from "@/lib/news/types";
import { articleImageOf, findRelatedPhoto } from "@/lib/news/relatedPhoto";
import { flashMatchText } from "@/lib/news/matchText";

export type MobileCardPhoto = {
  url: string;
  /** original = 원 게시물 사진, article = 기사 사진(현장 확인 아님) */
  kind: "original" | "article";
  /** 기사 사진이면 그 매체 이름. 원 게시물 사진이면 null */
  outlet?: string | null;
};

function ownPhotoOf(item: StackItem): string | null {
  const ev = item.liveua;
  const first = ev?.imageUrls?.length ? ev.imageUrls[0] : ev?.imageUrl;
  return first && /^https?:\/\//i.test(first) ? first : null;
}

/** 사건 하나에 붙일 사진 — 없으면 null */
export function mobileCardPhoto(
  item: StackItem,
  newsPool: readonly NewsStreamItem[] = [],
): MobileCardPhoto | null {
  const own = ownPhotoOf(item);
  if (own) return { url: own, kind: "original", outlet: null };

  if (newsPool.length === 0) return null;

  const direct = newsPool.find((n) => n.id === item.id);
  const directImage = direct ? articleImageOf(direct) : null;
  if (direct && directImage) {
    return { url: directImage, kind: "article", outlet: direct.publisher || direct.source };
  }

  const related = findRelatedPhoto({ text: flashMatchText(item), at: item.at }, newsPool);
  if (related) return { url: related.imageUrl, kind: "article", outlet: related.outlet };

  return null;
}

/**
 * 카드 여러 장의 사진을 한 번에 찾는다. 돌려주는 Map은 사건 id → 사진.
 *
 * `limit`은 기사 풀을 훑는 3번 탐색을 몇 번까지 할지다. 원 게시물 사진과 id가 맞는
 * 기사 사진은 공짜에 가까우므로 세지 않는다.
 */
export function mobileCardPhotos(
  items: readonly StackItem[],
  newsPool: readonly NewsStreamItem[] = [],
  limit = 12,
): Map<string, MobileCardPhoto> {
  const out = new Map<string, MobileCardPhoto>();
  let searched = 0;
  for (const item of items) {
    const own = ownPhotoOf(item);
    if (own) {
      out.set(item.id, { url: own, kind: "original", outlet: null });
      continue;
    }
    if (newsPool.length === 0) continue;
    const direct = newsPool.find((n) => n.id === item.id);
    const directImage = direct ? articleImageOf(direct) : null;
    if (direct && directImage) {
      out.set(item.id, {
        url: directImage,
        kind: "article",
        outlet: direct.publisher || direct.source,
      });
      continue;
    }
    if (searched >= limit) continue;
    searched += 1;
    const related = findRelatedPhoto({ text: flashMatchText(item), at: item.at }, newsPool);
    if (related) {
      out.set(item.id, { url: related.imageUrl, kind: "article", outlet: related.outlet });
    }
  }
  return out;
}
