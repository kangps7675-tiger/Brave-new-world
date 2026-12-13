import { describe, expect, it } from "vitest";
import { createSpikeTracker, detectSpike, shouldPlaySpikeSound } from "@/lib/polymarket/spike";

const T0 = 1_800_000_000_000;

describe("detectSpike", () => {
  it("첫 값으로는 울리지 않는다", () => {
    const tr = createSpikeTracker();
    expect(detectSpike(tr, 0.2, T0)).toBeNull();
  });

  it("2분 안 5%p 넘는 상승을 잡는다", () => {
    const tr = createSpikeTracker();
    detectSpike(tr, 0.2, T0);
    detectSpike(tr, 0.22, T0 + 10_000);
    const spike = detectSpike(tr, 0.26, T0 + 60_000);
    expect(spike?.direction).toBe("up");
    expect(spike?.from).toBeCloseTo(0.2, 5);
    expect(spike?.to).toBeCloseTo(0.26, 5);
    expect(spike?.delta).toBeCloseTo(0.06, 5);
  });

  it("급하락도 잡는다", () => {
    const tr = createSpikeTracker();
    detectSpike(tr, 0.6, T0);
    const spike = detectSpike(tr, 0.53, T0 + 30_000);
    expect(spike?.direction).toBe("down");
  });

  it("작은 움직임은 잡지 않는다", () => {
    const tr = createSpikeTracker();
    detectSpike(tr, 0.4, T0);
    expect(detectSpike(tr, 0.43, T0 + 20_000)).toBeNull();
  });

  it("오래 쉬다 온 값은 그 값부터 다시 센다", () => {
    const tr = createSpikeTracker();
    detectSpike(tr, 0.2, T0);
    // 2분 넘게 끊겼다가 0.3으로 돌아와도, 창에 남은 기준이 없으니 급변으로 치지 않는다
    expect(detectSpike(tr, 0.3, T0 + 130_000)).toBeNull();
  });

  it("한 번 울린 뒤 쿨다운 동안 다시 울리지 않는다", () => {
    const tr = createSpikeTracker();
    detectSpike(tr, 0.2, T0);
    expect(detectSpike(tr, 0.26, T0 + 10_000)).not.toBeNull();
    // 기준이 0.26으로 옮겨졌고 쿨다운도 걸린다
    expect(detectSpike(tr, 0.33, T0 + 20_000)).toBeNull();
    // 쿨다운이 지나도 기준(0.26)과 2%p 차이면 울리지 않는다
    expect(detectSpike(tr, 0.28, T0 + 10_000 + 91_000)).toBeNull();
    // 쿨다운이 지난 뒤 5%p 넘게 벌어지면 다시 울린다
    expect(detectSpike(tr, 0.34, T0 + 10_000 + 92_000)).not.toBeNull();
  });

  it("값이 0~1을 벗어나면 무시한다", () => {
    const tr = createSpikeTracker();
    detectSpike(tr, 0.5, T0);
    expect(detectSpike(tr, 1.4, T0 + 10_000)).toBeNull();
    expect(detectSpike(tr, Number.NaN, T0 + 20_000)).toBeNull();
  });
});

describe("shouldPlaySpikeSound", () => {
  it("그 마켓의 큰 창을 열어 두고 있을 때만 소리를 낸다", () => {
    expect(shouldPlaySpikeSound({ spikeMarketId: "a", focusMarketId: "a", focusOpen: true, muted: false })).toBe(true);
    expect(shouldPlaySpikeSound({ spikeMarketId: "a", focusMarketId: "b", focusOpen: true, muted: false })).toBe(false);
    expect(shouldPlaySpikeSound({ spikeMarketId: "a", focusMarketId: "a", focusOpen: false, muted: false })).toBe(false);
    expect(shouldPlaySpikeSound({ spikeMarketId: "a", focusMarketId: "a", focusOpen: true, muted: true })).toBe(false);
    expect(shouldPlaySpikeSound({ spikeMarketId: "a", focusMarketId: null, focusOpen: true, muted: false })).toBe(false);
  });
});
