/**
 * 지도 위 펄스(새 항목 고리·속보 충격파·공식 작전·당사자 성명·착지 타겟)를 그리는 단일 스케줄러.
 *
 * 예전에는 다섯 개의 setInterval(60~66ms)이 지도가 가만히 있어도 초당 75번 넘게 깨어났다.
 * 여기서는 등록된 그리기 작업이 "아직 그릴 것이 있다"고 답할 때만 다음 틱을 잡고, 모두
 * 없다고 답하면 타이머를 아예 지운다. 새 펄스가 들어오면 `wake()`로 한 번 깨운다.
 */

/** 펄스 갱신 주기 — 66ms(15fps)에서 100ms(10fps)로 낮춘다 */
export const GLOBE_PULSE_TICK_MS = 100;

/** 한 틱. now는 performance.now() 기준 ms. 계속 그려야 하면 true */
export type GlobePulseTick = (now: number) => boolean;

export type GlobePulseScheduler = {
  /** 그리기 작업을 등록한다. 돌려받은 함수로 등록을 푼다 */
  add(tick: GlobePulseTick): () => void;
  /** 새 펄스가 생겼을 때 — 멈춰 있으면 곧바로 한 번 깨운다 */
  wake(): void;
  /** 모든 타이머를 지우고 등록을 비운다 */
  dispose(): void;
  /** 지금 타이머가 걸려 있는지(진단·테스트용) */
  isScheduled(): boolean;
};

export function createGlobePulseScheduler(
  intervalMs: number = GLOBE_PULSE_TICK_MS,
): GlobePulseScheduler {
  const ticks = new Set<GlobePulseTick>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let disposed = false;

  const run = () => {
    timer = null;
    if (disposed) return;
    const now = performance.now();
    let keepGoing = false;
    for (const tick of Array.from(ticks)) {
      try {
        if (tick(now)) keepGoing = true;
      } catch {
        /* 한 작업이 실패해도 나머지 펄스는 계속 그린다 */
      }
    }
    if (keepGoing && !disposed && ticks.size > 0) {
      timer = setTimeout(run, intervalMs);
    }
  };

  const wake = () => {
    if (disposed || timer !== null || ticks.size === 0) return;
    // 같은 시점에 몰려 들어오는 wake는 이 0ms 타이머 하나로 합쳐진다
    timer = setTimeout(run, 0);
  };

  return {
    add(tick) {
      ticks.add(tick);
      wake();
      return () => {
        ticks.delete(tick);
      };
    },
    wake,
    dispose() {
      disposed = true;
      ticks.clear();
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    },
    isScheduled() {
      return timer !== null;
    },
  };
}
