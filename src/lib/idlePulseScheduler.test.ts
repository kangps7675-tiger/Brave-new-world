import { describe, expect, it } from "vitest";
import { createIdlePulseScheduler, IDLE_PULSE_TICK_MS } from "@/lib/idlePulseScheduler";

describe("idlePulseScheduler — 맥동 셋을 한 타이머로 묶는다", () => {
  function fakeHost() {
    let intervalCb: (() => void) | null = null;
    let intervalMs = 0;
    let cleared = 0;
    let nowMs = 5000;
    return {
      host: {
        setInterval: (fn: () => void, ms: number) => {
          intervalCb = fn;
          intervalMs = ms;
          return 1;
        },
        clearInterval: () => {
          cleared += 1;
          intervalCb = null;
        },
        now: () => nowMs,
      },
      fire: (at?: number) => {
        if (at != null) nowMs = at;
        intervalCb?.();
      },
      get intervalMs() {
        return intervalMs;
      },
      get cleared() {
        return cleared;
      },
      calls: [] as Array<[string, number]>,
    };
  }

  it("구독자 수와 무관하게 타이머는 하나만 돌고, 한 틱에 모든 구독자를 같은 시각으로 부른다", () => {
    const f = fakeHost();
    const scheduler = createIdlePulseScheduler(f.host);
    const offA = scheduler.subscribe((now) => f.calls.push(["a", now]));
    const offB = scheduler.subscribe((now) => f.calls.push(["b", now]));
    const offC = scheduler.subscribe((now) => f.calls.push(["c", now]));
    expect(scheduler.listenerCount()).toBe(3);
    expect(f.intervalMs).toBe(IDLE_PULSE_TICK_MS);
    expect(IDLE_PULSE_TICK_MS).toBeGreaterThanOrEqual(120);
    expect(IDLE_PULSE_TICK_MS).toBeLessThanOrEqual(170);

    f.fire(7000);
    expect(f.calls).toEqual([["a", 7000], ["b", 7000], ["c", 7000]]);

    offA();
    offB();
    expect(scheduler.isRunning()).toBe(true);
    offC();
    expect(scheduler.isRunning()).toBe(false);
    expect(f.cleared).toBe(1);

    // 다시 구독하면 타이머가 다시 켜진다
    const offD = scheduler.subscribe((now) => f.calls.push(["d", now]));
    expect(scheduler.isRunning()).toBe(true);
    f.fire(9000);
    expect(f.calls.at(-1)).toEqual(["d", 9000]);
    offD();
    expect(f.cleared).toBe(2);
  });
});
