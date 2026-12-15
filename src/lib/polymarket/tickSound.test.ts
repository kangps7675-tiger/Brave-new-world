import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  TICK_CHIME_MS,
  TICK_MIN_DELTA_PP,
  TICK_SOUND_COOLDOWN_MS,
  playPolymarketTickSound,
  playSpikeChime,
  resetPolymarketSound,
  resetTickWatch,
  spikeChimeJustPlayed,
  stepTickWatch,
  takeTickSoundSlot,
  tickChimeNote,
  tickDirectionBetween,
  type TickWatchState,
} from "@/lib/polymarket/spikeSound";

/**
 * 틱은 브라우저 오디오와 localStorage에 기대므로, 테스트에서는 그 두 가지만 흉내 낸
 * 최소한의 가짜를 세운다. 확인하려는 것은 소리 파형 그 자체가 아니라 "울릴 때 울리고,
 * 조용할 때 조용한가"다.
 */

type FakeParam = { value: number; peak: number };

function fakeParam(): FakeParam & {
  setValueAtTime: (v: number, t: number) => void;
  exponentialRampToValueAtTime: (v: number, t: number) => void;
  linearRampToValueAtTime: (v: number, t: number) => void;
} {
  const param = {
    value: 0,
    peak: 0,
    setValueAtTime(v: number) {
      param.value = v;
      param.peak = Math.max(param.peak, v);
    },
    exponentialRampToValueAtTime(v: number) {
      param.value = v;
      param.peak = Math.max(param.peak, v);
    },
    linearRampToValueAtTime(v: number) {
      param.value = v;
      param.peak = Math.max(param.peak, v);
    },
  };
  return param;
}

type FakeOsc = {
  type: string;
  frequency: ReturnType<typeof fakeParam>;
  startedAt: number | null;
  stoppedAt: number | null;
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

function installAudio(state: AudioContextState, store: FakeStore) {
  const oscillators: FakeOsc[] = [];
  const gains: Array<{ gain: ReturnType<typeof fakeParam> }> = [];

  class FakeAudioContext {
    state = state;
    currentTime = 10;
    destination = {};
    resume() {
      return state === "running" ? Promise.resolve() : Promise.reject(new Error("not allowed"));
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
      const node = { gain: fakeParam(), connect: () => undefined };
      gains.push(node);
      return node;
    }
  }

  vi.stubGlobal("window", {
    AudioContext: FakeAudioContext,
    localStorage: store,
    dispatchEvent: () => true,
  });
  // soundPrefs는 window를 거치지 않고 localStorage를 바로 읽는다
  vi.stubGlobal("localStorage", store);
  return { oscillators, gains };
}

beforeEach(() => {
  resetPolymarketSound();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-14T09:00:00+09:00"));
});

afterEach(() => {
  resetPolymarketSound();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("tickChimeNote", () => {
  it("상승은 살짝 높고, 하락은 살짝 낮은 톤이다", () => {
    expect(tickChimeNote("up").freq).toBe(1_050);
    expect(tickChimeNote("down").freq).toBe(620);
    expect(tickChimeNote("up").freq).toBeGreaterThan(tickChimeNote("down").freq);
  });

  it("25~35ms로 짧고, 급변 알림음보다 훨씬 작다", () => {
    for (const direction of ["up", "down"] as const) {
      const note = tickChimeNote(direction);
      expect(note.durationMs).toBeGreaterThanOrEqual(25);
      expect(note.durationMs).toBeLessThanOrEqual(35);
      expect(note.gain).toBeGreaterThanOrEqual(0.04);
      expect(note.gain).toBeLessThanOrEqual(0.06);
      expect(note.durationMs).toBe(TICK_CHIME_MS);
    }
  });
});

describe("tickDirectionBetween", () => {
  it("0.1%p 경계는 울리고, 그 아래는 조용하다", () => {
    expect(tickDirectionBetween(50, 50 + TICK_MIN_DELTA_PP)).toBe("up");
    expect(tickDirectionBetween(50, 50 + 0.09)).toBeNull();
    expect(tickDirectionBetween(50, 50 - TICK_MIN_DELTA_PP)).toBe("down");
    expect(tickDirectionBetween(50, 50 - 0.09)).toBeNull();
  });

  it("부동소수 오차로 경계값이 빠지지 않는다", () => {
    // 0.5123 → 51.23은 2진수에서 딱 떨어지지 않는다
    const prev = 0.5123 * 100;
    const next = (0.5123 + 0.001) * 100;
    expect(Math.abs(next - prev)).toBeCloseTo(TICK_MIN_DELTA_PP, 10);
    expect(tickDirectionBetween(prev, next)).toBe("up");
  });

  it("호가 한 칸(0.1%p)이 0.0999…로 깎여도 울린다", () => {
    // 0.501 × 100 - 50 = 0.09999999999999994
    expect(tickDirectionBetween(0.5 * 100, 0.501 * 100)).toBe("up");
    expect(tickDirectionBetween(0.5 * 100, 0.499 * 100)).toBe("down");
  });

  it("값이 없거나 숫자가 아니면 울리지 않는다", () => {
    expect(tickDirectionBetween(null, 51)).toBeNull();
    expect(tickDirectionBetween(51, null)).toBeNull();
    expect(tickDirectionBetween(Number.NaN, 51)).toBeNull();
    expect(tickDirectionBetween(51, Number.POSITIVE_INFINITY)).toBeNull();
  });
});

describe("stepTickWatch", () => {
  const empty: TickWatchState = resetTickWatch();

  it("창에 들어온 첫 값은 기준선으로만 남고 소리가 나지 않는다", () => {
    const step = stepTickWatch(empty, { marketId: "m1", pct: 42 });
    expect(step.direction).toBeNull();
    expect(step.state).toEqual({ marketId: "m1", pct: 42 });
  });

  it("기준선 아래로 흘러가던 값이 0.1%p를 넘긴 순간에 울린다", () => {
    let state = stepTickWatch(empty, { marketId: "m1", pct: 40 }).state;
    // 0.05씩 두 번 — 아직 임계 미만이라 조용하고 기준선도 그대로다
    for (const pct of [40.05, 40.05]) {
      const step = stepTickWatch(state, { marketId: "m1", pct });
      expect(step.direction).toBeNull();
      state = step.state;
    }
    expect(state.pct).toBe(40);

    const step = stepTickWatch(state, { marketId: "m1", pct: 40.12 });
    expect(step.direction).toBe("up");
    // 울린 값이 새 기준선이 된다
    expect(step.state).toEqual({ marketId: "m1", pct: 40.12 });
  });

  it("하락도 같은 기준으로 울린다", () => {
    const state = stepTickWatch(empty, { marketId: "m1", pct: 60 }).state;
    expect(stepTickWatch(state, { marketId: "m1", pct: 59.8 }).direction).toBe("down");
  });

  it("마켓이 바뀌면 기준선을 새로 잡고 울리지 않는다", () => {
    const state = stepTickWatch(empty, { marketId: "m1", pct: 20 }).state;
    const step = stepTickWatch(state, { marketId: "m2", pct: 70 });
    expect(step.direction).toBeNull();
    expect(step.state).toEqual({ marketId: "m2", pct: 70 });
  });
});

describe("takeTickSoundSlot", () => {
  it("1.5초 안의 두 번째 틱은 건너뛴다", () => {
    expect(takeTickSoundSlot(1_000)).toBe(true);
    expect(takeTickSoundSlot(1_000 + TICK_SOUND_COOLDOWN_MS - 1)).toBe(false);
    expect(takeTickSoundSlot(1_000 + TICK_SOUND_COOLDOWN_MS)).toBe(true);
  });
});

describe("playPolymarketTickSound", () => {
  it("방향에 맞는 한 음을 30ms 울린다", () => {
    const { oscillators, gains } = installAudio("running", fakeStore());

    expect(playPolymarketTickSound("up")).toBe(true);
    expect(oscillators).toHaveLength(1);
    expect(oscillators[0]!.type).toBe("triangle");
    expect(oscillators[0]!.frequency.peak).toBe(1_050);
    expect(oscillators[0]!.startedAt).not.toBeNull();
    expect(gains[0]!.gain.peak).toBeCloseTo(0.045, 4);

    // 길이는 시작에서 정지까지 — 요청한 30ms에 꼬리 10ms만 붙는다
    const length = (oscillators[0]!.stoppedAt as number) - (oscillators[0]!.startedAt as number);
    expect(length).toBeCloseTo(TICK_CHIME_MS / 1000 + 0.01, 3);
  });

  it("쿨다운 안에서는 두 번째 소리를 걸지 않는다", () => {
    const { oscillators } = installAudio("running", fakeStore());
    expect(playPolymarketTickSound("up")).toBe(true);
    expect(playPolymarketTickSound("down")).toBe(false);
    expect(oscillators).toHaveLength(1);

    vi.advanceTimersByTime(TICK_SOUND_COOLDOWN_MS);
    expect(playPolymarketTickSound("down")).toBe(true);
    expect(oscillators).toHaveLength(2);
    expect(oscillators[1]!.frequency.peak).toBe(620);
  });

  it("앱 전체 음소거면 조용하다", () => {
    const { oscillators } = installAudio("running", fakeStore({ "cv-sound-enabled": "0" }));
    expect(playPolymarketTickSound("up")).toBe(false);
    expect(oscillators).toHaveLength(0);
  });

  it("폴리마켓 알림음을 꺼 두어도 조용하다", () => {
    const { oscillators } = installAudio("running", fakeStore({ "cv-polymarket-spike-sound-v1": "0" }));
    expect(playPolymarketTickSound("down")).toBe(false);
    expect(oscillators).toHaveLength(0);
  });

  it("AudioContext가 잠겨 있으면 에러 없이 건너뛴다", () => {
    const { oscillators } = installAudio("suspended", fakeStore());
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => undefined);

    expect(() => playPolymarketTickSound("up")).not.toThrow();
    expect(playPolymarketTickSound("up")).toBe(false);
    expect(oscillators).toHaveLength(0);
    expect(errorSpy).not.toHaveBeenCalled();
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it("급변 알림음이 방금 울렸으면 그 위에 겹치지 않는다", () => {
    const { oscillators } = installAudio("running", fakeStore());

    expect(playSpikeChime("spike", { force: true })).toBe(true);
    expect(spikeChimeJustPlayed(Date.now())).toBe(true);
    const afterSpike = oscillators.length;

    expect(playPolymarketTickSound("up")).toBe(false);
    expect(oscillators).toHaveLength(afterSpike);
  });

  it("브라우저 오디오가 아예 없으면 조용히 건너뛴다", () => {
    expect(playPolymarketTickSound("up")).toBe(false);
  });
});
