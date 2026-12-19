import { describe, expect, it, vi } from "vitest";
import {
  ARRIVAL_CHIME_MS,
  ARRIVAL_SOUND_COOLDOWN_MS,
  alertVoiceAlreadyPlayed,
  armArrivalAudioWake,
  arrivalChimeNotes,
  playArrivalBreaking,
  playArrivalTick,
  playArrivalVoice,
  resetArrivalSound,
  takeArrivalSoundSlot,
} from "./arrivalSound";

describe("도착음", () => {
  it("짧은 두 음 — 둘째가 더 높고 전체 길이 안에서 끝난다", () => {
    const notes = arrivalChimeNotes();
    expect(notes).toHaveLength(2);
    expect(notes[0]!.freq).toBeLessThan(notes[1]!.freq);
    for (const note of notes) {
      expect(note.durationMs).toBeGreaterThan(0);
      expect(note.atMs).toBeGreaterThanOrEqual(0);
      expect(note.gain).toBeGreaterThan(0);
      expect(note.gain).toBeLessThanOrEqual(1);
      expect(note.atMs + note.durationMs).toBeLessThanOrEqual(ARRIVAL_CHIME_MS);
    }
  });

  it("급변 알림음보다 짧다 — 시선을 빼앗지 않는 배경 알림이다", () => {
    expect(ARRIVAL_CHIME_MS).toBeLessThan(400);
  });

  it("쿨다운 안의 두 번째 도착은 조용히 건너뛴다", () => {
    resetArrivalSound();
    expect(takeArrivalSoundSlot(1_000)).toBe(true);
    expect(takeArrivalSoundSlot(1_000 + ARRIVAL_SOUND_COOLDOWN_MS - 1)).toBe(false);
    expect(takeArrivalSoundSlot(1_000 + ARRIVAL_SOUND_COOLDOWN_MS)).toBe(true);
    resetArrivalSound();
  });

  it("시각이 숫자가 아니면 소리를 걸지 않는다", () => {
    resetArrivalSound();
    expect(takeArrivalSoundSlot(Number.NaN)).toBe(false);
    resetArrivalSound();
  });

  it("오디오가 없는 환경에서는 에러 없이 조용히 건너뛴다", () => {
    resetArrivalSound();
    expect(() => playArrivalTick()).not.toThrow();
    expect(playArrivalTick()).toBe(false);
    resetArrivalSound();
  });
});

describe("Flash 경보음", () => {
  it("오디오가 없는 환경에서는 경보음도 조용히 건너뛰고, 울렸다고 기억하지 않는다", () => {
    resetArrivalSound();
    expect(() => playArrivalBreaking()).not.toThrow();
    expect(playArrivalBreaking()).toBe(false);
    expect(playArrivalVoice("macro", { alertId: "a1" })).toBe(false);
    expect(alertVoiceAlreadyPlayed("a1")).toBe(false);
    resetArrivalSound();
  });
});

describe("소리 깨우기", () => {
  it("첫 터치·키 입력에서 깨우고, 정리하면 리스너가 남지 않는다", () => {
    const added: string[] = [];
    const removed: string[] = [];
    const fake = {
      addEventListener: (name: string) => added.push(name),
      removeEventListener: (name: string) => removed.push(name),
    };
    vi.stubGlobal("window", fake);
    const stop = armArrivalAudioWake();
    expect(added.sort()).toEqual(["keydown", "pointerdown", "touchstart"]);
    stop();
    expect(removed.sort()).toEqual(["keydown", "pointerdown", "touchstart"]);
    vi.unstubAllGlobals();
  });
});
