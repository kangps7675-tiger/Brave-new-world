import { describe, expect, it } from "vitest";
import {
  BASELINE_MULTIPLE_CAP,
  BASELINE_Z_CAP,
  baselineChipTone,
  computeBaselineFromMean,
  computeSignalBaseline,
  formatBaselineChip,
  formatBaselineMultiple,
  formatBaselineZ,
  normalizeSignalBaseline,
  type SignalBaseline,
} from "@/lib/signalBaseline";

describe("computeSignalBaseline", () => {
  it("평시 표본의 평균·중앙값·표준편차로 배수와 Z를 계산한다", () => {
    // 평시 10, 12, 14, 10, 12, 14, 10 → 평균 11.714…, 표준편차(표본) ≈ 1.704
    const samples = [10, 12, 14, 10, 12, 14, 10];
    const current = 24;
    const b = computeSignalBaseline({ current, samples, windowDays: 7, minSamples: 7 });
    expect(b.status).toBe("ok");
    if (b.status !== "ok") return;
    expect(b.sampleCount).toBe(7);
    expect(b.windowDays).toBe(7);
    expect(b.mean).toBeCloseTo(11.7143, 3);
    expect(b.median).toBe(12);
    expect(b.stdDev).toBeCloseTo(1.7995, 3);
    expect(b.multiple).toBeCloseTo(24 / (82 / 7), 2);
    expect(b.zScore).toBeGreaterThan(6.8);
    expect(b.level).toBe("extreme");
  });

  it("표본이 minSamples 미만이면 숫자를 만들지 않고 collecting을 돌려준다", () => {
    const b = computeSignalBaseline({ current: 50, samples: [10, 12, 11], windowDays: 7, minSamples: 7 });
    expect(b).toEqual({ status: "collecting", sampleCount: 3, minSamples: 7, windowDays: 7 });
    expect(formatBaselineChip(b, "ko")).toBe("기준선 수집 중 · 3/7일");
    expect(formatBaselineChip(b, "en")).toBe("Collecting baseline · 3/7d");
    expect(baselineChipTone(b)).toBe("muted");
  });

  it("표본이 하나도 없어도 collecting — 기준선 수집 중으로 적는다", () => {
    const b = computeSignalBaseline({ current: 5, samples: [], minSamples: 5 });
    expect(b.status).toBe("collecting");
    if (b.status !== "collecting") return;
    expect(b.sampleCount).toBe(0);
    expect(formatBaselineChip(b, "ko")).toBe("기준선 수집 중 · 0/5일");
  });

  it("NaN·Infinity·음수 표본은 빼고 센다 — 깨진 점이 평균을 망치지 않는다", () => {
    const b = computeSignalBaseline({
      current: 10,
      samples: [10, Number.NaN, 10, Number.POSITIVE_INFINITY, -3, 10, 10, 10],
      minSamples: 5,
    });
    expect(b.status).toBe("ok");
    if (b.status !== "ok") return;
    expect(b.sampleCount).toBe(5);
    expect(b.mean).toBe(10);
    // 표준편차 0 → Z는 만들지 않는다(0 나눗셈 방어)
    expect(b.zScore).toBeNull();
    expect(b.multiple).toBe(1);
  });

  it("현재 값이 유효하지 않으면 insufficient(invalid-current)", () => {
    const b = computeSignalBaseline({ current: Number.NaN, samples: [1, 2, 3], minSamples: 3 });
    expect(b).toMatchObject({ status: "insufficient", reason: "invalid-current", sampleCount: 3 });
    expect(formatBaselineChip(b, "ko")).toBe("표본 부족 · 미확인");
  });

  it("기준선 평균이 0이면 배수를 만들지 않는다 — 0 나눗셈 방어", () => {
    const b = computeSignalBaseline({ current: 12, samples: [0, 0, 0, 0, 0], minSamples: 5 });
    expect(b).toMatchObject({ status: "insufficient", reason: "zero-baseline" });
    expect(formatBaselineChip(b, "ko")).toBe("표본 부족 · 미확인");
  });

  it("표준편차가 0이어도 평균이 있으면 배수는 보여 주고 Z만 뺀다", () => {
    const b = computeSignalBaseline({ current: 25, samples: [10, 10, 10, 10, 10], minSamples: 5, windowDays: 5 });
    expect(b.status).toBe("ok");
    if (b.status !== "ok") return;
    expect(b.multiple).toBe(2.5);
    expect(b.zScore).toBeNull();
    expect(formatBaselineChip(b, "ko")).toBe("평시 대비 ×2.5 · 5일 기준");
  });

  it("극단값 방어 — Z는 ±9.9로, 배수 표시는 ×99.9+로 자른다", () => {
    const samples = [10, 11, 9, 10, 11, 9, 10]; // 평균 10, 표준편차 ≈ 0.816
    const b = computeSignalBaseline({ current: 100_000, samples, minSamples: 5 });
    expect(b.status).toBe("ok");
    if (b.status !== "ok") return;
    expect(b.zScore).toBe(BASELINE_Z_CAP);
    expect(b.multiple).toBeGreaterThan(100);
    expect(formatBaselineMultiple(b.multiple!)).toBe(`×${BASELINE_MULTIPLE_CAP.toFixed(1)}+`);
    expect(formatBaselineChip(b, "ko")).toContain("×99.9+");
    expect(formatBaselineChip(b, "ko")).toContain("Z +9.9");
  });

  it("평시보다 낮으면 배수 1 미만·음의 Z로 계산한다", () => {
    const samples = [20, 22, 18, 20, 22, 18, 20];
    const b = computeSignalBaseline({ current: 5, samples, minSamples: 7 });
    expect(b.status).toBe("ok");
    if (b.status !== "ok") return;
    expect(b.multiple).toBeCloseTo(0.25, 2);
    expect(b.zScore).toBeLessThan(-5);
    expect(formatBaselineChip(b, "ko")).toBe("평시 대비 ×0.3 · Z −9.2 · 14일 기준");
  });

  it("maxSamples보다 많으면 최신 표본만 쓴다", () => {
    const b = computeSignalBaseline({
      current: 20,
      samples: [999, 999, 999, 10, 10, 10],
      minSamples: 3,
      maxSamples: 3,
    });
    expect(b.status).toBe("ok");
    if (b.status !== "ok") return;
    expect(b.sampleCount).toBe(3);
    expect(b.mean).toBe(10);
  });
});

describe("computeBaselineFromMean (포트워치처럼 평균만 있는 자료)", () => {
  it("최근 7일 평균 / 30일 평균으로 배수를 만든다", () => {
    const b = computeBaselineFromMean({
      current: 23.5,
      mean: 100,
      sampleCount: 30,
      windowDays: 30,
      minSamples: 7,
    });
    expect(b.status).toBe("ok");
    if (b.status !== "ok") return;
    expect(b.multiple).toBe(0.235);
    expect(b.zScore).toBeNull();
    expect(formatBaselineChip(b, "ko")).toBe("평시 대비 ×0.2 · 30일 기준");
  });

  it("평균이 0이면 지어내지 않고 insufficient", () => {
    const b = computeBaselineFromMean({ current: 5, mean: 0, sampleCount: 30, windowDays: 30 });
    expect(b).toMatchObject({ status: "insufficient", reason: "zero-baseline" });
  });

  it("표본 수가 최소보다 적으면 collecting", () => {
    const b = computeBaselineFromMean({ current: 5, mean: 10, sampleCount: 3, windowDays: 30, minSamples: 7 });
    expect(b).toMatchObject({ status: "collecting", sampleCount: 3, minSamples: 7 });
  });
});

describe("formatBaselineChip · normalize", () => {
  it("ok 기준선은 배수·Z·창을 한 줄로 적는다", () => {
    const b: SignalBaseline = {
      status: "ok",
      multiple: 2.8125,
      zScore: 3.14,
      mean: 10,
      median: 10,
      stdDev: 2,
      current: 28.125,
      sampleCount: 14,
      windowDays: 14,
      minSamples: 7,
      level: "extreme",
    };
    expect(formatBaselineChip(b, "ko")).toBe("평시 대비 ×2.8 · Z +3.1 · 14일 기준");
    expect(formatBaselineChip(b, "en")).toBe("2.8× vs baseline · Z +3.1 · 14d baseline");
    expect(baselineChipTone(b)).toBe("extreme");
  });

  it("음의 Z는 유니코드 마이너스로 적는다", () => {
    expect(formatBaselineZ(-2.04)).toBe("−2.0");
    expect(formatBaselineZ(0)).toBe("0.0");
    expect(formatBaselineZ(Number.NaN)).toBe("—");
  });

  it("null·undefined 기준선은 칩을 만들지 않는다", () => {
    expect(formatBaselineChip(null, "ko")).toBeNull();
    expect(formatBaselineChip(undefined, "en")).toBeNull();
    expect(baselineChipTone(null)).toBe("muted");
  });

  it("normalizeSignalBaseline — 밖에서 온 JSON을 안전하게 정리한다", () => {
    expect(normalizeSignalBaseline(null)).toBeNull();
    expect(normalizeSignalBaseline({ status: "bogus" })).toBeNull();
    expect(normalizeSignalBaseline({ status: "ok", multiple: null, zScore: null })).toBeNull();
    expect(normalizeSignalBaseline({ status: "collecting", sampleCount: 2, minSamples: 7, windowDays: 7 })).toEqual({
      status: "collecting",
      sampleCount: 2,
      minSamples: 7,
      windowDays: 7,
    });
    const ok = normalizeSignalBaseline({
      status: "ok",
      multiple: 2.84,
      zScore: 99,
      mean: 10,
      median: 10,
      stdDev: 1,
      current: 28.4,
      sampleCount: 14,
      windowDays: 14,
      minSamples: 7,
      level: "extreme",
    });
    expect(ok).not.toBeNull();
    if (!ok || ok.status !== "ok") return;
    expect(ok.multiple).toBe(2.84);
    expect(ok.zScore).toBe(BASELINE_Z_CAP);
    expect(ok.level).toBe("extreme");
  });
});
