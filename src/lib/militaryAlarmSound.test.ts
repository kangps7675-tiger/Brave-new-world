import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  MILITARY_ALARM_MS,
  MILITARY_ALARM_SRC,
  MILITARY_ALARM_VOLUME,
  playMilitaryAlarm,
  preloadMilitaryAlarm,
  resetMilitaryAlarmSound,
} from "./militaryAlarmSound";

type FakeInstance = {
  src: string;
  volume: number;
  preload: string;
  currentTime: number;
  played: number;
  addEventListener: (type: string, cb: () => void) => void;
  fire: (type: string) => void;
};

type FakeStore = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
};

function fakeStore(initial: Record<string, string> = {}): FakeStore {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => (map.has(key) ? (map.get(key) as string) : null),
    setItem: (key, value) => void map.set(key, value),
    removeItem: (key) => void map.delete(key),
  };
}

function installAudio(
  options: { store?: FakeStore; rejectPlay?: boolean } = {},
): { instances: FakeInstance[] } {
  const store = options.store ?? fakeStore();
  const instances: FakeInstance[] = [];

  class FakeAudio {
    src: string;
    volume = 1;
    preload = "";
    currentTime = 0;
    played = 0;
    private listeners = new Map<string, Array<() => void>>();
    constructor(src: string) {
      this.src = src;
      instances.push(this as unknown as FakeInstance);
    }
    addEventListener(type: string, cb: () => void) {
      const list = this.listeners.get(type) ?? [];
      list.push(cb);
      this.listeners.set(type, list);
    }
    fire(type: string) {
      for (const cb of this.listeners.get(type) ?? []) cb();
    }
    play() {
      this.played += 1;
      return options.rejectPlay ? Promise.reject(new Error("blocked")) : Promise.resolve();
    }
  }

  vi.stubGlobal("window", { localStorage: store, dispatchEvent: () => true });
  vi.stubGlobal("localStorage", store);
  vi.stubGlobal("Audio", FakeAudio);
  return { instances };
}

describe("군용 비상경보 — playMilitaryAlarm", () => {
  afterEach(() => {
    resetMilitaryAlarmSound();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("소리 켜짐 — /sounds/military-alarm.mp3를 볼륨 0.35~0.45로 한 번 건다", () => {
    const audio = installAudio();
    resetMilitaryAlarmSound();
    expect(playMilitaryAlarm()).toBe(true);
    expect(audio.instances).toHaveLength(1);
    const alarm = audio.instances[0]!;
    expect(alarm.src).toBe(MILITARY_ALARM_SRC);
    expect(alarm.src).toBe("/sounds/military-alarm.mp3");
    expect(alarm.volume).toBe(MILITARY_ALARM_VOLUME);
    expect(alarm.volume).toBeGreaterThanOrEqual(0.35);
    expect(alarm.volume).toBeLessThanOrEqual(0.45);
    expect(alarm.preload).toBe("auto");
    expect(alarm.currentTime).toBe(0);
    expect(alarm.played).toBe(1);
  });

  it("음소거(cv-sound-enabled=0)면 건지 않는다", () => {
    const audio = installAudio({ store: fakeStore({ "cv-sound-enabled": "0" }) });
    expect(playMilitaryAlarm()).toBe(false);
    expect(audio.instances).toHaveLength(0);
  });

  it("Audio가 없는 환경(SSR·노드)에서는 던지지 않고 false", () => {
    vi.unstubAllGlobals();
    resetMilitaryAlarmSound();
    expect(typeof Audio).toBe("undefined");
    expect(() => playMilitaryAlarm()).not.toThrow();
    expect(playMilitaryAlarm()).toBe(false);
    expect(() => preloadMilitaryAlarm()).not.toThrow();
  });

  it("울리는 중에는 두 번째 호출을 거절하고, ended 뒤 다시 울린다", () => {
    const audio = installAudio();
    resetMilitaryAlarmSound();
    expect(playMilitaryAlarm()).toBe(true);
    expect(playMilitaryAlarm()).toBe(false);
    expect(audio.instances[0]!.played).toBe(1);
    audio.instances[0]!.fire("ended");
    expect(playMilitaryAlarm()).toBe(true);
    expect(audio.instances[0]!.played).toBe(2);
    // 캐시한 Audio 하나를 다시 쓴다
    expect(audio.instances).toHaveLength(1);
  });

  it("preload는 한 번만 Audio를 만들고, 재생 때 같은 것을 쓴다", () => {
    const audio = installAudio();
    resetMilitaryAlarmSound();
    preloadMilitaryAlarm();
    preloadMilitaryAlarm();
    expect(audio.instances).toHaveLength(1);
    expect(audio.instances[0]!.played).toBe(0);
    expect(playMilitaryAlarm()).toBe(true);
    expect(audio.instances).toHaveLength(1);
    expect(audio.instances[0]!.played).toBe(1);
  });

  it("play()가 거부돼도 던지지 않고, 상태가 풀려 다음 호출에서 다시 시도한다", async () => {
    const audio = installAudio({ rejectPlay: true });
    resetMilitaryAlarmSound();
    expect(playMilitaryAlarm()).toBe(true);
    expect(audio.instances[0]!.played).toBe(1);
    await Promise.resolve();
    await Promise.resolve();
    expect(playMilitaryAlarm()).toBe(true);
    expect(audio.instances[0]!.played).toBe(2);
  });

  it("음원 파일과 출처 표기가 저장소에 있다 — 4초·경량 mp3, CC0/업로더 링크", () => {
    const mp3 = join(process.cwd(), "public/sounds/military-alarm.mp3");
    const size = statSync(mp3).size;
    expect(size).toBeGreaterThan(20_000);
    expect(size).toBeLessThan(80_000);
    const attribution = readFileSync(join(process.cwd(), "public/sounds/ATTRIBUTION.md"), "utf8");
    expect(attribution).toContain("https://freesound.org/people/qubodup/sounds/184357/");
    expect(attribution).toContain("CC0");
    expect(attribution).toContain("qubodup");
  });

  it("길이 상수는 모스 «FLASH»와 같은 4초다", () => {
    expect(MILITARY_ALARM_MS).toBe(4_000);
  });
});
