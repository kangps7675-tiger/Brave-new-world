/**
 * VIINA 재생 상태. 대시보드(점 자료 유무), 지도(프레임 구동), 단추·표시줄(보기)이 같이 읽는다.
 * 컴포넌트 밖에 둬서 프레임마다 대시보드가 다시 그려지지 않게 한다.
 */

export type ViinaReplayState = {
  /** 재생할 점이 있는가 */
  available: boolean;
  latestDay: string | null;
  windowDays: number;
  running: boolean;
  /** 재생 시작 시각(performance.now 기준 ms) */
  startedAt: number;
  /** 지금이 오래된 날부터 몇 번째 날인가. 재생 중이 아니면 null */
  dayIndex: number | null;
  /** 이번 재생에서 지금까지 터진 점 수(근사) */
  revealed: number;
};

const INITIAL: ViinaReplayState = {
  available: false,
  latestDay: null,
  windowDays: 3,
  running: false,
  startedAt: 0,
  dayIndex: null,
  revealed: 0,
};

let state: ViinaReplayState = INITIAL;
const listeners = new Set<() => void>();

function set(next: Partial<ViinaReplayState>) {
  const merged = { ...state, ...next };
  if ((Object.keys(merged) as (keyof ViinaReplayState)[]).every((k) => merged[k] === state[k])) return;
  state = merged;
  for (const l of [...listeners]) {
    try {
      l();
    } catch {
      /* 듣는 쪽 오류가 다른 쪽을 막지 않는다 */
    }
  }
}

export const getViinaReplayState = () => state;
export const getViinaReplayServerState = () => INITIAL;

export function subscribeViinaReplay(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setViinaReplayAvailability(available: boolean, latestDay: string | null, windowDays: number) {
  // 점이 사라지면 재생도 멈춘다
  set(available ? { available, latestDay, windowDays: Math.max(1, windowDays) } : { ...INITIAL });
}

export function startViinaReplay(now: number = typeof performance !== "undefined" ? performance.now() : 0) {
  if (!state.available) return;
  set({ running: true, startedAt: now, dayIndex: 0, revealed: 0 });
}

export function stopViinaReplay() {
  if (!state.running) return;
  set({ running: false, dayIndex: null, revealed: 0 });
}

export function updateViinaReplayProgress(dayIndex: number | null, revealed: number) {
  if (!state.running) return;
  set({ dayIndex, revealed });
}

/** 테스트용 */
export function resetViinaReplayStore() {
  state = INITIAL;
  listeners.clear();
}
