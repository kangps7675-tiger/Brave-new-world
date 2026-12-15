import { describe, expect, it } from "vitest";
import {
  SPIKE_CHIME_MS,
  SPIKE_URGENT_MS,
  SIREN_GAIN,
  sirenSweep,
  spikeUrgentNotes,
  SPIKE_SOUND_COOLDOWN_MS,
  playSpikeChime,
  primeSpikeAudio,
  resetSpikeSoundSlot,
  spikeChimeNotes,
  takeSpikeSoundSlot,
} from "@/lib/polymarket/spikeSound";

describe("spikeChimeNotes", () => {
  it("급등은 밝게 올라가는 세 음이다", () => {
    const notes = spikeChimeNotes("spike");
    expect(notes).toHaveLength(3);
    expect(notes[0]!.freq).toBeLessThan(notes[1]!.freq);
    expect(notes[1]!.freq).toBeLessThan(notes[2]!.freq);
    // 높은 쪽에서 끝난다
    expect(notes[2]!.freq).toBeGreaterThan(1000);
  });

  it("급락은 낮게 내려가는 두 음이다", () => {
    const notes = spikeChimeNotes("drop");
    expect(notes).toHaveLength(2);
    expect(notes[0]!.freq).toBeGreaterThan(notes[1]!.freq);
    expect(notes.every((note) => note.freq < 400)).toBe(true);
  });

  it("두 소리는 첫 음부터 다르다 — 화면을 보지 않아도 방향을 안다", () => {
    expect(spikeChimeNotes("spike")[0]!.freq).not.toBe(spikeChimeNotes("drop")[0]!.freq);
  });

  it("모든 음은 소리 길이와 지연이 정해져 있고 전체 길이 안에서 끝난다", () => {
    for (const kind of ["spike", "drop"] as const) {
      for (const note of spikeChimeNotes(kind)) {
        expect(note.durationMs).toBeGreaterThan(0);
        expect(note.atMs).toBeGreaterThanOrEqual(0);
        expect(note.gain).toBeGreaterThan(0);
        expect(note.gain).toBeLessThanOrEqual(1);
        expect(note.atMs + note.durationMs).toBeLessThanOrEqual(SPIKE_CHIME_MS);
      }
    }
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

describe("spikeUrgentNotes", () => {
  it("평소 소리를 한 번 더 두드리고, 급등은 위로 급락은 아래로 어긋난다", () => {
    for (const kind of ["spike", "drop"] as const) {
      const base = spikeChimeNotes(kind);
      const urgent = spikeUrgentNotes(kind);
      expect(urgent).toHaveLength(base.length * 2);
      const echo = urgent[base.length]!;
      if (kind === "spike") expect(echo.freq).toBeGreaterThan(base[0]!.freq);
      else expect(echo.freq).toBeLessThan(base[0]!.freq);
      for (const note of urgent) {
        expect(note.gain).toBeLessThanOrEqual(1);
        expect(note.atMs + note.durationMs).toBeLessThanOrEqual(SPIKE_URGENT_MS);
      }
    }
  });
});

describe("공습 사이렌", () => {
  it("알림음 밑에 깔릴 만큼 작고, 큰 급변이면 더 길다", () => {
    const loudest = Math.max(...spikeChimeNotes("spike").map((n) => n.gain)) * 0.24;
    expect(SIREN_GAIN).toBeLessThan(loudest * 0.5);
    expect(sirenSweep(true).durationMs).toBeGreaterThan(sirenSweep(false).durationMs);
    expect(sirenSweep(false).highHz).toBeGreaterThan(sirenSweep(false).lowHz);
  });
});
