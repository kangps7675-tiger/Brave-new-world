import { describe, expect, it } from "vitest";
import {
  LIVE_LAYER_ORDER,
  LIVE_LAYER_STAGGER_MAX_MS,
  LIVE_LAYER_STAGGER_STEP_MS,
  createFirstCommitGate,
  liveLayerStaggerDelay,
} from "@/lib/liveLayerStagger";

describe("부팅 직후 레이어 첫 커밋 벌리기", () => {
  it("순서가 뒤인 레이어일수록 늦게 앉는다", () => {
    const delays = LIVE_LAYER_ORDER.map((key) => liveLayerStaggerDelay(key));
    expect(delays[0]).toBe(0);
    for (let i = 1; i < delays.length; i += 1) {
      expect(delays[i]!).toBeGreaterThan(delays[i - 1]!);
    }
    expect(Math.max(...delays)).toBeLessThanOrEqual(LIVE_LAYER_STAGGER_MAX_MS);
  });

  it("간격과 상한을 바꿀 수 있다", () => {
    expect(liveLayerStaggerDelay("ais", 100, 10_000)).toBe(
      LIVE_LAYER_ORDER.indexOf("ais") * 100,
    );
    expect(liveLayerStaggerDelay("firms", LIVE_LAYER_STAGGER_STEP_MS, 0)).toBe(0);
  });

  it("첫 커밋만 미루고, 두 번째부터는 그대로 반영한다", () => {
    const calls: Array<{ at: number; delay: number }> = [];
    const schedule = (run: () => void, delay: number) => {
      calls.push({ at: calls.length, delay });
      run();
    };
    const gate = createFirstCommitGate("mil", schedule);
    const seen: string[] = [];
    gate(() => seen.push("first"));
    gate(() => seen.push("second"));
    expect(seen).toEqual(["first", "second"]);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.delay).toBe(liveLayerStaggerDelay("mil"));
  });

  it("간격이 0인 레이어도 지금 틱이 아니라 예약된 틱에 앉는다", () => {
    const scheduled: number[] = [];
    const gate = createFirstCommitGate("carriers", (_run, delay) => scheduled.push(delay));
    gate(() => undefined);
    expect(scheduled).toEqual([0]);
  });
});
