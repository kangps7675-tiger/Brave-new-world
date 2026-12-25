import { describe, expect, it } from "vitest";
import { theatersForZoom } from "./conflictTheaterZoom";

const ALL = ["ukraine", "iran", "taiwan", "korea", "kuril", "baltic"] as const;
const FOUR = new Set<(typeof ALL)[number]>(["ukraine", "iran", "taiwan", "korea"]);

describe("확대하면 전장 필터가 풀린다", () => {
  it("지구·대륙 단계에서는 켜 둔 전장만 쓴다", () => {
    expect(theatersForZoom(FOUR, ALL, "global")).toBe(FOUR);
    expect(theatersForZoom(FOUR, ALL, "continent")).toBe(FOUR);
  });

  it("지역·근접·마을 단계에서는 모든 전장이 들어온다", () => {
    for (const tier of ["regional", "near", "village"] as const) {
      expect([...theatersForZoom(FOUR, ALL, tier)].sort()).toEqual([...ALL].sort());
    }
  });
});
