import { describe, expect, it } from "vitest";
import { HOVER_PICK_MIN_INTERVAL_MS, shouldRunHoverPick } from "@/lib/globeHoverThrottle";

describe("지도 호버 피킹 스로틀", () => {
  it("드래그·줌 중에는 호버 피킹을 하지 않는다", () => {
    expect(
      shouldRunHoverPick({ now: 10_000, lastAt: 0, moving: true, hidden: false }),
    ).toBe(false);
  });

  it("탭이 숨겨져 있으면 하지 않는다", () => {
    expect(
      shouldRunHoverPick({ now: 10_000, lastAt: 0, moving: false, hidden: true }),
    ).toBe(false);
  });

  it("첫 이동은 바로 처리한다", () => {
    expect(shouldRunHoverPick({ now: 10_000, lastAt: 0, moving: false, hidden: false })).toBe(
      true,
    );
  });

  it("50ms가 안 지났으면 건너뛴다 — 매 픽셀마다 피킹하지 않는다", () => {
    expect(
      shouldRunHoverPick({
        now: 10_000 + HOVER_PICK_MIN_INTERVAL_MS - 1,
        lastAt: 10_000,
        moving: false,
        hidden: false,
      }),
    ).toBe(false);
    expect(
      shouldRunHoverPick({
        now: 10_000 + HOVER_PICK_MIN_INTERVAL_MS,
        lastAt: 10_000,
        moving: false,
        hidden: false,
      }),
    ).toBe(true);
  });

  it("간격을 직접 줄 수 있다", () => {
    expect(
      shouldRunHoverPick({
        now: 1_010,
        lastAt: 1_000,
        moving: false,
        hidden: false,
        minIntervalMs: 10,
      }),
    ).toBe(true);
  });

  it("시각이 NaN이면 처리하지 않는다", () => {
    expect(
      shouldRunHoverPick({ now: Number.NaN, lastAt: 0, moving: false, hidden: false }),
    ).toBe(false);
  });
});
