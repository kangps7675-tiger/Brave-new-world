/**
 * 「지난번 이후 새 사건」 — 앱을 다시 열었을 때 그 사이 들어온 사건 수를 알려 준다.
 *
 * 저장은 기기 안(localStorage)에만 한다. 계정이 없으므로 이 폰에서만 맞는 숫자다.
 * 방문 시각은 화면을 열 때 읽고(이번 열람의 기준선), 화면을 떠날 때 지금으로 갱신한다.
 * 그래서 보는 동안에는 숫자가 흔들리지 않고, 다음에 열면 새 기준으로 센다.
 */
export const LAST_VISIT_KEY = "straitdesk-mobile-last-visit-v1";

/** 이만큼 짧은 사이의 재방문은 「지난번 이후」라고 부르기엔 의미가 없다 */
export const MIN_GAP_MS = 30 * 60_000;
/** 이만큼 오래 비웠으면 숫자가 아니라 「오랜만」으로 읽힌다 — 세지는 않고 상한만 둔다 */
export const MAX_COUNT = 99;

export function readLastVisit(storage: Pick<Storage, "getItem"> | null): number | null {
  try {
    const raw = storage?.getItem(LAST_VISIT_KEY);
    const n = raw ? Number(raw) : NaN;
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

export function writeLastVisit(storage: Pick<Storage, "setItem"> | null, at: number): void {
  try {
    storage?.setItem(LAST_VISIT_KEY, String(at));
  } catch {
    /* 저장 못 해도 이번 화면은 그대로 쓴다 */
  }
}

export type NewSince = { count: number; capped: boolean; since: number };

/** 기준선 이후 들어온 사건 수. 첫 방문·재방문 간격이 짧음·새 사건 없음이면 null */
export function newSince(items: readonly { at: number }[], lastVisit: number | null, now: number): NewSince | null {
  if (lastVisit === null || now - lastVisit < MIN_GAP_MS) return null;
  const count = items.filter((i) => Number.isFinite(i.at) && i.at > lastVisit && i.at <= now).length;
  if (count === 0) return null;
  return { count: Math.min(count, MAX_COUNT), capped: count > MAX_COUNT, since: lastVisit };
}
