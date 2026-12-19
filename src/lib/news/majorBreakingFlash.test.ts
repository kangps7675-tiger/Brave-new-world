import { describe, expect, it } from "vitest";
import { isMajorBreakingFlashHero } from "./majorBreakingFlash";

describe("속보 양피지는 중대한 속보에만", () => {
  it("실제로 벌어진 타격·핵 실험·봉쇄·거시 큰 속보는 연다", () => {
    expect(isMajorBreakingFlashHero({ title: "Russian missile strike on Kyiv kills 5" })).toBe(true);
    expect(isMajorBreakingFlashHero({ title: "North Korea conducts nuclear test" })).toBe(true);
    expect(isMajorBreakingFlashHero({ title: "Fed cuts rates by 50 basis points" })).toBe(true);
  });

  it("한국어 제목이 중대하면 연다", () => {
    expect(isMajorBreakingFlashHero({ title: "Update from region", titleKo: "키이우에 미사일 공습으로 5명 사망" })).toBe(true);
  });

  it("외교 회담·경고·예고는 열지 않는다", () => {
    expect(isMajorBreakingFlashHero({ title: "Foreign ministers meet in Geneva for ceasefire talks" })).toBe(false);
    expect(isMajorBreakingFlashHero({ title: "Iran warns of possible strikes on shipping" })).toBe(false);
    expect(isMajorBreakingFlashHero(null)).toBe(false);
  });
});
