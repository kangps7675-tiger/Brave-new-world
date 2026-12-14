import { describe, expect, it } from "vitest";
import { GLOBAL_CHROME_MAX_ZOOM, isGlobalOverviewZoom } from "@/lib/globeGlobalChrome";

describe("isGlobalOverviewZoom", () => {
  it("treats the boot orbit and the widest orbit as global", () => {
    // 부트 고도 6.05 ≈ zoom 3.11, 최대 궤도 7.2 ≈ zoom 2.53
    expect(isGlobalOverviewZoom(3.11)).toBe(true);
    expect(isGlobalOverviewZoom(2.53)).toBe(true);
    expect(isGlobalOverviewZoom(2.2)).toBe(true);
  });

  it("turns overlays back on one step in", () => {
    expect(isGlobalOverviewZoom(GLOBAL_CHROME_MAX_ZOOM)).toBe(false);
    expect(isGlobalOverviewZoom(4.2)).toBe(false);
    expect(isGlobalOverviewZoom(6)).toBe(false);
  });

  it("does not hide overlays when the zoom is unknown", () => {
    expect(isGlobalOverviewZoom(undefined)).toBe(false);
    expect(isGlobalOverviewZoom(Number.NaN)).toBe(false);
  });
});
