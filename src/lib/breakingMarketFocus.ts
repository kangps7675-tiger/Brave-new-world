/**
 * 속보 시점 시세 창 상태 — 위쪽 배너의 자산 칩이 열고 `BreakingMarketPinWindow`가 그린다.
 *
 * `macroReportStore`와 같은 모양이다. 어디서 부르든(배너 칩) 전역 창 하나가 이 상태를 읽는다.
 */

export type BreakingMarketFocus = {
  symbol: string;
  /** 속보가 들어온 시각(epoch ms) — 그래프에 꽂는 핀의 위치다 */
  at: number;
  /** 속보 제목 — 창 위쪽에 「어느 속보 때인지」 남긴다 */
  title: string;
  /** 같은 자산을 다시 눌러도 창이 반응하도록 부를 때마다 1씩 는다 */
  seq: number;
};

let state: BreakingMarketFocus | null = null;
let seq = 0;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

export function focusBreakingMarket(input: {
  symbol: string;
  at: number;
  title?: string | null;
}): void {
  const symbol = input.symbol?.trim();
  if (!symbol || typeof input.at !== "number" || !Number.isFinite(input.at)) return;
  seq += 1;
  state = {
    symbol,
    at: input.at,
    title: input.title?.trim() ?? "",
    seq,
  };
  emit();
}

export function clearBreakingMarketFocus(): void {
  if (state === null) return;
  state = null;
  emit();
}

export function getBreakingMarketFocus(): BreakingMarketFocus | null {
  return state;
}

export function subscribeBreakingMarketFocus(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 테스트 전용 */
export function resetBreakingMarketFocus(): void {
  state = null;
  seq = 0;
  listeners.clear();
}
