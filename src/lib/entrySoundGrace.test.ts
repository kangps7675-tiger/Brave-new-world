import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ENTRY_SOUND_GRACE_MS,
  endEntrySoundGrace,
  entrySoundGraceRemainingMs,
  getEntrySoundGraceStartedAt,
  isEntrySoundGraceActive,
  resetEntrySoundGraceForTests,
  startEntrySoundGraceOnce,
  subscribeEntrySoundGrace,
} from "@/lib/entrySoundGrace";
import {
  AlertSoundPillView,
} from "@/components/globe/AlertSoundPill";
import {
  decideMarketBellAction,
  isMarketBellPlaying,
  MARKET_BELL_PREF_KEY,
  playMarketBell,
  readMarketBellEnabled,
  rememberMarketBell,
  resetMarketBellAudio,
  resetMarketBellMemory,
  runMarketBellTick,
  stopMarketBell,
} from "@/lib/marketBell";
import {
  alertVoiceAlreadyPlayed,
  playArrivalBreaking,
  playArrivalTick,
  playArrivalVoice,
  playVerdictUpgradeVoice,
  resetArrivalSound,
} from "@/lib/arrivalSound";
import { playFlashAlertSound } from "@/lib/flashAlertSound";
import type { FlashAlert } from "@/lib/flashAlert";
import {
  playConditionalAlertSound,
  playLockOnTick,
  playNewIntakeBeep,
  resetTacticalSounds,
} from "@/lib/tacticalSounds";
import {
  playPolymarketTickSound,
  playSpikeChime,
  resetPolymarketSound,
} from "@/lib/polymarket/spikeSound";
import {
  playSpotlightPing,
  readSpotlightAudioEnv,
  resetSpotlightAudioForTests,
  shouldPlaySpotlightPing,
  type SpotlightAudioEnv,
} from "@/lib/convergenceSpotlight";
import { SOUND_PREF_KEY, readSoundEnabled } from "@/lib/soundPrefs";
import {
  isAllAlertSoundOn,
  setAllAlertSounds,
  toggleAllAlertSounds,
} from "@/lib/alertSoundToggle";

/**
 * 첫 진입 30초 사운드 유예(+ 알림음 ON/OFF 알약) — 2026-12-29 지시.
 *
 * 「일단 유저가 처음 딱 들어왔을때 벨이 울려대는데 UX 치명타일 수 있음」
 * 「30초 유예로. 기본 on인데 끄고 키는 버튼 UX 확실하게. 유저가 바로 알 수 있게」
 *
 * 지키려는 것:
 *  ① 대시보드가 활성화된 순간부터 30초 동안 자동 알림음(Flash·장 벨·도착음·폴리마켓·전술·집중 조명)이 전부 조용하다
 *  ② 유예 중 도착한 Flash·벨은 시각(배너·테두리·토스트)만 뜨고, 유예가 끝나는 t=30s에 몰아 울리지 않는다
 *  ③ 알림음 버튼 한 번으로 전체 알림음(Flash + 장 벨)이 즉시 꺼지고 켜지며 localStorage에 기억된다
 *  ④ 모바일 무음 차단은 유예와 무관하게 100% 유지된다
 *  ⑤ 버튼은 텍스트 라벨 + 상태 + 유예 카운트다운이 한눈에 보이는 알약이다
 */

const read = (rel: string) => readFileSync(join(process.cwd(), rel), "utf8");

const T0 = 1_800_000_000_000;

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

type FakeParam = {
  setValueAtTime: (v: number, t: number) => void;
  exponentialRampToValueAtTime: (v: number, t: number) => void;
  linearRampToValueAtTime: (v: number, t: number) => void;
  cancelScheduledValues: (t: number) => void;
};

function fakeParam(): FakeParam {
  return {
    setValueAtTime: () => undefined,
    exponentialRampToValueAtTime: () => undefined,
    linearRampToValueAtTime: () => undefined,
    cancelScheduledValues: () => undefined,
  };
}

function installDesktopAudio(opts: { store?: FakeStore } = {}) {
  const oscillators: unknown[] = [];
  class FakeAudioContext {
    state: AudioContextState = "running";
    currentTime = 1;
    sampleRate = 44_100;
    destination = {};
    resume() {
      return Promise.resolve();
    }
    createOscillator() {
      const osc = {
        type: "sine",
        frequency: fakeParam(),
        connect: () => undefined,
        start: () => undefined,
        stop: () => undefined,
        disconnect: () => undefined,
      };
      oscillators.push(osc);
      return osc;
    }
    createGain() {
      return {
        gain: fakeParam(),
        connect: () => undefined,
        disconnect: () => undefined,
      };
    }
  }
  const store = opts.store ?? fakeStore();
  const dispatched: Array<{ type?: string; detail?: unknown }> = [];
  const win: Record<string, unknown> = {
    AudioContext: FakeAudioContext,
    localStorage: store,
    dispatchEvent: (event: { type?: string; detail?: unknown }) => {
      dispatched.push(event);
      return true;
    },
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    matchMedia: () => ({ matches: false }),
  };
  vi.stubGlobal("window", win);
  vi.stubGlobal("localStorage", store);
  vi.stubGlobal("navigator", {
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36",
  });
  return { oscillators, store, dispatched, win };
}

function installMobileAudio(opts: { store?: FakeStore } = {}) {
  const store = opts.store ?? fakeStore();
  const win: Record<string, unknown> = {
    localStorage: store,
    dispatchEvent: () => true,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    matchMedia: (query: string) => ({ matches: query.includes("max-width: 768px") || query.includes("coarse") }),
    __vgMobileAudioBlocked: true,
  };
  vi.stubGlobal("window", win);
  vi.stubGlobal("localStorage", store);
  vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)" });
  return { store, win };
}

const flashAlert = {
  id: "breaking:grace-1",
  kind: "breaking",
  title: "호르무즈 해협 통항 중단",
  source: "Reuters",
  category: "strike",
  market: null,
  macro: null,
  marketSurge: null,
  url: null,
  officialRecord: null,
  lat: 26.5,
  lng: 56.2,
  at: 1_000,
} as unknown as FlashAlert;

beforeEach(() => {
  resetEntrySoundGraceForTests();
  resetArrivalSound();
  resetPolymarketSound();
  resetTacticalSounds();
  resetMarketBellAudio();
  resetMarketBellMemory();
});

afterEach(() => {
  resetEntrySoundGraceForTests();
  resetArrivalSound();
  resetPolymarketSound();
  resetTacticalSounds();
  resetMarketBellAudio();
  resetMarketBellMemory();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/* ───────────── ① 유예 시계 (순수) ───────────── */

describe("첫 진입 30초 사운드 유예 — 시계", () => {
  it("30초(30_000ms)이고, 시작 전에는 유예가 아니다", () => {
    expect(ENTRY_SOUND_GRACE_MS).toBe(30_000);
    expect(isEntrySoundGraceActive(T0)).toBe(false);
    expect(entrySoundGraceRemainingMs(T0)).toBe(0);
    expect(getEntrySoundGraceStartedAt()).toBeNull();
  });

  it("시작한 순간부터 30초 직전까지 유효하고, 정확히 30초가 지나면 풀린다", () => {
    expect(startEntrySoundGraceOnce(T0)).toBe(true);
    expect(getEntrySoundGraceStartedAt()).toBe(T0);
    expect(isEntrySoundGraceActive(T0)).toBe(true);
    expect(isEntrySoundGraceActive(T0 + 1_000)).toBe(true);
    expect(isEntrySoundGraceActive(T0 + 29_999)).toBe(true);
    expect(isEntrySoundGraceActive(T0 + 30_000)).toBe(false);
    expect(isEntrySoundGraceActive(T0 + 31_000)).toBe(false);
    expect(entrySoundGraceRemainingMs(T0)).toBe(30_000);
    expect(entrySoundGraceRemainingMs(T0 + 28_200)).toBe(1_800);
    expect(entrySoundGraceRemainingMs(T0 + 30_000)).toBe(0);
  });

  it("앱 첫 진입 한 번만 센다 — 두 번째 시작 요청은 시각을 되감지 않는다", () => {
    expect(startEntrySoundGraceOnce(T0)).toBe(true);
    expect(startEntrySoundGraceOnce(T0 + 20_000)).toBe(false);
    expect(getEntrySoundGraceStartedAt()).toBe(T0);
    expect(isEntrySoundGraceActive(T0 + 30_000)).toBe(false);
  });

  it("endEntrySoundGrace는 그 자리에서 유예를 끝내고, 이후 다시 시작하지 않는다", () => {
    startEntrySoundGraceOnce(T0);
    expect(isEntrySoundGraceActive(T0 + 1_000)).toBe(true);
    endEntrySoundGrace();
    expect(isEntrySoundGraceActive(T0 + 1_000)).toBe(false);
    expect(getEntrySoundGraceStartedAt()).toBeNull();
    // 유저가 직접 켠 뒤에는 모드 창을 열었다 닫아도 유예가 다시 걸리지 않는다
    expect(startEntrySoundGraceOnce(T0 + 5_000)).toBe(false);
    expect(isEntrySoundGraceActive(T0 + 5_001)).toBe(false);
  });

  it("구독자는 시작·종료 알림을 받는다", () => {
    let calls = 0;
    const off = subscribeEntrySoundGrace(() => {
      calls += 1;
    });
    startEntrySoundGraceOnce(T0);
    endEntrySoundGrace();
    endEntrySoundGrace(); // 이미 끝났으면 알리지 않는다
    off();
    expect(calls).toBe(2);
  });

  it("시계가 뒤로 가도 남은 유예가 있는 것으로 본다", () => {
    startEntrySoundGraceOnce(T0);
    expect(isEntrySoundGraceActive(T0 - 5_000)).toBe(true);
    expect(entrySoundGraceRemainingMs(T0 - 5_000)).toBe(ENTRY_SOUND_GRACE_MS);
  });
});

/* ───────────── ② 유예 동안 모든 자동 알림음이 조용하다 ───────────── */

describe("첫 진입 30초 유예 — Flash·도착음·전술·폴리마켓·집중 조명 차단", () => {
  it("도착음·Flash 경보음·판정 승급음은 유예 동안 false, 끝나면 다시 운다", () => {
    const audio = installDesktopAudio();
    startEntrySoundGraceOnce(T0);

    expect(playArrivalTick(T0 + 1_000)).toBe(false);
    expect(playArrivalVoice("geo", { nowMs: T0 + 1_000, alertId: "flash:grace-1" })).toBe(false);
    expect(playArrivalBreaking(T0 + 2_000)).toBe(false);
    expect(playVerdictUpgradeVoice("up")).toBe(false);
    expect(audio.oscillators).toHaveLength(0);
    // 유예 중 막힌 경보는 voiced로 남기지 않는다 — 부른 쪽(FlashAlertOverlay soundedRef)이 그 순간 소비한다
    expect(alertVoiceAlreadyPlayed("flash:grace-1")).toBe(false);

    // 유예가 끝나면 같은 조건에서 소리가 걸린다
    expect(playArrivalTick(T0 + ENTRY_SOUND_GRACE_MS + 1)).toBe(true);
    expect(audio.oscillators.length).toBeGreaterThan(0);
  });

  it("Flash 알림음(모스·급변·조건 경보)은 유예 동안 false — 테두리·배너는 화면 쪽이 그대로 그린다", () => {
    const audio = installDesktopAudio();
    startEntrySoundGraceOnce(T0);

    expect(playFlashAlertSound(flashAlert, T0 + 1_000)).toBe(false);
    expect(audio.oscillators).toHaveLength(0);

    // 유예가 끝나면 울린다
    expect(playFlashAlertSound(flashAlert, T0 + ENTRY_SOUND_GRACE_MS + 1)).toBe(true);
    expect(audio.oscillators.length).toBeGreaterThan(0);
  });

  it("전술 비프(록온·조건 경보·신규 포착)는 유예 동안 false", () => {
    const audio = installDesktopAudio();
    startEntrySoundGraceOnce(T0);

    expect(playLockOnTick()).toBe(false);
    expect(playConditionalAlertSound()).toBe(false);
    expect(playNewIntakeBeep({ kind: "whale", nowMs: T0 + 1_000 })).toBe(false);
    expect(audio.oscillators).toHaveLength(0);
  });

  it("폴리마켓 급변음·호가 틱은 유예 동안 false", () => {
    const audio = installDesktopAudio();
    startEntrySoundGraceOnce(T0);

    expect(playSpikeChime("spike", { force: true, urgent: true })).toBe(false);
    expect(playPolymarketTickSound("up")).toBe(false);
    expect(audio.oscillators).toHaveLength(0);
  });

  it("집중 조명 레이더 핑은 유예 동안 울리지 않는다(순수 판정 + 환경 읽기)", () => {
    const desktopOn: SpotlightAudioEnv = {
      mobileBlocked: false,
      coarsePointer: false,
      narrowViewport: false,
      soundEnabled: true,
      soundChosen: true,
    };
    expect(shouldPlaySpotlightPing(desktopOn)).toBe(true);
    expect(shouldPlaySpotlightPing({ ...desktopOn, graceActive: true })).toBe(false);

    installDesktopAudio({ store: fakeStore({ [SOUND_PREF_KEY]: "1" }) });
    startEntrySoundGraceOnce(Date.now());
    expect(readSpotlightAudioEnv().graceActive).toBe(true);
    expect(playSpotlightPing()).toBe(false);
    endEntrySoundGrace();
    expect(readSpotlightAudioEnv().graceActive).toBe(false);
    expect(playSpotlightPing(readSpotlightAudioEnv())).toBe(true);
    resetSpotlightAudioForTests();
  });
});

/* ───────────── ③ 장 시작·마감 벨: 유예 중엔 토스트만, 몰아 울림 없음 ───────────── */

describe("첫 진입 30초 유예 — 장 시작·마감 벨", () => {
  const at = (iso: string) => Date.parse(iso);

  it("유예 중 정각이면 소리 없이 토스트만 띄우고(토스트는 정상 표시), 이벤트는 처리·기록된다", () => {
    const play = vi.fn(() => true);
    const result = runMarketBellTick({
      nowMs: at("2026-12-21T14:30:00Z"), // 월요일 NYSE 개장
      fired: [],
      liveTvActive: false,
      bellEnabled: true,
      mobileBlocked: false,
      reducedMotion: false,
      soundGraceActive: true,
      play,
    });
    expect(play).not.toHaveBeenCalled();
    expect(result.played).toBe(false);
    expect(result.handled.map((h) => h.action)).toEqual(["toast-only"]);
    expect(result.toastEvents.map((e) => e.labelKo)).toEqual(["NYSE 개장"]);

    // 발동 기록에 남는다 → 유예가 끝난 뒤 같은 이벤트를 다시 잡지 않는다(몰아 울림 0)
    const memory = result.handled.reduce((acc, h) => rememberMarketBell(acc, h.event), [] as ReturnType<typeof rememberMarketBell>);
    expect(memory.map((m) => m.key)).toEqual(["nyse:open:2026-12-21"]);
    const afterGrace = runMarketBellTick({
      nowMs: at("2026-12-21T14:31:00Z"),
      fired: memory.map((m) => m.key),
      liveTvActive: false,
      bellEnabled: true,
      mobileBlocked: false,
      reducedMotion: false,
      soundGraceActive: false,
      play,
    });
    expect(afterGrace.handled).toEqual([]);
    expect(afterGrace.played).toBe(false);
    expect(play).not.toHaveBeenCalled();
  });

  it("decideMarketBellAction — 유예면 toast-only, 유예 밖이면 ring (기본 ON 유지)", () => {
    const base = { bellEnabled: true, mobileBlocked: false, reducedMotion: false, liveTvActive: false };
    expect(decideMarketBellAction(base)).toBe("ring");
    expect(decideMarketBellAction({ ...base, soundGraceActive: true })).toBe("toast-only");
    // 벨 끔·모바일은 유예와 무관하게 완전 무음
    expect(decideMarketBellAction({ ...base, soundGraceActive: true, bellEnabled: false })).toBe("silent");
    expect(decideMarketBellAction({ ...base, soundGraceActive: true, mobileBlocked: true })).toBe("silent");
  });

  it("유예 중에는 playMarketBell 자체도 울리지 않는다 — 오실레이터 0", () => {
    const audio = installDesktopAudio();
    // playMarketBell은 실제 시계로 유예를 본다 → 방금 시작한 유예 안이 되도록 방금 시각으로 건다
    startEntrySoundGraceOnce(Date.now());
    expect(playMarketBell("open")).toBe(false);
    expect(audio.oscillators).toHaveLength(0);
    expect(isMarketBellPlaying()).toBe(false);
  });

  it("전체 알림음(소리 선호)이 꺼져 있으면 장 벨도 울리지 않는다", () => {
    const audio = installDesktopAudio({ store: fakeStore({ [SOUND_PREF_KEY]: "0" }) });
    expect(playMarketBell("open")).toBe(false);
    expect(audio.oscillators).toHaveLength(0);
  });
});

/* ───────────── ④ 알림음 ON/OFF 알약 토글 ───────────── */

describe("알림음 ON/OFF 알약 — 클릭 1회로 전체(Flash + 장 벨) 끄고 켜기, localStorage 기억", () => {
  it("기본값은 ON — 저장값이 없으면 소리·장 벨 모두 켜짐", () => {
    installDesktopAudio();
    expect(readSoundEnabled()).toBe(true);
    expect(readMarketBellEnabled()).toBe(true);
    expect(isAllAlertSoundOn()).toBe(true);
  });

  it("끄면 소리 선호·장 벨 선호가 함께 꺼지고 저장되며, 울리던 장 벨도 그 자리에서 끊는다", () => {
    const { store } = installDesktopAudio();
    expect(playMarketBell("open")).toBe(true);
    expect(isMarketBellPlaying()).toBe(true);

    expect(setAllAlertSounds(false)).toBe(false);
    expect(store.getItem(SOUND_PREF_KEY)).toBe("0");
    expect(store.getItem(MARKET_BELL_PREF_KEY)).toBe("off");
    expect(readSoundEnabled()).toBe(false);
    expect(readMarketBellEnabled()).toBe(false);
    expect(isMarketBellPlaying()).toBe(false);
    expect(stopMarketBell()).toBe(false); // 이미 끊겨 있다
  });

  it("켜면 소리·장 벨 선호가 함께 켜지고 저장되며, 첫 진입 유예도 그 자리에서 끝난다", () => {
    const { store } = installDesktopAudio({ store: fakeStore({ [SOUND_PREF_KEY]: "0", [MARKET_BELL_PREF_KEY]: "off" }) });
    startEntrySoundGraceOnce(T0);
    expect(isEntrySoundGraceActive(T0 + 1_000)).toBe(true);

    expect(setAllAlertSounds(true)).toBe(true);
    expect(store.getItem(SOUND_PREF_KEY)).toBe("1");
    expect(store.getItem(MARKET_BELL_PREF_KEY)).toBe("on");
    expect(readSoundEnabled()).toBe(true);
    expect(readMarketBellEnabled()).toBe(true);
    expect(isEntrySoundGraceActive(Date.now())).toBe(false);
  });

  it("toggleAllAlertSounds는 지금 상태의 반대로 뒤집는다", () => {
    const { store } = installDesktopAudio();
    expect(toggleAllAlertSounds()).toBe(false);
    expect(store.getItem(SOUND_PREF_KEY)).toBe("0");
    expect(toggleAllAlertSounds()).toBe(true);
    expect(store.getItem(SOUND_PREF_KEY)).toBe("1");
    expect(store.getItem(MARKET_BELL_PREF_KEY)).toBe("on");
    // 예전에 꺼 둔 유저는 꺼진 채로 시작한다
    installDesktopAudio({ store: fakeStore({ [SOUND_PREF_KEY]: "0" }) });
    expect(readSoundEnabled()).toBe(false);
    expect(toggleAllAlertSounds()).toBe(true);
  });

  it("장 벨 선호를 바꾸면 CV_MARKET_BELL_PREF_EVENT로 같은 탭의 토글이 따라간다", () => {
    const { dispatched } = installDesktopAudio();
    setAllAlertSounds(false);
    expect(
      dispatched.some(
        (e) => e.type === "cv-market-bell-pref" && (e.detail as { enabled?: boolean })?.enabled === false,
      ),
    ).toBe(true);
  });
});

/* ───────────── ⑤ 모바일 무음 차단은 그대로 ───────────── */

describe("모바일 무음 가드 — 유예·알약과 무관하게 100% 유지", () => {
  it("유예 밖이어도 모바일에서는 모든 알림음이 false이고, 알약으로 켤 수도 없다", () => {
    const { store } = installMobileAudio();
    expect(isEntrySoundGraceActive(T0)).toBe(false);

    expect(playArrivalTick(T0)).toBe(false);
    expect(playArrivalVoice("geo", { nowMs: T0 })).toBe(false);
    expect(playFlashAlertSound(flashAlert, T0)).toBe(false);
    expect(playLockOnTick()).toBe(false);
    expect(playSpikeChime("spike", { force: true })).toBe(false);
    expect(playMarketBell("open")).toBe(false);

    expect(setAllAlertSounds(true)).toBe(false);
    expect(store.getItem(SOUND_PREF_KEY)).toBe("0");
    expect(readSoundEnabled()).toBe(false);
  });
});

/* ───────────── ⑥ 알약 표시(텍스트 라벨 + 상태 색 + 유예 카운트다운) ───────────── */

describe("알림음 알약 — 누가 봐도 바로 알 수 있는 ON/OFF 표시", () => {
  const render = (props: Parameters<typeof AlertSoundPillView>[0]) =>
    renderToStaticMarkup(createElement(AlertSoundPillView, props));

  it("ON — 텍스트 라벨·에메랄드 상태·벨 아이콘이 보인다", () => {
    const html = render({ lang: "ko", enabled: true, onToggle: () => undefined });
    expect(html).toContain("data-alert-sound-pill");
    expect(html).toContain('data-alert-sound-on="1"');
    expect(html).toContain('data-alert-sound-grace="0"');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain("알림음 ON");
    expect(html).toContain("border-emerald-400/80");
    expect(html).not.toContain("유예");
  });

  it("OFF — 사선 벨 아이콘·회색 상태·「알림음 OFF」", () => {
    const html = render({ lang: "ko", enabled: false, onToggle: () => undefined });
    expect(html).toContain('data-alert-sound-on="0"');
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain("알림음 OFF");
    expect(html).toContain("M3 3l18 18"); // 사선(bellOff)
    expect(html).not.toContain("border-emerald-400/80");
  });

  it("유예 중 — ON 유지 + 앰버 상태 + 남은 초 칩 「유예 28s」", () => {
    const html = render({ lang: "ko", enabled: true, graceSec: 28, onToggle: () => undefined });
    expect(html).toContain('data-alert-sound-on="1"');
    expect(html).toContain('data-alert-sound-grace="1"');
    expect(html).toContain('data-alert-sound-grace-sec="28"');
    expect(html).toContain("data-alert-sound-grace-chip");
    expect(html).toContain("유예 28s");
    expect(html).toContain("border-amber-400/80");
    expect(html).toContain("첫 진입 30초 음소거 유예 중");
  });

  it("영어 라벨 — SOUND ON / SOUND OFF / QUIET 12s", () => {
    expect(render({ lang: "en", enabled: true, onToggle: () => undefined })).toContain("SOUND ON");
    expect(render({ lang: "en", enabled: false, onToggle: () => undefined })).toContain("SOUND OFF");
    const grace = render({ lang: "en", enabled: true, graceSec: 12, onToggle: () => undefined });
    expect(grace).toContain("QUIET 12s");
  });

  it("모바일 잠금 — 누를 수 없고 무음 안내가 붙는다", () => {
    const html = render({ lang: "ko", enabled: false, locked: true, onToggle: () => undefined });
    expect(html).toContain('data-alert-sound-locked="1"');
    expect(html).toContain("disabled");
    expect(html).toContain("모바일은 무음");
  });
});

/* ───────────── ⑦ 화면 배선(소스 검사) ───────────── */

describe("화면 배선 — 진입 유예 시작 · 상단 알약 · 몰아 울림 방지", () => {
  const dashboard = read("src/components/GlobeDashboard.tsx");
  const host = read("src/components/globe/DashboardOverlayHost.tsx");
  const overlay = read("src/components/globe/FlashAlertOverlay.tsx");
  const hook = read("src/components/globe/traderWall/useMarketBell.ts");
  const pill = read("src/components/globe/AlertSoundPill.tsx");

  it("GlobeDashboard — 대시보드가 활성화(!hidden && !suspended + 입장 게이트 통과)된 순간 유예를 건다", () => {
    expect(dashboard).toContain('import { useEntrySoundGraceTrigger } from "@/hooks/useEntrySoundGrace";');
    expect(dashboard).toContain("const entrySoundActive =");
    expect(dashboard).toContain("!landingCovered &&");
    expect(dashboard).toContain("!flashBootHold &&");
    expect(dashboard).toContain("entryGate === null &&");
    expect(dashboard).toContain("useEntrySoundGraceTrigger(entrySoundActive);");
  });

  it("상단 우측 — 작은 아이콘 대신 「알림음」 알약을 늘 띄운다", () => {
    expect(host).toContain('import { AlertSoundPill } from "@/components/globe/AlertSoundPill";');
    expect(host).toContain("<AlertSoundPill lang={labelLanguage} />");
    expect(host).not.toContain('<SoundMuteControl lang={labelLanguage} variant="fab" />\n                  </>');
    expect(pill).toContain("setAllAlertSounds(!enabled)");
  });

  it("FlashAlertOverlay — soundedRef에 먼저 넣고 소리를 부른다(유예 중 막혀도 t=30s에 몰아 울리지 않음)", () => {
    const add = overlay.indexOf("soundedRef.current.add(alert.id)");
    const call = overlay.indexOf("playFlashAlertSound(alert)");
    expect(add).toBeGreaterThan(-1);
    expect(call).toBeGreaterThan(add);
  });

  it("useMarketBell — 유예·전체 소리 선호를 틱마다 넘기고, 알약의 장 벨 변경을 구독한다", () => {
    expect(hook).toContain("soundGraceActive: isEntrySoundGraceActive(nowMs),");
    expect(hook).toContain("bellEnabled: enabledRef.current && readSoundEnabled(),");
    expect(hook).toContain("window.addEventListener(CV_MARKET_BELL_PREF_EVENT, sync);");
  });

  it("장 벨 소스 — 유예 판정과 전체 소리 선호를 문 안에서 한 번 더 막는다", () => {
    const bell = read("src/lib/marketBell.ts");
    expect(bell).toContain("if (args.soundGraceActive) return \"toast-only\";");
    expect(bell).toContain("if (isEntrySoundGraceActive()) return false;");
    expect(bell).toContain("if (!readSoundEnabled()) return false;");
    // 기본 ON 유지
    expect(bell).toContain("export const DEFAULT_MARKET_BELL_ENABLED = true;");
  });
});
