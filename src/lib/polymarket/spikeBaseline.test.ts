import { describe, expect, it } from "vitest";
import {
  cleanSpikeHistoryPoints,
  computeSpikeMoveBaseline,
  windowMoveSamples,
  SPIKE_BASELINE_MIN_SAMPLES,
  SPIKE_BASELINE_WINDOW_MS,
} from "@/lib/polymarket/spikeBaseline";
import { formatBaselineChip } from "@/lib/signalBaseline";

const STEP_MS = 5 * 60_000;

/** 5분 간격 24시간 시계열 — 종가마다 ±0.0005~0.003씩 오르내린다(평시 5분 |변화| ≈ 0.001~0.003) */
const STEP_PATTERN = [0.002, -0.002, 0.001, -0.001, 0.003, -0.003, 0.0005, -0.0005];
function steadyDay(count = 288): Array<{ t: number; p: number }> {
  const out: Array<{ t: number; p: number }> = [];
  let p = 0.5;
  for (let i = 0; i < count; i += 1) {
    p = Math.max(0.05, Math.min(0.95, p + STEP_PATTERN[i % STEP_PATTERN.length]!));
    out.push({ t: 1_800_000_000_000 + i * STEP_MS, p });
  }
  return out;
}

describe("cleanSpikeHistoryPoints", () => {
  it("깨진 점·확률 범위 밖·중복 시각을 버리고 시각순으로 정렬한다", () => {
    const clean = cleanSpikeHistoryPoints([
      { t: 300, p: 0.6 },
      { t: 100, p: 0.5 },
      { t: 100, p: 0.55 }, // 같은 시각 — 마지막 값
      { t: 200, p: 1.2 }, // 범위 밖
      { t: Number.NaN, p: 0.4 },
      null,
      "x",
      { t: 400, p: 0.7 },
    ]);
    expect(clean).toEqual([
      { t: 100, p: 0.55 },
      { t: 300, p: 0.6 },
      { t: 400, p: 0.7 },
    ]);
  });
});

describe("windowMoveSamples", () => {
  it("5분 간격 24시간 시계열에서 5분 |변화| 표본을 만든다", () => {
    const samples = windowMoveSamples(steadyDay(288));
    expect(samples.length).toBeGreaterThan(250);
    expect(Math.max(...samples)).toBeLessThan(0.01);
  });

  it("점 간격이 창과 너무 다르면 표본에서 뺀다", () => {
    // 30분 간격 점 — 5분 창의 2배(10분)를 넘어 비교할 창이 없다
    const sparse = Array.from({ length: 20 }, (_, i) => ({ t: i * 30 * 60_000, p: 0.5 + i * 0.001 }));
    expect(windowMoveSamples(sparse)).toEqual([]);
    // 1분 간격 점 — 5분 창이 정확히 잡히므로 표본이 있다
    const minute = Array.from({ length: 20 }, (_, i) => ({ t: i * 60_000, p: 0.5 + i * 0.001 }));
    expect(windowMoveSamples(minute).length).toBeGreaterThan(0);
  });
});

describe("computeSpikeMoveBaseline", () => {
  it("평시 5분 변화가 0.002인 마켓의 +4.2%p 급변은 큰 배수·Z로 나온다", () => {
    const b = computeSpikeMoveBaseline(steadyDay(), 0.042);
    expect(b.status).toBe("ok");
    if (b.status !== "ok") return;
    expect(b.windowDays).toBe(1);
    expect(b.multiple).toBeGreaterThan(15);
    expect(b.zScore).toBeGreaterThan(3);
    expect(b.level).toBe("extreme");
    expect(formatBaselineChip(b, "ko")).toContain("평시 대비 ×");
    expect(formatBaselineChip(b, "ko")).toContain("1일 기준");
  });

  it("시계열이 짧아 표본이 부족하면 숫자를 만들지 않고 collecting", () => {
    const b = computeSpikeMoveBaseline(steadyDay(10), 0.042);
    expect(b.status).toBe("collecting");
    if (b.status !== "collecting") return;
    expect(b.sampleCount).toBeLessThan(SPIKE_BASELINE_MIN_SAMPLES);
    expect(formatBaselineChip(b, "ko")).toMatch(/^기준선 수집 중 · \d+\/12일$/);
  });

  it("시계열이 비어 있어도 collecting — 지어내지 않는다", () => {
    const b = computeSpikeMoveBaseline([], 0.042);
    expect(b).toMatchObject({ status: "collecting", sampleCount: 0, minSamples: SPIKE_BASELINE_MIN_SAMPLES });
  });

  it("급변 폭이 유효하지 않으면 insufficient(invalid-current)", () => {
    const b = computeSpikeMoveBaseline(steadyDay(), Number.NaN);
    expect(b).toMatchObject({ status: "insufficient", reason: "invalid-current" });
  });

  it("창 길이를 넘겨 주면 그 창으로 표본을 만든다", () => {
    const samples = windowMoveSamples(steadyDay(60), SPIKE_BASELINE_WINDOW_MS);
    expect(samples.length).toBeGreaterThan(40);
  });
});
