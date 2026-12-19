import { describe, expect, it } from "vitest";
import { ALERT_VOICE_MAX_MS } from "@/lib/alertVoice";
import {
  SPIKE_CHIME_MS,
  SPIKE_URGENT_MS,
  SPIKE_SOUND_COOLDOWN_MS,
  playSpikeChime,
  primeSpikeAudio,
  resetSpikeSoundSlot,
  spikeVoiceFamily,
  takeSpikeSoundSlot,
} from "@/lib/polymarket/spikeSound";

describe("급변 알림음", () => {
  it("급등은 급등음, 급락은 폭락음 갈래를 쓴다", () => {
    expect(spikeVoiceFamily("spike")).toBe("surge");
    expect(spikeVoiceFamily("drop")).toBe("crash");
  });

  it("작은 급변은 큰 급변보다 짧고, 둘 다 0.5초 안에 끝난다", () => {
    expect(SPIKE_CHIME_MS).toBeLessThan(SPIKE_URGENT_MS);
    expect(SPIKE_URGENT_MS).toBeLessThanOrEqual(ALERT_VOICE_MAX_MS);
  });
});

describe("takeSpikeSoundSlot", () => {
  it("쿨다운 안의 두 번째 알림음은 건너뛴다", () => {
    resetSpikeSoundSlot();
    expect(takeSpikeSoundSlot(1_000)).toBe(true);
    expect(takeSpikeSoundSlot(1_000 + SPIKE_SOUND_COOLDOWN_MS - 1)).toBe(false);
    expect(takeSpikeSoundSlot(1_000 + SPIKE_SOUND_COOLDOWN_MS)).toBe(true);
    resetSpikeSoundSlot();
  });
});

describe("playSpikeChime", () => {
  it("오디오가 없는 환경에서는 에러 없이 조용히 건너뛴다", () => {
    resetSpikeSoundSlot();
    expect(playSpikeChime("spike")).toBe(false);
    primeSpikeAudio();
    expect(playSpikeChime("drop")).toBe(false);
    resetSpikeSoundSlot();
  });
});
