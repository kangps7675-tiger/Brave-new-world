import { describe, expect, it } from "vitest";
import { hasTiming, leadTimingOf } from "@/lib/marketLeadTiming";

const NOW = Date.parse("2026-12-16T06:00:00Z");
const MIN = 60_000;

/** 10분 간격 점. priceAt(분 전)이 확률(0~1)을 돌려준다 */
function series(priceAt: (minutesAgo: number) => number, fromMinutesAgo = 300, stepMin = 10, untilMinutesAgo = 0) {
  const out: Array<{ t: number; p: number }> = [];
  for (let m = fromMinutesAgo; m >= untilMinutesAgo; m -= stepMin) {
    out.push({ t: Math.floor((NOW - m * MIN) / 1000), p: priceAt(m) });
  }
  return out;
}

describe("leadTimingOf", () => {
  it("속보 전에 올랐고 뒤에는 안 움직인 경우를 가른다", () => {
    // 속보는 60분 전. 그 3시간 전(240분 전)부터 60분 전까지 0.30 → 0.36, 그 뒤는 0.36 그대로.
    const points = series((m) => (m >= 60 ? 0.3 + ((240 - Math.min(m, 240)) / 180) * 0.06 : 0.36));
    const t = leadTimingOf(points, NOW - 60 * MIN, NOW);
    expect(t.beforePp).toBeCloseTo(6, 0);
    expect(t.movedBefore).toBe(true);
    expect(t.afterPp).toBe(0);
    expect(t.afterMinutes).toBe(60);
    expect(hasTiming(t)).toBe(true);
  });

  it("속보 뒤에 움직인 경우는 뒤 구간에 잡힌다", () => {
    const points = series((m) => (m > 60 ? 0.4 : 0.4 + ((60 - m) / 60) * 0.05));
    const t = leadTimingOf(points, NOW - 60 * MIN, NOW);
    expect(t.beforePp).toBe(0);
    expect(t.movedBefore).toBe(false);
    expect(t.afterPp).toBeCloseTo(5, 0);
  });

  it("점이 모자라면 아무것도 읽지 않는다", () => {
    const t = leadTimingOf([{ t: Math.floor(NOW / 1000), p: 0.4 }], NOW - 60 * MIN, NOW);
    expect(t).toEqual({ beforePp: null, afterPp: null, afterMinutes: null, movedBefore: false });
    expect(hasTiming(t)).toBe(false);
  });

  it("속보 3시간 전 점이 없으면 앞 구간만 비운다", () => {
    // 이력이 120분 전부터만 있다 → 속보(60분 전) 3시간 전 값을 못 읽는다
    const points = series(() => 0.5, 120, 5);
    const t = leadTimingOf(points, NOW - 60 * MIN, NOW);
    expect(t.beforePp).toBeNull();
    expect(t.afterPp).toBe(0);
  });

  it("속보가 방금이면 뒤 구간은 아직 읽지 않는다", () => {
    const points = series(() => 0.5);
    const t = leadTimingOf(points, NOW - 5 * MIN, NOW);
    expect(t.afterPp).toBeNull();
    expect(t.beforePp).toBe(0);
  });

  it("마지막 점이 오래됐으면 뒤 구간을 읽지 않는다", () => {
    // 마지막 점이 90분 전
    const points = series(() => 0.5, 300, 10, 90);
    const t = leadTimingOf(points, NOW - 120 * MIN, NOW);
    expect(t.afterPp).toBeNull();
  });

  it("시각이 숫자가 아니면 비운다", () => {
    expect(leadTimingOf(series(() => 0.5), Number.NaN, NOW).beforePp).toBeNull();
  });
});
