import type { HeroBreakingItem, NewsStreamPayload } from "@/lib/news/types";

/**
 * 하단 「헤드라인」 띠(알림 등급 hero)의 좌우 `< 1/N >` 목록.
 *
 *  - 맨 앞은 지금 화면의 히어로(`payload.hero`) — 사진의 1번째 헤드라인 그대로다.
 *  - 이어서 전선별 급보 후보(`payload.flashHeroes`)를 같은 id 중복 없이 붙인다.
 *  - 제목이 비어 있으면 싣지 않는다(빈 줄을 넘기게 두지 않는다).
 *  - 좌표는 여기서 만들지 않는다 — 항목에 붙어 있는 `lat`·`lng`만 쓴다(`headlineStripCoords`).
 */
export function headlineStripItems(
  payload: Pick<NewsStreamPayload, "hero" | "flashHeroes"> | null | undefined,
): HeroBreakingItem[] {
  if (!payload) return [];
  const out: HeroBreakingItem[] = [];
  const seen = new Set<string>();
  const push = (item: HeroBreakingItem | null | undefined) => {
    if (!item || !item.id || seen.has(item.id)) return;
    if (!`${item.title ?? ""}${item.titleKo ?? ""}`.trim()) return;
    seen.add(item.id);
    out.push(item);
  };
  push(payload.hero);
  for (const hero of payload.flashHeroes ?? []) push(hero);
  return out;
}

/**
 * 헤드라인에 붙은 실제 좌표 — 유한한 숫자이고 위경도 범위 안일 때만 돌려준다.
 * 없으면 null. `[지도 ▸]` 버튼은 이 값이 있을 때만 뜬다(가짜 좌표 금지).
 */
export function headlineStripCoords(
  item: { lat?: number; lng?: number } | null | undefined,
): { lat: number; lng: number } | null {
  if (!item) return null;
  const { lat, lng } = item;
  if (typeof lat !== "number" || typeof lng !== "number") return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat, lng };
}

/** 선택해 둔 헤드라인 id가 목록에서 몇 번째인지 — 목록에 없으면 0(지금 히어로)으로 돌아간다 */
export function headlineIndexForId(
  items: readonly { id: string }[],
  id: string | null | undefined,
): number {
  if (!id) return 0;
  const idx = items.findIndex((item) => item.id === id);
  return idx >= 0 ? idx : 0;
}

/** 이전/다음으로 한 칸 — 양 끝은 반대 끝으로 돌아간다(1/N ↔ N/N). 목록이 비면 0 */
export function stepHeadlineIndex(index: number, delta: number, count: number): number {
  if (!Number.isFinite(count) || count <= 0) return 0;
  const cur = Number.isFinite(index) ? Math.trunc(index) : 0;
  const step = Number.isFinite(delta) ? Math.trunc(delta) : 0;
  return (((cur + step) % count) + count) % count;
}
