import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FlashAlert } from "@/lib/flashAlert";
import { isConditionalAlertCategory, playFlashAlertSound } from "@/lib/flashAlertSound";
import {
  CONDITIONAL_ALERT_CHIME_MS,
  LOCK_ON_TICK_MS,
  NEW_INTAKE_BEEP_MS,
  NEW_INTAKE_COOLDOWN_MS,
  conditionalAlertNotes,
  lockOnTickNotes,
  newIntakeBeepNotes,
  newIntakeBeepReady,
  playConditionalAlertSound,
  playLockOnTick,
  playNewIntakeBeep,
  resetTacticalSounds,
} from "@/lib/tacticalSounds";
import {
  WHALE_ALERT_MIN_USD,
  createNewIntakeTracker,
  squawk7700Keys,
  ukmtoAlertKeys,
  whaleAlertKey,
  whaleAlertKeys,
} from "@/lib/tacticalIntake";

const read = (rel: string) => readFileSync(join(process.cwd(), rel), "utf8");

/**
 * 소리 파형 자체가 아니라 «울릴 때 울리고, 조용할 때 조용한가»를 본다.
 * 브라우저 오디오와 localStorage만 최소한의 가짜로 세운다(tickSound.test.ts와 같은 방식).
 */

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
    setValueAtTime(v: number) {
      param.value = v;
      param.peak = Math.max(param.peak, v);
      param.min = Math.min(param.min, v);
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
  const gains: Array<{ gain: FakeParam }> = [];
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
  vi.stubGlobal("localStorage", store);
  return { oscillators, gains, resumeCalls: () => resumeCalls };
}

function ruleAlert(over: Record<string, unknown> = {}): FlashAlert {
  return {
    id: "rule-1",
    kind: "breaking",
    title: "조건 발동 · 호르무즈 통행",
    source: "CrossCheckGlobe · 조건 경보",
    category: "rule",
    market: null,
    macro: null,
    marketSurge: null,
    url: null,
    officialRecord: null,
    lat: null,
    lng: null,
    at: 1,
    ...over,
  } as unknown as FlashAlert;
}

beforeEach(() => {
  resetTacticalSounds();
});

afterEach(() => {
  resetTacticalSounds();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("터미널 전술음 3종 — 파형", () => {
  it("록온 틱은 35ms 상승 핍 하나다", () => {
    const notes = lockOnTickNotes();
    expect(notes).toHaveLength(1);
    expect(LOCK_ON_TICK_MS).toBe(35);
    expect(notes[0]!.durationMs).toBe(35);
    expect(notes[0]!.toFreq ?? 0).toBeGreaterThan(notes[0]!.freq);
  });

  it("교차 조건 경보는 두 음(완전5도) 확인음이다", () => {
    const notes = conditionalAlertNotes();
    expect(notes).toHaveLength(2);
    expect(notes[1]!.freq).toBeGreaterThan(notes[0]!.freq);
    expect(notes[1]!.atMs).toBeGreaterThanOrEqual(notes[0]!.durationMs);
    expect(notes[1]!.atMs + notes[1]!.durationMs).toBe(CONDITIONAL_ALERT_CHIME_MS);
  });

  it("신규 포착 비프는 낮은 한 음이다", () => {
    const notes = newIntakeBeepNotes();
    expect(notes).toHaveLength(1);
    expect(notes[0]!.freq).toBeLessThanOrEqual(500);
    expect(notes[0]!.durationMs).toBe(NEW_INTAKE_BEEP_MS);
  });
});

describe("재생 — 켜짐/꺼짐·오디오 잠금·SSR", () => {
  it("소리가 켜져 있으면 록온 틱 35ms 오실레이터를 건다", () => {
    const audio = installAudio("running");
    expect(playLockOnTick()).toBe(true);
    expect(audio.oscillators).toHaveLength(1);
    const osc = audio.oscillators[0]!;
    expect(osc.type).toBe("triangle");
    expect(osc.startedAt).not.toBeNull();
    expect((osc.stoppedAt ?? 0) - (osc.startedAt ?? 0)).toBeCloseTo(0.045, 3);
    expect(audio.gains[0]!.gain.peak).toBeGreaterThan(0.01);
  });

  it("교차 조건 경보는 두 음을 건다", () => {
    const audio = installAudio("running");
    expect(playConditionalAlertSound()).toBe(true);
    expect(audio.oscillators).toHaveLength(2);
    expect(audio.oscillators[1]!.startedAt!).toBeGreaterThan(audio.oscillators[0]!.startedAt!);
  });

  it("신규 포착 비프는 15초 안에 두 번째(다른 갈래라도)가 오면 조용하다", () => {
    const audio = installAudio("running");
    expect(playNewIntakeBeep({ kind: "whale", nowMs: 1_000 })).toBe(true);
    expect(audio.oscillators).toHaveLength(1);

    expect(playNewIntakeBeep({ kind: "squawk", nowMs: 1_000 + NEW_INTAKE_COOLDOWN_MS - 1 })).toBe(false);
    expect(audio.oscillators).toHaveLength(1);
    expect(newIntakeBeepReady(1_000 + NEW_INTAKE_COOLDOWN_MS - 1)).toBe(false);

    expect(playNewIntakeBeep({ kind: "ukmto", nowMs: 1_000 + NEW_INTAKE_COOLDOWN_MS })).toBe(true);
    expect(audio.oscillators).toHaveLength(2);
  });

  it("cv-sound-enabled가 0이면 세 소리 모두 조용하다", () => {
    const audio = installAudio("running", fakeStore({ "cv-sound-enabled": "0" }));
    expect(playLockOnTick()).toBe(false);
    expect(playConditionalAlertSound()).toBe(false);
    expect(playNewIntakeBeep({ nowMs: 1_000 })).toBe(false);
    expect(playFlashAlertSound(ruleAlert(), 1_000)).toBe(false);
    expect(audio.oscillators).toHaveLength(0);
  });

  it("브라우저 밖(SSR·헤드리스)에서는 던지지 않고 false다", () => {
    vi.unstubAllGlobals();
    expect(typeof window).toBe("undefined");
    expect(() => playLockOnTick()).not.toThrow();
    expect(() => playConditionalAlertSound()).not.toThrow();
    expect(() => playNewIntakeBeep({ nowMs: 1_000 })).not.toThrow();
    expect(playLockOnTick()).toBe(false);
    expect(playConditionalAlertSound()).toBe(false);
    expect(playNewIntakeBeep({ nowMs: 1_000 })).toBe(false);
  });

  it("window는 있어도 AudioContext가 없으면 조용하다", () => {
    const store = fakeStore();
    vi.stubGlobal("window", { localStorage: store, dispatchEvent: () => true });
    vi.stubGlobal("localStorage", store);
    expect(playLockOnTick()).toBe(false);
    expect(playConditionalAlertSound()).toBe(false);
    expect(playNewIntakeBeep({ nowMs: 1_000 })).toBe(false);
  });

  it("AudioContext가 잠겨 있으면 깨워만 보고, 쿨다운을 쓰지 않는다", () => {
    const audio = installAudio("suspended");
    expect(playNewIntakeBeep({ nowMs: 5_000 })).toBe(false);
    expect(audio.resumeCalls()).toBeGreaterThan(0);
    expect(audio.oscillators).toHaveLength(0);
    // 잠겨 있어 못 걸었으니 15초 쿨다운은 그대로 비어 있다
    expect(newIntakeBeepReady(5_000)).toBe(true);
  });
});

describe("교차 조건 경보 배선 — Flash 소리", () => {
  it("rule·conditional·alert 분류만 조건 경보음으로 본다", () => {
    expect(isConditionalAlertCategory("rule")).toBe(true);
    expect(isConditionalAlertCategory("conditional")).toBe(true);
    expect(isConditionalAlertCategory("alert")).toBe(true);
    expect(isConditionalAlertCategory("flash")).toBe(false);
    expect(isConditionalAlertCategory("capex")).toBe(false);
    expect(isConditionalAlertCategory(null)).toBe(false);
  });

  it("조건 경보 Flash는 2음 전용 확인음을 울린다", () => {
    const audio = installAudio("running");
    expect(playFlashAlertSound(ruleAlert(), 10_000)).toBe(true);
    expect(audio.oscillators).toHaveLength(2);
    expect(audio.oscillators.map((osc) => osc.frequency.value)).toEqual(
      conditionalAlertNotes().map((note) => note.freq),
    );
  });
});

describe("신규 포착 추적 — 첫 로딩은 조용", () => {
  it("첫 observe는 기준선으로만 채우고 빈 배열을 돌려준다", () => {
    const tracker = createNewIntakeTracker();
    expect(tracker.observe(["a", "b"])).toEqual([]);
    expect(tracker.seenCount()).toBe(2);
    expect(tracker.observe(["a", "b"])).toEqual([]);
  });

  it("그 뒤 새 키만 fresh로 돌려주고, 한 스냅샷의 중복 키는 한 번만 센다", () => {
    const tracker = createNewIntakeTracker();
    tracker.observe(["a"]);
    expect(tracker.observe(["a", "b", "b", "c"])).toEqual(["b", "c"]);
    expect(tracker.observe(["a", "b", "c", "d"])).toEqual(["d"]);
  });

  it("reset은 기준선을 버린다 — 다시 첫 스냅샷을 조용히 받는다", () => {
    const tracker = createNewIntakeTracker();
    tracker.observe(["a"]);
    expect(tracker.observe(["a", "b"])).toEqual(["b"]);
    tracker.reset();
    expect(tracker.observe(["b", "c"])).toEqual([]);
  });

  it("빈 첫 스냅샷도 기준선이다 — 그 뒤 첫 항목이 새 항목으로 온다", () => {
    const tracker = createNewIntakeTracker();
    expect(tracker.observe([])).toEqual([]);
    expect(tracker.observe(["first"])).toEqual(["first"]);
  });
});

describe("신규 항목 감지 — $50K+ 고래 · Squawk 7700 · UKMTO", () => {
  const whale = {
    conditionId: "0x" + "a".repeat(64),
    wallet: "0xAbCdEf0000000000000000000000000000000001",
    at: "2026-12-19T08:00:00.000Z",
    usd: 50_000,
    outcome: "Yes",
    price: 0.64,
  };

  it("$50K 이상 고래 체결만 키가 된다 — 경계값 포함", () => {
    expect(whaleAlertKey({ ...whale, usd: 49_999.99 })).toBeNull();
    expect(whaleAlertKey({ ...whale, usd: WHALE_ALERT_MIN_USD })).not.toBeNull();
    expect(whaleAlertKey({ ...whale, usd: 120_000 })).not.toBeNull();
    expect(whaleAlertKey({ ...whale, wallet: null })).toBeNull();
    expect(whaleAlertKey({ ...whale, price: Number.NaN })).toBeNull();
  });

  it("같은 체결은 같은 키, 지갑 대소문자만 다르면 같은 체결이다", () => {
    const a = whaleAlertKey(whale);
    const b = whaleAlertKey({ ...whale, wallet: whale.wallet.toLowerCase(), conditionId: whale.conditionId.toUpperCase() });
    expect(a).toBe(b);
    expect(whaleAlertKey({ ...whale, usd: 60_000 })).not.toBe(a);
  });

  it("$50K 미만은 whaleAlertKeys에서 빠진다", () => {
    const keys = whaleAlertKeys([
      { ...whale, usd: 49_000 },
      { ...whale, usd: 50_000 },
      { ...whale, usd: 250_000, at: "2026-12-19T08:01:00.000Z" },
    ]);
    expect(keys).toHaveLength(2);
  });

  it("UKMTO는 경보 id로 키를 만든다", () => {
    expect(ukmtoAlertKeys([{ id: "2026-001" }, { id: " 2026-002 " }, { id: "" }])).toEqual([
      "ukmto:2026-001",
      "ukmto:2026-002",
    ]);
  });

  it("Squawk 7700 항공기 hex만 키가 된다 — 7600·7500은 제외", () => {
    const keys = squawk7700Keys([
      { hex: "ABC123", squawk: "7700" },
      { hex: "DEF456", squawk: "7600" },
      { hex: "GHI789", squawk: "7500" },
      { hex: "abc123", squawk: "7700" },
      { hex: "", squawk: "7700" },
      { hex: "JKL000", squawk: null },
    ]);
    expect(keys).toEqual(["squawk7700:abc123", "squawk7700:abc123"]);
    expect(new Set(keys).size).toBe(1);
  });

  it("첫 폴링의 기존 고래·7700·UKMTO는 조용하고, 다음 폴링의 새 건만 비프를 부른다", () => {
    // 세 갈래가 함께 쓰는 15초 쿨다운을 흉내 낸다
    const audio = installAudio("running");
    const whaleTracker = createNewIntakeTracker();
    const squawkTracker = createNewIntakeTracker();
    const ukmtoTracker = createNewIntakeTracker();

    // 첫 로딩 — 이미 떠 있던 것들: 비프 없음
    expect(whaleTracker.observe(whaleAlertKeys([whale]))).toEqual([]);
    expect(squawkTracker.observe(squawk7700Keys([{ hex: "abc123", squawk: "7700" }]))).toEqual([]);
    expect(ukmtoTracker.observe(ukmtoAlertKeys([{ id: "2026-001" }]))).toEqual([]);
    expect(audio.oscillators).toHaveLength(0);

    // 다음 폴링에서 새 고래 — 한 번 울린다
    const freshWhale = whaleTracker.observe(
      whaleAlertKeys([whale, { ...whale, usd: 84_000, at: "2026-12-19T08:02:00.000Z" }]),
    );
    expect(freshWhale).toHaveLength(1);
    expect(playNewIntakeBeep({ kind: "whale", nowMs: 20_000 })).toBe(true);
    expect(audio.oscillators).toHaveLength(1);

    // 15초 안에 새 7700·새 UKMTO가 겹쳐도 조용하다(전역 쿨다운)
    expect(squawkTracker.observe(squawk7700Keys([{ hex: "abc123", squawk: "7700" }, { hex: "def456", squawk: "7700" }]))).toHaveLength(1);
    expect(playNewIntakeBeep({ kind: "squawk", nowMs: 25_000 })).toBe(false);
    expect(ukmtoTracker.observe(ukmtoAlertKeys([{ id: "2026-001" }, { id: "2026-003" }]))).toHaveLength(1);
    expect(playNewIntakeBeep({ kind: "ukmto", nowMs: 30_000 })).toBe(false);
    expect(audio.oscillators).toHaveLength(1);

    // 15초가 지나면 다시 울린다
    expect(playNewIntakeBeep({ kind: "ukmto", nowMs: 35_000 })).toBe(true);
    expect(audio.oscillators).toHaveLength(2);
  });
});

describe("배선 확인 — 훅·컴포넌트가 소리와 추적기를 부른다", () => {
  it("비행→착지: useFlyThenOpen이 onLand에서 록온 틱을 울린다", () => {
    const seq = read("src/lib/flyThenOpenSequence.ts");
    expect(seq).toContain("onLand?: (lat: number, lng: number) => void");
    expect(seq).toContain("options.onLand?.(seq.lat, seq.lng)");

    const hook = read("src/hooks/useFlyThenOpen.ts");
    expect(hook).toContain('import { playLockOnTick } from "@/lib/tacticalSounds"');
    expect(hook).toContain("onLand: () => {");
    expect(hook).toContain("playLockOnTick();");
  });

  it("Squawk 7700: ADS-B 비상 감시가 새 7700 hex에 비프를 울린다", () => {
    const src = read("src/components/globe/hooks/useAdsbEmergencyAlert.ts");
    expect(src).toContain("squawk7700Keys(withPos)");
    expect(src).toContain('playNewIntakeBeep({ kind: "squawk" })');
  });

  it("UKMTO: 해상 경보 훅이 새 경보 id에 비프를 울린다", () => {
    const src = read("src/components/globe/hooks/useMaritimeAlertBriefs.ts");
    expect(src).toContain("ukmtoAlertKeys(ukmtoIncidents)");
    expect(src).toContain('playNewIntakeBeep({ kind: "ukmto" })');
    expect(src).toContain("if (!ukmtoLoaded) return;");

    const dash = read("src/components/GlobeDashboard.tsx");
    expect(dash).toContain('ukmtoLoaded: ukmtoStatus === "ok"');
  });

  it("고래 $50K+: 60초 폴링이 첫 응답을 기준선으로 삼고 새 체결에만 비프를 울린다", () => {
    const src = read("src/hooks/useWhaleIntakeBeep.ts");
    expect(src).toContain("/api/polymarket/tape?min=${WHALE_ALERT_MIN_USD}&limit=20");
    expect(src).toContain("createNewIntakeTracker()");
    expect(src).toContain("tracker.observe(whaleAlertKeys(payload.rows))");
    expect(src).toContain('playNewIntakeBeep({ kind: "whale" })');
    expect(src).toContain("visibleInterval(");

    const bridge = read("src/components/SoundEffectsBridge.tsx");
    expect(bridge).toContain("useWhaleIntakeBeep(soundEnabled)");

    const wake = read("src/lib/soundWake.ts");
    expect(wake).toContain("primeTacticalAudio()");
  });

  it("조건 경보: flashAlertSound가 alertSoundFamily를 건드리지 않고 분류를 가로챈다", () => {
    const src = read("src/lib/flashAlertSound.ts");
    expect(src).toContain("isConditionalAlertCategory((alert as { category?: unknown }).category)");
    expect(src).toContain("return playConditionalAlertSound();");
  });
});
