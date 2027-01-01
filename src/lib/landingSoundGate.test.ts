import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  holdLandingSound,
  isLandingSoundSuspended,
  resetLandingSoundGateForTests,
} from "@/lib/landingSoundGate";

const read = (rel: string) => readFileSync(rel, "utf8");

describe("landingSoundGate — 랜딩이 뜬 동안 본 지구본 소리 잠금", () => {
  it("처음에는 소리가 열려 있다", () => {
    resetLandingSoundGateForTests();
    expect(isLandingSoundSuspended()).toBe(false);
  });

  it("보유자가 하나라도 있으면 잠기고, 놓으면 풀린다", () => {
    resetLandingSoundGateForTests();
    const release = holdLandingSound();
    expect(isLandingSoundSuspended()).toBe(true);
    release();
    expect(isLandingSoundSuspended()).toBe(false);
  });

  it("겹쳐 열려 있으면 마지막 보유자가 놓아야 풀린다", () => {
    resetLandingSoundGateForTests();
    const a = holdLandingSound();
    const b = holdLandingSound();
    a();
    expect(isLandingSoundSuspended()).toBe(true);
    b();
    expect(isLandingSoundSuspended()).toBe(false);
  });

  it("같은 정리 함수를 두 번 불러도 다른 보유자의 잠금을 풀지 않는다", () => {
    resetLandingSoundGateForTests();
    const a = holdLandingSound();
    const b = holdLandingSound();
    a();
    a();
    expect(isLandingSoundSuspended()).toBe(true);
    b();
    expect(isLandingSoundSuspended()).toBe(false);
  });
});

describe("랜딩 사운드 잠금이 모든 지구본 소리 경로에 걸려 있다", () => {
  it("중앙 스트림 재생기가 랜딩 중 재생을 막고 이미 나던 소리를 끊는다", () => {
    const src = read("src/hooks/useSoundStream.ts");
    expect(src).toContain('from "@/lib/landingSoundGate"');
    expect(src).toContain("!isLandingSoundSuspended() &&");
    expect(src).toContain("if (landingSuspended) hardStopAll();");
    expect(src).toContain("const canPlay = enabledOpt && soundEnabled && unlocked && !landingSuspended;");
    expect(src).toContain("if (isLandingSoundSuspended()) return;");
    expect(src).toContain("suspended: landingSuspended");
  });

  it("SoundEffectsBridge는 고래 비프 폴링도 랜딩 중 쉬게 한다", () => {
    const bridge = read("src/components/SoundEffectsBridge.tsx");
    expect(bridge).toContain("useWhaleIntakeBeep(soundEnabled)");
    const whale = read("src/hooks/useWhaleIntakeBeep.ts");
    expect(whale).toContain("useLandingSoundSuspended()");
    expect(whale).toContain("if (!enabled || landingSuspended) return undefined;");
  });

  it("전술음·도착음·폴리마켓·군용 경보·Flash 경보가 모두 같은 문을 본다", () => {
    const tactical = read("src/lib/tacticalSounds.ts");
    expect(tactical).toContain("isLandingSoundSuspended() || !readSoundEnabled()");
    expect((tactical.match(/isLandingSoundSuspended\(\) \|\| !readSoundEnabled\(\)/g) ?? []).length).toBe(3);
    expect(read("src/lib/arrivalSound.ts")).toContain("return !isLandingSoundSuspended() && readSoundEnabled();");
    const spike = read("src/lib/polymarket/spikeSound.ts");
    expect((spike.match(/isLandingSoundSuspended\(\) \|\| !readSoundEnabled\(\)/g) ?? []).length).toBe(2);
    expect(read("src/lib/militaryAlarmSound.ts")).toContain("isLandingSoundSuspended() || !readSoundEnabled()");
    expect(read("src/lib/flashAlertSound.ts")).toContain("isLandingSoundSuspended() || !readSoundEnabled()");
  });

  it("LanguageGateOverlay와 옛 LandingCurtain 모두 떠 있는 동안 소리를 잠근다", () => {
    const gate = read("src/components/LanguageGateOverlay.tsx");
    expect(gate).toContain("useEffect(() => holdLandingSound(), []);");
    const curtain = read("src/components/landing/LandingCurtain.tsx");
    expect(curtain).toContain("const releaseSound = holdLandingSound();");
    expect(curtain).toContain("releaseSound();");
  });

  it("랜딩 히어로는 영상 없이 ISS 정지 컷이고, 배경 음악은 Web Audio 무결점 루프 토글로만 켠다", () => {
    const gate = read("src/components/LanguageGateOverlay.tsx");
    // 2026-12-31 — 360° 지구본 영상이 빠지고 ISS 정지 컷이 히어로 배경을 맡는다
    expect(gate).not.toContain("<video");
    expect(gate).not.toContain("autoPlay");
    expect(gate).toContain("data-landing-iss-hero");
    // 영상 요소는 없다 — 「영상 소리」 토글은 Web Audio 루프(LandingLoopAudio)를 켠다
    expect(gate).not.toContain("video.muted = !videoSoundOn;");
    expect(gate).toContain("new LandingLoopAudio({ gain: LANDING_VIDEO_VOLUME })");
    expect(gate).toContain("export const LANDING_VIDEO_VOLUME = 0.4;");
    expect(gate).toContain("loopAudioRef.current?.dispose();");
  });
});
