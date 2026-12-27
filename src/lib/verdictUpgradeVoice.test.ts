import { describe, expect, it } from "vitest";
import { UPGRADE_VOICE_MASTER, upgradeVoiceEndMs, upgradeVoiceLayers } from "@/lib/alertVoice";

describe("판정 승급음", () => {
  it("1초 안에 끝난다", () => {
    expect(upgradeVoiceEndMs("up")).toBeLessThanOrEqual(1_000);
    expect(upgradeVoiceEndMs("big")).toBeLessThanOrEqual(1_000);
  });

  it("확인은 충격이 두 번이고 종이 더 많다", () => {
    const low = (tier: "up" | "big") =>
      upgradeVoiceLayers(tier).filter((l) => l.type === "tone" && l.endFreq != null && l.endFreq < 60);
    expect(low("up")).toHaveLength(1);
    expect(low("big")).toHaveLength(2);
    expect(upgradeVoiceLayers("big").length).toBeGreaterThan(upgradeVoiceLayers("up").length);
  });

  it("기본 음량은 0.3을 넘지 않는다", () => {
    for (const tier of ["up", "big"] as const) {
      expect(UPGRADE_VOICE_MASTER[tier]).toBeLessThanOrEqual(0.3);
      for (const layer of upgradeVoiceLayers(tier)) expect(layer.gain).toBeLessThanOrEqual(1);
    }
  });
});
