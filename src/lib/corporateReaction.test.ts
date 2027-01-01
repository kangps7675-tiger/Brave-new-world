import { describe, expect, it } from "vitest";
import { computeCorporateReaction, pickCorporateReactionSymbols } from "@/lib/corporateReaction";
import { REACTION_BAR_MS } from "@/lib/flashReaction";

const BAR = REACTION_BAR_MS;
const T0 = Date.UTC(2027, 0, 5, 15, 0, 0);
const bar = (i: number, c: number) => ({ t: T0 + i * BAR, c, o: c, h: c, l: c });

describe("pickCorporateReactionSymbols", () => {
  const now = T0 + 120 * 60_000;
  it("15분 안·6시간 넘은 기사와 중복 종목은 받지 않는다", () => {
    const picked = pickCorporateReactionSymbols(
      [
        { pubAt: now - 5 * 60_000, symbol: "NVDA" },
        { pubAt: now - 30 * 60_000, symbol: "AAPL" },
        { pubAt: now - 40 * 60_000, symbol: "AAPL" },
        { pubAt: now - 7 * 3_600_000, symbol: "MSFT" },
        { pubAt: null, symbol: "TSLA" },
        { pubAt: now - 60 * 60_000, symbol: undefined },
      ],
      now,
    );
    expect(picked).toEqual(["AAPL"]);
  });
  it("최신순으로 상한까지만 고른다", () => {
    const rows = Array.from({ length: 10 }, (_, i) => ({ pubAt: now - (20 + i) * 60_000, symbol: `S${i}` }));
    expect(pickCorporateReactionSymbols(rows, now, 3)).toEqual(["S0", "S1", "S2"]);
  });
});

describe("computeCorporateReaction", () => {
  const points = [bar(0, 100), bar(1, 100), bar(2, 101), bar(3, 102), bar(4, 103)];
  it("발표 뒤 닫힌 마지막 봉과 발표 전 마지막 봉의 종가 차이를 %로 낸다", () => {
    const pub = T0 + 2 * BAR + 60_000; // 봉 1이 닫힌 뒤, 봉 2가 열려 있는 동안
    const now = T0 + 4 * BAR + 60_000;
    const r = computeCorporateReaction("NVDA", pub, points, now);
    expect(r.state).toBe("ready");
    if (r.state === "ready") {
      expect(r.value).toBeCloseTo(2, 5);
      expect(r.minutes).toBeGreaterThan(0);
    }
  });
  it("15분이 안 지났으면 집계 중, 6시간이 넘었거나 시각이 없으면 없음", () => {
    expect(computeCorporateReaction("NVDA", T0 + 60_000, points, T0 + 5 * 60_000).state).toBe("pending");
    expect(computeCorporateReaction("NVDA", T0, points, T0 + 7 * 3_600_000).state).toBe("none");
    expect(computeCorporateReaction("NVDA", null, points, T0).state).toBe("none");
  });
  it("봉이 없거나 휴장으로 기준 봉이 멀면 값을 채우지 않는다", () => {
    expect(computeCorporateReaction("NVDA", T0 + 2 * BAR, undefined, T0 + 4 * BAR).state).toBe("none");
    const gap = [bar(0, 100), bar(1, 100)];
    expect(computeCorporateReaction("NVDA", T0 + 10 * BAR, gap, T0 + 12 * BAR).state).toBe("none");
  });
});
