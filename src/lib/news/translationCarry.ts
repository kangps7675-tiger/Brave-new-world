import type { NewsStreamItem, NewsStreamPayload } from "@/lib/news/types";
import { isKnownMistranslation } from "@/lib/news/translationKoPostEdit";

/**
 * 지난 사본의 번역을 이어 쓴다 — 같은 글(주소와 제목이 같음)은 새 빌드에서 번역기를 다시 부르지 않는다.
 *
 * 2026-12-23 15차 점검: 17:48 사본은 목록이 거의 한국어였는데 18:00 사본은 영어 제목 5건이 나오고
 * 메디아조나 기사는 러시아어로 돌아갔다. 빌드마다 모든 글을 처음부터 번역하는데, 유료 공급자의 하루 상한에
 * 막히거나(필성 님 결정: 원문 그대로 둔다) 무료 공급자가 실패하면 앞 사본에 있던 번역이 사라졌다.
 * 무료 공급자 결과는 D1 공용 캐시에 남기지 않아서 더 그렇다. 앞 사본의 번역은 이미 화면에 나갔던 것이라
 * 그대로 이어 쓰면 된다. 오역 교정은 번역 단계(`translateNews.ts`)와 편집 데스크가 다시 거친다.
 */
const HANGUL_RE = /[가-힣]/;

type Carry = { title: string; summary?: string; titleKo: string; bodyKo?: string };

function collect(payload: NewsStreamPayload | null | undefined, into: Map<string, Carry>): void {
  if (!payload) return;
  const all: NewsStreamItem[] = [
    ...(payload.hero ? [payload.hero] : []),
    ...(payload.flashHeroes ?? []),
    ...payload.verified,
    ...payload.stateMedia,
  ];
  for (const item of all) {
    if (!item.link || !item.titleKo || !HANGUL_RE.test(item.titleKo)) continue;
    // 뜻이 뒤집힌 번역은 이어 쓰지 않는다 — 18차 점검: 「석유 공급 급증」이 사본에서 사본으로 계속 넘어갔다
    // 알려진 오역(「…보다」로 남은 ahead of 등)도 이어 쓰지 않는다 — 새 용어집으로 다시 번역하게 둔다(20차 점검)
    if (isKnownMistranslation(item.title, item.titleKo)) continue;
    if (into.has(item.link)) continue;
    into.set(item.link, {
      title: item.title,
      summary: item.summary,
      titleKo: item.titleKo,
      bodyKo:
        item.bodyKo && HANGUL_RE.test(item.bodyKo) && !isKnownMistranslation(item.summary ?? "", item.bodyKo) ? item.bodyKo : undefined,
    });
  }
}

export function carryKoreanTranslations(
  payload: NewsStreamPayload,
  previous: Array<NewsStreamPayload | null | undefined>,
): NewsStreamPayload {
  const byLink = new Map<string, Carry>();
  for (const p of previous) collect(p, byLink);
  if (byLink.size === 0) return payload;
  const fill = <T extends NewsStreamItem>(item: T): T => {
    if (item.titleKo && HANGUL_RE.test(item.titleKo)) return item;
    const prev = byLink.get(item.link);
    if (!prev || prev.title.trim() !== item.title.trim()) return item;
    const sameSummary = (prev.summary ?? "").trim() === (item.summary ?? "").trim();
    return {
      ...item,
      titleKo: prev.titleKo,
      ...(sameSummary && prev.bodyKo && !(item.bodyKo && HANGUL_RE.test(item.bodyKo)) ? { bodyKo: prev.bodyKo } : {}),
    };
  };
  return {
    ...payload,
    hero: payload.hero ? fill(payload.hero) : payload.hero,
    flashHeroes: payload.flashHeroes?.map(fill),
    verified: payload.verified.map(fill),
    stateMedia: payload.stateMedia.map(fill),
  };
}
