import { afterEach, describe, expect, it, vi } from "vitest";
import {
  MOBILE_AUDIO_BLOCK_BOOT_SCRIPT,
  MOBILE_AUDIO_BLOCKED_ATTR,
  MOBILE_AUDIO_QUERY,
  shouldBlockAudioForMobile,
  silenceDomAudio,
} from "@/lib/mobileAudioBlock";

/**
 * 모바일 웹 소리 100% 차단 — 2026-12-21 사용자 재차 지시.
 * 모바일(Compact <=768 · 터치 모바일 · 모바일 UA · 네이티브 앱)에서는 어떤 경로로도 소리가 나지 않아야 한다.
 */

function stubMobileWindow(extra: Record<string, unknown> = {}) {
  const storage = new Map<string, string>();
  const dispatched: Array<{ type?: string; detail?: unknown }> = [];
  const win: Record<string, unknown> = {
    localStorage: {
      getItem: (k: string) => (storage.has(k) ? storage.get(k)! : null),
      setItem: (k: string, v: string) => storage.set(k, String(v)),
      removeItem: (k: string) => storage.delete(k),
    },
    dispatchEvent: (event: { type?: string; detail?: unknown }) => {
      dispatched.push(event);
      return true;
    },
    addEventListener: () => {},
    removeEventListener: () => {},
    matchMedia: () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }),
    ...extra,
  };
  vi.stubGlobal("window", win);
  // 브라우저처럼 전역 localStorage도 같은 것으로 (모듈이 window 없이 localStorage를 바로 읽는다)
  vi.stubGlobal("localStorage", win.localStorage);
  vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)" });
  return { storage, dispatched, win };
}

afterEach(async () => {
  vi.unstubAllGlobals();
  const { resetArrivalSound } = await import("@/lib/arrivalSound");
  const { resetSpikeSoundSlot, resetPolymarketSound } = await import("@/lib/polymarket/spikeSound");
  const { resetTacticalSounds } = await import("@/lib/tacticalSounds");
  const { resetMilitaryAlarmSound } = await import("@/lib/militaryAlarmSound");
  resetArrivalSound();
  resetSpikeSoundSlot();
  resetPolymarketSound();
  resetTacticalSounds();
  resetMilitaryAlarmSound();
});

describe("모바일 소리 차단 판별 (순수)", () => {
  it("데스크톱 환경은 막지 않는다", () => {
    expect(shouldBlockAudioForMobile({})).toBe(false);
    expect(
      shouldBlockAudioForMobile({
        coarsePointer: false,
        noHover: false,
        narrowViewport: false,
        coarseTablet: false,
        mobileUserAgent: false,
        nativePlatform: false,
      }),
    ).toBe(false);
  });

  it("좁은 뷰포트(<=768)·터치 모바일·터치 태블릿·모바일 UA·네이티브 중 하나면 막는다", () => {
    expect(shouldBlockAudioForMobile({ narrowViewport: true })).toBe(true);
    expect(shouldBlockAudioForMobile({ coarsePointer: true, noHover: true })).toBe(true);
    expect(shouldBlockAudioForMobile({ coarseTablet: true })).toBe(true);
    expect(shouldBlockAudioForMobile({ mobileUserAgent: true })).toBe(true);
    expect(shouldBlockAudioForMobile({ nativePlatform: true })).toBe(true);
  });

  it("부팅 스크립트는 768px 쿼리와 html 속성, Capacitor 판별을 담는다", () => {
    expect(MOBILE_AUDIO_QUERY).toContain("max-width: 768px");
    expect(MOBILE_AUDIO_QUERY).toContain("pointer: coarse");
    expect(MOBILE_AUDIO_BLOCK_BOOT_SCRIPT).toContain(MOBILE_AUDIO_BLOCKED_ATTR);
    expect(MOBILE_AUDIO_BLOCK_BOOT_SCRIPT).toContain("max-width: 768px");
    expect(MOBILE_AUDIO_BLOCK_BOOT_SCRIPT).toContain("Capacitor");
    expect(MOBILE_AUDIO_BLOCK_BOOT_SCRIPT).toContain("iPhone|iPod|Android");
  });
});

describe("모바일에서 모든 소리 진입점이 막힌다", () => {
  it("음소거 선호는 언제나 꺼짐으로 읽히고, 켜기 요청도 꺼짐으로 접힌다", async () => {
    const { storage, dispatched } = stubMobileWindow();
    const { readSoundEnabled, writeSoundEnabled, SOUND_PREF_KEY } = await import("@/lib/soundPrefs");
    storage.set(SOUND_PREF_KEY, "1");
    expect(readSoundEnabled()).toBe(false);
    writeSoundEnabled(true);
    expect(storage.get(SOUND_PREF_KEY)).toBe("0");
    expect(dispatched.some((e) => e.detail && (e.detail as { enabled?: boolean }).enabled === false)).toBe(true);
  });

  it("AudioContext / HTMLAudio 경로 — 도착음·급변음·틱·전술·군용 경보·Flash 알림이 모두 false", async () => {
    let audioContextCreated = 0;
    stubMobileWindow({
      AudioContext: class {
        constructor() {
          audioContextCreated += 1;
        }
      },
    });

    const arrival = await import("@/lib/arrivalSound");
    const spike = await import("@/lib/polymarket/spikeSound");
    const tactical = await import("@/lib/tacticalSounds");
    const military = await import("@/lib/militaryAlarmSound");
    const flash = await import("@/lib/flashAlertSound");
    const voice = await import("@/lib/alertVoice");

    arrival.primeArrivalAudio();
    spike.primeSpikeAudio();
    tactical.primeTacticalAudio();
    military.preloadMilitaryAlarm();
    expect(audioContextCreated).toBe(0);

    expect(arrival.playArrivalTick()).toBe(false);
    expect(arrival.playArrivalVoice("geo")).toBe(false);
    expect(arrival.playArrivalBreaking()).toBe(false);
    expect(spike.playSpikeChime("spike", { force: true })).toBe(false);
    expect(spike.playPolymarketTickSound("up")).toBe(false);
    expect(tactical.playLockOnTick()).toBe(false);
    expect(tactical.playConditionalAlertSound()).toBe(false);
    expect(tactical.playNewIntakeBeep()).toBe(false);
    expect(military.playMilitaryAlarm()).toBe(false);
    expect(voice.strikeAlertVoice({} as AudioContext, "geo", "flash")).toBe(false);
    expect(
      flash.playFlashAlertSound({
        id: "m1",
        kind: "breaking",
        title: "Hormuz strait closed",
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
      } as Parameters<typeof flash.playFlashAlertSound>[0]),
    ).toBe(false);
    expect(audioContextCreated).toBe(0);
  });

  it("랜딩 배경 음악(LandingLoopAudio)은 enable()가 즉시 false — AudioContext를 만들지 않는다", async () => {
    let audioContextCreated = 0;
    stubMobileWindow({
      AudioContext: class {
        constructor() {
          audioContextCreated += 1;
        }
      },
    });
    const { LandingLoopAudio } = await import("@/lib/landingLoopAudio");
    const audio = new LandingLoopAudio();
    await expect(audio.enable()).resolves.toBe(false);
    expect(audioContextCreated).toBe(0);
    expect(audio.playing).toBe(false);
    audio.dispose();
  });

  it("브리핑 읽어 주기(TTS)는 모바일에서 지원하지 않는 것으로 본다", async () => {
    stubMobileWindow({
      speechSynthesis: {},
      SpeechSynthesisUtterance: class {},
    });
    const { speechSupported } = await import("@/lib/mobileApp/briefingSpeech");
    expect(speechSupported()).toBe(false);
  });

  it("DOM에 붙은 audio/video는 음소거·정지된다", () => {
    let paused = 0;
    let muted = false;
    const node = {
      set muted(v: boolean) {
        muted = v;
      },
      get muted() {
        return muted;
      },
      setAttribute: () => {},
      pause: () => {
        paused += 1;
      },
    };
    const fakeRoot = {
      querySelectorAll: () => [node],
    } as unknown as ParentNode;
    expect(silenceDomAudio(fakeRoot)).toBe(1);
    expect(paused).toBe(1);
    expect(muted).toBe(true);
  });

  it("html 속성 data-mobile-audio-blocked='1'만으로도 막힌다", async () => {
    stubMobileWindow({});
    vi.stubGlobal("document", {
      documentElement: { getAttribute: (name: string) => (name === MOBILE_AUDIO_BLOCKED_ATTR ? "1" : null) },
      querySelectorAll: () => [],
    });
    const { isMobileAudioBlocked } = await import("@/lib/mobileAudioBlock");
    expect(isMobileAudioBlocked()).toBe(true);
  });
});
