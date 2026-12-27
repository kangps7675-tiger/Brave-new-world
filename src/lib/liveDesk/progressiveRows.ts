/**
 * 속보 수신함의 첫 화면을 몇 장부터 그릴지 — 순수 계산.
 *
 * 부팅 로딩이 걷히는 프레임에 수신함 목록이 통째로 mount되면, 카드 하나가
 * 버튼·딱지·사진·좌표 줄까지 달고 있어 수십 장이 한 커밋에 4천 개 가까운
 * 노드를 만든다. 그 프레임 뒤로 지구본이 몇 초간 멈춘다(2026-12-16).
 *
 * 그래서 앞쪽 몇 장만 먼저 그리고, 남은 장수는 조금씩 이어 그린다.
 * 목록 자체(정렬·묶음·판정 집계)는 그대로 전체를 쓴다 — 화면에 먼저 서는
 * 장수만 나눈다. 그래서 숫자와 방향키 순서는 예전과 같다.
 */

/** 첫 커밋에 그리는 장수 */
export const DESK_INITIAL_ROWS = 8;
/** 이어 그릴 때 한 번에 더하는 장수 */
export const DESK_ROW_CHUNK = 12;
/** 이어 그리는 간격(ms) — 프레임 하나를 넘기고 다음 조각. 한 조각이 번역 응답과 겹치지 않을 만큼 */
export const DESK_ROW_STEP_MS = 260;
/**
 * 우측 속보 창에 한 번에 펼치는 최대 장수 — 2026-12-26 지시 "우측 속보는 최대 100여개씩".
 * 목록이 이보다 길면 앞(최신) 100장까지만 이어 그리고 멈춘다. 번역 범위도 이 상한을 넘지 않는다.
 */
export const DESK_MAX_ROWS = 100;

/** 목록 장수 → 화면에 펼칠 상한(DESK_MAX_ROWS)을 씌운 장수 */
export function capDeskRows(total: number, cap: number = DESK_MAX_ROWS): number {
  if (!Number.isFinite(total) || total <= 0) return 0;
  const limit = Number.isFinite(cap) && cap > 0 ? Math.floor(cap) : 0;
  return Math.min(Math.floor(total), limit);
}

/** 목록이 처음 채워졌을 때 그릴 장수 — 이미 그린 장수는 줄이지 않는다 */
export function initialDeskRows(total: number, initial: number = DESK_INITIAL_ROWS): number {
  if (!Number.isFinite(total) || total <= 0) return 0;
  return Math.min(Math.floor(total), Math.max(0, initial));
}

/** 다음 조각에서 그릴 장수 — total을 넘지 않고, 최소 한 장은 늘어난다 */
export function nextDeskRows(
  current: number,
  total: number,
  chunk: number = DESK_ROW_CHUNK,
): number {
  const cap = Number.isFinite(total) && total > 0 ? Math.floor(total) : 0;
  if (cap === 0) return 0;
  const from = Number.isFinite(current) ? Math.max(0, Math.floor(current)) : 0;
  if (from >= cap) return cap;
  return Math.min(cap, from + Math.max(1, Math.floor(chunk)));
}

/** 고른 사건이 아직 안 그린 자리면 그 자리까지 늘린다(방향키로 내려갈 때 화면 밖 선택 방지) */
export function revealRowsForIndex(current: number, total: number, index: number): number {
  const cap = Number.isFinite(total) && total > 0 ? Math.floor(total) : 0;
  const from = Number.isFinite(current) ? Math.max(0, Math.floor(current)) : 0;
  if (!Number.isFinite(index) || index < 0) return Math.min(from, cap);
  return Math.min(cap, Math.max(from, Math.floor(index) + 1));
}

export type DeskRowSlice<C, I> = {
  cat: C;
  /** 지금 그릴 카드 */
  items: I[];
  /** 이 묶음에 원래 있는 장수 */
  count: number;
  /** 아직 안 그린 장수 */
  hidden: number;
};

/**
 * 묶음 순서를 지키며 앞에서부터 예산만큼 카드를 덜어 낸다.
 * 예산이 바닥나면 뒤 묶음은 아예 세우지 않는다(빈 머리글을 남기지 않는다).
 */
export function sliceDeskRows<C, I>(
  groups: ReadonlyArray<{ cat: C; items: readonly I[] }>,
  budget: number,
): { rows: DeskRowSlice<C, I>[]; shown: number; total: number } {
  const limit = Number.isFinite(budget) ? Math.max(0, Math.floor(budget)) : 0;
  const rows: DeskRowSlice<C, I>[] = [];
  let left = limit;
  let shown = 0;
  let total = 0;
  for (const group of groups) {
    const count = group.items.length;
    total += count;
    if (left <= 0) continue;
    const take = Math.min(left, count);
    if (take <= 0) continue;
    left -= take;
    shown += take;
    rows.push({ cat: group.cat, items: group.items.slice(0, take), count, hidden: count - take });
  }
  return { rows, shown, total };
}
