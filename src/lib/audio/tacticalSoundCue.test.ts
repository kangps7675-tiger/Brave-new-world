import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  TACTICAL_CUE_COOLDOWN_MS,
  TACTICAL_CUE_MAX_NOTE_GAIN,
  TACTICAL_CUE_MIN_GAP_MS,
  TACTICAL_CUE_TOTAL_MS,
  cueForFlashAlert,
  lowDropNotes,
  playTacticalSoundCue,
  radarPingNotes,
  resetTacticalSoundCueForTests,
  silenceTacticalCues,
  tacticalCueNotes,
  tacticalCueReady,
  updateTickNotes,
  type TacticalCueAlertLike,
} from "@/lib/audio/tacticalSoundCue";
import {
  ENTRY_SOUND_GRACE_MS,
  resetEntrySoundGraceForTests,
  startEntrySoundGraceOnce,
} from "@/lib/entrySoundGrace";
import { holdLandingSound, resetLandingSoundGateForTests } from "@/lib/landingSoundGate";
import { __setMobileAudioBlockedForTests } from "@/lib/mobileAudioBlock";

type FakeParam = {
  value: number;
  peak: number;
  min: number;
  ramps: Array<{ value: number; at: number }>;
  setValueAtTime: (v: number, t: number) => void;
  exponentialRampToValueAtTime: (v: number, t: number) => void;
};

function fakeParam(): FakeParam {
  const param: FakeParam = {
    value: 0,
    peak: 0,
    min: Number.POSITIVE_INFINITY,
    ramps: [],
    setValueAtTime(v: number, t: number) {
      param.value = v;
      param.peak = Math.max(param.peak, v);
      param.min = Math.min(param.min, v);
      param.ramps.push({ value: v, at: t });
    },
    exponentialRampToValueAtTime(v: number, t: number) {
      param.value = v;
      param.peak = Math.max(param.peak, v);
      param.min = Math.min(param.min, v);
      param.ramps.push({ value: v, at: t });
    },
  };
  return param;
}

type FakeOsc = {
  type: string;
  frequency: FakeParam;
  startedAt: number | null;
  stoppedAt: number | null;
  stopCalls: number;
  onended: (() => void) | null;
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

function installAudio(state: AudioContextState = "running", store: FakeStore = fakeStore()) {
  const oscillators: FakeOsc[] = [];
  const gains: Array<{ gain: FakeParam; disconnected: boolean }> = [];
  let resumeCalls = 0;

  class FakeAudioContext {
    state = state;
    currentTime = 10;
    destination = {};
    resume() {
      resumeCalls += 1;
      return state === "running" ? Promise.resolve() : Promise.reject(new Error("not allowed"));
    }
    createOscillator(): FakeOsc {
      const osc: FakeOsc = {
        type: "",
        frequency: fakeParam(),
        startedAt: null,
        stoppedAt: null,
        stopCalls: 0,
        onended: null,
      };
      Object.assign(osc, {
        connect: () => undefined,
        start: (at: number) => {
          osc.startedAt = at;
        },
        stop: (at?: number) => {
          osc.stopCalls += 1;
          if (at != null) osc.stoppedAt = at;
        },
      });
      oscillators.push(osc);
      return osc;
    }
    createGain() {
      const node = {
        gain: fakeParam(),
        disconnected: false,
        connect: () => undefined,
        disconnect: () => {
          node.disconnected = true;
        },
      };
      gains.push(node);
      return node;
    }
  }

  vi.stubGlobal("window", {
    AudioContext: FakeAudioContext,
    localStorage: store,
    dispatchEvent: () => true,
  });
  vi.stubGlobal("localStorage", store);
  return { oscillators, gains, resumeCalls: () => resumeCalls };
}

function alert(over: Partial<TacticalCueAlertLike> = {}): TacticalCueAlertLike {
  return {
    kind: "breaking",
    title: "지정학 속보",
    text: null,
    category: "flash",
    theaterConvergence: null,
    market: null,
    marketSurge: null,
    physicalAnomaly: null,
    ...over,
  };
}

beforeEach(() => {
  resetTacticalSoundCueForTests();
  resetEntrySoundGraceForTests();
  resetLandingSoundGateForTests();
});

afterEach(() => {
  resetTacticalSoundCueForTests();
  resetEntrySoundGraceForTests();
  resetLandingSoundGateForTests();
  __setMobileAudioBlockedForTests(null);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("등급별 큐 3종 — 파형", () => {
  it("레이더 핑은 짧게 내려앉는 사인 두 음(메아리)이다", () => {
    const notes = radarPingNotes();
    expect(notes).toHaveLength(2);
    expect(notes[0]!.type).toBe("sine");
    expect(notes[0]!.toFreq!).toBeLessThan(notes[0]!.freq);
    expect(notes[1]!.atMs).toBeGreaterThanOrEqual(notes[0]!.durationMs);
    expect(notes[0]!.atMs + notes[0]!.durationMs).toBeLessThanOrEqual(TACTICAL_CUE_TOTAL_MS.radar_ping);
  });

  it("업데이트 틱은 30ms 안팎의 아주 짧은 한 점이다", () => {
    const notes = updateTickNotes();
    expect(notes).toHaveLength(1);
    expect(notes[0]!.durationMs).toBeLessThanOrEqual(30);
    expect(notes[0]!.durationMs).toBeGreaterThan(0);
  });

  it("저음 드롭은 낮은 주파수에서 더 낮게 떨어지는 한 음이다", () => {
    const notes = lowDropNotes();
    expect(notes).toHaveLength(1);
    expect(notes[0]!.freq).toBeLessThanOrEqual(200);
    expect(notes[0]!.toFreq!).toBeLessThan(notes[0]!.freq);
    expect(notes[0]!.durationMs).toBeGreaterThanOrEqual(200);
  });

  it("모든 큐는 「절제된」 음량 상한(0.08)을 넘지 않는다", () => {
    for (const kind of ["radar_ping", "update_tick", "low_drop"] as const) {
      for (const note of tacticalCueNotes(kind)) {
        expect(note.gain).toBeGreaterThan(0);
        expect(note.gain).toBeLessThanOrEqual(TACTICAL_CUE_MAX_NOTE_GAIN);
      }
    }
  });
});

describe("FlashAlert → 큐 매핑", () => {
  it("수렴 경보(독립 축 ≥3)는 radar_ping이다", () => {
    expect(
      cueForFlashAlert(
        alert({
          category: "convergence",
          theaterConvergence: {
            flashpointId: "taiwan",
            flashpointNameKo: "대만해협",
            flashpointNameEn: "Taiwan Strait",
            tier: "critical",
            axisCount: 3,
            axisLabelsKo: [],
            axisLabelsEn: [],
            titleKo: "",
            titleEn: "",
            factKo: "",
            factEn: "",
          },
        }),
      ),
    ).toBe("radar_ping");
  });

  it("초긴급 고등급 경보는 low_drop, 보통 지정학 속보는 update_tick이다", () => {
    expect(cueForFlashAlert(alert({ category: "strike", title: "러시아, 키이우 미사일 공습" }))).toBe("low_drop");
    expect(cueForFlashAlert(alert({ title: "호르무즈 해협 긴장 고조" }))).toBe("update_tick");
  });

  it("지정학 속보가 아니면 null이다", () => {
    expect(cueForFlashAlert(alert({ kind: "surge" }))).toBeNull();
    expect(cueForFlashAlert(alert({ kind: "market_session" }))).toBeNull();
    expect(cueForFlashAlert(null)).toBeNull();
  });
});

describe("재생 — 문(게이트)과 쿨다운", () => {
  it("켜져 있으면 큐 노트 수만큼 오실레이터를 걸고 피크는 0.08 이하다", () => {
    const audio = installAudio("running");
    expect(playTacticalSoundCue("radar_ping", { nowMs: 1_000 })).toBe(true);
    expect(audio.oscillators).toHaveLength(2);
    expect(audio.gains).toHaveLength(2);
    for (const g of audio.gains) {
      expect(g.gain.peak).toBeGreaterThan(0);
      expect(g.gain.peak).toBeLessThanOrEqual(TACTICAL_CUE_MAX_NOTE_GAIN + 1e-9);
    }
  });

  it("같은 큐는 쿨다운 안에서 두 번 울리지 않는다", () => {
    const audio = installAudio("running");
    expect(playTacticalSoundCue("update_tick", { nowMs: 10_000 })).toBe(true);
    expect(playTacticalSoundCue("update_tick", { nowMs: 10_000 + TACTICAL_CUE_MIN_GAP_MS })).toBe(false);
    expect(audio.oscillators).toHaveLength(1);
    expect(tacticalCueReady("update_tick", 10_000 + TACTICAL_CUE_COOLDOWN_MS.update_tick - 1)).toBe(false);
  });

  it("다른 큐라도 최소 간격 1.2초 안이면 겹쳐 울리지 않는다", () => {
    const audio = installAudio("running");
    expect(playTacticalSoundCue("radar_ping", { nowMs: 20_000 })).toBe(true);
    expect(playTacticalSoundCue("low_drop", { nowMs: 20_000 + TACTICAL_CUE_MIN_GAP_MS - 1 })).toBe(false);
    expect(audio.oscillators).toHaveLength(2);
    expect(
      playTacticalSoundCue("low_drop", {
        nowMs: 20_000 + TACTICAL_CUE_MIN_GAP_MS + TACTICAL_CUE_COOLDOWN_MS.low_drop,
      }),
    ).toBe(true);
  });

  it("cv-sound-enabled가 0이면 완전 무음이다", () => {
    const audio = installAudio("running", fakeStore({ "cv-sound-enabled": "0" }));
    expect(playTacticalSoundCue("update_tick", { nowMs: 1_000 })).toBe(false);
    expect(playTacticalSoundCue("radar_ping", { nowMs: 1_000, force: true })).toBe(false);
    expect(audio.oscillators).toHaveLength(0);
  });

  it("첫 진입 30초 유예 안에서는 조용하다 — 유예가 끝나면 울린다", () => {
    const audio = installAudio("running");
    startEntrySoundGraceOnce(100_000);
    expect(playTacticalSoundCue("update_tick", { nowMs: 100_000 + 15_000 })).toBe(false);
    expect(audio.oscillators).toHaveLength(0);
    expect(playTacticalSoundCue("update_tick", { nowMs: 100_000 + ENTRY_SOUND_GRACE_MS })).toBe(true);
    expect(audio.oscillators).toHaveLength(1);
  });

  it("랜딩이 소리를 잠근 동안에는 조용하다", () => {
    const audio = installAudio("running");
    const release = holdLandingSound();
    expect(playTacticalSoundCue("update_tick", { nowMs: 1_000 })).toBe(false);
    release();
    expect(audio.oscillators).toHaveLength(0);
    expect(playTacticalSoundCue("update_tick", { nowMs: 5_000 })).toBe(true);
  });

  it("모바일 음소거가 걸리면 조용하다", () => {
    const audio = installAudio("running");
    __setMobileAudioBlockedForTests(true);
    expect(playTacticalSoundCue("low_drop", { nowMs: 1_000 })).toBe(false);
    expect(audio.oscillators).toHaveLength(0);
  });

  it("AudioContext가 잠겨 있으면 깨워만 보고 쿨다운을 쓰지 않는다", () => {
    const audio = installAudio("suspended");
    expect(playTacticalSoundCue("update_tick", { nowMs: 5_000 })).toBe(false);
    expect(audio.resumeCalls()).toBeGreaterThan(0);
    expect(audio.oscillators).toHaveLength(0);
    expect(tacticalCueReady("update_tick", 5_000)).toBe(true);
  });

  it("브라우저 밖(SSR·헤드리스)에서는 던지지 않고 false다", () => {
    vi.unstubAllGlobals();
    expect(typeof window).toBe("undefined");
    expect(() => playTacticalSoundCue("update_tick", { nowMs: 1_000 })).not.toThrow();
    expect(playTacticalSoundCue("update_tick", { nowMs: 1_000 })).toBe(false);
  });

  it("음소거하면 울리던 큐까지 즉시 끊는다", () => {
    const audio = installAudio("running");
    expect(playTacticalSoundCue("radar_ping", { nowMs: 1_000 })).toBe(true);
    expect(audio.oscillators).toHaveLength(2);
    silenceTacticalCues();
    for (const osc of audio.oscillators) expect(osc.stopCalls).toBeGreaterThanOrEqual(2);
    for (const g of audio.gains) {
      expect(g.disconnected).toBe(true);
      expect(g.gain.value).toBeLessThanOrEqual(0.0001);
    }
  });
});
