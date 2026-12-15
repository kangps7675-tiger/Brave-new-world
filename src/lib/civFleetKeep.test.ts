import { describe, expect, it } from "vitest";
import { FLEET_KEEP_MAX_MS, decideCivFleet } from "@/lib/civFleetKeep";

const base = { prevCount: 2400, prevAt: 1_000, nextCount: 2300, nextIsDemo: false, now: 60_000 };

describe("decideCivFleet", () => {
  it("비슷한 크기의 새 응답은 받는다", () => {
    expect(decideCivFleet(base)).toBe("take");
  });
  it("2400대 목록을 240대짜리 거점 응답이 덮지 않는다", () => {
    expect(decideCivFleet({ ...base, nextCount: 240 })).toBe("keep");
  });
  it("데모 점은 실제 목록을 덮지 않는다", () => {
    expect(decideCivFleet({ ...base, nextCount: 2400, nextIsDemo: true })).toBe("keep");
  });
  it("붙들고 있던 목록이 5분 넘게 낡으면 얇아도 받는다", () => {
    expect(decideCivFleet({ ...base, nextCount: 240, now: 1_000 + FLEET_KEEP_MAX_MS + 1 })).toBe("take");
  });
  it("원래 얇은 목록이나 빈 목록은 비교하지 않는다", () => {
    expect(decideCivFleet({ ...base, prevCount: 60, nextCount: 10 })).toBe("take");
    expect(decideCivFleet({ ...base, prevCount: 0, prevAt: null, nextCount: 5 })).toBe("take");
  });
});
