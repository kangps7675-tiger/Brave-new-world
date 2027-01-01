import type { HeroBreakingItem, NewsStreamItem, NewsStreamPayload } from "@/lib/news/types";
import { stackItemFromFlashHero, stackItemFromNewsItem, type StackItem } from "@/lib/incidentStack/build";
import { shouldKeepRssFlashInInbox } from "@/lib/news/marketMacroNews";

/**
 * 속보 탭을 채우는 RSS 속보 (2027-01-02, 필성 「속보수신함엔 신규속보 위주로 쫙 채워줘 속보칸에 100개」).
 *
 * 예전에는 `hero` + `flashHeroes`(전장마다 하나씩, 열 몇 건)만 넣어서 속보 탭이 100건은커녕 열 건 남짓밖에
 * 못 찼다. 이제 편집 데스크를 통과한 `verified`(확인 매체 기사, 최대 240건) 가운데 최근 24시간 글을 최신순으로 더한다.
 * 국영·당사자 매체(`stateMedia`)는 그대로 넣지 않는다. 경제·시장 피드 기사는 급보 판정(`shouldKeepRssFlashInInbox`)을
 * 통과한 것만 받아 시황·전망이 속보 탭을 덮지 않게 한다.
 */
export const FLASH_DESK_MAX_AGE_MS = 24 * 60 * 60 * 1000;

export type FlashDeskPayload = Pick<NewsStreamPayload, "hero" | "flashHeroes" | "verified"> | null | undefined;

export function buildFlashDeskItems(
  payload: FlashDeskPayload,
  ko: boolean,
  resolveCoords: (item: NewsStreamItem) => { lat: number; lng: number } | null,
  nowMs: number = Date.now(),
): StackItem[] {
  if (!payload) return [];
  const out: StackItem[] = [];
  const seen = new Set<string>();

  const heroes: HeroBreakingItem[] = [...(payload.hero ? [payload.hero] : []), ...(payload.flashHeroes ?? [])];
  for (const h of heroes) {
    if (seen.has(h.id)) continue;
    // 속보수신함 「속보 뉴스」 갈래 — 경제·시장 피드 기사는 급보만 남기고 일상 시황·전망은 거른다
    if (!shouldKeepRssFlashInInbox(h)) continue;
    const built = stackItemFromFlashHero(h, ko);
    if (!built) continue;
    seen.add(h.id);
    out.push(built);
  }

  for (const item of payload.verified ?? []) {
    if (seen.has(item.id)) continue;
    const at = Date.parse(item.pubDate);
    if (!Number.isFinite(at) || nowMs - at > FLASH_DESK_MAX_AGE_MS || at - nowMs > 10 * 60_000) continue;
    if (item.feedTopic === "economy" && !shouldKeepRssFlashInInbox(item)) continue;
    const point = resolveCoords(item);
    const built = stackItemFromNewsItem(item, ko, point ?? undefined);
    if (!built) continue;
    seen.add(item.id);
    // 수신함 카드 가드의 「하드 카탈리스트만」 기준을 건너뛰게 표시한다(경제·시장 피드는 위에서 급보만 남겼다)
    out.push(item.feedTopic === "economy" ? built : { ...built, deskFill: true });
  }
  return out;
}

/**
 * 새 폴링 결과를 이미 쌓인 속보 카드 위에 얹는다 (2027-01-02, 필성 「쌓인 속보카드가 계속 실시간으로 쌓이도록」).
 * 서버 사본은 최신 확인 매체 240건 창이라 폴링마다 밀려난 글이 카드에서도 사라졌다.
 * 한 번 받은 카드는 24시간(`FLASH_DESK_MAX_AGE_MS`)이 지나기 전에는 남기고, 같은 id는 새 값으로 갈아 끼운다.
 * 최신순으로 `cap`건까지만 남긴다. 입력 배열은 바꾸지 않는다.
 */
export function accumulateFlashDeskItems<T extends { id: string; at: number }>(
  prev: readonly T[],
  incoming: readonly T[],
  nowMs: number,
  cap: number,
): T[] {
  const byId = new Map<string, T>();
  for (const it of prev) byId.set(it.id, it);
  for (const it of incoming) byId.set(it.id, it);
  return [...byId.values()]
    .filter((it) => Number.isFinite(it.at) && nowMs - it.at <= FLASH_DESK_MAX_AGE_MS)
    .sort((a, b) => b.at - a.at)
    .slice(0, cap);
}
