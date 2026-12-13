import { describe, expect, it } from "vitest";
import {
  TARGET_PULSE_CYCLES,
  TARGET_PULSE_MS,
  targetPulseFeatures,
  targetPulseFrame,
} from "./flyTargetPulse";

describe("targetPulseFrame", () => {
  it("수명 밖이면 아무것도 그리지 않는다", () => {
    expect(targetPulseFrame(-1)).toBeNull();
    expect(targetPulseFrame(TARGET_PULSE_MS)).toBeNull();
    expect(targetPulseFrame(Number.NaN)).toBeNull();
  });

  it("수명 안에서는 고리가 퍼지고, 반지름이 커진다", () => {
    const first = targetPulseFrame(0);
    const later = targetPulseFrame(TARGET_PULSE_MS / TARGET_PULSE_CYCLES / 3);
    expect(first).not.toBeNull();
    expect(later).not.toBeNull();
    if (!first || !later) return;
    expect(first.rings.length).toBeGreaterThan(0);
    const firstMax = Math.max(...first.rings.map((r) => r.radiusPx));
    const laterMax = Math.max(...later.rings.map((r) => r.radiusPx));
    expect(laterMax).toBeGreaterThan(firstMax);
  });

  it("동심원은 최대 세 개 — 지도를 덮지 않는다", () => {
    for (let age = 0; age < TARGET_PULSE_MS; age += 40) {
      const frame = targetPulseFrame(age);
      expect(frame).not.toBeNull();
      expect(frame!.rings.length).toBeLessThanOrEqual(3);
    }
  });

  it("고리는 시간이 갈수록 옅어진다", () => {
    const early = targetPulseFrame(50);
    const late = targetPulseFrame(TARGET_PULSE_MS - 80);
    expect(early).not.toBeNull();
    expect(late).not.toBeNull();
    if (!early || !late) return;
    expect(early.core.opacity).toBeGreaterThan(late.core.opacity);
    const earlyMax = Math.max(...early.rings.map((r) => r.opacity));
    const lateMax = Math.max(...late.rings.map((r) => r.opacity));
    expect(lateMax).toBeLessThanOrEqual(earlyMax);
  });
});

describe("targetPulseFeatures", () => {
  it("고리 + 중심점을 같은 좌표에 만든다", () => {
    const frame = targetPulseFrame(100);
    expect(frame).not.toBeNull();
    const fc = targetPulseFeatures(56.25, 26.57, frame!);
    expect(fc.type).toBe("FeatureCollection");
    expect(fc.features.length).toBe(frame!.rings.length + 1);
    const core = fc.features[fc.features.length - 1];
    expect(core.properties?.kind).toBe("core");
    expect(core.geometry.coordinates).toEqual([56.25, 26.57]);
    expect(fc.features[0].properties?.kind).toBe("ring");
    expect(fc.features[0].properties?.r).toBeGreaterThan(0);
  });
});
