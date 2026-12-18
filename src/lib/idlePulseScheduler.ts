/**
 * 가만히 있는 지도의 색 맥동(속보 네온·FIRMS 불꽃·공습 불꽃)을 한 타이머로 묶는다.
 *
 * 각자 setInterval(90~125ms)이나 rAF 루프로 깨어나면 초당 20번 넘게 지도 전체를 다시 칠하고,
 * 그 위 backdrop-filter 패널들도 함께 재합성된다. 세 콜백을 같은 틱에서 한 번에 불러
 * setPaintProperty 호출을 한 프레임에 모으고, 살아 있는 구독자가 없으면 타이머도 멈춘다.
 */
export const IDLE_PULSE_TICK_MS = 140;

export type IdlePulseTimerHost = {
  setInterval: (fn: () => void, ms: number) => number;
  clearInterval: (id: number) => void;
  now: () => number;
};

const browserHost: IdlePulseTimerHost = {
  setInterval: (fn, ms) => window.setInterval(fn, ms),
  clearInterval: (id) => window.clearInterval(id),
  now: () => (typeof performance !== "undefined" ? performance.now() : Date.now()),
};

export function createIdlePulseScheduler(host: IdlePulseTimerHost = browserHost) {
  const listeners = new Set<(nowMs: number) => void>();
  let timer: number | null = null;

  const tick = () => {
    const nowMs = host.now();
    for (const fn of Array.from(listeners)) fn(nowMs);
  };

  return {
    /** 구독자를 더하고, 첫 구독자일 때만 타이머를 켠다. 반환값은 해지 함수 */
    subscribe(fn: (nowMs: number) => void): () => void {
      listeners.add(fn);
      if (timer == null) timer = host.setInterval(tick, IDLE_PULSE_TICK_MS);
      return () => {
        listeners.delete(fn);
        if (listeners.size === 0 && timer != null) {
          host.clearInterval(timer);
          timer = null;
        }
      };
    },
    /** 지금 한 번 틱을 돌린다(테스트용) */
    tick,
    listenerCount: () => listeners.size,
    isRunning: () => timer != null,
  };
}

export type IdlePulseScheduler = ReturnType<typeof createIdlePulseScheduler>;
