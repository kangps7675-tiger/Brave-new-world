import { describe, expect, it } from "vitest";
import { parseSpikeRule, SPIKE_RULE_DEFAULT, spikeRuleAllows } from "@/lib/polymarket/spikePrefs";
import { createSpikeWatch, observeSpikePrice } from "@/lib/polymarket/spikeWatch";

describe("알림 규칙", () => {
  it("저장값이 없거나 깨지면 기본값이다", () => {
    expect(parseSpikeRule(null)).toEqual(SPIKE_RULE_DEFAULT);
    expect(parseSpikeRule("{broken")).toEqual(SPIKE_RULE_DEFAULT);
    expect(parseSpikeRule(JSON.stringify({ thresholdPp: 7, direction: "x" }))).toEqual(SPIKE_RULE_DEFAULT);
  });

  it("허용된 값은 그대로 읽는다", () => {
    expect(parseSpikeRule(JSON.stringify({ thresholdPp: 5, direction: "down" }))).toEqual({
      thresholdPp: 5,
      direction: "down",
    });
  });

  it("방향 규칙이 반대 움직임을 거른다", () => {
    expect(spikeRuleAllows({ thresholdPp: 3, direction: "up" }, "drop")).toBe(false);
    expect(spikeRuleAllows({ thresholdPp: 3, direction: "up" }, "spike")).toBe(true);
    expect(spikeRuleAllows({ thresholdPp: 3, direction: "both" }, "drop")).toBe(true);
  });

  it("5%p 규칙이면 4%p 움직임은 울리지 않고 6%p는 울린다", () => {
    const quiet = createSpikeWatch();
    observeSpikePrice(quiet, 0.5, 0, { threshold: 0.05 });
    expect(observeSpikePrice(quiet, 0.54, 10_000, { threshold: 0.05 })).toBeNull();
    const loud = createSpikeWatch();
    observeSpikePrice(loud, 0.5, 0, { threshold: 0.05 });
    expect(observeSpikePrice(loud, 0.56, 10_000, { threshold: 0.05 })?.direction).toBe("spike");
  });
});
