import { describe, expect, it } from "vitest";
import { nextViinaDotDelay } from "./useViinaEventDots";

describe("VIINA 사건 점 재호출 간격", () => {
  it("성공하면 30분, 실패하면 2분부터 두 배씩 늘고 30분을 넘지 않는다", () => {
    expect(nextViinaDotDelay(0)).toBe(30 * 60_000);
    expect(nextViinaDotDelay(1)).toBe(2 * 60_000);
    expect(nextViinaDotDelay(2)).toBe(4 * 60_000);
    expect(nextViinaDotDelay(3)).toBe(8 * 60_000);
    expect(nextViinaDotDelay(10)).toBe(30 * 60_000);
  });
});
