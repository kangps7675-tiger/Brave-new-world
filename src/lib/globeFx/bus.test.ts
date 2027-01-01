import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  emitGlobeFx,
  getFxEvents,
  getGlobeFxStats,
  isValidFxPoint,
  noteConfirmedUpgrade,
  refreshGlobeFxRecent,
  resetGlobeFxForTest,
  subscribeGlobeFx,
  subscribeGlobeFxStats,
} from "./bus";
import type { FxEvent } from "./model";

const NOW = 1_800_000_000_000;
const e = (id: string, extra: Partial<FxEvent> = {}): FxEvent => ({ id, lat: 37, lng: 127, at: NOW, sev: 2, verdict: null, ...extra });

describe("globeFx 저장소", () => {
  beforeEach(() => resetGlobeFxForTest());

  it("좌표가 없거나 깨졌거나 0,0이면 버린다", () => {
    expect(isValidFxPoint(0, 0)).toBe(false);
    expect(isValidFxPoint(NaN, 10)).toBe(false);
    expect(isValidFxPoint(91, 10)).toBe(false);
    expect(emitGlobeFx(e("a", { lat: 0, lng: 0 }), NOW)).toBe(false);
    expect(getFxEvents()).toHaveLength(0);
  });

  it("같은 id는 한 번만 받고 구독자에게 알린다", () => {
    const seen = vi.fn();
    subscribeGlobeFx(seen);
    expect(emitGlobeFx(e("a"), NOW)).toBe(true);
    expect(emitGlobeFx(e("a"), NOW)).toBe(false);
    expect(seen).toHaveBeenCalledTimes(1);
    expect(getGlobeFxStats().total).toBe(1);
  });

  it("한 구독자가 던져도 다른 구독자는 받는다", () => {
    const ok = vi.fn();
    subscribeGlobeFx(() => {
      throw new Error("boom");
    });
    subscribeGlobeFx(ok);
    expect(() => emitGlobeFx(e("a"), NOW)).not.toThrow();
    expect(ok).toHaveBeenCalled();
  });

  it("확인 승급 수와 최근 건수를 세고, 같은 값이면 알리지 않는다", () => {
    const listener = vi.fn();
    subscribeGlobeFxStats(listener);
    emitGlobeFx(e("a"), NOW);
    noteConfirmedUpgrade(NOW);
    expect(getGlobeFxStats()).toEqual({ total: 1, confirmedUp: 1, recent: 1, lastAt: NOW });
    const calls = listener.mock.calls.length;
    refreshGlobeFxRecent(NOW);
    expect(listener.mock.calls.length).toBe(calls);
  });

  it("10분이 지나면 최근 건수에서 빠진다", () => {
    emitGlobeFx(e("a"), NOW);
    refreshGlobeFxRecent(NOW + 11 * 60_000);
    expect(getGlobeFxStats().recent).toBe(0);
    expect(getGlobeFxStats().total).toBe(1);
  });
});
