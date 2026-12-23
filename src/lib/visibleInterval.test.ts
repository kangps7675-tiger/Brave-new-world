import { afterEach, describe, expect, it, vi } from "vitest";
import { visibleInterval } from "./visibleInterval";

/**
 * 배경 탭 폴링 방지.
 *
 *  - 탭이 숨으면 인터벌을 멈추고, 돌아오면 한 번 바로 갱신한 뒤 재개한다.
 *  - 숨은 채로 시작하면 인터벌을 만들지 않는다.
 */

function fakeBrowser(hidden = false) {
  let nextId = 1;
  const intervals = new Map<number, () => void>();
  const timeouts = new Map<number, () => void>();
  const listeners = new Set<() => void>();
  const win = {
    setInterval: vi.fn((fn: () => void) => {
      const id = nextId++;
      intervals.set(id, fn);
      return id;
    }),
    clearInterval: vi.fn((id: number) => {
      intervals.delete(id);
    }),
    setTimeout: vi.fn((fn: () => void) => {
      const id = nextId++;
      timeouts.set(id, fn);
      return id;
    }),
    clearTimeout: vi.fn((id: number) => {
      timeouts.delete(id);
    }),
  };
  const doc = {
    hidden,
    addEventListener: vi.fn((_event: string, cb: () => void) => {
      listeners.add(cb);
    }),
    removeEventListener: vi.fn((_event: string, cb: () => void) => {
      listeners.delete(cb);
    }),
  };
  vi.stubGlobal("window", win);
  vi.stubGlobal("document", doc);
  return {
    win,
    doc,
    intervals,
    timeouts,
    listeners,
    setHidden(next: boolean) {
      doc.hidden = next;
      for (const listener of [...listeners]) listener();
    },
    tick() {
      for (const run of [...intervals.values()]) run();
    },
    runResumeTimers() {
      for (const [id, fn] of [...timeouts]) {
        timeouts.delete(id);
        fn();
      }
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("visibleInterval", () => {
  it("보이는 탭에서는 인터벌이 돌고, 숨으면 멈추고, 돌아오면 한 번 즉시 실행 후 재개한다", () => {
    const browser = fakeBrowser(false);
    const fn = vi.fn();

    const stop = visibleInterval(fn, 1_000);
    expect(browser.intervals.size).toBe(1);
    for (const run of browser.intervals.values()) run();
    expect(fn).toHaveBeenCalledTimes(1);

    // 숨은 탭 — 인터벌이 사라지고 더는 불리지 않는다
    browser.setHidden(true);
    expect(browser.intervals.size).toBe(0);
    expect(browser.win.clearInterval).toHaveBeenCalled();

    // 돌아옴 — 재개 + 복귀 즉시 한 번
    browser.setHidden(false);
    expect(browser.intervals.size).toBe(1);
    browser.runResumeTimers();
    expect(fn).toHaveBeenCalledTimes(2);

    stop();
    expect(browser.intervals.size).toBe(0);
    expect(browser.listeners.size).toBe(0);
  });

  it("숨은 채로 시작하면 인터벌을 만들지 않는다", () => {
    const browser = fakeBrowser(true);
    const fn = vi.fn();
    visibleInterval(fn, 1_000);
    expect(browser.win.setInterval).not.toHaveBeenCalled();
    browser.tick();
    expect(fn).not.toHaveBeenCalled();
  });

  it("immediateOnResume=false 면 돌아와도 즉시 실행하지 않고 재개만 한다", () => {
    const browser = fakeBrowser(false);
    const fn = vi.fn();
    visibleInterval(fn, 1_000, { immediateOnResume: false });
    browser.setHidden(true);
    browser.setHidden(false);
    browser.runResumeTimers();
    expect(fn).not.toHaveBeenCalled();
    expect(browser.intervals.size).toBe(1);
  });

  it("주기가 0이거나 NaN이면 폴링하지 않는다", () => {
    const browser = fakeBrowser(false);
    visibleInterval(() => undefined, 0);
    visibleInterval(() => undefined, Number.NaN);
    expect(browser.win.setInterval).not.toHaveBeenCalled();
  });
});
