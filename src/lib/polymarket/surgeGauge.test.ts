import { describe, expect, it } from "vitest";
import {
  SURGE_GAUGE_FULL_PP,
  SURGE_GAUGE_THRESHOLD_PP,
  surgeGaugeAria,
  surgeGaugeFraction,
  surgeGaugeThresholdFraction,
} from "./surgeGauge";

describe("예측시장 급변 게이지", () => {
  it("실제 움직임 폭(delta)만 게이지 채움으로 옮긴다", () => {
    expect(surgeGaugeFraction(0.042)).toBeCloseTo(0.42, 5);
    expect(surgeGaugeFraction(-0.06)).toBeCloseTo(0.6, 5);
    expect(surgeGaugeFraction(0.25)).toBe(1);
    expect(surgeGaugeFraction(0)).toBe(0);
  });

  it("값이 없거나 깨지면 0으로 두고 지어내지 않는다", () => {
    expect(surgeGaugeFraction(Number.NaN)).toBe(0);
    expect(surgeGaugeFraction(0.04, 0)).toBe(0);
  });

  it("문턱 표시는 3%p / 10%p 위치다", () => {
    expect(SURGE_GAUGE_THRESHOLD_PP).toBe(3);
    expect(SURGE_GAUGE_FULL_PP).toBe(10);
    expect(surgeGaugeThresholdFraction()).toBeCloseTo(0.3, 5);
    expect(surgeGaugeThresholdFraction(20)).toBe(1);
  });

  it("접근성 라벨에 실제 폭과 문턱을 적는다", () => {
    expect(surgeGaugeAria(0.042, false)).toContain("4.2%p");
    expect(surgeGaugeAria(0.042, true)).toContain("4.2 pp");
  });
});
