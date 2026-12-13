import { beforeEach, describe, expect, it } from "vitest";
import {
  FLY_WIND,
  resetFlyWindSlot,
  resolveFlyWindCue,
  takeFlyWindSlot,
} from "./flySoundCue";

describe("resolveFlyWindCue — 어느 비행에 바람을 켜는가", () => {
  it("바로 옆 홉(수백 km 미만)에는 켜지 않는다", () => {
    expect(resolveFlyWindCue(0)).toBeNull();
    expect(resolveFlyWindCue(120)).toBeNull();
    expect(resolveFlyWindCue(FLY_WIND.minDistanceKm - 1)).toBeNull();
  });

  it("숫자가 아닌 거리는 켜지 않는다", () => {
    expect(resolveFlyWindCue(Number.NaN)).toBeNull();
    expect(resolveFlyWindCue(Number.POSITIVE_INFINITY)).toBeNull();
  });

  it("먼 비행일수록 조금 크고, 어디서나 낮게 잡힌다", () => {
    const near = resolveFlyWindCue(FLY_WIND.minDistanceKm);
    const far = resolveFlyWindCue(12_000);
    expect(near).not.toBeNull();
    expect(far).not.toBeNull();
    if (!near || !far) return;
    expect(near.volumeScale).toBeCloseTo(FLY_WIND.minVolumeScale, 3);
    expect(far.volumeScale).toBeCloseTo(FLY_WIND.maxVolumeScale, 3);
    expect(far.volumeScale).toBeGreaterThan(near.volumeScale);
    // 지구를 가로질러도 매니페스트 볼륨(0.14)의 두 배를 넘지 않는다 — 비행 소리가 장면을 덮지 않게
    expect(far.volumeScale).toBeLessThanOrEqual(1);
  });
});

describe("takeFlyWindSlot — 연달아 눌러도 whoosh는 한 번", () => {
  beforeEach(() => resetFlyWindSlot());

  it("첫 비행은 울리고, 쿨다운 안의 다음 비행은 조용하다", () => {
    expect(takeFlyWindSlot(1_000)).toBe(true);
    expect(takeFlyWindSlot(1_000 + FLY_WIND.cooldownMs - 1)).toBe(false);
  });

  it("쿨다운이 지나면 다시 울린다", () => {
    expect(takeFlyWindSlot(1_000)).toBe(true);
    expect(takeFlyWindSlot(1_000 + FLY_WIND.cooldownMs)).toBe(true);
  });

  it("숫자가 아닌 시각은 자리를 차지하지 않는다", () => {
    expect(takeFlyWindSlot(Number.NaN)).toBe(false);
    expect(takeFlyWindSlot(2_000)).toBe(true);
  });
});
