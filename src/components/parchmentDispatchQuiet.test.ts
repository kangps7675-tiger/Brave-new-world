import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/** 속보 도착음이 방금 울렸으면 같은 속보로 열리는 양피지 창이 모스 타전음을 한 번 더 내지 않는다. */
describe("양피지 창 타전음", () => {
  const src = readFileSync(new URL("./ParchmentLetter.tsx", import.meta.url), "utf8");

  it("도착음 직후에는 타전음을 건너뛴다", () => {
    expect(src).toContain("playBreakingDispatch && !arrivalBreakingRecentlyPlayed()");
  });
});
