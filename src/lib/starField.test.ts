import { describe, expect, it } from "vitest";
import { makeStars } from "./starField";

describe("makeStars", () => {
  it("같은 시드면 같은 별을 낸다", () => {
    expect(makeStars(1600, 900)).toEqual(makeStars(1600, 900));
  });

  it("면적에 비례해 별이 늘고 900개를 넘지 않는다", () => {
    const small = makeStars(800, 600).length;
    const big = makeStars(1920, 1080).length;
    expect(big).toBeGreaterThan(small);
    expect(makeStars(8000, 8000).length).toBe(900);
  });

  it("값이 범위 안에 있다", () => {
    for (const s of makeStars(1600, 900)) {
      expect(s.x).toBeGreaterThanOrEqual(0);
      expect(s.x).toBeLessThan(1);
      expect(s.y).toBeGreaterThanOrEqual(0);
      expect(s.y).toBeLessThan(1);
      expect(s.alpha).toBeGreaterThan(0);
      expect(s.alpha).toBeLessThanOrEqual(1);
      expect(s.r).toBeGreaterThan(0);
    }
  });

  it("0 크기 화면에는 별이 없다", () => {
    expect(makeStars(0, 0)).toEqual([]);
  });
});
