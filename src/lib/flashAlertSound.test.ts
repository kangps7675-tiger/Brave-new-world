import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FlashAlert } from "./flashAlert";
import { flashAlertSoundKind, playFlashAlertSound } from "./flashAlertSound";
import { resetArrivalSound } from "./arrivalSound";
import {
  MILITARY_ALARM_MS,
  MILITARY_ALARM_SRC,
  MILITARY_ALARM_VOLUME,
  resetMilitaryAlarmSound,
} from "./militaryAlarmSound";
import {
  MILITARY_ALARM_COOLDOWN_MS,
  resetMilitaryAlarmCooldownForTests,
} from "./militaryAlarmCooldown";

function alertOf(over: Partial<FlashAlert>): FlashAlert {
  return {
    id: "x",
    kind: "breaking",
    title: "t",
    source: null,
    category: null,
    market: null,
    macro: null,
    marketSurge: null,
    url: null,
    officialRecord: null,
    lat: null,
    lng: null,
    at: 1,
    ...over,
  };
}

describe("Flash 소리 갈래", () => {
  it("폴리마켓 급등은 급등음, 급락은 폭락음", () => {
    expect(flashAlertSoundKind(alertOf({ kind: "surge" }))).toBe("surge");
    expect(flashAlertSoundKind(alertOf({ kind: "drop" }))).toBe("crash");
  });

  it("실물 시장 급변은 등락 부호로 방향을 정한다", () => {
    const up = alertOf({
      kind: "market_surge",
      marketSurge: { symbol: "CL=F", changePercent: 3.1, price: 80, probability: null, question: null },
    });
    const down = alertOf({
      kind: "market_surge",
      marketSurge: { symbol: "CL=F", changePercent: -2.4, price: 70, probability: null, question: null },
    });
    expect(flashAlertSoundKind(up)).toBe("surge");
    expect(flashAlertSoundKind(down)).toBe("crash");
  });

  it("지정학 속보와 BGP 경보는 모스음(geo)이다", () => {
    expect(flashAlertSoundKind(alertOf({ title: "Russian missile strike hits Kyiv, 5 killed" }))).toBe("geo");
    expect(flashAlertSoundKind(alertOf({ title: "BGP 경로 급감 · 이란", category: "flash", source: "RIPEstat" }))).toBe("geo");
  });

  it("거시 일정(발표 당일·전날)은 딩동(schedule)이다", () => {
    const imminent = { trigger: "imminent" } as unknown as FlashAlert["macro"];
    expect(flashAlertSoundKind(alertOf({ title: "오늘 FOMC 발표", macro: imminent }))).toBe("schedule");
  });

  it("거시 결과·거시 큰 속보·국책 투자·1차 공시는 입금음(macro)이다", () => {
    const macro = { trigger: "result" } as unknown as FlashAlert["macro"];
    expect(flashAlertSoundKind(alertOf({ title: "FOMC 결과", macro }))).toBe("macro");
    expect(flashAlertSoundKind(alertOf({ title: "Fed cuts rates by 50 basis points" }))).toBe("macro");
    expect(flashAlertSoundKind(alertOf({ category: "capex" }))).toBe("macro");
    expect(flashAlertSoundKind(alertOf({ category: "filing" }))).toBe("macro");
  });

  it("증시 거래 정지·뱅크런처럼 떨어지는 거시 속보는 폭락음이다", () => {
    expect(flashAlertSoundKind(alertOf({ title: "코스피 서킷브레이커 발동, 거래 정지" }))).toBe("crash");
    expect(flashAlertSoundKind(alertOf({ title: "Bank run hits regional lender" }))).toBe("crash");
  });

  it("거시 속보가 아닌 «crash»는 폭락음이 아니다 — 비행기 추락은 지정학이다", () => {
    expect(flashAlertSoundKind(alertOf({ title: "Military helicopter crash kills 4 near border" }))).toBe("geo");
  });
});

// ── 지정학 Flash: 4초 모스 «FLASH» · 초긴급만 군용 비상경보 동시 재생 ─────────────

type FakeParam = {
  value: number;
  setValueAtTime: (v: number, t: number) => void;
  exponentialRampToValueAtTime: (v: number, t: number) => void;
  linearRampToValueAtTime: (v: number, t: number) => void;
};

function fakeParam(): FakeParam {
  const param: FakeParam = {
    value: 0,
    setValueAtTime(v: number) {
      param.value = v;
    },
    exponentialRampToValueAtTime(v: number) {
      param.value = v;
    },
    linearRampToValueAtTime(v: number) {
      param.value = v;
    },
  };
  return param;
}

type FakeOsc = {
  type: string;
  frequency: FakeParam;
  startedAt: number | null;
  stoppedAt: number | null;
};

type FakeAudioInstance = {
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

/**
 * 브라우저 오디오를 최소한의 가짜로 세운다 — 모스 오실레이터와 군용 비상경보 Audio를
 * 각각 세어 «둘 다 같은 순간에 걸렸는가»를 본다(tacticalSounds.test.ts와 같은 방식).
 */
function installAudio(
  options: {
    state?: AudioContextState;
    store?: FakeStore;
    rejectPlay?: boolean;
    withAudioGlobal?: boolean;
  } = {},
) {
  const state = options.state ?? "running";
  const store = options.store ?? fakeStore();
  const oscillators: FakeOsc[] = [];
  const alarms: FakeAudioInstance[] = [];

  class FakeAudioContext {
    state = state;
    currentTime = 10;
    sampleRate = 44_100;
    destination = {};
    resume() {
      return state === "running" ? Promise.resolve() : Promise.reject(new Error("not allowed"));
    }
    createBuffer(_channels: number, length: number) {
      return { getChannelData: () => new Float32Array(length) };
    }
    createBufferSource() {
      return {
        buffer: null,
        connect: () => undefined,
        start: () => undefined,
        stop: () => undefined,
      };
    }
    createBiquadFilter() {
      return { type: "", frequency: fakeParam(), Q: fakeParam(), connect: () => undefined };
    }
    createOscillator(): FakeOsc {
      const osc: FakeOsc = { type: "", frequency: fakeParam(), startedAt: null, stoppedAt: null };
      Object.assign(osc, {
        connect: () => undefined,
        start: (at: number) => {
          osc.startedAt = at;
        },
        stop: (at: number) => {
          osc.stoppedAt = at;
        },
      });
      oscillators.push(osc);
      return osc;
    }
    createGain() {
      return { gain: fakeParam(), connect: () => undefined };
    }
  }

  class FakeAudio {
    src: string;
    volume = 1;
    preload = "";
    currentTime = 0;
    played = 0;
    private listeners = new Map<string, Array<() => void>>();
    constructor(src: string) {
      this.src = src;
      alarms.push(this as unknown as FakeAudioInstance);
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

  vi.stubGlobal("window", {
    AudioContext: FakeAudioContext,
    localStorage: store,
    dispatchEvent: () => true,
  });
  vi.stubGlobal("localStorage", store);
  if (options.withAudioGlobal !== false) vi.stubGlobal("Audio", FakeAudio);
  return { oscillators, alarms };
}

const GEO_TITLE = "Russian missile strike hits Kyiv, 5 killed";
/** 초긴급이 아닌 지정학 속보 — 외교·협상 소식 */
const ROUTINE_GEO_TITLE = "Ukraine and Russia hold prisoner swap talks";

describe("지정학 Flash — 모스 «FLASH», 초긴급만 군용 비상경보 동시 재생", () => {
  beforeEach(() => {
    resetArrivalSound();
    resetMilitaryAlarmSound();
    resetMilitaryAlarmCooldownForTests();
  });

  afterEach(() => {
    resetArrivalSound();
    resetMilitaryAlarmSound();
    resetMilitaryAlarmCooldownForTests();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("초긴급 지정학 Flash가 울리면 4초 모스와 /sounds/military-alarm.mp3를 함께 건다", () => {
    const audio = installAudio();
    const alert = alertOf({ id: "geo-1", kind: "breaking", title: GEO_TITLE });
    expect(playFlashAlertSound(alert, 10_000)).toBe(true);

    // 기존 4초 모스 «FLASH» — 1kHz 계열 오실레이터가 약 4초 동안
    expect(audio.oscillators.length).toBeGreaterThan(0);
    const end = Math.max(...audio.oscillators.map((osc) => osc.stoppedAt ?? 0));
    expect(end - 10).toBeGreaterThanOrEqual(MILITARY_ALARM_MS / 1000);
    expect(end - 10).toBeLessThanOrEqual(MILITARY_ALARM_MS / 1000 + 0.1);

    // 군용 비상경보 — 같은 호출 안에서 동시에
    expect(audio.alarms).toHaveLength(1);
    const alarm = audio.alarms[0]!;
    expect(alarm.src).toBe(MILITARY_ALARM_SRC);
    expect(MILITARY_ALARM_SRC).toBe("/sounds/military-alarm.mp3");
    expect(alarm.played).toBe(1);
    expect(alarm.volume).toBe(MILITARY_ALARM_VOLUME);
    expect(alarm.volume).toBeGreaterThanOrEqual(0.35);
    expect(alarm.volume).toBeLessThanOrEqual(0.45);
  });

  it("일반 지정학 Flash는 4초 모스만 울리고 군용 비상경보는 울리지 않는다", () => {
    const audio = installAudio();
    const alert = alertOf({ id: "geo-routine", kind: "breaking", title: ROUTINE_GEO_TITLE });
    expect(playFlashAlertSound(alert, 10_000)).toBe(true);

    expect(audio.oscillators.length).toBeGreaterThan(0);
    const end = Math.max(...audio.oscillators.map((osc) => osc.stoppedAt ?? 0));
    expect(end - 10).toBeGreaterThanOrEqual(MILITARY_ALARM_MS / 1000);
    expect(audio.alarms).toHaveLength(0);
  });

  it("지정학이 아닌 Flash(거시경제·급등·조건 경보)에는 군용 비상경보가 울리지 않는다", () => {
    const audio = installAudio();
    expect(
      playFlashAlertSound(alertOf({ id: "macro-1", title: "Fed cuts rates by 50 basis points" }), 10_000),
    ).toBe(true);
    expect(playFlashAlertSound(alertOf({ id: "capex-1", category: "capex" }), 10_000)).toBe(true);
    expect(playFlashAlertSound(alertOf({ id: "surge-1", kind: "surge" }), 10_000)).toBe(true);
    expect(playFlashAlertSound(alertOf({ id: "rule-1", category: "rule" }), 10_000)).toBe(true);
    expect(audio.alarms).toHaveLength(0);
  });

  it("소리가 꺼져 있으면 모스도 군용 비상경보도 나지 않는다", () => {
    const audio = installAudio({ store: fakeStore({ "cv-sound-enabled": "0" }) });
    expect(playFlashAlertSound(alertOf({ id: "geo-2", title: GEO_TITLE }), 10_000)).toBe(false);
    expect(audio.oscillators).toHaveLength(0);
    expect(audio.alarms).toHaveLength(0);
  });

  it("같은 경보 id가 두 번 불려도 군용 비상경보는 한 번만 울린다", () => {
    const audio = installAudio();
    const alert = alertOf({ id: "geo-3", title: GEO_TITLE });
    expect(playFlashAlertSound(alert, 10_000)).toBe(true);
    expect(playFlashAlertSound(alert, 10_000)).toBe(true);
    expect(audio.alarms).toHaveLength(1);
    expect(audio.alarms[0]!.played).toBe(1);
  });

  it("초긴급이 연달아 와도 군용 비상경보는 30분에 한 번만 — 모스는 매번 새로 울린다", () => {
    const audio = installAudio();
    const t0 = 10_000;
    expect(playFlashAlertSound(alertOf({ id: "geo-4", title: GEO_TITLE }), t0)).toBe(true);
    const oscAfterFirst = audio.oscillators.length;
    expect(audio.alarms).toHaveLength(1);
    expect(audio.alarms[0]!.played).toBe(1);

    // 1초 뒤 두 번째 초긴급 — 모스는 새 경보로 다시 울리지만 비상경보는 30분 쿨다운 안이라 조용하다
    expect(playFlashAlertSound(alertOf({ id: "geo-5", title: GEO_TITLE }), t0 + 1_000)).toBe(true);
    expect(audio.oscillators.length).toBeGreaterThan(oscAfterFirst);
    expect(audio.alarms[0]!.played).toBe(1);

    // 4초 경보가 끝나도 쿨다운은 계속된다
    audio.alarms[0]!.fire("ended");
    expect(playFlashAlertSound(alertOf({ id: "geo-6", title: GEO_TITLE }), t0 + 5_000)).toBe(true);
    expect(audio.alarms[0]!.played).toBe(1);

    // 30분 직전까지는 조용하고, 30분이 차면 다시 운다
    expect(
      playFlashAlertSound(alertOf({ id: "geo-7", title: GEO_TITLE }), t0 + MILITARY_ALARM_COOLDOWN_MS - 1),
    ).toBe(true);
    expect(audio.alarms[0]!.played).toBe(1);
    expect(
      playFlashAlertSound(alertOf({ id: "geo-8", title: GEO_TITLE }), t0 + MILITARY_ALARM_COOLDOWN_MS),
    ).toBe(true);
    expect(audio.alarms[0]!.played).toBe(2);
  });

  it("Audio가 없는 환경에서도 던지지 않고 모스는 그대로 울린다", () => {
    const audio = installAudio({ withAudioGlobal: false });
    const alert = alertOf({ id: "geo-9", title: GEO_TITLE });
    expect(() => playFlashAlertSound(alert, 10_000)).not.toThrow();
    expect(playFlashAlertSound(alert, 10_000)).toBe(true);
    expect(audio.oscillators.length).toBeGreaterThan(0);
    expect(audio.alarms).toHaveLength(0);
  });

  it("play()가 거부돼도 조용히 넘어가고 30분 쿨다운이 지나면 다시 시도한다", async () => {
    const audio = installAudio({ rejectPlay: true });
    const t0 = 10_000;
    expect(playFlashAlertSound(alertOf({ id: "geo-10", title: GEO_TITLE }), t0)).toBe(true);
    expect(audio.alarms[0]!.played).toBe(1);
    await Promise.resolve();
    await Promise.resolve();
    expect(playFlashAlertSound(alertOf({ id: "geo-11", title: GEO_TITLE }), t0 + 1_000)).toBe(true);
    expect(audio.alarms[0]!.played).toBe(1);
    expect(playFlashAlertSound(alertOf({ id: "geo-12", title: GEO_TITLE }), t0 + MILITARY_ALARM_COOLDOWN_MS)).toBe(true);
    expect(audio.alarms[0]!.played).toBe(2);
  });

  it("flashAlertSound.ts에 군용 비상경보 음원 출처·라이선스 주석이 남아 있다", () => {
    const src = readFileSync(new URL("./flashAlertSound.ts", import.meta.url), "utf8");
    expect(src).toContain("https://freesound.org/people/qubodup/sounds/184357/");
    expect(src).toContain("CC0 1.0 / US Government Public Domain");
    expect(src).toContain("https://creativecommons.org/publicdomain/zero/1.0/");
  });
});
