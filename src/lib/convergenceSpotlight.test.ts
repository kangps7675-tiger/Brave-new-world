import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  SPOTLIGHT_ACTIVE_WINDOW_MS,
  SPOTLIGHT_DIM_ALPHA,
  SPOTLIGHT_MIN_AXES,
  SPOTLIGHT_PING_DURATION_MS,
  getRememberedSpotlightTargets,
  isSpotlightEligibleAlert,
  pickActiveSpotlightTarget,
  playSpotlightPing,
  rememberConvergenceSpotlightAlert,
  resetSpotlightAudioForTests,
  resetSpotlightStoreForTests,
  shouldPlaySpotlightPing,
  spotlightPingNotes,
  spotlightTargetFromAlert,
  subscribeSpotlightTargets,
  type SpotlightAlertLike,
} from "@/lib/convergenceSpotlight";

const NOW = Date.UTC(2026, 11, 26, 12, 0, 0);

function alert(overrides: Partial<SpotlightAlertLike> = {}): SpotlightAlertLike {
  return {
    id: "breaking:1000:elevated",
    at: NOW - 5 * 60_000,
    lat: 24.5,
    lng: 119.5,
    title: "[대만해협 · 수렴 경보] 3개 독립 축 동시 이상",
    theaterConvergence: {
      flashpointId: "fp-taiwan-strait",
      flashpointNameKo: "대만해협",
      flashpointNameEn: "Taiwan Strait",
      tier: "elevated",
      axisCount: 3,
      axisLabelsKo: ["항공·해상", "예측시장", "공식발표"],
      axisLabelsEn: ["Air·sea", "Prediction market", "Official"],
      titleKo: "[대만해협 · 수렴 경보] 3개 독립 축 동시 이상",
      titleEn: "[Taiwan Strait · Convergence alert] 3 independent axes active",
      factKo: "항공·해상 — 군용기 1대",
      factEn: "Air·sea — 1 military aircraft",
    },
    ...overrides,
  };
}

afterEach(() => {
  resetSpotlightStoreForTests();
  resetSpotlightAudioForTests();
  delete (globalThis as { window?: unknown }).window;
  delete (globalThis as { AudioContext?: unknown }).AudioContext;
});

describe("convergenceSpotlight — 대상 판정", () => {
  it("독립 축 3개 이상 수렴 경보만 집중 조명 대상이 된다", () => {
    expect(SPOTLIGHT_MIN_AXES).toBe(3);
    expect(SPOTLIGHT_DIM_ALPHA).toBe(0.4);
    expect(isSpotlightEligibleAlert(alert())).toBe(true);

    const two = alert({
      id: "two",
      theaterConvergence: { ...alert().theaterConvergence!, axisCount: 2 },
    });
    expect(isSpotlightEligibleAlert(two)).toBe(false);
    expect(spotlightTargetFromAlert(two)).toBeNull();
  });

  it("수렴 정보가 없거나 좌표·시각이 없으면 대상이 아니다", () => {
    expect(isSpotlightEligibleAlert(alert({ theaterConvergence: null }))).toBe(false);
    expect(isSpotlightEligibleAlert(alert({ lat: null }))).toBe(false);
    expect(isSpotlightEligibleAlert(alert({ lng: Number.NaN }))).toBe(false);
    expect(isSpotlightEligibleAlert(alert({ at: Number.NaN }))).toBe(false);
    expect(isSpotlightEligibleAlert(null)).toBe(false);
    expect(isSpotlightEligibleAlert(undefined)).toBe(false);
  });

  it("대상은 축 이름·사실·등급을 그대로 들고 온다(예측·매매 의견 없음)", () => {
    const target = spotlightTargetFromAlert(alert())!;
    expect(target.id).toBe("breaking:1000:elevated");
    expect(target.lat).toBe(24.5);
    expect(target.lng).toBe(119.5);
    expect(target.flashpointId).toBe("fp-taiwan-strait");
    expect(target.nameKo).toBe("대만해협");
    expect(target.nameEn).toBe("Taiwan Strait");
    expect(target.tier).toBe("elevated");
    expect(target.axisCount).toBe(3);
    expect(target.axesKo).toEqual(["항공·해상", "예측시장", "공식발표"]);
    expect(target.axesEn).toEqual(["Air·sea", "Prediction market", "Official"]);
    expect(target.factKo).toBe("항공·해상 — 군용기 1대");

    const critical = spotlightTargetFromAlert(
      alert({
        theaterConvergence: { ...alert().theaterConvergence!, tier: "critical", axisCount: 4 },
      }),
    )!;
    expect(critical.tier).toBe("critical");
    expect(critical.axisCount).toBe(4);
  });
});

describe("convergenceSpotlight — 세션 저장소와 활성 대상", () => {
  it("수렴 경보를 기억하고 같은 id는 한 번만, 스냅샷은 바뀔 때만 새 배열", () => {
    const before = getRememberedSpotlightTargets();
    expect(before).toEqual([]);
    const listener = vi.fn();
    const unsubscribe = subscribeSpotlightTargets(listener);

    const first = rememberConvergenceSpotlightAlert(alert({ id: "a1", at: NOW - 10 * 60_000 }));
    expect(first?.id).toBe("a1");
    expect(listener).toHaveBeenCalledTimes(1);
    const snap = getRememberedSpotlightTargets();
    expect(snap).toHaveLength(1);

    // 같은 id는 아무것도 바꾸지 않는다
    rememberConvergenceSpotlightAlert(alert({ id: "a1", at: NOW - 10 * 60_000 }));
    expect(getRememberedSpotlightTargets()).toBe(snap);
    expect(listener).toHaveBeenCalledTimes(1);

    // 수렴 경보가 아닌 배너는 저장하지 않는다
    rememberConvergenceSpotlightAlert(alert({ id: "not-convergence", theaterConvergence: null }));
    expect(getRememberedSpotlightTargets()).toHaveLength(1);
    expect(listener).toHaveBeenCalledTimes(1);

    rememberConvergenceSpotlightAlert(alert({ id: "a2", at: NOW - 2 * 60_000 }));
    expect(listener).toHaveBeenCalledTimes(2);
    expect(getRememberedSpotlightTargets().map((t) => t.id)).toEqual(["a1", "a2"]);
    unsubscribe();
  });

  it("가장 최근 경보를 고른다 — 30분이 지났거나 닫은 경보는 뺀다", () => {
    rememberConvergenceSpotlightAlert(alert({ id: "old", at: NOW - SPOTLIGHT_ACTIVE_WINDOW_MS - 1 }));
    rememberConvergenceSpotlightAlert(alert({ id: "a1", at: NOW - 20 * 60_000 }));
    rememberConvergenceSpotlightAlert(alert({ id: "a2", at: NOW - 2 * 60_000 }));
    const targets = getRememberedSpotlightTargets();

    expect(pickActiveSpotlightTarget(targets, NOW)?.id).toBe("a2");
    expect(pickActiveSpotlightTarget(targets, NOW, "a2")?.id).toBe("a1");
    expect(pickActiveSpotlightTarget(targets, NOW, "a2")?.id).toBe("a1");

    // 30분이 지나면 아무것도 고르지 않는다
    expect(pickActiveSpotlightTarget(targets, NOW + SPOTLIGHT_ACTIVE_WINDOW_MS)).toBeNull();
    // 시계가 크게 뒤로 간 경우(모든 경보보다 1분 넘게 앞선 시각) 아직 울리지 않은 경보로 본다
    expect(pickActiveSpotlightTarget(targets, NOW - 40 * 60_000)).toBeNull();
    expect(pickActiveSpotlightTarget([], NOW)).toBeNull();
    expect(pickActiveSpotlightTarget(targets, Number.NaN)).toBeNull();
  });
});

describe("convergenceSpotlight — 소리는 데스크톱 + 명시적 ON일 때만", () => {
  const desktopOn = {
    mobileBlocked: false,
    coarsePointer: false,
    narrowViewport: false,
    soundEnabled: true,
    soundChosen: true,
  };

  it("게이트: 데스크톱에서 명시적으로 소리를 고른 ON 상태일 때만 true", () => {
    expect(shouldPlaySpotlightPing(desktopOn)).toBe(true);
    // 모바일 판별·거친 포인터·좁은 화면은 무조건 무음
    expect(shouldPlaySpotlightPing({ ...desktopOn, mobileBlocked: true })).toBe(false);
    expect(shouldPlaySpotlightPing({ ...desktopOn, coarsePointer: true })).toBe(false);
    expect(shouldPlaySpotlightPing({ ...desktopOn, narrowViewport: true })).toBe(false);
    // 소리 선호가 꺼졌거나, 기본값만이고 사용자가 고른 적이 없으면 무음
    expect(shouldPlaySpotlightPing({ ...desktopOn, soundEnabled: false })).toBe(false);
    expect(shouldPlaySpotlightPing({ ...desktopOn, soundChosen: false })).toBe(false);
    expect(shouldPlaySpotlightPing({ ...desktopOn, landingSuspended: true })).toBe(false);
    // SSR 기본 환경은 막힌 쪽
    expect(
      shouldPlaySpotlightPing({
        mobileBlocked: true,
        coarsePointer: false,
        narrowViewport: false,
        soundEnabled: false,
        soundChosen: false,
      }),
    ).toBe(false);
  });

  it("핑은 짧은 저음 1회 — 주파수가 낮고 길이가 짧다", () => {
    const notes = spotlightPingNotes();
    expect(notes.length).toBeGreaterThan(0);
    for (const note of notes) {
      expect(note.freq).toBeLessThan(300);
      expect(note.toFreq).toBeLessThan(note.freq); // 내려앉는 소리
      expect(note.durationMs).toBeLessThanOrEqual(SPOTLIGHT_PING_DURATION_MS);
      expect(note.type).toBe("sine");
      expect(note.gain).toBeGreaterThan(0);
      expect(note.gain).toBeLessThan(0.2);
    }
  });

  it("허용된 환경에서만 오실레이터를 걸고, 막히면 AudioContext를 아예 만들지 않는다", () => {
    const oscStarts: number[] = [];
    class FakeParam {
      value = 0;
      setValueAtTime(v: number) {
        this.value = v;
      }
      exponentialRampToValueAtTime(v: number) {
        this.value = v;
      }
    }
    class FakeAudioContext {
      state: AudioContextState = "running";
      currentTime = 5;
      destination = {};
      resume = vi.fn(() => Promise.resolve());
      createOscillator() {
        return {
          type: "sine",
          frequency: new FakeParam(),
          connect: () => undefined,
          start: (at: number) => oscStarts.push(at),
          stop: () => undefined,
        };
      }
      createGain() {
        return { gain: new FakeParam(), connect: () => undefined };
      }
    }
    let created = 0;
    const counted = class extends FakeAudioContext {
      constructor() {
        super();
        created += 1;
      }
    };
    (globalThis as { window?: unknown }).window = { AudioContext: counted };
    (globalThis as { AudioContext?: unknown }).AudioContext = counted;

    // 막힌 환경(모바일) — false, 오실레이터 0, 컨텍스트 0
    expect(playSpotlightPing({ ...desktopOn, mobileBlocked: true })).toBe(false);
    expect(oscStarts).toHaveLength(0);
    expect(created).toBe(0);

    // 허용 — 1회 울리고 오실레이터를 건다
    expect(playSpotlightPing(desktopOn)).toBe(true);
    expect(created).toBe(1);
    expect(oscStarts.length).toBe(spotlightPingNotes().length);
  });

  it("AudioContext가 잠겨 있거나 없거나 던져도 조용히 false", () => {
    const desktopOnEnv = {
      mobileBlocked: false,
      coarsePointer: false,
      narrowViewport: false,
      soundEnabled: true,
      soundChosen: true,
    };
    // window 없음 (SSR) → false
    expect(playSpotlightPing(desktopOnEnv)).toBe(false);

    let resumed = 0;
    class SuspendedContext {
      state: AudioContextState = "suspended";
      currentTime = 0;
      destination = {};
      resume() {
        resumed += 1;
        return Promise.resolve();
      }
      createOscillator(): never {
        throw new Error("should not schedule while suspended");
      }
      createGain(): never {
        throw new Error("should not schedule while suspended");
      }
    }
    (globalThis as { window?: unknown }).window = { AudioContext: SuspendedContext };
    (globalThis as { AudioContext?: unknown }).AudioContext = SuspendedContext;
    expect(playSpotlightPing(desktopOnEnv)).toBe(false);
    expect(resumed).toBe(1);

    // 오실레이터가 던져도 false (조명 동작은 별개)
    resetSpotlightAudioForTests();
    class BrokenContext {
      state: AudioContextState = "running";
      currentTime = 0;
      destination = {};
      resume() {
        return Promise.resolve();
      }
      createOscillator(): never {
        throw new Error("no audio device");
      }
      createGain(): never {
        throw new Error("no audio device");
      }
    }
    (globalThis as { window?: unknown }).window = { AudioContext: BrokenContext };
    (globalThis as { AudioContext?: unknown }).AudioContext = BrokenContext;
    expect(playSpotlightPing(desktopOnEnv)).toBe(false);
  });
});

describe("convergenceSpotlight — 화면 계약(정적 검사)", () => {
  const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
  const overlay = readFileSync(
    join(process.cwd(), "src/components/globe/ConvergenceSpotlightOverlay.tsx"),
    "utf8",
  );

  it("어둠은 rgba(0, 0, 0, 0.4) 원형 비네트이고 지도 조작을 막지 않는다", () => {
    const dimStart = css.indexOf(".cv-convergence-spotlight-dim {");
    const block = css.slice(dimStart, css.indexOf(".cv-convergence-spotlight-ring {", dimStart));
    expect(block).toContain("pointer-events: none");
    expect(block).toContain("rgba(0, 0, 0, 0.4)");
    expect(block).toContain("radial-gradient(");
    expect(block).toContain("var(--cv-spot-x)");
    expect(block).toContain("var(--cv-spot-y)");
  });

  it("어둠·링 레이어는 pointer-events-none 이고 상단 배너(z 900·1000) 아래다", () => {
    expect(overlay).toContain("cv-convergence-spotlight-root pointer-events-none fixed inset-0 z-[10]");
    expect(overlay).toContain("data-convergence-spotlight-dim");
    expect(overlay).toContain("data-convergence-spotlight-ring");
    expect(overlay).not.toContain('z-[900]');
    expect(overlay).not.toContain('z-[1000]');
  });

  it("모바일 무음은 판정 함수를 거친다 — playSpotlightPing 전에 shouldPlaySpotlightPing를 본다", () => {
    const call = overlay.indexOf("shouldPlaySpotlightPing(env)");
    const play = overlay.indexOf("playSpotlightPing(env)");
    expect(call).toBeGreaterThan(-1);
    expect(play).toBeGreaterThan(call);
  });
});
