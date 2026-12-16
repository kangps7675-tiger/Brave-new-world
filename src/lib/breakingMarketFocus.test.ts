import { beforeEach, describe, expect, it } from "vitest";
import {
  clearBreakingMarketFocus,
  focusBreakingMarket,
  getBreakingMarketFocus,
  resetBreakingMarketFocus,
  subscribeBreakingMarketFocus,
} from "@/lib/breakingMarketFocus";

describe("속보 시점 시세 창 상태", () => {
  beforeEach(() => {
    resetBreakingMarketFocus();
  });

  it("자산·시각·제목을 세우고 구독자에게 알린다", () => {
    let calls = 0;
    const unsubscribe = subscribeBreakingMarketFocus(() => {
      calls += 1;
    });
    focusBreakingMarket({ symbol: "BZ=F", at: 1_000, title: "호르무즈 통항 중단" });
    expect(getBreakingMarketFocus()).toMatchObject({
      symbol: "BZ=F",
      at: 1_000,
      title: "호르무즈 통항 중단",
      seq: 1,
    });
    expect(calls).toBe(1);
    unsubscribe();
  });

  it("심볼이 비었거나 시각이 숫자가 아니면 세우지 않는다", () => {
    focusBreakingMarket({ symbol: "  ", at: 1_000 });
    focusBreakingMarket({ symbol: "BZ=F", at: Number.NaN });
    expect(getBreakingMarketFocus()).toBeNull();
  });

  it("닫으면 null이 되고, 같은 자산을 다시 부르면 seq가 는다", () => {
    focusBreakingMarket({ symbol: "GC=F", at: 2_000 });
    clearBreakingMarketFocus();
    expect(getBreakingMarketFocus()).toBeNull();
    focusBreakingMarket({ symbol: "GC=F", at: 2_000 });
    expect(getBreakingMarketFocus()?.seq).toBe(2);
  });
});
