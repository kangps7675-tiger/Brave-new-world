import { describe, expect, it } from "vitest";
import { theaterFromTitle } from "@/lib/news/theaterFromTitle";

describe("세계면 기사 전장 고르기 (2026-12-23)", () => {
  it("한 전장 낱말만 있으면 그 전장", () => {
    expect(theaterFromTitle("Ukraine claims first successful FP-7 ballistic missile strike")).toBe("russia-ukraine");
    expect(theaterFromTitle("Attacks Spread Across Persian Gulf, as Targets in Iraq and Kuwait Are Hit")).toBe("middle-east");
    expect(theaterFromTitle("N. Korea condemns Japan's revised security documents")).toBe(null);
  });

  it("낱말이 없거나 비기면 null", () => {
    expect(theaterFromTitle("Serbia Factory Blast Kills 20")).toBe(null);
    expect(theaterFromTitle("Russia and Iran sign defense pact")).toBe(null);
  });

  it("더 많이 나온 전장을 고른다", () => {
    expect(theaterFromTitle("Russian drones hit Kyiv as Iran denies supplying parts")).toBe("russia-ukraine");
  });
});
