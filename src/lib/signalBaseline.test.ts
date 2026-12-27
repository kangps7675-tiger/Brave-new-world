import { describe, expect, it } from "vitest";
import {
  BASELINE_MULTIPLE_CAP,
  BASELINE_Z_CAP,
  HOURLY_BASELINE_MIN_SAMPLES,
  baselineChipTone,
  computeBaselineFromMean,
  computeSignalBaseline,
  evaluateHourlyBaseline,
  formatBaselineChip,
  formatBaselineMultiple,
  formatBaselineZ,
  formatHourlyBaselineMessage,
  gridCellIdFor,
  normalizeSignalBaseline,
  parseGridCellId,
  shiftBucketHour,
  utcBucketHourOf,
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

describe("10° 격자 · 시간별 기준선 (evaluateHourlyBaseline)", () => {
  it("전세계 위경도를 10° 남서 모서리 칸 id로 바꾼다", () => {
    expect(gridCellIdFor(35.7, 129.1)).toBe("g10:30:120");
    expect(gridCellIdFor(-33.9, 18.4)).toBe("g10:-40:10");
    expect(gridCellIdFor(40, -10)).toBe("g10:40:-10");
    expect(gridCellIdFor(90, 180)).toBe("g10:80:170");
    expect(gridCellIdFor(-90, -180)).toBe("g10:-90:-180");
    expect(gridCellIdFor(0, 0)).toBeNull();
    expect(gridCellIdFor(Number.NaN, 10)).toBeNull();
    expect(gridCellIdFor(95, 10)).toBeNull();
    expect(gridCellIdFor(10, 181)).toBeNull();
  });

  it("격자 칸 id를 다시 좌표로 읽고, 모양이 어긋난 id는 거절한다", () => {
    expect(parseGridCellId("g10:30:120")).toEqual({ lat: 30, lng: 120 });
    expect(parseGridCellId("g10:-40:10")).toEqual({ lat: -40, lng: 10 });
    expect(parseGridCellId("g10:35:125")).toBeNull();
    expect(parseGridCellId("g10:90:0")).toBeNull();
    expect(parseGridCellId("g5:30:120")).toBeNull();
    expect(parseGridCellId("그리드")).toBeNull();
    expect(parseGridCellId(null)).toBeNull();
  });

  it("UTC 시간 버킷과 시간 이동이 날짜 경계를 넘는다", () => {
    expect(utcBucketHourOf(Date.parse("2026-12-26T10:47:11Z"))).toBe("2026-12-26T10");
    expect(shiftBucketHour("2026-12-26T00", -1)).toBe("2026-12-25T23");
    expect(shiftBucketHour("2026-01-01T00", -1)).toBe("2025-12-31T23");
    expect(shiftBucketHour("2026-12-26T10", -(35 * 24))).toBe("2026-11-21T10");
  });

  it("표본이 24시간 미만이면 숫자를 만들지 않고 insufficient_history", () => {
    const v = evaluateHourlyBaseline(10, Array(10).fill(2));
    expect(v).toEqual({
      status: "insufficient_history",
      sampleCount: 10,
      baselineMean: null,
      baselineStd: null,
      ratio: null,
      zScore: null,
    });
    expect(HOURLY_BASELINE_MIN_SAMPLES).toBe(24);
  });

  it("평소 2대인데 지금 10대 → 5배 surge (표준편차 0이어도 비율로 판정)", () => {
    const v = evaluateHourlyBaseline(10, Array(24).fill(2));
    expect(v.status).toBe("surge");
    expect(v.sampleCount).toBe(24);
    expect(v.baselineMean).toBe(2);
    expect(v.baselineStd).toBe(0);
    expect(v.ratio).toBe(5);
    expect(v.zScore).toBeNull();
  });

  it("2.5배는 elevated, 5배 미만은 surge가 아니다", () => {
    expect(evaluateHourlyBaseline(5, Array(24).fill(2)).status).toBe("elevated");
    expect(evaluateHourlyBaseline(4, Array(24).fill(2)).status).toBe("normal");
  });

  it("현재 값이 3 미만이면 비율이 커도 surge로 부르지 않는다", () => {
    // 표본 24개 중 하나만 5, 나머지 0 → 평균 ≈ 0.208
    const history = [5, ...Array(23).fill(0)];
    const low = evaluateHourlyBaseline(2, history);
    expect(low.ratio).toBeGreaterThan(9);
    expect(low.status).toBe("normal");
    const high = evaluateHourlyBaseline(3, history);
    expect(high.status).toBe("surge");
  });

  it("평시 평균이 0이면 0 나눗셈을 막아 ratio는 null — 표본이 충분하면 현재 값 3 이상을 surge로 본다", () => {
    const zeroHistory = Array(24).fill(0);
    const v = evaluateHourlyBaseline(5, zeroHistory);
    expect(v.status).toBe("surge");
    expect(v.baselineMean).toBe(0);
    expect(v.ratio).toBeNull();
    expect(v.zScore).toBeNull();
    expect(evaluateHourlyBaseline(2, zeroHistory)).toMatchObject({ status: "normal", ratio: null });
  });

  it("표준편차가 있으면 Z를 계산하고 ±9.9로 자른다", () => {
    const history = [...Array(12).fill(1), ...Array(12).fill(3)]; // 평균 2, 표본 표준편차 ≈ 1.0215
    const v = evaluateHourlyBaseline(8, history);
    expect(v.status).toBe("elevated");
    expect(v.ratio).toBe(4);
    expect(v.zScore).toBeCloseTo(5.87, 2);
    expect(evaluateHourlyBaseline(10_000, history).zScore).toBe(BASELINE_Z_CAP);
  });

  it("깨진 표본(NaN·Infinity·음수)은 빼고 세며, 현재 값이 NaN이면 insufficient_history", () => {
    const dirty = [...Array(24).fill(2), Number.NaN, Number.POSITIVE_INFINITY, -3];
    const v = evaluateHourlyBaseline(10, dirty);
    expect(v.sampleCount).toBe(24);
    expect(v.baselineMean).toBe(2);
    expect(v.status).toBe("surge");
    expect(evaluateHourlyBaseline(Number.NaN, Array(24).fill(2)).status).toBe("insufficient_history");
  });

  it("minSamples를 바꾸면 그 수부터 표본으로 인정한다", () => {
    const v = evaluateHourlyBaseline(10, [2, 2, 2], 3);
    expect(v.status).toBe("surge");
    expect(v.sampleCount).toBe(3);
    expect(v.ratio).toBe(5);
  });

  it("안내 문구는 상태·표본·배수를 그대로 적는다", () => {
    expect(
      formatHourlyBaselineMessage({ status: "insufficient_history", sampleCount: 3, minSamples: 24 }, "ko"),
    ).toBe("기준선 수집 중 (표본 3시간, 최소 24시간 필요)");
    expect(
      formatHourlyBaselineMessage({ status: "insufficient_history", sampleCount: 3, minSamples: 24 }, "en"),
    ).toBe("Collecting baseline (3h sample, 24h minimum)");
    expect(
      formatHourlyBaselineMessage(
        { status: "surge", sampleCount: 48, minSamples: 24, baselineMean: 2, ratio: 5 },
        "ko",
      ),
    ).toBe("평시 시간당 2건의 5배 급증 (표본 48시간)");
    expect(
      formatHourlyBaselineMessage(
        { status: "elevated", sampleCount: 48, minSamples: 24, baselineMean: 2, ratio: 2.5 },
        "ko",
      ),
    ).toBe("평시 시간당 2건의 2.5배 (표본 48시간)");
    expect(
      formatHourlyBaselineMessage(
        { status: "normal", sampleCount: 48, minSamples: 24, baselineMean: 2, ratio: 1.5 },
        "ko",
      ),
    ).toBe("평시 수준 · 평시 시간당 2건의 1.5배 (표본 48시간)");
    expect(
      formatHourlyBaselineMessage(
        { status: "surge", sampleCount: 48, minSamples: 24, baselineMean: 0, ratio: null },
        "ko",
      ),
    ).toBe("평시 0건이던 격자에서 관측 · 급증 (표본 48시간)");
    expect(
      formatHourlyBaselineMessage({ status: "unavailable", sampleCount: 0, minSamples: 24 }, "ko"),
    ).toBe("기준선 데이터를 지금 읽을 수 없음");
  });
});
