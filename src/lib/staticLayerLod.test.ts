import { describe, expect, it } from "vitest";
import { SHIPPING_LANE_MAX_BY_TIER } from "@/lib/staticLayerLod";

describe("shipping lane LOD", () => {
  it("shows the whole worldwide network at the global view", () => {
    // Benden(2022) 전 세계 항로는 239구간 — 전역에서 잘리면 횡단 항로가 끊겨 보인다.
    expect(SHIPPING_LANE_MAX_BY_TIER.global).toBeGreaterThanOrEqual(1000);
  });

  it("never shrinks when zooming in", () => {
    const order = ["global", "continent", "regional", "near", "village"] as const;
    for (let i = 1; i < order.length; i += 1) {
      expect(SHIPPING_LANE_MAX_BY_TIER[order[i]!]).toBeGreaterThanOrEqual(
        SHIPPING_LANE_MAX_BY_TIER[order[i - 1]!],
      );
    }
  });
});
