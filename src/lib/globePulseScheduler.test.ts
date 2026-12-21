import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createGlobePulseScheduler,
  GLOBE_PULSE_TICK_MS,
} from "./globePulseScheduler";

describe("지구본 펄스 스케줄러", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("할 일이 없으면 한 번 확인하고 타이머를 완전히 놓는다", () => {
    const scheduler = createGlobePulseScheduler();
    const tick = vi.fn(() => false);
    scheduler.add(tick);
    // 등록 직후 한 번 확인하는 0ms 타이머만 있다
    vi.advanceTimersByTime(0);
    expect(tick).toHaveBeenCalledTimes(1);
    expect(scheduler.isScheduled()).toBe(false);
    // 유휴 상태에서 10초를 지나도 웨이크업이 없다
    vi.advanceTimersByTime(10_000);
    expect(tick).toHaveBeenCalledTimes(1);
  });

  it("활성 펄스가 있는 동안만 100ms 간격으로 돌고, 끝나면 멈춘다", () => {
    const scheduler = createGlobePulseScheduler();
    let remaining = 3;
    const tick = vi.fn(() => {
      remaining -= 1;
      return remaining > 0;
    });
    scheduler.add(tick);
    vi.advanceTimersByTime(0);
    expect(tick).toHaveBeenCalledTimes(1);
    expect(scheduler.isScheduled()).toBe(true);

    vi.advanceTimersByTime(GLOBE_PULSE_TICK_MS);
    expect(tick).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(GLOBE_PULSE_TICK_MS);
    expect(tick).toHaveBeenCalledTimes(3);
    // 세 번째 틱이 false를 돌려줬으니 더 이상 타이머가 없다
    expect(scheduler.isScheduled()).toBe(false);
    vi.advanceTimersByTime(5_000);
    expect(tick).toHaveBeenCalledTimes(3);
  });

  it("여러 펄스를 하나의 타이머로 함께 돌린다", () => {
    const scheduler = createGlobePulseScheduler();
    let a = true;
    let b = true;
    const tickA = vi.fn(() => a);
    const tickB = vi.fn(() => b);
    scheduler.add(tickA);
    scheduler.add(tickB);

    vi.advanceTimersByTime(0);
    expect(tickA).toHaveBeenCalledTimes(1);
    expect(tickB).toHaveBeenCalledTimes(1);

    a = false;
    vi.advanceTimersByTime(GLOBE_PULSE_TICK_MS);
    expect(tickA).toHaveBeenCalledTimes(2);
    expect(tickB).toHaveBeenCalledTimes(2);
    expect(scheduler.isScheduled()).toBe(true);

    b = false;
    vi.advanceTimersByTime(GLOBE_PULSE_TICK_MS);
    expect(scheduler.isScheduled()).toBe(false);
  });

  it("유휴 중 wake()가 새 펄스를 곧바로 깨우고, 겹친 wake는 하나로 합친다", () => {
    const scheduler = createGlobePulseScheduler();
    let active = false;
    const tick = vi.fn(() => active);
    scheduler.add(tick);
    vi.advanceTimersByTime(0);
    expect(scheduler.isScheduled()).toBe(false);

    active = true;
    scheduler.wake();
    scheduler.wake();
    scheduler.wake();
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(0);
    expect(tick).toHaveBeenCalledTimes(2);
    expect(scheduler.isScheduled()).toBe(true);
  });

  it("dispose()는 예약된 타이머를 지우고 더 깨우지 않는다", () => {
    const scheduler = createGlobePulseScheduler();
    const tick = vi.fn(() => true);
    scheduler.add(tick);
    vi.advanceTimersByTime(0);
    expect(scheduler.isScheduled()).toBe(true);
    scheduler.dispose();
    expect(scheduler.isScheduled()).toBe(false);
    scheduler.wake();
    vi.advanceTimersByTime(1_000);
    expect(tick).toHaveBeenCalledTimes(1);
  });
});
